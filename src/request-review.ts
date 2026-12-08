import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraDropdownComponents } from '@aura-ng/dropdown';
import { AuraActiveZoneDirective } from '@aura-ng/cdk/directives/active-zone';
import { AuraDrawerService, isDrawerResult } from '@aura-ng/drawer';
import { documentTypes, type DocumentType } from './document-types';
import { replacementOptions, type Assessment, type DocumentRequest, type ReviewChange } from './document-review';
import { DocumentEditor, type EditorData } from './document-editor';

@Component({
  selector:'aml-request-review', standalone:true,
  imports:[DatePipe, AuraButtonComponent, AuraDropdownComponents, AuraActiveZoneDirective],
  template: `
    <section class="review-rows" [class.step-review]="mode() !== 'standard'" aria-label="Requested documents">
      @if (request().requestText; as message) {
        <div class="review-summary"><div class="review-name">{{ message }}</div><div class="review-date">Requested {{ request().requestedAt | date:'MMMM d':'':'en-US' }}</div></div>
      }
      @for (row of rows(); track row.doc.id) {
        <div class="review-row">
          <img src="assets/6993-56381-imgContent.svg" width="32" height="32" alt="">
          <div class="review-summary" [class.with-detail]="mode() !== 'summary' && (row.assessment?.status === 'Replaced' || row.assessment?.status === 'Flagged')">
            <div class="review-name" [title]="row.doc.name">{{ row.doc.name }}</div>
            @if (row.assessment; as a) {
              @if (mode() !== 'summary' && (a.status === 'Replaced' || a.status === 'Flagged')) {
                <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
              }
              <div class="review-date">{{ a.updated | date:'MMMM d':'':'en-US' }}</div>
              @if (mode() !== 'summary' && a.status === 'Replaced') { <div class="review-detail">by {{ name(a.replacement) }}</div> }
              @if (mode() !== 'summary' && a.status === 'Flagged' && a.reason) { <div class="review-detail">{{ a.reason }}</div> }
            } @else {
              <div class="review-date">Requested {{ request().requestedAt | date:'MMMM d':'':'en-US' }}</div>
            }
          </div>
          @if (row.assessment; as a) {
            @if (mode() === 'summary') {
              <span class="review-badge historical-status" [attr.data-status]="a.status">{{ a.status }}</span>
            } @else if (a.status === 'Accepted' || a.status === 'Provided' || a.status === 'Not required') {
              <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
            }
          } @else if (mode() !== 'summary') {
            <div class="review-actions">
              <button auraButton appearance="secondary" size="xs" type="button" (click)="edit(row.doc)">{{ mode() === 'upload' ? 'Upload' : 'Provided' }}</button>
              @if (mode() === 'upload') {
                @if (!row.replacementTarget) {
                  <button auraButton appearance="secondary" size="xs" type="button" (click)="markNotRequired(row.doc.id)">Not required</button>
                }
              } @else if (row.options.length) {
                <button auraButton appearance="secondary" size="xs" type="button" class="replacement-trigger"
                  auraDropdown auraDropdownClose auraActiveZone #menu="auraDropdown" auraDropdownClasses="replacement-menu"
                  auraDropdownLimitWidth="auto" auraDropdownAlign="end" [auraDropdownOffset]="4"
                  aria-haspopup="true" [attr.aria-expanded]="menu.open()"
                  (click)="menu.content.set(options); menu.open.set(!menu.open())"
                  (opened)="menu.contentElement?.querySelector('button')?.focus()"
                  (auraActiveZoneChange)="!$event && menu.open.set(false)">{{ replacementLabel() }} <img src="assets/document-chevron.svg" width="16" height="16" alt=""></button>
                <ng-template #options>
                  @for (id of row.options; track id) {
                    <button type="button" (click)="replace(row.doc.id, id); menu.open.set(false)">{{ name(id) }}</button>
                  }
                </ng-template>
              }
            </div>
          }
        </div>
      }
    </section>`,
})
export class RequestReview {
  readonly request = input.required<DocumentRequest>();
  readonly mode = input<'summary' | 'upload' | 'standard'>('standard');
  readonly replacementLabel = input('Replaced');
  readonly changeReview = output<ReviewChange>();
  private readonly drawer = inject(AuraDrawerService);
  private readonly types = new Map(documentTypes.map(doc => [doc.id, doc]));
  readonly rows = computed(() => this.request().documentTypes.flatMap(id => {
    const doc = this.types.get(id);
    return doc ? [{doc, assessment:this.request().assessments?.[id], options:replacementOptions(this.request(), id), replacementTarget:Object.values(this.request().assessments ?? {}).some(a => a.status === 'Replaced' && a.replacement === id)}] : [];
  }));
  name(id: string): string { return this.types.get(id)?.name ?? id; }
  markNotRequired(documentId: string): void {
    this.changeReview.emit({documentId, assessment:{status:'Not required', updated:new Date().toISOString()}});
  }
  replace(documentId: string, replacement: string): void {
    this.changeReview.emit({documentId, assessment:{status:'Replaced', replacement, updated:new Date().toISOString()}});
  }
  edit(doc: DocumentType): void {
    const data = {doc, previous:this.request().assessments?.[doc.id]};
    const drawer = this.drawer.open<EditorData, Assessment>(DocumentEditor, {data});
    drawer.closed$.subscribe(assessment => {
      if (isDrawerResult(assessment)) this.changeReview.emit({documentId:doc.id, assessment});
    });
  }
}
