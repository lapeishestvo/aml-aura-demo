import { Component, computed, effect, input, output, untracked, viewChild, type ElementRef, type TemplateRef } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CdkMenuModule } from '@angular/cdk/menu';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { ChevronDown, CornerDownRight, FlipBackward } from '@aura-ng/icons/stroke';
import { FormsModule } from '@angular/forms';
import { AuraCellComponents } from '@aura-ng/cell';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraRadioButtonDirective } from '@aura-ng/radio-button';
import { AuraFormFieldComponents } from '@aura-ng/form-field-v2';
import { AuraInputComponents } from '@aura-ng/input-v2';
import { AuraSelectComponents } from '@aura-ng/select-v2';
import { AuraListboxComponents } from '@aura-ng/listbox';
import { AuraDropdownComponents, AuraDropdownDirective } from '@aura-ng/dropdown';
import { AuraActiveZoneDirective } from '@aura-ng/cdk/directives/active-zone';
import { RequestReview } from './request-review';
import type { ReviewChange } from './document-review';
import { DocumentSelector } from './document-selector';
import { caseTypologies } from './case-typologies';
import { pymeDocumentTypes } from './document-types';
import { isComplianceInfoReview, requestAgeDays, isReminder, reminderEscalation, currentRequestMode, infoReviewOptions, previousStep, requestHistory, isTaskTransfer, validationError, isEscalation, type ReviewCase, type ReviewForm, type ReviewErrors, type Decision } from './case-model';

@Component({
  selector: 'aml-case-panel', standalone: true,
  imports: [DatePipe, CdkMenuModule, ChevronDown, CornerDownRight, FlipBackward, FormsModule, AuraCellComponents, AuraButtonComponent, AuraRadioButtonDirective, AuraFormFieldComponents, AuraInputComponents, AuraSelectComponents, AuraListboxComponents, AuraDropdownComponents, AuraActiveZoneDirective, DocumentSelector, RequestReview],
  templateUrl: './case-panel.html',
})
export class CasePanel {
  readonly item = input.required<ReviewCase>();
  readonly now = input.required<number>();
  readonly requestAgeDays = requestAgeDays;
  readonly errors = input<ReviewErrors>({});
  readonly formChange = output<Partial<ReviewForm>>();
  readonly reviewChange = output<ReviewChange>();
  readonly openChat = output<void>();
  readonly moveBack = output<void>();
  readonly backDestination = computed(() => {
    const step = previousStep(this.item());
    if (step?.status === 'Info review') return 'EDD-' + step.edd + ' review';
    if (step?.status === 'Compliance officer review') return 'CO review';
    return step?.status;
  });
  readonly editPositions: ConnectedPosition[] = [
    {originX:'end', originY:'bottom', overlayX:'end', overlayY:'top', offsetY:4},
    {originX:'end', originY:'top', overlayX:'end', overlayY:'bottom', offsetY:-4},
  ];
  readonly submitted = output<void>();
  private readonly chatNotice = viewChild<ElementRef<HTMLElement>>('chatNotice');
  submit(): void {
    const notice = this.chatNotice()?.nativeElement;
    if (notice && !this.item().form.chatMessageSent) {
      notice.scrollIntoView({block:'nearest', inline:'nearest'});
      // The first attempt adds the error class. Replay the flash on subsequent attempts.
      for (const animation of notice.getAnimations()) animation.currentTime = 0;
    }
    this.submitted.emit();
  }
  readonly requestMode = computed(() => currentRequestMode(this.item()));
  readonly previousRequests = computed(() => requestHistory(this.item()));
  readonly taskReview = computed(() => this.item().status === 'Task review');
  readonly infoReview = computed(() => this.item().status === 'Info review');
  readonly transferring = computed(() => isTaskTransfer(this.item()));
  readonly transferTargets = ['Customer Care', 'Anti-fraud'] as const;
  private readonly transferDropdown = viewChild<AuraDropdownDirective>('transferDropdown');
  private readonly transferContext = computed(() => this.item().id + ':' + this.item().status + ':' + this.item().form.documents);
  constructor() {
    effect(() => {
      this.transferContext();
      const dropdown = this.transferDropdown();
      untracked(() => dropdown?.open.set(false));
    });
  }
  toggleTransfer(dropdown: AuraDropdownDirective, template: TemplateRef<unknown>): void {
    dropdown.content.set(template);
    dropdown.open.set(!dropdown.open());
  }
  focusTransfer(dropdown: AuraDropdownDirective): void {
    dropdown.contentElement?.querySelector<HTMLInputElement>('input:checked, input')?.focus();
  }
  confirmTransfer(dropdown: AuraDropdownDirective): void {
    if (!validationError(this.item())) dropdown.open.set(false);
    this.submitted.emit();
  }
  readonly ccc = computed(() => this.item().status === 'CCC review');
  readonly cccChoices = [
    {value: 'not-suspicious' as Decision, label: 'Client is no longer suspicious'},
    {value: 'suspicious-report' as Decision, label: 'Close case as suspicious and report'},
  ];
  readonly complianceInfoReview = computed(() => isComplianceInfoReview(this.item()));
  readonly compliance = computed(() => this.item().status === 'Compliance officer review' || this.complianceInfoReview());
  readonly reporting = computed(() => (this.compliance() || this.ccc()) && this.item().form.decision === 'suspicious-report');
  readonly complianceReport = computed(() => this.reporting() && this.item().status === 'Compliance officer review');
  readonly complianceChoices = computed(() => [
    {value: 'not-suspicious' as Decision, label: 'Client is no longer suspicious'},
    ...this.complianceInfoReview() ? [] : [{value: 'edd3' as Decision, label: 'Request additional documents (EDD-3)'}],
    {value: 'suspicious-report' as Decision, label: 'Close case as suspicious and report'},
    {value: 'escalate-ccc' as Decision, label: this.complianceInfoReview() ? 'Escalate case to CCC' : 'Escalate to the CCC'},
  ]);
  readonly reviewChoices = computed(() => this.ccc() ? this.cccChoices : this.compliance() ? this.complianceChoices() : this.managerChoices);
  readonly manager = computed(() => this.item().status === 'Manager review');
  readonly managerChoices = [
    {value: 'de-escalate' as Decision, label: 'De-escalate to the analyst'},
    {value: 'escalate-compliance' as Decision, label: 'Escalate to the compliance officer'},
  ];
  readonly initial = computed(() => this.item().status === 'Initial review');
  readonly requesting = computed(() => this.item().status === 'Documents request');
  readonly typologies = caseTypologies;
  readonly canAddDocument = computed(() => this.item().form.requestedDocuments.length < pymeDocumentTypes.length);
  otherDocuments(index: number): string[] { return this.item().form.requestedDocuments.filter((_, i) => i !== index); }
  changeRequestedDocument(index: number, value: string): void {
    this.formChange.emit({requestedDocuments:this.item().form.requestedDocuments.map((doc, i) => i === index ? value : doc)});
  }
  addDocument(): void { if (this.canAddDocument()) this.formChange.emit({requestedDocuments:[...this.item().form.requestedDocuments, '']}); }
  removeDocument(index: number): void {
    if (this.item().form.requestedDocuments.length > 1) this.formChange.emit({requestedDocuments:this.item().form.requestedDocuments.filter((_, i) => i !== index)});
  }
  readonly waiting = computed(() => ['Waiting for documents', 'Waiting for clarification'].includes(this.item().status));
  readonly finished = computed(() => ['Closed', 'Escalated', 'De-escalated', 'Transferred'].includes(this.item().status));
  readonly reminder = computed(() => isReminder(this.item()));
  readonly finalReminderChoice = computed(() => this.reminder() && this.item().reminderDay === 21 && this.item().edd === 1 && this.item().form.documents === 'no-info');
  readonly escalating = computed(() => isEscalation(this.item().form) || reminderEscalation(this.item()));
  readonly finalDocumentsCheck = computed(() => this.infoReview() && this.item().role === 'Analyst' && this.item().edd === 3);
  readonly taskChoices = computed(() => [
    { value: 'relevant' as const, label: 'The client provided relevant information' },
    this.reminder() ? {value:'no-info' as const, label:'No info from the client'} : {value:'irrelevant' as const, label:'Task is irrelevant to the case'},
  ]);
  readonly options = computed(() => infoReviewOptions(this.item()));
  readonly hint = computed(() => this.reminder() && this.item().reminderDay !== 21 && this.item().form.documents === 'no-info'
    ? 'Remind the client in CRM chat' : this.finalDocumentsCheck()
    ? 'Upload the provided documents in the case and send the case to the compliance officer'
    : this.infoReview() && this.item().form.decision === 'clarification'
      ? 'Ask the client for clarification via CRM chat' : '');
  readonly buttonLabel = computed(() => {
    const item = this.item();
    if (this.reminder()) return item.form.documents === 'no-info' && item.reminderDay !== 21 ? 'Remind the client' : 'Continue';
    if (this.transferring()) return 'Transfer the task';
    if (this.ccc()) return item.form.decision === 'not-suspicious' ? 'Close case' : item.form.decision === 'suspicious-report' ? 'Close and report' : 'Continue';
    if (this.compliance()) {
      if (item.form.decision === 'not-suspicious') return 'Close case';
      if (item.form.decision === 'edd3') return 'Start EDD3';
      if (item.form.decision === 'suspicious-report') return this.complianceInfoReview() ? 'Close case' : 'Close and report';
      if (item.form.decision === 'escalate-ccc') return 'Escalate case';
      return 'Continue';
    }
    if (this.manager()) return item.form.decision === 'de-escalate' ? 'De-escalate case' : item.form.decision === 'escalate-compliance' ? 'Escalate case' : 'Continue';
    if (this.finalDocumentsCheck()) return 'Send case to the compliance officer';
    if (this.requesting()) return 'Close task';
    if (this.escalating()) return 'Escalate case';
    if (item.form.decision === 'false-positive' || item.form.decision === 'not-suspicious') return 'Close case';
    if (item.form.decision === 'true-positive' && item.form.next === 'edd1') return 'Start EDD1';
    if (item.form.decision === 'edd2') return 'Start EDD-2';
    return 'Continue';
  });
  readonly escalationTargets = ['Manager', 'Compliance officer'];
  changeDecision(decision: Decision): void { this.formChange.emit({ decision, next: '', escalateTo: '' }); }
}
