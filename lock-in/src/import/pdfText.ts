/**
 * PDF → styled text lines (pdf.js). Works with any PDFDocumentProxy (browser or Node).
 * Keeps font style (bold / italic) because the program PDFs encode structure in it:
 * bold = headings, regular = prescriptions, italic = coach notes.
 */

export interface Run {
  text: string;
  x: number;
  right: number;
  bold: boolean;
  italic: boolean;
}

export interface PdfLine {
  text: string;
  page: number;
  x: number;
  right: number;
  bold: boolean; // every run bold
  italic: boolean; // every run italic
  boldPrefix?: string; // leading bold run(s) when the rest is regular ("The week." …)
  firstItalic: boolean;
  lastItalic: boolean;
  cells: { x: number; text: string }[];
  runs: { x: number; text: string }[];
}

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  fontName: string;
}

interface DocLike {
  numPages: number;
  getPage(n: number): Promise<{
    getTextContent(): Promise<{ items: unknown[] }>;
    getOperatorList(): Promise<unknown>;
    commonObjs: { get(id: string): { name?: string } | undefined };
  }>;
}

const FOOTER = /^\d+-Week Build — Block \d+\s*·\s*Page \d+$/;

export async function extractLines(doc: DocLike): Promise<{ lines: PdfLine[]; rawText: string }> {
  const raw: PdfLine[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    await page.getOperatorList(); // resolves fonts into commonObjs
    const fontStyle = new Map<string, { bold: boolean; italic: boolean }>();
    const styleOf = (id: string) => {
      if (!fontStyle.has(id)) {
        let name = '';
        try {
          name = page.commonObjs.get(id)?.name ?? '';
        } catch {
          name = '';
        }
        fontStyle.set(id, { bold: /bold|black|heavy/i.test(name), italic: /italic|oblique/i.test(name) });
      }
      return fontStyle.get(id)!;
    };
    const items = (tc.items as TextItemLike[]).filter((i) => typeof i.str === 'string' && i.str.length > 0);
    // group by baseline
    const rows: { y: number; runs: Run[] }[] = [];
    for (const it of items) {
      const y = it.transform[5];
      const x = it.transform[4];
      const st = styleOf(it.fontName);
      let row = rows.find((r) => Math.abs(r.y - y) < 2);
      if (!row) rows.push((row = { y, runs: [] }));
      row.runs.push({ text: it.str, x, right: x + it.width, ...st });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.runs.sort((a, b) => a.x - b.x);
      const text = row.runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
      if (!text || FOOTER.test(text)) continue;
      const visible = row.runs.filter((r) => r.text.trim());
      const cells: { x: number; text: string }[] = [];
      let prevRight = -Infinity;
      for (const r of row.runs) {
        if (!r.text.trim()) {
          prevRight = Math.max(prevRight, r.right);
          if (cells.length) cells[cells.length - 1].text += r.text;
          continue;
        }
        if (r.x - prevRight > 12 || !cells.length) cells.push({ x: r.x, text: r.text });
        else cells[cells.length - 1].text += r.text;
        prevRight = r.right;
      }
      let boldPrefix: string | undefined;
      if (visible[0]?.bold && !visible.every((r) => r.bold)) {
        const pre: string[] = [];
        for (const r of row.runs) {
          if (r.text.trim() && !r.bold) break;
          pre.push(r.text);
        }
        boldPrefix = pre.join('').trim();
      }
      raw.push({
        text,
        page: p,
        x: visible[0]?.x ?? 0,
        right: Math.max(...visible.map((r) => r.right)),
        bold: visible.every((r) => r.bold),
        italic: visible.every((r) => r.italic),
        boldPrefix,
        firstItalic: !!visible[0]?.italic,
        lastItalic: !!visible[visible.length - 1]?.italic,
        cells: cells.map((c) => ({ x: c.x, text: c.text.replace(/\s+/g, ' ').trim() })),
        runs: visible.map((r) => ({ x: r.x, text: r.text })),
      });
    }
  }
  const rawText = raw.map((l) => l.text).join('\n');
  return { lines: joinWraps(raw), rawText };
}

/** Lines that always start a new item (never a wrapped continuation). */
const ITEM_START =
  /^([ABC]\d?\s|★|Warm-up:|SKILL\s|Buy-in:|Cash-out:|JERRY:|Then:|Alternate:|STOP RULE|[A-Z]{3,}DAY\s—|WEEK \d|LIFT ·|NIGHT SESSION|LONG SESSION|DELOAD —|"[^"]+")/;

/** Re-join paragraphs the PDF wrapped across lines. */
export function joinWraps(lines: PdfLine[]): PdfLine[] {
  const out: PdfLine[] = [];
  const pageRight = new Map<number, number>();
  for (const l of lines) pageRight.set(l.page, Math.max(pageRight.get(l.page) ?? 0, l.right));
  for (const l of lines) {
    const prev = out[out.length - 1];
    const full = prev && prev.page === l.page && prev.right >= (pageRight.get(prev.page) ?? 0) - 40;
    const sameStyle = prev && prev.lastItalic === l.firstItalic && !(l.bold && !prev.bold);
    const aligned = prev && l.x <= prev.x + 20 && l.x >= prev.x - 20;
    // a line starting lowercase after an unfinished sentence is a wrap even if the previous line wasn't full
    const midSentence = prev && /^[a-z(]/.test(l.text) && !/[.:!?]$/.test(prev.text);
    if (prev && (full || midSentence) && sameStyle && aligned && !ITEM_START.test(l.text) && !l.boldPrefix) {
      const glue = /[A-Za-z]-$/.test(prev.text) && /^[a-z]/.test(l.text) ? '' : ' ';
      prev.text = `${prev.text}${glue}${l.text}`;
      prev.right = l.right;
      prev.lastItalic = l.lastItalic;
      prev.italic = prev.italic && l.italic;
      prev.bold = prev.bold && l.bold;
      continue;
    }
    out.push({ ...l, cells: [...l.cells], runs: [...l.runs] });
  }
  return out;
}
