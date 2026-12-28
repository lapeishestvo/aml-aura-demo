import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CrmChat } from './crm-chat';
import { CasePanel } from './case-panel';
import { CaseView } from './case-view';
import { GlobalSidebar } from './global-sidebar';
import { currentRequestMode, isComplianceInfoReview, createReminderCases, refreshReminder, createCases, createCustomerCareCases, createTransferredTasks, createManagerCase, createComplianceCase, createComplianceDocumentsCase, createCccCase, casesForRole, advanceCase, moveCaseBack, reviewErrors, type ReviewCase, type ReviewErrors, type ReviewRole, type ReviewForm } from './case-model';
import { recordAssessment, type ReviewChange } from './document-review';
import { DocumentsPage } from './documents';
import { ProductsPage } from './products';
import { TransactionalProfilePage } from './transactional-profile';
import { RiskMatrixPage } from './risk-matrix';
import { AuraCellComponents } from '@aura-ng/cell';
import { AuraBadgeDirective } from '@aura-ng/badge';
import { provideAuraToastOptions } from '@aura-ng/toast';
import { CompanyProfile } from './company-profile';
import { ProfileCopy } from './profile-copy';

@Component({
  selector: 'aml-root', standalone: true,
  imports: [AuraCellComponents, AuraBadgeDirective, CompanyProfile, ProfileCopy, DocumentsPage, ProductsPage, CasePanel, CaseView, TransactionalProfilePage, RiskMatrixPage, GlobalSidebar, CrmChat],
  templateUrl: './app.html',
})
class AmlApp {
  readonly isComplianceInfoReview = isComplianceInfoReview;
  readonly active = signal('case');
  readonly role = signal<ReviewRole>('Analyst');
  readonly now = signal(Date.now());
  readonly cases = signal([...createCases(), ...createTransferredTasks(), ...createCustomerCareCases(), ...createReminderCases(this.now()), createManagerCase(), createComplianceCase(), createComplianceDocumentsCase(), createCccCase()]);
  readonly visibleCases = computed(() => casesForRole(this.cases(), this.role()));
  readonly completionQueue = signal<ReviewCase[] | null>(null);
  readonly completionDuration = 1500;
  private completionTimer?: number;
  readonly selectedCaseId = signal('AML-2026-001');
  readonly currentCase = computed(() => this.visibleCases().find(item => item.id === this.selectedCaseId()) ?? this.visibleCases()[0]);
  readonly panelErrors = signal<ReviewErrors>({});
  constructor() {
    const task = new URLSearchParams(window.location.search).get('task');
    if (task && this.visibleCases().some(item => item.id === task)) this.selectedCaseId.set(task);
    const refresh = () => {
      const now = Date.now();
      this.now.set(now);
      this.cases.update(items => {
        const next = items.map(item => refreshReminder(item, now));
        return next.some((item, i) => item !== items[i]) ? next : items;
      });
      const current = this.currentCase();
      if (current && !this.selectedCaseId()) this.selectCase(current.id);
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    inject(DestroyRef).onDestroy(() => {
      window.clearInterval(timer);
      window.clearTimeout(this.completionTimer);
      window.removeEventListener('focus', refresh);
    });
  }
  readonly navigation = [
    { id: 'company-profile', label: 'Company profile' },
    { id: 'documents', label: 'Documents' }, { id: 'products', label: 'Products' },
    { id: 'risk-matrix', label: 'Risk matrix' }, { id: 'transactional-profile', label: 'Transactional profile' },
    { id: 'crm-chat', label: 'CRM chat' },
  ];
  selectRole(role: ReviewRole): void {
    window.clearTimeout(this.completionTimer);
    this.completionQueue.set(null);
    this.role.set(role);
    this.selectCase(this.visibleCases()[0]?.id ?? '');
  }
  selectCase(id: string): void {
    this.selectedCaseId.set(id);
    this.active.set('case');
    this.panelErrors.set({});
    window.scrollTo({top:0, behavior:'instant'});
  }
  selectOpenCase(event: MouseEvent, caseId: string): void {
    this.select(event, 'case');
    this.cases.update(items => items.map(item =>
      item.id === this.selectedCaseId() && item.openCases?.some(entry => entry.id === caseId)
        ? {...item, caseId} : item));
  }
  onChatMessageSent(): void {
    if (this.currentCase()?.status === 'Documents request') this.updateForm({chatMessageSent:true});
  }
  updateForm(patch: Partial<ReviewForm>): void {
    const current = this.currentCase();
    if (!current) return;
    const updated = {...current, form:{...current.form, ...patch}};
    this.cases.update(items => items.map(item => item.id === current.id ? updated : item));
    this.refreshPanelErrors();
  }
  private refreshPanelErrors(): void {
    const current = this.currentCase();
    if (!current) return;
    const remaining = reviewErrors(current);
    this.panelErrors.update(shown => Object.fromEntries(Object.entries(remaining).filter(([key]) => key in shown)));
  }
  updateReview(id: string, change: ReviewChange): void {
    this.cases.update(items => items.map(item => {
      if (item.id !== id || currentRequestMode(item) !== 'upload') return item;
      return item.documentRequest ? {...item, documentRequest:recordAssessment(item.documentRequest, change)} : item;
    }));
    if (id === this.currentCase()?.id) this.refreshPanelErrors();
  }
  moveBack(): void {
    const id = this.selectedCaseId();
    this.cases.update(items => items.map(item => item.id === id ? moveCaseBack(item) : item));
    this.panelErrors.set({});
  }
  submitCase(): void {
    if (this.completionQueue()) return;
    const item = this.currentCase();
    if (!item) return;
    const errors = reviewErrors(item);
    this.panelErrors.set(errors);
    if (Object.keys(errors).some(key => key.startsWith('assessment-'))) {
      requestAnimationFrame(() => {
        document.querySelector('.case-island .review-actions[aria-invalid="true"]')?.scrollIntoView({block:'nearest', inline:'nearest'});
      });
    }
    if (!Object.keys(errors).length) {
      const queue = this.visibleCases();
      this.cases.update(items => items.map(candidate => candidate.id === item.id ? advanceCase(candidate) : candidate));
      if (!this.visibleCases().some(candidate => candidate.id === item.id)) {
        // Keep the completed task highlighted until the next case is shown.
        this.completionQueue.set(queue);
        window.scrollTo({top: 0, left: 0, behavior: 'instant'});
        this.completionTimer = window.setTimeout(() => {
          this.selectCase(this.visibleCases()[0]?.id ?? '');
          this.completionQueue.set(null);
        }, this.completionDuration);
      }
    }
  }
  select(event: MouseEvent, id: string): void { event.preventDefault(); this.active.set(id); }
}
bootstrapApplication(AmlApp, {
  providers: [provideAuraToastOptions({position: 'top-right', duration: 2000, viewportClassName: 'profile-toasts'})],
}).catch(console.error);
