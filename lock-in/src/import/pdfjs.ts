import { isArtifact } from '@/native/artifactEnv';

/**
 * pdf.js, ready to open documents. On the web it runs in a worker. Inside a claude.ai page the frame's rules
 * refuse workers and data: fetches, so pdf.js runs in the page itself (its own `globalThis.pdfjsWorker` hook).
 */
export async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  if (isArtifact()) {
    const g = globalThis as { pdfjsWorker?: unknown };
    g.pdfjsWorker ??= await import('pdfjs-dist/build/pdf.worker.min.mjs');
    return pdfjs;
  }
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  let src = worker.default;
  if (src.startsWith('data:')) src = URL.createObjectURL(await (await fetch(src)).blob());
  pdfjs.GlobalWorkerOptions.workerSrc = src;
  return pdfjs;
}
