import { Component, computed, input, output } from '@angular/core';
import { RequestReview } from './request-review';
import type { DocumentRequest, ReviewChange } from './document-review';
import { supportingDocumentGroups } from './document-review';

@Component({
  selector: 'aml-documents', standalone: true,
  imports: [RequestReview],
  host: { class: 'documents-page' },
  template: `
    <div class="page-title"><h2>Documents</h2></div>
    <section class="info-section">
      <h3>Company documents</h3>
      <div class="company-documents-link">
        <a class="text-link" href="https://pyme-web-admin-prod.prime.diftech.org/kyb-review/9916bfbc-77a4-4d40-be19-f1bf151c117a" target="_blank" rel="noopener noreferrer">
          Documents in KYB admin panel<img src="assets/7168-37907-imgRightIcon.svg" width="16" height="16" alt="">
        </a>
      </div>
    </section>
    <section class="info-section"><h3>Supporting documents</h3>
      @for (group of groups(); track group.previousIndex) {
        <aml-request-review [request]="group.request" (changeReview)="reviewChange.emit({change:$event, previousIndex:group.previousIndex})" />
      } @empty { <p class="empty-documents">Nothing yet</p> }
    </section>
    <div class="page-spacer"></div>`,
})
export class DocumentsPage {
  readonly request = input<DocumentRequest>();
  readonly previousRequests = input<DocumentRequest[]>([]);
  readonly reviewChange = output<{change: ReviewChange; previousIndex?: number}>();
  readonly groups = computed(() => supportingDocumentGroups(this.request(), this.previousRequests()));
}
