import { Component, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuraFormFieldComponents } from '@aura-ng/form-field-v2';
import { AuraSelectComponent, AuraSelectComponents } from '@aura-ng/select-v2';
import { AuraListboxComponents } from '@aura-ng/listbox';
import { provideDropdownOptions } from '@aura-ng/dropdown';
import { AuraBadgeDirective } from '@aura-ng/badge';
import { suggestedDocuments, type CaseTypology } from './case-typologies';
import { pymeDocumentTypes, filterDocumentTypes, groupDocumentOptions } from './document-types';
import { flagReasons } from './flag-reasons';

interface SelectOption { id: string; name: string; description: string; group: string; }
const flags = flagReasons.map(reason => ({...reason, id:reason.name}));

@Component({
  selector: 'aml-document-selector', standalone: true,
  imports: [FormsModule, AuraFormFieldComponents, AuraSelectComponents, AuraListboxComponents, AuraBadgeDirective],
  providers: [provideDropdownOptions({
    classes: 'document-select-popover', limitWidth: 'auto', align: 'end',
    direction: 'auto', maxHeight: Infinity, offset: 8,
  })],
  template: `
    <aura-form-field [class.field-invalid]="fieldError()" size="m" surface="primary" labelBehavior="float" class="document-select-field">
      <aura-label>{{ flag() ? 'Flag' : 'Document' }}</aura-label>
      <aura-select #select="auraSelect" [compareWith]="compareDocuments">
        <input auraSelectInputTrigger [attr.aria-label]="label()" [attr.aria-invalid]="fieldError() ? true : null" [attr.aria-describedby]="fieldError() ? errorId() : null" [displayWith]="displayDocument"
          [ngModel]="selected()" [ngModelOptions]="{standalone:true}" (ngModelChange)="selectionChange.emit($event?.id || '')"
          (queryChange)="query.set($event)">
        <ul *auraPanel auraListbox class="document-options" [attr.aria-label]="flag() ? 'Flag reasons' : 'Document types'">
          @for (group of groups(); track group.name) {
            <li auraOptGroup [label]="group.name" class="document-option-group">
              <ul>
                @for (doc of group.documents; track doc.id) {
                  <li auraOption [value]="doc" class="document-option">
                    <span class="document-option-text">
                      <span class="document-option-heading">
                        <span class="document-option-name">{{ doc.name }}</span>
                        @if (recommendedIds().has(doc.id)) {
                          <span auraBadge appearance="accent" surface="secondary" size="s" class="document-typology-badge"><span>{{ typology() }}</span></span>
                        }
                      </span>
                      <span class="document-option-description">{{ doc.description }}</span>
                    </span>
                  </li>
                }
              </ul>
            </li>
          } @empty { <li auraListboxEmpty role="status">{{ flag() ? 'No reasons found' : 'No documents found' }}</li> }
        </ul>
      </aura-select>
      <img auraSuffix [src]="select.isOpen() ? 'assets/document-chevron-open.svg' : 'assets/document-chevron.svg'" width="20" height="20" alt="" class="document-select-chevron" (click)="$event.stopPropagation(); select.toggle()">
    </aura-form-field>
    @if (fieldError()) { <p class="field-error" [id]="errorId()" role="alert">{{ fieldError() }}</p> }
  `,
})
export class DocumentSelector {
  readonly fieldError = input('');
  readonly errorId = input('');
  readonly flag = input(false);
  readonly typology = input<CaseTypology | ''>('');
  readonly recommendedIds = computed(() => {
    const typology = this.typology();
    return new Set(typology && !this.flag() ? suggestedDocuments(typology) : []);
  });
  readonly value = input('');
  readonly excluded = input<readonly string[]>([]);
  readonly context = input.required<string>();
  readonly label = input('Document');
  readonly selectionChange = output<string>();
  readonly query = signal('');
  readonly selected = computed(() => (this.flag() ? flags : pymeDocumentTypes).find(doc => doc.id === this.value()) || null);
  readonly groups = computed(() => {
    const words = this.query().toLowerCase().trim().split(/\s+/);
    const documents = this.flag() ? flags.filter(f => words.every(w => (f.group + ' ' + f.name + ' ' + f.description).toLowerCase().includes(w))) : filterDocumentTypes(this.query(), this.excluded());
    return groupDocumentOptions<SelectOption>(documents, this.recommendedIds());
  });
  readonly compareDocuments = (a: SelectOption | null, b: SelectOption | null) => a?.id === b?.id;
  readonly displayDocument = (doc: SelectOption) => doc.name;
  private readonly select = viewChild(AuraSelectComponent);
  constructor() {
    effect(() => {
      this.context();
      const select = this.select();
      untracked(() => { select?.close(); this.query.set(''); });
    });
  }
}
