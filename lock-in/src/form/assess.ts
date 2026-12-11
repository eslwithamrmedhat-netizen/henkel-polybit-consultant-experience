/**
 * A plain-language assessment of a measured set, written on the phone from the numbers alone.
 * The AI coach's notes (when available) go further; this always works, offline too.
 */
import type { FormAnalysis } from './types';

export interface Assessment {
  summary: string;
  effort: string | null;
  strengths: string[];
  fixes: { title: string; reps: number[]; cue: string | null; severity: 'warn' | 'fault' }[];
}

const listReps = (r: number[]) => (r.length === 1 ? `rep ${r[0]}` : `reps ${r.slice(0, -1).join(', ')} and ${r[r.length - 1]}`);

export function effortFromVelocity(a: FormAnalysis): string | null {
  const loss = a.velocity.lossPct;
  if (loss == null || a.reps.length < 3) return null;
  const pct = Math.round(loss);
  const left = a.velocity.rirEstimate;
  const leftText = left != null ? ` The speed trend suggests about ${Math.max(0, Math.round(left))} more rep${Math.round(left) === 1 ? '' : 's'} in the tank.` : '';
  if (loss < 10) return `Bar speed held within ${Math.max(0, pct)}% of your best rep: plenty left in the tank. Fine for practice or speed work; add weight or reps if strength is the goal.${leftText}`;
  if (loss < 20) return `Bar speed dropped ${pct}% by the last rep: a solid working set with reps to spare.${leftText}`;
  if (loss < 30) return `Bar speed dropped ${pct}% by the last rep: a hard set, about where strength sets should end.${leftText}`;
  return `Bar speed dropped ${pct}% by the last rep: close to failure. Fine for a top set now and then; stop a rep or two earlier on most sets.${leftText}`;
}

export function assessSet(a: FormAnalysis): Assessment {
  const n = a.reps.length;
  if (!n) {
    return {
      summary: 'No full reps were found in this clip. Check that your whole body is in frame, the clip is at normal speed, and it covers the whole set.',
      effort: null,
      strengths: [],
      fixes: [],
    };
  }
  const fixes: Assessment['fixes'] = [];
  const strengths: string[] = [];
  for (const c of a.checks) {
    // Variants and plain measurements aren't graded, so they are neither strengths nor fixes.
    if (c.status === 'not_visible' || c.status === 'variant' || c.status === 'note') continue;
    const flagged = c.perRep.map((p, i) => (p.status === 'warn' || p.status === 'fault' ? i + 1 : 0)).filter(Boolean);
    if (!flagged.length) strengths.push(`${c.title}: good on every rep.`);
    else fixes.push({ title: `${c.title} (${listReps(flagged)})`, reps: flagged, cue: c.cue, severity: c.perRep.some((p) => p.status === 'fault') ? 'fault' : 'warn' });
  }
  const partial = a.reps.filter((r) => r.partial).map((r) => r.index);
  if (partial.length) fixes.push({ title: `Short range (${listReps(partial)})`, reps: partial, cue: 'Hit the same depth on every rep, including the last.', severity: 'fault' });
  const full = a.reps.filter((r) => !r.partial);
  if (full.length >= 3) {
    const roms = full.map((r) => r.romM);
    const m = roms.reduce((s, v) => s + v, 0) / roms.length;
    const sd = Math.sqrt(roms.reduce((s, v) => s + (v - m) ** 2, 0) / roms.length);
    if (m > 0 && sd / m < 0.05) strengths.push('Range of motion stayed the same from the first rep to the last.');
  }
  const ecc = a.reps.map((r) => r.eccentricSec).filter((v): v is number => v != null);
  // Older checks have no lowering check; newer ones report it like any other check.
  if (!a.checks.some((c) => c.id === 'lowering') && ecc.length >= 2 && Math.min(...ecc) >= 0.8) strengths.push('Controlled lowering on every rep.');
  fixes.sort((x, y) => (x.severity === y.severity ? 0 : x.severity === 'fault' ? -1 : 1));
  const variant = a.variant ? ` Recognised as a ${a.variant.name.toLowerCase()}: the leg drive is allowed and not scored.` : '';
  const word = a.grade === 'A' ? 'Clean set' : a.grade === 'B' ? 'Good set' : a.grade === 'C' ? 'Decent set with things to fix' : 'This set needs work';
  const lead = fixes[0]?.severity === 'fault' ? 'Biggest thing to fix' : 'Closest to its limit';
  const top = fixes[0] ? ` ${lead}: ${fixes[0].title.replace(/ \([^()]*\)$/, '').toLowerCase()}.` : '';
  return {
    summary: `${word}: ${n} rep${n === 1 ? '' : 's'}, grade ${a.grade} (${a.score}/100).${variant}${top}`,
    effort: effortFromVelocity(a),
    strengths,
    fixes,
  };
}
