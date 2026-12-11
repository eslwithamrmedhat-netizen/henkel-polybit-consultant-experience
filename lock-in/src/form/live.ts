/**
 * What the replay's side panel shows at a moment of the clip: which rep it belongs to, the
 * phase of that rep, each check's state (waiting, or its result once it has been read) and
 * the rep's numbers once they are known. Pure, so it can be tested without a video.
 */
import { EXERCISES } from './exercises';
import { anchorOf, repTimes } from './marks';
import type { CheckStatus, ExerciseId, FormAnalysis, RepResult } from './types';

/**
 * The rep a moment belongs to: from the end of the rep before to the end of this one, so a
 * press dip (which comes before its rep's drive) counts with the rep it starts.
 */
export function repOwning(reps: RepResult[], t: number): RepResult | null {
  if (!reps.length) return null;
  return reps.find((r) => t <= r.end) ?? reps[reps.length - 1];
}

/** Phase names per lift, in order through a rep. */
export function phaseNames(ex: ExerciseId, variant?: FormAnalysis['variant']): string[] {
  switch (ex) {
    case 'deadlift':
      return ['Floor', 'Pull', 'Lockout', 'Lower'];
    case 'ohp':
      return [variant ? 'Dip' : 'Rack', variant ? 'Drive' : 'Press', 'Lockout', 'Lower'];
    case 'pullup':
      return ['Hang', 'Pull', 'Top', 'Lower'];
    case 'bench':
      return ['Lower', 'Chest', 'Press', 'Lockout'];
    case 'pushup':
      return ['Lower', 'Bottom', 'Press', 'Top'];
    case 'back_squat':
    case 'front_squat':
      return ['Descent', 'Bottom', 'Drive', 'Stand'];
    case 'rdl':
      return ['Hinge', 'Bottom', 'Drive', 'Stand'];
    default:
      return ['Down', 'Bottom', 'Up', 'Top'];
  }
}

/** Index into phaseNames for clip time t (-1 with no rep). Between squat-type reps the lifter is standing (3). */
export function phaseAt(r: RepResult | null, ex: ExerciseId, t: number): number {
  if (!r) return -1;
  const T = repTimes(r, ex);
  if (EXERCISES[ex]?.startsWith === 'concentric') {
    // setup → up → hold at the top → back down
    const lowerFrom = r.eccentricSec != null ? r.end - r.eccentricSec : T.top + 0.3;
    if (t < T.upStart) return 0;
    if (t < T.top) return 1;
    if (t < lowerFrom) return 2;
    return 3;
  }
  // down → bottom → up → standing (standing between reps, too)
  if (t < r.start) return 3;
  if (t < r.bottom - 0.08) return 0;
  if (t < T.upStart + 0.05) return 1;
  if (t < T.top) return 2;
  return 3;
}

export type RowState = { kind: 'waiting' } | { kind: 'done'; status: CheckStatus; text: string } | { kind: 'unmeasured' };

/** When a check's result for a rep is known: the moment it was read (lowering: when the lowering ends). */
function resolvesAt(id: string, a: Pick<FormAnalysis, 'exercise'>, r: RepResult, rc: FormAnalysis['checks'][number]['perRep'][number]): number {
  if (id === 'lowering') {
    const T = repTimes(r, a.exercise);
    return EXERCISES[a.exercise]?.startsWith === 'concentric' ? r.end : T.upStart;
  }
  return anchorOf(id, rc, r, a.exercise) ?? r.end;
}

/** Every check's state for one rep at time t, in the report's order. */
export function checkStates(a: Pick<FormAnalysis, 'checks' | 'exercise'>, r: RepResult, t: number): { id: string; title: string; state: RowState }[] {
  return a.checks.map((c) => {
    const rc = c.perRep[r.index - 1];
    if (!rc || rc.status === 'not_visible') return { id: c.id, title: c.title, state: { kind: 'unmeasured' } as RowState };
    const known = t >= resolvesAt(c.id, a, r, rc) - 1e-3;
    return { id: c.id, title: c.title, state: known ? { kind: 'done', status: rc.status, text: rc.text } : { kind: 'waiting' } };
  });
}

/** A rep's numbers, each shown once that part of the rep has happened (null until then). */
export function repNumbers(r: RepResult, ex: ExerciseId, t: number): { label: string; value: string | null }[] {
  const T = repTimes(r, ex);
  const up = t >= T.top - 1e-3;
  const concentricFirst = EXERCISES[ex]?.startsWith === 'concentric';
  const down = t >= (concentricFirst ? r.end : T.upStart) - 1e-3;
  return [
    { label: 'Time up', value: up ? `${r.concentricSec.toFixed(1)} s` : null },
    { label: 'Time down', value: down ? (r.eccentricSec != null ? `${r.eccentricSec.toFixed(1)} s` : '–') : null },
    { label: 'Average speed up', value: up ? `${r.mcv.toFixed(2)} m/s` : null },
    { label: 'Peak speed up', value: up ? `${r.pcv.toFixed(2)} m/s` : null },
  ];
}

/** Bar speed in words, for the big number. */
export function speedState(v: number): string {
  if (!Number.isFinite(v)) return 'Bar not seen';
  if (Math.abs(v) < 0.05) return 'Bar still';
  return v > 0 ? 'Moving up' : 'Moving down';
}
