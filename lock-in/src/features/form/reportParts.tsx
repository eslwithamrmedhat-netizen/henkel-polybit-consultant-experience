/**
 * Building blocks shared by the lift report and the sport technique report, so both read the
 * same way: what was filmed, a summary strip, the verdict, a check-by-rep table with a
 * conclusion for each row, what met its target, and how everything was measured.
 */
import type { ReactNode } from 'react';
import { Card, cx, Eyebrow } from '@/components/ui';
import type { CheckResult, CheckStatus } from '@/form/types';

export const STATUS: Record<CheckStatus, { label: string; cls: string; dot: string; cell: string }> = {
  good: { label: 'On target', cls: 'text-go border-go/40', dot: 'bg-go', cell: '' },
  warn: { label: 'Borderline', cls: 'text-caution border-caution/40', dot: 'bg-caution', cell: 'text-caution' },
  fault: { label: 'Fix', cls: 'text-stop border-stop/40', dot: 'bg-stop', cell: 'text-stop' },
  // Hollow, in the text colour: a variant is neither good nor bad, and red is taken by "fix".
  variant: { label: 'Variant', cls: 'text-ink border-ink/40', dot: 'border-[1.5px] border-ink bg-transparent', cell: 'text-ink' },
  note: { label: 'Note', cls: 'text-muted border-line-2', dot: 'bg-line-2', cell: 'text-muted' },
  not_visible: { label: 'Not measured', cls: 'text-dim border-line-2', dot: 'bg-surface-3', cell: 'text-dim' },
};

/** One line under the header: camera, what was found, what it works. */
export function Setup({ children }: { children: ReactNode }) {
  return <p className="text-[13.5px] text-muted leading-relaxed px-0.5">{children}</p>;
}

export interface StripItem {
  label: string;
  value: string;
  sub?: string;
}

/** The numbers that matter, side by side. */
export function Strip({ items }: { items: StripItem[] }) {
  return (
    <Card className="print-avoid">
      <dl className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-5 gap-x-4">
        {items.map((x, i) => (
          <div key={x.label} className={cx('py-3', i >= 2 && 'border-t border-line', i === items.length - 1 && items.length % 2 === 1 && 'col-span-2 sm:col-span-1')}>
            <dt className="eyebrow !text-[12px]">{x.label}</dt>
            <dd className="mono text-[20px] mt-1 leading-tight">{x.value}</dd>
            {x.sub && <dd className="text-[12.5px] text-muted mt-1 leading-snug">{x.sub}</dd>}
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function Verdict({ children }: { children: ReactNode }) {
  return (
    <Card className="p-4 print-avoid">
      <Eyebrow>Verdict</Eyebrow>
      <div className="mt-2">{children}</div>
    </Card>
  );
}

export function Dot({ s, className }: { s: CheckStatus; className?: string }) {
  return <span aria-hidden className={cx('inline-block h-2 w-2 rounded-full shrink-0 box-border', STATUS[s].dot, className)} />;
}

/** The five conclusions, as a key under the table. */
export function Legend({ only }: { only?: CheckStatus[] }) {
  const keys: CheckStatus[] = only ?? ['good', 'warn', 'fault', 'variant', 'note'];
  if (keys.length < 2) return null;
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted mt-3">
      {keys.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <Dot s={k} /> {STATUS[k].label}
        </span>
      ))}
    </p>
  );
}

export interface TableRow {
  key: string;
  title: string;
  cells: { text: string; status: CheckStatus }[];
  conclusion: { status: CheckStatus; text: string };
}

/**
 * Rows are checks, columns are reps (or actions). The conclusion sits under each row's name so
 * three reps fit a phone without scrolling; longer sets scroll sideways with the names fixed.
 */
export function RepTable({ title, rows, columns, footnote, legend }: { title: string; rows: TableRow[]; columns: string[]; footnote?: ReactNode; legend?: CheckStatus[] }) {
  if (!rows.length) return null;
  return (
    <Card className="p-4">
      <Eyebrow>{title}</Eyebrow>
      <div className="mt-3 -mx-4 overflow-x-auto print:overflow-visible print:mx-0">
        <table className="text-[13px] print:text-[11px] border-separate border-spacing-0 min-w-full print:w-full">
          <thead>
            <tr className="text-left">
              <th scope="col" className="sticky left-0 z-[1] bg-bg eyebrow !text-[12px] font-normal pl-4 pr-2 pb-2 w-[148px] min-w-[148px] print:min-w-[110px] print:w-[110px] print:pl-0">
                Check
              </th>
              {columns.map((c) => (
                <th key={c} scope="col" className="eyebrow !text-[12px] font-normal px-2 pb-2 min-w-[64px] print:min-w-0 print:px-1 whitespace-nowrap">
                  {c}
                </th>
              ))}
              <th aria-hidden className="w-4" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="align-top print-avoid">
                <th scope="row" className="sticky left-0 z-[1] bg-bg text-left font-normal pl-4 print:pl-0 pr-2 py-2.5 border-t border-line">
                  <span className="block font-semibold text-[13px] leading-snug">{r.title}</span>
                  <span className={cx('mt-1 flex items-start gap-1.5 text-[12px] leading-snug', STATUS[r.conclusion.status].cell || 'text-go')}>
                    <Dot s={r.conclusion.status} className="mt-[5px]" />
                    {r.conclusion.text}
                  </span>
                </th>
                {r.cells.map((c, i) => (
                  <td key={i} className={cx('mono text-[12.5px] print:text-[10.5px] px-2 print:px-1 py-2.5 border-t border-line leading-snug', STATUS[c.status].cell)}>
                    {c.text}
                  </td>
                ))}
                <td aria-hidden className="border-t border-line" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Legend only={legend} />
      {footnote && <div className="text-[13px] text-dim mt-2 leading-relaxed">{footnote}</div>}
    </Card>
  );
}

/** Element · result · norm, for the checks that met their target. */
export function WhatWorks({ rows }: { rows: { title: string; result: string; norm: string }[] }) {
  if (!rows.length) return null;
  return (
    <Card className="p-4 print-avoid">
      <Eyebrow>What works</Eyebrow>
      <table className="w-full mt-2 text-[13px]">
        <thead>
          <tr className="text-left">
            <th scope="col" className="eyebrow !text-[12px] font-normal py-1.5 pr-2 w-[34%]">
              Element
            </th>
            <th scope="col" className="eyebrow !text-[12px] font-normal py-1.5 pr-2">
              Result
            </th>
            <th scope="col" className="eyebrow !text-[12px] font-normal py-1.5">
              Norm
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.title} className="border-t border-line align-top">
              <th scope="row" className="text-left font-semibold py-2 pr-2 leading-snug">
                {r.title}
              </th>
              <td className="mono text-[12.5px] py-2 pr-2 leading-snug">{r.result}</td>
              <td className="text-[12.5px] text-muted py-2 leading-snug">{r.norm}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** How the numbers were made, and how far to trust them. */
export function HowMeasured({ level, lines, methods }: { level: string; lines: ReactNode[]; methods?: { title: string; method: string; norm?: string }[] }) {
  return (
    <Card className="p-4 print-avoid">
      <Eyebrow>How it was measured · {level.toUpperCase()} confidence</Eyebrow>
      <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted leading-snug">
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {methods && methods.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer list-none text-[13px] font-semibold">
            Every check, and its rule <span className="text-dim group-open:hidden">· show</span>
          </summary>
          <dl className="mt-2 space-y-2.5">
            {methods.map((m) => (
              <div key={m.title}>
                <dt className="text-[13px] font-semibold">{m.title}</dt>
                <dd className="text-[12.5px] text-muted leading-relaxed">{m.method}</dd>
                {m.norm && <dd className="text-[12.5px] leading-relaxed">Target: {m.norm}.</dd>}
              </div>
            ))}
          </dl>
        </details>
      )}
    </Card>
  );
}

const NUM = /-?\d+(?:\.\d+)?/;

/**
 * One result for a row of rep texts: "Knee 128°" … "Knee 131°" becomes "Knee 128–131°". When the
 * reps read differently ("Upright", "2° forward"), the furthest from target is shown.
 */
export function rangeText(c: Pick<CheckResult, 'perRep'>): string {
  const seen = c.perRep.filter((p) => p.status !== 'not_visible');
  if (!seen.length) return '–';
  const texts = seen.map((p) => p.text);
  const shape = (t: string) => t.replace(NUM, '#');
  if (texts.every((t) => shape(t) === shape(texts[0])) && NUM.test(texts[0])) {
    const nums = texts.map((t) => Number(t.match(NUM)![0]));
    const lo = Math.min(...nums);
    const hi = Math.max(...nums);
    const fmt = (v: number) => String(v);
    return lo === hi ? texts[0] : texts[0].replace(NUM, `${fmt(lo)}–${fmt(hi)}`);
  }
  if (new Set(texts).size === 1) return texts[0];
  // mixed wording: show the one with the largest number (furthest from "Upright"/"Straight")
  const withNum = texts.filter((t) => NUM.test(t)).sort((a, b) => Math.abs(Number(b.match(NUM)![0])) - Math.abs(Number(a.match(NUM)![0])));
  return withNum.length ? `Up to ${withNum[0].charAt(0).toLowerCase()}${withNum[0].slice(1)}` : texts[0];
}

/** "rep 2", "reps 1 and 3" */
export const repList = (r: number[]) => (r.length === 1 ? `rep ${r[0]}` : `reps ${r.slice(0, -1).join(', ')} and ${r[r.length - 1]}`);

/** A row's conclusion from its per-rep statuses. */
export function conclusionOf(c: Pick<CheckResult, 'status' | 'perRep'>): TableRow['conclusion'] {
  const reps = (s: CheckStatus) => c.perRep.map((p, i) => (p.status === s ? i + 1 : 0)).filter(Boolean);
  if (c.status === 'fault' || c.status === 'warn') {
    const fix = reps('fault');
    const warn = reps('warn');
    const parts = [fix.length ? `fix on ${repList(fix)}` : '', warn.length ? `borderline on ${repList(warn)}` : ''].filter(Boolean);
    const text = parts.join('; ');
    return { status: c.status, text: text.charAt(0).toUpperCase() + text.slice(1) };
  }
  if (c.status === 'good') {
    const missed = reps('not_visible');
    return { status: 'good', text: missed.length ? `On target (not seen on ${repList(missed)})` : 'On target every rep' };
  }
  if (c.status === 'variant') return { status: 'variant', text: 'Variant: measured, not scored' };
  if (c.status === 'note') return { status: 'note', text: 'Measured, not scored' };
  return { status: 'not_visible', text: 'Not measured' };
}
