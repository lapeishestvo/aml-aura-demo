import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CdkMenuModule } from '@angular/cdk/menu';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { Download, Edit, Trash } from '@aura-ng/icons/stroke';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraModalCardDirective, AuraModalComponents, AuraModalService, injectModalContext } from '@aura-ng/modal';
import { AuraDrawerService, isDrawerResult } from '@aura-ng/drawer';
import type { ReviewErrors } from './case-model';
import { documentTypes, type DocumentType } from './document-types';
import { assessmentFiles, requestedAssessment, type DocumentFile, type UnprovidedStatus, type Assessment, type DocumentRequest, type ReviewChange } from './document-review';
import { DocumentEditor, type EditorData } from './document-editor';

@Component({
  standalone:true,
  hostDirectives:[AuraModalCardDirective],
  imports:[AuraModalComponents, AuraButtonComponent],
  template:`
    <h2 auraModalTitle>Delete {{ ctx.data }}?</h2>
    <p auraModalSubtitle>This will remove the uploaded files and reset the document’s status.</p>
    <div auraModalActions>
      <button auraButton type="button" appearance="secondary" size="m" (click)="ctx.close()">Cancel</button>
      <button auraButton type="button" appearance="negative" size="m" (click)="ctx.close(true)">Delete</button>
    </div>
  `,
})
class ConfirmDocumentDeletion {
  readonly ctx = injectModalContext<string, boolean>();
}

@Component({
  selector:'aml-request-review', standalone:true,
  imports:[DatePipe, CdkMenuModule, AuraButtonComponent, Download, Edit, Trash],
  templateUrl:'./request-review.html',
})
export class RequestReview {
  readonly request = input.required<DocumentRequest>();
  readonly errors = input<ReviewErrors>({});
  readonly compactDates = input(false);
  readonly editingRequest = input<DocumentRequest>();
  readonly mode = input.required<'summary' | 'history' | 'upload' | 'final'>();
  readonly changeReview = output<ReviewChange>();
  private readonly modal = inject(AuraModalService);
  private readonly drawer = inject(AuraDrawerService);
  private readonly types = new Map(documentTypes.map(doc => [doc.id, doc]));
  readonly freeText = computed(() => this.request().mode === 'text' || !!this.request().requestText);
  readonly rows = computed(() => this.request().documentTypes.flatMap(id => {
    const doc = this.types.get(id);
    if (!doc) return [];
    const assessment = requestedAssessment(this.request(), id);
    const status = assessment?.status;
    const unavailable = status === 'Not received' || status === 'Not required';
    return [{doc, assessment, files:assessmentFiles(assessment), verdict:unavailable ? undefined : status, availability:unavailable ? status : 'Not provided'}];
  }));
  readonly availabilityChoices = ['Not required', 'Not received'] as const;
  readonly verdictChoices = ['Accepted', 'Flagged'] as const;
  readonly positions: ConnectedPosition[] = [
    {originX:'end', originY:'bottom', overlayX:'end', overlayY:'top', offsetY:4},
    {originX:'end', originY:'top', overlayX:'end', overlayY:'bottom', offsetY:-4},
  ];
  download(file: DocumentFile): void {
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  setUnavailable(documentId: string, status: UnprovidedStatus): void {
    this.changeReview.emit({documentId, assessment:{status, updated:new Date().toISOString()}});
  }
  setVerdict(documentId: string, status: 'Accepted' | 'Flagged'): void {
    const previous = requestedAssessment(this.editingRequest() ?? this.request(), documentId);
    const files = assessmentFiles(previous);
    if (!files.length || previous?.status === status) return;
    this.changeReview.emit({documentId, assessment:{status, files, updated:new Date().toISOString()}});
  }
  confirmDelete(doc: DocumentType): void {
    const dialog = this.modal.open<string, boolean>(ConfirmDocumentDeletion, {data:doc.name});
    dialog.closed$.subscribe(confirmed => {
      if (confirmed === true) this.changeReview.emit({documentId:doc.id, assessment:null});
    });
  }
  edit(doc: DocumentType): void {
    const data = {doc, previous:requestedAssessment(this.editingRequest() ?? this.request(), doc.id)};
    const drawer = this.drawer.open<EditorData, Assessment>(DocumentEditor, {data});
    drawer.closed$.subscribe(assessment => {
      if (isDrawerResult(assessment)) this.changeReview.emit({documentId:doc.id, assessment});
    });
  }
}
