import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CdkMenuModule } from '@angular/cdk/menu';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { Edit, Trash } from '@aura-ng/icons/stroke';
import { AuraDrawerService, isDrawerResult } from '@aura-ng/drawer';
import { documentTypes, type DocumentType } from './document-types';
import { assessmentFiles, requestedAssessment, type UnprovidedStatus, type Assessment, type DocumentRequest, type ReviewChange } from './document-review';
import { DocumentEditor, type EditorData } from './document-editor';

@Component({
  selector:'aml-request-review', standalone:true,
  imports:[DatePipe, CdkMenuModule, Edit, Trash],
  templateUrl:'./request-review.html',
})
export class RequestReview {
  readonly request = input.required<DocumentRequest>();
  readonly compactDates = input(false);
  readonly editingRequest = input<DocumentRequest>();
  readonly mode = input.required<'summary' | 'history' | 'upload' | 'standard'>();
  readonly changeReview = output<ReviewChange>();
  private readonly drawer = inject(AuraDrawerService);
  private readonly types = new Map(documentTypes.map(doc => [doc.id, doc]));
  readonly freeText = computed(() => this.request().mode === 'text' || !!this.request().requestText);
  readonly rows = computed(() => this.request().documentTypes.flatMap(id => {
    const doc = this.types.get(id);
    if (!doc) return [];
    const assessment = requestedAssessment(this.request(), id);
    const status = assessment?.status;
    const unavailable = status === 'Missing' || status === 'Not required';
    return [{doc, assessment, verdict:unavailable ? undefined : status, availability:unavailable ? status : 'Not provided'}];
  }));
  readonly availabilityChoices = ['Not required', 'Missing'] as const;
  readonly verdictChoices = ['Accepted', 'Flagged'] as const;
  readonly positions: ConnectedPosition[] = [
    {originX:'end', originY:'bottom', overlayX:'end', overlayY:'top', offsetY:4},
    {originX:'end', originY:'top', overlayX:'end', overlayY:'bottom', offsetY:-4},
  ];
  setUnavailable(documentId: string, status: UnprovidedStatus): void {
    this.changeReview.emit({documentId, assessment:{status, updated:new Date().toISOString()}});
  }
  setVerdict(documentId: string, status: 'Accepted' | 'Flagged'): void {
    const previous = requestedAssessment(this.editingRequest() ?? this.request(), documentId);
    const files = assessmentFiles(previous);
    if (!files.length || previous?.status === status) return;
    this.changeReview.emit({documentId, assessment:{status, files, updated:new Date().toISOString()}});
  }
  edit(doc: DocumentType): void {
    const data = {doc, previous:requestedAssessment(this.editingRequest() ?? this.request(), doc.id)};
    const drawer = this.drawer.open<EditorData, Assessment>(DocumentEditor, {data});
    drawer.closed$.subscribe(assessment => {
      if (isDrawerResult(assessment)) this.changeReview.emit({documentId:doc.id, assessment});
    });
  }
}
