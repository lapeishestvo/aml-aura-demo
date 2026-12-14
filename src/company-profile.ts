import { Component, computed, inject, input, signal } from '@angular/core';
import { AuraCellComponents } from '@aura-ng/cell';
import { AuraBadgeDirective } from '@aura-ng/badge';
import type { ClientProfile, Person } from './case-model';
import { profileSections, type CheckStatus } from './profile-data';
import { ProfileCopy } from './profile-copy';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraModalComponents, AuraModalService, injectModalContext } from '@aura-ng/modal';


@Component({
  selector: 'aml-check-details', standalone: true,
  template: `<dl class="fields check-fields">
    @for (check of checks; track check.label) {
      <div class="field-row"><dt>{{ check.label }}</dt><dd [class.match]="check.match">
        @if (check.match) { <img [src]="'assets/' + assetPrefix() + '-imgStrokeWarning.svg'" alt="" width="16" height="16"> }
        {{ check.match ? 'Match' : 'No match' }}
      </dd></div>
    }
  </dl>`,
})
class CheckDetails {
  readonly assetPrefix = input('7168-37907');
  readonly checks = ['PEP', 'Secondary PEP', 'Additional segments', 'Enforcement match', 'Adverse media', 'Sanctions match', 'LPB Match'].map((label, i) => ({ label, match: i === 1 || i === 3 }));
}

@Component({
  standalone: true,
  imports: [AuraModalComponents, AuraBadgeDirective, AuraButtonComponent, CheckDetails],
  host: { class: 'lexis-modal', 'data-node-id': '7260:57657' },
  template: `
    <header class="modal-header">
      <div class="modal-heading"><div class="heading-line">
        <h2 auraModalAriaLabel>Lexis Nexis check</h2>
        <span auraBadge surface="tertiary" [appearance]="ctx.data.match ? 'error' : 'success'" size="m">{{ ctx.data.match ? 'Match' : 'No match' }}</span>
      </div><p class="modal-subtitle">{{ ctx.data.name }}</p></div>
      <button auraButton appearance="tertiary" size="s" class="close-button" aria-label="Close" (click)="ctx.close()"><img src="assets/7260-57657-imgStrokeCloseSmall.svg" width="20" height="20" alt=""></button>
    </header>
    <div class="modal-content"><aml-check-details assetPrefix="7260-57657" />
      <button class="text-link" type="button" (click)="linkNotice.set(true)">Open check in Lexis Nexis <img src="assets/7260-57657-imgRightIcon.svg" width="16" height="16" alt=""></button>
      @if (linkNotice()) { <p class="demo-notice" role="status">The external report is not connected in this demo.</p> }
    </div>
    <footer class="modal-footer"><button auraButton appearance="secondary" size="m" (click)="ctx.close()">Cancel</button></footer>
  `,
})
class LexisModal {
  readonly ctx = injectModalContext<Person>();
  readonly linkNotice = signal(false);
}

@Component({
  selector: 'aml-people', standalone: true,
  imports: [AuraCellComponents, AuraBadgeDirective],
  template: `<div class="people-list">
    @for (person of people(); track person.name) {
      <div auraCell size="m" class="person-cell" twClass="outline-none">
        <span auraCellStart><img [src]="'assets/' + assetPrefix() + '-imgContent.svg'" width="32" height="32" alt=""></span>
        <div auraCellText><div auraCellTextLine>
          <div class="person-title" auraCellTitle><span>{{ person.name }}</span>
            <button auraBadge surface="tertiary" [appearance]="person.match ? 'error' : 'success'" size="s" class="ln-badge"
              [attr.aria-label]="'Lexis Nexis check for ' + person.name + ': ' + (person.match ? 'Match' : 'No match')"
              aria-haspopup="dialog" (click)="open(person)">
              @if (person.match) { <img [src]="'assets/' + assetPrefix() + '-imgStrokeWarning.svg'" width="12" height="12" alt=""> }
              {{ person.match ? 'LN Match' : 'LN No match' }}
              <img [src]="'assets/' + assetPrefix() + (person.match ? '-imgStrokeInfoCircle1.svg' : '-imgStrokeInfoCircle.svg')" width="12" height="12" alt="">
            </button>
          </div>
          @if (person.shares) { <span auraCellTitleEnd>{{ person.shares }}</span> }
        </div><div auraCellTextLine><span auraCellDescription>{{ person.description }}</span></div></div>
      </div>
    } @empty { <p class="profile-missing">{{ emptyLabel() }}</p> }
  </div>`,
})
export class PeopleList {
  readonly emptyLabel = input.required<string>();
  readonly people = input.required<Person[]>();
  readonly assetPrefix = input.required<string>();
  private readonly modal = inject(AuraModalService);
  open(person: Person): void { this.modal.open(LexisModal, { data: person }); }
}

const checkStyles = {
  'No match': {appearance: 'success', icon: ''},
  'Match': {appearance: 'error', icon: 'assets/profile-match.svg'},
  'Pending': {appearance: 'warning', icon: 'assets/profile-pending.svg'},
  'Failed': {appearance: 'neutral', icon: 'assets/profile-failed.svg'},
} as const satisfies Record<CheckStatus, {appearance: string; icon: string}>;

@Component({
  selector: 'aml-company-profile', standalone: true,
  imports: [AuraBadgeDirective, ProfileCopy, CheckDetails, PeopleList],
  templateUrl: './company-profile.html',
})
export class CompanyProfile {
  readonly profile = input.required<ClientProfile>();
  readonly now = input.required<number>();
  readonly sections = computed(() => profileSections(this.profile(), this.now()));
  readonly reportNotice = signal(false);
  readonly checkStyles = checkStyles;
}
