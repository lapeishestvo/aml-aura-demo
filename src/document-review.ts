import type { CaseTypology } from './case-typologies';

export interface DocumentPage { id: string; name: string; image: Blob; }
export interface DocumentFile { id: string; name: string; blob: Blob; }
export type Verdict = 'Accepted' | 'Flagged';
export type UnprovidedStatus = 'Not required' | 'Missing';
export type Assessment =
  | { status: Verdict; files: DocumentFile[]; reason?: string; updated: string }
  | { status: Verdict; pages: DocumentPage[]; reason?: string; updated: string }
  | { status: UnprovidedStatus; updated: string };
type StoredAssessment = Assessment | { status: 'Replaced'; replacement: string; updated: string };
export interface DocumentRequest {
  edd?: number;
  typology?: CaseTypology;
  mode?: 'documents' | 'text';
  requestText?: string; // Text stored by earlier versions of the demo.
  documentTypes: string[];
  requestedAt: string;
  assessments?: Record<string, StoredAssessment>;
  // Present while the case has edits that have not passed a status transition.
  publishedAssessments?: Record<string, StoredAssessment>;
}
export interface ReviewChange { documentId: string; assessment: Assessment | null; }

export function assessmentFiles(assessment?: Assessment): DocumentFile[] {
  if (!assessment) return [];
  if ('files' in assessment) return assessment.files;
  if ('pages' in assessment) return assessment.pages.map(page => ({id:page.id, name:page.name, blob:page.image}));
  return [];
}

export function requestedAssessment(request: DocumentRequest, documentId: string): Assessment | undefined {
  const saved = request.assessments?.[documentId];
  return saved?.status === 'Replaced' ? {status:'Not required', updated:saved.updated} : saved;
}

export function supportingDocumentGroups(current: DocumentRequest | undefined, previous: DocumentRequest[]) {
  const groups: {request: DocumentRequest; previousIndex?: number}[] = [];
  function add(request: DocumentRequest, previousIndex?: number) {
    if (request.mode === 'text' || request.requestText) return;
    const assessments = request.publishedAssessments ?? request.assessments;
    const documentTypes = request.documentTypes.filter(id => assessments?.[id]);
    if (documentTypes.length) groups.push({request:{...request, assessments, documentTypes}, previousIndex});
  }
  if (current) add(current);
  previous.forEach(add);
  return groups;
}

export function recordAssessment(request: DocumentRequest, {documentId, assessment}: ReviewChange): DocumentRequest {
  if (!request.documentTypes.includes(documentId)) return request;
  const assessments = {...request.assessments};
  if (assessment === null) {
    if (!assessments[documentId]) return request;
    delete assessments[documentId];
  } else if (assessment.status === 'Not required' || assessment.status === 'Missing') {
    assessments[documentId] = {status:assessment.status, updated:assessment.updated};
  } else {
    if ((assessment.status !== 'Accepted' && assessment.status !== 'Flagged') || !assessmentFiles(assessment).length) return request;
    assessments[documentId] = assessment;
  }
  return {...request, publishedAssessments:request.publishedAssessments ?? request.assessments ?? {},
    assessments};
}

export function markUnassessedMissing(request: DocumentRequest): DocumentRequest {
  if (request.mode === 'text' || request.requestText) return request;
  const unassessed = request.documentTypes.filter(id => !request.assessments?.[id]);
  if (!unassessed.length) return request;
  const assessments = {...request.assessments};
  const updated = new Date().toISOString();
  for (const id of unassessed) assessments[id] = {status:'Missing', updated};
  return {...request, assessments};
}

export function publishAssessments(request: DocumentRequest): DocumentRequest {
  if (!request.publishedAssessments) return request;
  const {publishedAssessments, ...published} = request;
  return published;
}
