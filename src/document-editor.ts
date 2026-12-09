import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { AuraButtonComponent } from '@aura-ng/button';
import { AuraDrawerCardDirective, AuraDrawerComponents, injectDrawerContext } from '@aura-ng/drawer';
import { AuraRadioButtonDirective } from '@aura-ng/radio-button';
import { AuraCellComponents } from '@aura-ng/cell';
import { readDocumentFile } from './document-files';
import type { DocumentType } from './document-types';
import { assessmentFiles, type Assessment, type Verdict } from './document-review';

export interface EditorData { doc: DocumentType; previous?: Assessment; }

@Component({
  standalone:true, selector:'aml-document-editor',
  hostDirectives:[AuraDrawerCardDirective],
  imports:[AuraButtonComponent, AuraDrawerComponents, AuraRadioButtonDirective, AuraCellComponents],
  templateUrl:'./document-editor.html',
})
export class DocumentEditor {
  readonly ctx = injectDrawerContext<EditorData, Assessment>();
  readonly doc = this.ctx.data.doc;
  private readonly saved = this.ctx.data.previous;
  private readonly destroyRef = inject(DestroyRef);
  readonly files = signal(assessmentFiles(this.saved));
  readonly verdict = signal<Verdict>(this.saved && ('files' in this.saved || 'pages' in this.saved) ? this.saved.status : 'Provided');
  readonly loading = signal(false);
  readonly dragging = signal(false);
  readonly error = signal('');
  readonly attemptedSave = signal(false);
  readonly fileMissing = computed(() => this.attemptedSave() && !this.files().length);
  readonly choices = [{value:'Accepted', label:'Accept'}, {value:'Flagged', label:'Flag'}] as const;

  dragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(!this.loading());
  }
  dragLeave(event: DragEvent): void {
    if (!(event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget))) this.dragging.set(false);
  }
  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.upload(Array.from(event.dataTransfer?.files ?? []));
  }
  chooseFiles(input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    void this.upload(files);
  }
  private async upload(files: File[]): Promise<void> {
    if (this.loading() || !files.length) return;
    this.error.set('');
    this.loading.set(true);
    const failed: string[] = [];
    try {
      for (const file of files) {
        if (this.destroyRef.destroyed) return;
        try {
          const attachment = await readDocumentFile(file);
          if (this.destroyRef.destroyed) return;
          this.files.update(current => [...current, attachment]);
        } catch { failed.push(file.name); }
      }
      if (failed.length) this.error.set('Could not open ' + failed.join(', ') + '. Choose a readable image or PDF.');
    } finally { if (!this.destroyRef.destroyed) this.loading.set(false); }
  }
  remove(id: string): void { this.files.update(files => files.filter(file => file.id !== id)); }
  save(): void {
    if (this.loading()) return;
    this.attemptedSave.set(true);
    if (!this.files().length) return;
    const reason = this.verdict() === 'Flagged' && this.saved?.status === 'Flagged' ? this.saved.reason : undefined;
    this.ctx.close({status:this.verdict(), files:this.files(), reason, updated:new Date().toISOString()});
  }
}
