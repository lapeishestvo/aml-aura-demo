import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AuraBadgeDirective } from '@aura-ng/badge';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraDrawerService, isDrawerResult } from '@aura-ng/drawer';
import { documentTypes, type DocumentType } from './document-types';
import { requestedAssessment, type Assessment, type DocumentRequest, type ReviewChange } from './document-review';
import { DocumentEditor, type EditorData } from './document-editor';

@Component({
  selector:'aml-request-review', standalone:true,
  imports:[DatePipe, AuraButtonComponent, AuraBadgeDirective],
  template: `
    <section class="review-rows" [class.step-review]="mode() !== 'standard'" [class.chat-request]="freeText()" [attr.aria-label]="freeText() ? 'Requested information' : 'Requested documents'">
      @if (freeText()) {
        <time [attr.datetime]="request().requestedAt">{{ request().requestedAt | date:'MMMM d':'':'en-US' }}</time>
        <div class="case-info" role="note">Free-text request in CRM chat</div>
      }
      @for (row of rows(); track row.doc.id) {
        <div class="review-row">
          <img src="assets/6993-56381-imgContent.svg" width="32" height="32" alt="">
          <div class="review-summary" [class.with-detail]="mode() !== 'summary' && row.assessment?.status === 'Flagged'">
            <div class="review-name" [title]="row.doc.name">{{ row.doc.name }}</div>
            @if (row.assessment; as a) {
              @if (mode() !== 'summary' && a.status === 'Flagged') {
                <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
              }
              <div class="review-date">{{ a.updated | date:'MMMM d':'':'en-US' }}</div>
              @if (mode() !== 'summary' && a.status === 'Flagged' && a.reason) { <div class="review-detail">{{ a.reason }}</div> }
            } @else {
              <div class="review-date">Requested {{ request().requestedAt | date:'MMMM d':'':'en-US' }}</div>
            }
          </div>
          @if (row.assessment; as a) {
            @if (a.status === 'Not required') {
              @if (mode() === 'summary') {
                <span auraBadge appearance="neutral" surface="tertiary" size="m" class="document-status-tag"><span>{{ a.status }}</span></span>
              } @else {
                <button type="button" auraBadge appearance="neutral" surface="tertiary" size="m" class="document-status-tag" (click)="edit(row.doc)"><span>{{ a.status }}</span></button>
              }
            } @else if (mode() === 'summary') {
              <span class="review-badge historical-status" [attr.data-status]="a.status">{{ a.status }}</span>
            } @else if (a.status === 'Accepted' || a.status === 'Provided') {
              <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
            }
          } @else if (mode() !== 'summary') {
            <div class="review-actions">
              <button auraButton appearance="secondary" size="xs" type="button" (click)="edit(row.doc)">{{ mode() === 'upload' ? 'Upload' : 'Provided' }}</button>
              <button auraButton appearance="secondary" size="xs" type="button" (click)="markNotRequired(row.doc.id)">Not required</button>
            </div>
          }
        </div>
      }
    </section>`,
})
export class RequestReview {
  readonly request = input.required<DocumentRequest>();
  readonly mode = input<'summary' | 'upload' | 'standard'>('standard');
  readonly changeReview = output<ReviewChange>();
  private readonly drawer = inject(AuraDrawerService);
  private readonly types = new Map(documentTypes.map(doc => [doc.id, doc]));
  readonly freeText = computed(() => this.request().mode === 'text' || !!this.request().requestText);
  readonly rows = computed(() => this.request().documentTypes.flatMap(id => {
    const doc = this.types.get(id);
    return doc ? [{doc, assessment:requestedAssessment(this.request(), id)}] : [];
  }));
  markNotRequired(documentId: string): void {
    this.changeReview.emit({documentId, assessment:{status:'Not required', updated:new Date().toISOString()}});
  }
  edit(doc: DocumentType): void {
    const data = {doc, previous:requestedAssessment(this.request(), doc.id)};
    const drawer = this.drawer.open<EditorData, Assessment>(DocumentEditor, {data});
    drawer.closed$.subscribe(assessment => {
      if (isDrawerResult(assessment)) this.changeReview.emit({documentId:doc.id, assessment});
    });
  }
}
