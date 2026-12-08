import type { DocumentFile } from './document-review';

export async function readDocumentFile(file: File): Promise<DocumentFile> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return {id:crypto.randomUUID(), name:file.name, blob:file};
    } finally { URL.revokeObjectURL(url); }
  }

  const pdfjs = await import('pdfjs-dist');
  const assets = new URL('assets/pdf/', document.baseURI);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', assets).href;
  const task = pdfjs.getDocument({data:await file.arrayBuffer(), wasmUrl:new URL('wasm/', assets).href, isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if (!pdf.numPages) throw new Error('Empty PDF');
    return {id:crypto.randomUUID(), name:file.name, blob:file};
  } finally { await task.destroy(); }
}
