import { Component, inject, input } from '@angular/core';
import { AuraToastService } from '@aura-ng/toast';

@Component({
  selector: 'aml-profile-copy', standalone: true,
  template: `
    <button class="copy-id" [class.copy-header]="header()" type="button"
      [attr.aria-label]="header() ? 'Copy company ID' : 'Copy ' + label() + ' ' + value()" (click)="copy()">
      @if (header()) {
        <img src="assets/profile-copy-header.svg" width="16" height="16" alt="">Copy company ID
      } @else {
        {{ value() }}<img src="assets/profile-copy.svg" width="16" height="16" alt="">
      }
    </button>
  `,
})
export class ProfileCopy {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly header = input(false);
  private readonly toast = inject(AuraToastService);

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.value());
      this.toast.open({id: 'profile-copy', status: 'neutral', title: this.label() + ' copied'});
    } catch {
      this.toast.open({id: 'profile-copy', status: 'error', title: 'Could not copy ' + this.label()});
    }
  }
}
