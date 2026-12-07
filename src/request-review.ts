import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraDropdownComponents } from '@aura-ng/dropdown';
import { AuraActiveZoneDirective } from '@aura-ng/cdk/directives/active-zone';
import { AuraModalService, isModalResult } from '@aura-ng/modal';
import { documentTypes, type DocumentType } from './document-types';
import { replacementOptions, type Assessment, type DocumentRequest, type ReviewChange } from './document-review';
import { DocumentEditor, type EditorData } from './document-editor';

@Component({
  selector:'aml-request-review', standalone:true,
  imports:[DatePipe, AuraButtonComponent, AuraDropdownComponents, AuraActiveZoneDirective],
  template: `
    <h3 class="decision-title">Request</h3>
    <section class="review-rows" aria-label="Requested documents">
      @for (row of rows(); track row.doc.id) {
        <div class="review-row">
          <img src="assets/6993-56381-imgContent.svg" width="32" height="32" alt="">
          <div class="review-summary">
            <div class="review-name">{{ row.doc.name }}
              @if (row.assessment; as a) {
                @if (a.status === 'Replaced' || a.status === 'Flagged') {
                  <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
                }
              }
            </div>
            <div class="review-date">
              @if (row.assessment; as a) {
                {{ a.updated | date:'MMMM d':'':'en-US' }}
                @if (a.status === 'Replaced') { <span>by {{ name(a.replacement) }}</span> }
                @if (a.status === 'Flagged') { <span>{{ a.reason }}</span> }
              } @else { Requested {{ request().requestedAt | date:'MMMM d':'':'en-US' }} }
            </div>
          </div>
          @if (row.assessment; as a) {
            @if (a.status === 'Accepted' || a.status === 'Provided') {
              <button type="button" class="review-badge" [attr.data-status]="a.status" (click)="edit(row.doc)">{{ a.status }}</button>
            }
          } @else {
            <div class="review-actions">
              <button auraButton appearance="secondary" size="xs" type="button" (click)="edit(row.doc)">Provided</button>
              @if (row.options.length) {
                <button auraButton appearance="secondary" size="xs" type="button" class="replacement-trigger"
                  auraDropdown auraDropdownClose auraActiveZone #menu="auraDropdown" auraDropdownClasses="replacement-menu"
                  auraDropdownLimitWidth="auto" auraDropdownAlign="end" [auraDropdownOffset]="4"
                  aria-haspopup="true" [attr.aria-expanded]="menu.open()"
                  (click)="menu.content.set(options); menu.open.set(!menu.open())"
                  (opened)="menu.contentElement?.querySelector('button')?.focus()"
                  (auraActiveZoneChange)="!$event && menu.open.set(false)">Replaced <img src="assets/document-chevron.svg" width="16" height="16" alt=""></button>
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
  readonly changeReview = output<ReviewChange>();
  private readonly modal = inject(AuraModalService);
  private readonly types = new Map(documentTypes.map(doc => [doc.id, doc]));
  readonly rows = computed(() => this.request().documentTypes.flatMap(id => {
    const doc = this.types.get(id);
    return doc ? [{doc, assessment:this.request().assessments?.[id], options:replacementOptions(this.request(), id)}] : [];
  }));
  name(id: string): string { return this.types.get(id)?.name ?? id; }
  replace(documentId: string, replacement: string): void {
    this.changeReview.emit({documentId, assessment:{status:'Replaced', replacement, updated:new Date().toISOString()}});
  }
  edit(doc: DocumentType): void {
    const data = {doc, previous:this.request().assessments?.[doc.id]};
    const modal = this.modal.open<EditorData, Assessment>(DocumentEditor, {data, fullscreen:true});
    modal.closed$.subscribe(assessment => {
      if (isModalResult(assessment)) this.changeReview.emit({documentId:doc.id, assessment});
    });
  }
}
