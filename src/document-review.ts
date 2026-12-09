import type { CaseTypology } from './case-typologies';

export interface DocumentPage { id: string; name: string; image: Blob; }
export interface DocumentFile { id: string; name: string; blob: Blob; }
export type Verdict = 'Accepted' | 'Flagged' | 'Provided';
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
export interface ReviewChange { documentId: string; assessment: Assessment; }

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
  if (assessment.status === 'Not required' || assessment.status === 'Missing') {
    assessment = {status:assessment.status, updated:assessment.updated};
  } else if (!assessmentFiles(assessment).length) {
    return request;
  }
  return {...request, publishedAssessments:request.publishedAssessments ?? request.assessments ?? {},
    assessments:{...request.assessments, [documentId]:assessment}};
}

export function publishAssessments(request: DocumentRequest): DocumentRequest {
  if (!request.publishedAssessments) return request;
  const {publishedAssessments, ...published} = request;
  return published;
}
