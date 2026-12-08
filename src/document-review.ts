import { flagReasons } from './flag-reasons';

export interface DocumentPage { id: string; name: string; image: Blob; }
export type Verdict = 'Accepted' | 'Flagged' | 'Provided';
export type Assessment =
  | { status: Verdict; pages: DocumentPage[]; reason: string; updated: string }
  | { status: 'Not required'; updated: string }
  | { status: 'Replaced'; replacement: string; updated: string };
export interface DocumentRequest {
  documentTypes: string[];
  requestedAt: string;
  assessments?: Record<string, Assessment>;
}
export interface ReviewChange { documentId: string; assessment: Assessment; }

export function replacementOptions(request: DocumentRequest, id: string): string[] {
  // Keep replacements direct, so that every "by" label points to an actual document.
  if (Object.values(request.assessments ?? {}).some(a => a.status === 'Replaced' && a.replacement === id)) return [];
  return request.documentTypes.filter(other => other !== id && !['Replaced', 'Not required'].includes(request.assessments?.[other]?.status ?? ''));
}

export function recordAssessment(request: DocumentRequest, {documentId, assessment}: ReviewChange): DocumentRequest {
  if (!request.documentTypes.includes(documentId)) return request;
  if (assessment.status === 'Replaced') {
    if (!replacementOptions(request, documentId).includes(assessment.replacement)) return request;
  } else if (assessment.status === 'Not required') {
    if (Object.values(request.assessments ?? {}).some(a => a.status === 'Replaced' && a.replacement === documentId)) return request;
  } else {
    if (!assessment.pages.length) return request;
    if (assessment.status === 'Flagged' && !flagReasons.some(reason => reason.name === assessment.reason)) return request;
  }
  return {...request, assessments:{...request.assessments, [documentId]:assessment}};
}
