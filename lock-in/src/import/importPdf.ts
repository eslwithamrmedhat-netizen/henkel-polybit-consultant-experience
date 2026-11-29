import { knownFrom } from './known';
import { parseBlockLines, type ParseResult } from './parseBlock';
import { extractLines } from './pdfText';

export interface ImportResult extends ParseResult {
  rawText: string;
  fileName: string;
}

/** Browser entry: File → parsed block. pdf.js is loaded on demand. */
export async function importProgramPdf(file: File): Promise<ImportResult> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  let src = worker.default;
  if (src.startsWith('data:')) src = URL.createObjectURL(await (await fetch(src)).blob());
  pdfjs.GlobalWorkerOptions.workerSrc = src;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const { lines, rawText } = await extractLines(doc as never);
  return { ...parseBlockLines(lines, knownFrom()), rawText, fileName: file.name };
}
