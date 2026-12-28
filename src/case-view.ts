import { Component, computed, input, linkedSignal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { AuraTabs } from '@aura-ng/tabs';
import { AuraBadgeDirective } from '@aura-ng/badge';
import { ProfileCopy } from './profile-copy';
import { firstCaseId, secondCaseId, selectedOpenCase, type ReviewCase } from './case-model';

const bakery = 'Panadería San José, S. de R.L. de C.V.';
const technology = 'Tecnologías Innovadoras del Centro, S.A. de C.V.';
const transactions = [
  {name:bakery, bank:'bbva', amount:'6,123.45', minutes:3},
  {name:'Norte Capital', bank:'mercado', amount:'8,765.43', minutes:4},
  {name:bakery, bank:'santander', amount:'5,432.10', minutes:7},
];
const currency = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});

function alertDetails(id: string) {
  const second = id === secondCaseId;
  const created = Date.parse(second ? '2025-12-13T16:28:00Z' : '2025-10-15T12:56:00Z');
  const alertId = second ? '64dfe396a0ddd6a0d4c6d88d' :
    id === firstCaseId || id === 'AML-2026-001' ? '6a0ddd3aab4c6d88d64dfe39' : 'alert-' + id;
  return {
    id, alertId, created,
    rule:second ? 'tp_operations_pm_2' : 'tp_operations_pm_1',
    typology:second ? 'Rapid movement' : 'Structuring',
    trigger:second ? {name:'Norte Capital', bank:'mercado', amount:'18,035.20', date:created}
      : {name:technology, bank:'bbva', amount:'11,345.67', date:created},
    related:Array.from({length:100}, (_, index) => {
      const row = transactions[(index + (second ? 1 : 0)) % transactions.length];
      const minutes = index < 3 ? transactions[index].minutes : 7 + (index - 2) * 5;
      const amount = index < 3 && !second ? row.amount : currency.format(1050 + (index * 127833 + (second ? 339022 : 0)) % 895000 / 100);
      return {...row, amount, date:created - minutes * 60_000};
    }),
  };
}

@Component({
  selector:'aml-case-view', standalone:true,
  imports:[AuraTabs, AuraBadgeDirective, DatePipe, NgTemplateOutlet, ProfileCopy],
  templateUrl:'./case-view.html',
  styleUrl:'./case-view.css',
})
export class CaseView {
  readonly item = input.required<ReviewCase>();
  private readonly caseId = computed(() => {
    const task = this.item();
    return task.openCases?.length === 0 ? null : task.caseId ?? task.id;
  });
  readonly details = computed(() => {
    const id = this.caseId();
    return id ? alertDetails(id) : null;
  });
  private readonly context = computed(() => this.item().id + '/' + this.caseId());
  readonly tab = linkedSignal({source:this.context, computation:() => 0});
  readonly expanded = linkedSignal({source:this.context, computation:() => true});
  readonly showAll = linkedSignal({source:this.context, computation:() => false});
  readonly requests = computed(() => {
    const item = this.item();
    const current = selectedOpenCase(item)?.request ?? item.documentRequest;
    return [...(item.previousDocumentRequests ?? []), ...(current ? [current] : [])].reverse();
  });
}
