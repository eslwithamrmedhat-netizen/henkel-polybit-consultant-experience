import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { BLOCK1 } from '@/program/block1';
import { checkExercise, normalize } from '@/program/validation';
import { extractLines } from './pdfText';
import { parseBlockLines, type ParseResult } from './parseBlock';
import { knownFrom } from './known';

let parsed: ParseResult;
let rawText = '';

async function load() {
  if (parsed) return;
  const data = new Uint8Array(readFileSync(path.resolve(__dirname, '../../source/16-Week-Build-Block-1.pdf')));
  const doc = await getDocument({ data, verbosity: 0 }).promise;
  const res = await extractLines(doc as never);
  rawText = res.rawText;
  parsed = parseBlockLines(res.lines, knownFrom());
}

/** Field-by-field comparison: PDF import vs the hand-verified Block 1. */
function diff(): string[] {
  const out: string[] = [];
  const a = parsed.block;
  const b = BLOCK1;
  const eq = (where: string, field: string, x: unknown, y: unknown) => {
    if (JSON.stringify(x) !== JSON.stringify(y)) out.push(`${where} ${field}: import=${JSON.stringify(x)} manual=${JSON.stringify(y)}`);
  };
  eq('block', 'number', a.number, b.number);
  eq('block', 'weeks', a.weeks.length, b.weeks.length);
  eq('block', 'principles', a.principles.map((p) => p.title), b.principles.map((p) => p.title));
  eq('block', 'decisions', a.decisionRules.map((d) => `${d.id}:${d.body}`), b.decisionRules.map((d) => `${d.id}:${d.body}`));
  eq('block', 'tracks', a.warmupTracks.map((t) => `${t.id}:${t.items.map((i) => i.name + '|' + i.dose).join(',')}`), b.warmupTracks.map((t) => `${t.id}:${t.items.map((i) => i.name + '|' + i.dose).join(',')}`));
  eq('block', 'stopRules', a.stopRules.map((r) => `${r.id}>${r.threshold}`).sort(), b.stopRules.map((r) => `${r.id}>${r.threshold}`).sort());
  eq('block', 'atAGlance', a.atAGlance, b.atAGlance);
  for (const wb of b.weeks) {
    const wa = a.weeks.find((w) => w.number === wb.number)!;
    eq(`W${wb.number}`, 'deload', !!wa.deload, !!wb.deload);
    eq(`W${wb.number}`, 'intro', wa.intro, wb.intro);
    for (const db of wb.days) {
      const da = wa.days.find((d) => d.code === db.code)!;
      eq(`W${wb.number} ${db.code}`, 'sessions', da.sessions.map((s) => s.id), db.sessions.map((s) => s.id));
      for (const sb of db.sessions) {
        const sa = da.sessions.find((s) => s.id === sb.id);
        if (!sa) continue;
        const w = sb.id;
        for (const f of ['kind', 'slot', 'header', 'durationMin', 'flavor', 'retest', 'coachNote'] as const) eq(w, f, sa[f], sb[f]);
        eq(w, 'deload', !!sa.deload, !!sb.deload);
        eq(w, 'stopRules', [...sa.stopRules].sort(), [...sb.stopRules].sort());
        eq(w, 'warmup', [sa.warmup.source, sa.warmup.tracks], [sb.warmup.source, sb.warmup.tracks]);
        eq(w, 'warmup extras', sa.warmup.extras.map((x) => x.dose), sb.warmup.extras.map((x) => x.dose));
        eq(w, 'sections', sa.sections.map((x) => `${x.id}|${x.title}|${x.restSec}`), sb.sections.map((x) => `${x.id}|${x.title}|${x.restSec}`));
        for (const secb of sb.sections) {
          const seca = sa.sections.find((x) => x.id === secb.id);
          if (!seca) continue;
          eq(secb.id, 'text', seca.text, secb.text);
          eq(secb.id, 'count', seca.exercises.length, secb.exercises.length);
          secb.exercises.forEach((eb, i) => {
            const ea = seca.exercises[i];
            if (!ea) return;
            const where = `${eb.id} (${eb.name})`;
            if (!ea.name.startsWith(eb.name)) eq(where, 'name', ea.name, eb.name);
            for (const f of ['label', 'sets', 'reps', 'tempo', 'percentage', 'rpe', 'rest', 'load', 'log', 'kpi', 'retest', 'power', 'stopRule', 'key'] as const) eq(where, f, ea[f], eb[f]);
          });
        }
        if (sb.skill) {
          eq(w, 'skill', [sa.skill?.minutes, sa.skill?.logFields?.map((f) => f.kind), sa.skill?.kpi, !!sa.skill?.hsw, sa.skill?.source], [sb.skill.minutes, sb.skill.logFields?.map((f) => f.kind), sb.skill.kpi, !!sb.skill.hsw, sb.skill.source]);
        }
        if (sb.workout) {
          const x = sa.workout!;
          const y = sb.workout;
          for (const f of ['name', 'format', 'scoreType', 'scoreLabel', 'capMin', 'lines', 'note', 'target', 'substitution', 'scoreParts', 'secondaryScore', 'clock', 'benchmark', 'source'] as const)
            eq(`${w} workout`, f, x?.[f], y[f]);
        }
      }
    }
  }
  return out;
}

describe('PDF import reproduces the hand-verified Block 1', () => {
  it('places every line of the PDF', async () => {
    await load();
    expect(parsed.unplaced).toEqual([]);
    expect(parsed.warnings).toEqual([]);
  });

  it('matches the manual program field by field', async () => {
    await load();
    const d = diff();
    if (d.length) console.log(d.join('\n'));
    expect(d).toEqual([]);
  });

  it('every imported field is traceable to its source line, and every source line exists in the PDF', async () => {
    await load();
    const ex = parsed.block.weeks.flatMap((w) => w.days.flatMap((d) => d.sessions.flatMap((s) => s.sections.flatMap((x) => x.exercises))));
    expect(ex.flatMap((e) => checkExercise(e).filter((c) => !c.ok).map((c) => `${e.id} ${c.field}=${c.value}`))).toEqual([]);
    const pdf = normalize(rawText);
    expect(ex.filter((e) => !pdf.includes(normalize(e.source))).map((e) => e.id)).toEqual([]);
  });
});

describe('wave prescriptions', () => {
  it('reads 6/4/2 × 2 as six sets with a rep scheme, not "2 × 2"', async () => {
    const { parseMovement } = await import('./parseBlock');
    const e = parseMovement('Deadlift · 6/4/2 × 2 @ 70–80% · rest 2:30', 'A1 Deadlift · 6/4/2 × 2 @ 70–80% · rest 2:30', knownFrom(), 'A1');
    expect(e.sets).toBe(6);
    expect(e.repScheme).toEqual(['6', '4', '2', '6', '4', '2']);
    expect(e.reps).toBe('6/4/2 × 2');
    expect(e.percentage).toBe('70–80%');
    expect(e.rest).toBe('2:30');
    expect(e.kpi).toBe('deadlift');
    expect(e.key).toBe('deadlift');
    expect(checkExercise({ ...e, id: 'x' }).every((c) => c.ok)).toBe(true);
  });
});
