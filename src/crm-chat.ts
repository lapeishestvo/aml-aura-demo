import { afterRenderEffect, Component, computed, ElementRef, inject, Injectable, input, signal, viewChild } from '@angular/core';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraFormFieldComponents } from '@aura-ng/form-field-v2';
import { AuraInputComponents } from '@aura-ng/input-v2';
import { chatHistory, type ChatEntry } from './chat-history';

interface Conversation { draft: string; showError?: boolean; additions: ChatEntry[]; }

@Injectable({providedIn:'root'})
class CaseChats {
  private readonly conversations = signal<Record<string, Conversation>>({});
  private readonly empty: Conversation = {draft:'', additions:[]};
  get(id: string): Conversation { return this.conversations()[id] ?? this.empty; }
  update(id: string, changes: Partial<Conversation>): void {
    this.conversations.update(all => ({...all, [id]:{...this.get(id), ...changes}}));
  }
}

@Component({
  selector:'aml-crm-chat', standalone:true,
  imports:[AuraButtonComponent, AuraFormFieldComponents, AuraInputComponents],
  template: `
    <header class="chat-heading"><h2>Bank Whatsapp</h2><span>Ana Karen Morales Ibarra</span></header>
    <section class="chat-history" aria-label="Chat history">
      <div class="chat-scroll" #history tabindex="0">
        @for (entry of entries(); track $index) {
          @if (entry.kind === 'message') {
            <article class="chat-bubble" [class.incoming]="entry.author === 'Ana Karen Morales'">
              <header><strong>{{ entry.author }}</strong><time>{{ entry.time }}</time></header>
              <p>{{ entry.text }}</p>
              @if (entry.author === 'Plata') { <small>Sent to client automatically</small> }
            </article>
          } @else if (entry.kind === 'date') {
            <div class="chat-date"><span>{{ entry.text }}</span></div>
          } @else {
            <div class="chat-call"><img src="assets/chat-call.svg" alt="" width="16" height="16">{{ entry.text }}</div>
          }
        }
      </div>
    </section>
    <form class="chat-compose" (submit)="$event.preventDefault(); send()">
      <aura-form-field [class.field-invalid]="conversation().showError" size="s" surface="primary">
        <textarea #message auraInput aria-label="Type a message" [attr.aria-invalid]="conversation().showError || null" [attr.aria-describedby]="conversation().showError ? 'error-message' : null" placeholder="Type a message" [minRows]="2" [maxRows]="2"
          [value]="conversation().draft" (input)="setDraft(message.value)" (keydown.enter)="onEnter($event)"></textarea>
      </aura-form-field>
      @if (conversation().showError) { <p class="field-error" id="error-message" role="alert">Required field</p> }
      <button auraButton size="s" appearance="tertiary" type="submit" aria-label="Send message"><img src="assets/chat-send.svg" width="16" height="16" alt=""></button>
    </form>`,
})
export class CrmChat {
  readonly caseId = input.required<string>();
  private readonly chats = inject(CaseChats);
  readonly conversation = computed(() => this.chats.get(this.caseId()));
  private readonly additions = computed(() => this.conversation().additions);
  readonly entries = computed(() => [...chatHistory, ...this.additions()]);
  readonly history = viewChild.required<ElementRef<HTMLElement>>('history');

  constructor() {
    afterRenderEffect(() => {
      this.caseId();
      this.entries();
      const history = this.history().nativeElement;
      history.scrollTop = history.scrollHeight;
    });
  }
  setDraft(draft: string): void { this.chats.update(this.caseId(), {draft, showError:this.conversation().showError && !draft.trim()}); }
  onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return;
    key.preventDefault();
    this.send();
  }
  send(): void {
    const text = this.conversation().draft.trim();
    if (!text) {
      this.chats.update(this.caseId(), {showError:true});
      return;
    }
    const now = new Date();
    const date = now.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
    const additions = [...this.conversation().additions];
    const previousDate = [...additions].reverse().find(e => e.kind === 'date') ?? [...chatHistory].reverse().find(e => e.kind === 'date');
    if (previousDate?.text !== date) additions.push({kind:'date', text:date});
    additions.push({kind:'message', author:'Ekaterina Tarasova', time:now.toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'}), text});
    this.chats.update(this.caseId(), {draft:'', additions, showError:false});
  }
}
