import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraModalComponents, injectModalContext } from '@aura-ng/modal';
import { AuraRadioButtonDirective } from '@aura-ng/radio-button';
import { AuraCellComponents } from '@aura-ng/cell';
import { DocumentSelector } from './document-selector';
import { readPages } from './document-pages';
import type { DocumentType } from './document-types';
import type { Assessment, DocumentPage, Verdict } from './document-review';

export interface EditorData { doc: DocumentType; previous?: Assessment; }

@Component({
  standalone:true, selector:'aml-document-editor',
  imports:[AuraButtonComponent, AuraModalComponents, AuraRadioButtonDirective, AuraCellComponents, DocumentSelector],
  templateUrl:'./document-editor.html',
})
export class DocumentEditor {
  readonly ctx = injectModalContext<EditorData, Assessment>();
  readonly doc = this.ctx.data.doc;
  private readonly saved = this.ctx.data.previous;
  private readonly destroyRef = inject(DestroyRef);
  readonly urls = new Map<string, string>();
  readonly pages = signal<DocumentPage[]>(this.saved && this.saved.status !== 'Replaced' ? [...this.saved.pages] : []);
  readonly verdict = signal<Verdict>(this.saved && this.saved.status !== 'Replaced' ? this.saved.status : 'Provided');
  readonly reason = signal(this.saved?.status === 'Flagged' ? this.saved.reason : '');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly canSave = computed(() => !this.loading() && !!this.pages().length && (this.verdict() !== 'Flagged' || !!this.reason()));
  readonly scans = viewChildren<ElementRef<HTMLElement>>('scan');
  readonly choices = [{value:'Accepted', label:'Accept'}, {value:'Flagged', label:'Flag'}] as const;

  constructor() {
    this.createUrls(this.pages());
    this.destroyRef.onDestroy(() => this.urls.forEach(url => URL.revokeObjectURL(url)));
  }
  private createUrls(pages: DocumentPage[]): void {
    for (const page of pages) this.urls.set(page.id, URL.createObjectURL(page.image));
  }
  async upload(input: HTMLInputElement): Promise<void> {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (this.loading() || !files.length) return;
    this.error.set('');
    this.loading.set(true);
    const failed: string[] = [];
    try {
      for (const file of files) {
        if (this.destroyRef.destroyed) return;
        try {
          const pages = await readPages(file, () => this.destroyRef.destroyed);
          if (this.destroyRef.destroyed) return;
          this.createUrls(pages);
          this.pages.update(current => [...current, ...pages]);
        } catch { failed.push(file.name); }
      }
      if (failed.length) this.error.set('Could not open ' + failed.join(', ') + '. Choose a readable image or PDF.');
    } finally { if (!this.destroyRef.destroyed) this.loading.set(false); }
  }
  scrollToPage(index: number): void {
    this.scans()[index]?.nativeElement.scrollIntoView({block:'start', behavior:'instant'});
  }
  move(index: number, direction: number): void {
    const pages = [...this.pages()];
    const to = index + direction;
    if (to < 0 || to >= pages.length) return;
    [pages[index], pages[to]] = [pages[to], pages[index]];
    this.pages.set(pages);
  }
  remove(id: string): void {
    this.pages.update(pages => pages.filter(p => p.id !== id));
    URL.revokeObjectURL(this.urls.get(id)!);
    this.urls.delete(id);
  }
  save(): void {
    if (this.canSave()) this.ctx.close({status:this.verdict(), reason:this.verdict() === 'Flagged' ? this.reason() : '', pages:this.pages(), updated:new Date().toISOString()});
  }
}
