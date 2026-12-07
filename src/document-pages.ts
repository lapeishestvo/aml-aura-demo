import type { DocumentPage } from './document-review';

export async function readPages(file: File, cancelled: () => boolean): Promise<DocumentPage[]> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [{id:crypto.randomUUID(), name:file.name, image:file}];
    } finally { URL.revokeObjectURL(url); }
  }

  const pdfjs = await import('pdfjs-dist');
  const assets = new URL('assets/pdf/', document.baseURI);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', assets).href;
  const task = pdfjs.getDocument({data:await file.arrayBuffer(), wasmUrl:new URL('wasm/', assets).href, isEvalSupported:false});
  const pages: DocumentPage[] = [];
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= pdf.numPages && !cancelled(); n++) {
      const page = await pdf.getPage(n);
      const size = page.getViewport({scale:1});
      const viewport = page.getViewport({scale:1800 / Math.max(size.width, size.height)});
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({canvas, viewport}).promise;
      const image = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Page could not be rendered')), 'image/png'));
      pages.push({id:crypto.randomUUID(), name:file.name + ' · ' + n, image});
      page.cleanup();
    }
    return pages;
  } finally { await task.destroy(); }
}
