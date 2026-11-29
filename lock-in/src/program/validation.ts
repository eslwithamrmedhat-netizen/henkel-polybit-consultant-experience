/**
 * Program integrity checks: every structured field must be traceable to the
 * verbatim PDF text it was built from. Used by the unit tests and by the
 * in-app Validation screen.
 */
import { PROGRAM } from './program';
import type { Block, Exercise } from './types';

export function normalize(s: string): string {
  return s
    .replace(/16-Week Build — Block 1\s*·\s*Page \d+/g, ' ')
    .replace(/(\w)-[ \t]*\n\s*(\w)/g, '$1-$2') // re-join words hyphenated across PDF line wraps
    .replace(/★\s*/g, '★ ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Check {
  field: string;
  value: string;
  ok: boolean;
}

/** Field-level checks: each structured value must appear inside the exercise's source line. */
export function checkExercise(e: Exercise): Check[] {
  const src = normalize(e.source);
  const has = (v: string) => src.includes(normalize(v));
  const checks: Check[] = [];
  const push = (field: string, value: string | undefined, test: (v: string) => boolean) => {
    if (value === undefined || value === '') return;
    checks.push({ field, value, ok: test(value) });
  };
  push('name', e.name, has);
  push('tempo', e.tempo, has);
  if (e.repScheme && e.reps) {
    push('wave', e.reps, has);
  } else if (e.sets !== undefined && e.reps !== undefined) {
    const sr = `${e.sets} × ${e.reps}`;
    // "build to 70% × 3" carries a single top set with no "N ×" prefix.
    push('sets × reps', sr, (v) => has(v) || (e.sets === 1 && has(`× ${e.reps}`)));
  }
  push('percentage', e.percentage, has);
  push('RPE', e.rpe, (v) => has(`RPE ${v}`));
  push('rest', e.rest, has);
  push('load', e.load, has);
  if (e.notes) {
    // notes can be stitched from separated fragments with " · "
    push('notes', e.notes, (v) => v.split(' · ').every((part) => has(part)));
  }
  return checks;
}

export interface SourceCheck {
  where: string;
  text: string;
  ok: boolean;
}

/** Every verbatim string carried by the program must exist in the PDF text. */
export function collectSourceStrings(blocks: Block[] = PROGRAM.blocks): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const block of blocks) {
    for (const p of block.principles) out.push({ where: `principle ${p.id}`, text: `${p.title} ${p.body}` });
    for (const t of block.warmupTracks) out.push({ where: `warm-up ${t.id}`, text: t.source });
    for (const r of block.stopRules) out.push({ where: `stop rule ${r.id}`, text: r.source });
    for (const r of block.decisionRules) out.push({ where: `decision ${r.id}`, text: `${r.title} ${r.body}` });
    for (const week of block.weeks) {
      if (week.intro) out.push({ where: `W${week.number} intro`, text: week.intro });
      for (const day of week.days) {
        for (const s of day.sessions) {
          const w = `W${week.number} ${day.code} ${s.slot}`;
          out.push({ where: `${w} header`, text: s.header });
          out.push({ where: `${w} warm-up`, text: s.warmup.source });
          if (s.coachNote) out.push({ where: `${w} note`, text: s.coachNote });
          for (const sec of s.sections) {
            out.push({ where: `${w} ${sec.type} title`, text: sec.title });
            if (sec.text) out.push({ where: `${w} ${sec.type} text`, text: sec.text });
            for (const e of sec.exercises) out.push({ where: `${w} ${e.label ?? ''} ${e.name}`, text: e.source });
          }
          if (s.skill) out.push({ where: `${w} skill`, text: s.skill.source });
          if (s.workout) {
            const wk = s.workout;
            out.push({ where: `${w} workout`, text: wk.source });
            wk.lines.forEach((l, i) => out.push({ where: `${w} workout line ${i + 1}`, text: l }));
            if (wk.note) out.push({ where: `${w} workout note`, text: wk.note });
            if (wk.target) out.push({ where: `${w} workout target`, text: wk.target });
            out.push({ where: `${w} score label`, text: wk.scoreLabel });
            out.push({ where: `${w} format`, text: wk.format });
          }
        }
      }
    }
  }
  return out;
}

export function checkSources(pdfText: string, blocks: Block[] = [PROGRAM.blocks[0]]): SourceCheck[] {
  const pdf = normalize(pdfText);
  return collectSourceStrings(blocks).map((s) => ({ ...s, ok: pdf.includes(normalize(s.text)) }));
}

export function blockExercises(block: Block) {
  return block.weeks.flatMap((w) => w.days.flatMap((d) => d.sessions.flatMap((s) => s.sections.flatMap((x) => x.exercises))));
}
