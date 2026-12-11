/**
 * Where each check result belongs on the clip: the time it was read, so the replay and the
 * stills can show the reading on the body at that moment. Pure, so the report, the replay and
 * the tests agree on what shows when.
 */
import { EXERCISES } from './exercises';
import type { CheckResult, CheckStatus, ExerciseId, FormAnalysis, RepCheck, RepResult } from './types';

/** When in a rep a check is read: the fallback for checks saved before the time was recorded. */
export type Moment = 'bottom' | 'drive' | 'rise' | 'top';

/** Every check id, with its moment; null = shown in the lists only (no single place on the body). */
export const MOMENT: Record<string, Moment | null> = {
  depth: 'bottom',
  hips_shoot: 'drive',
  knee_valgus: 'drive',
  hip_shift: 'rise',
  heel_lift: 'rise',
  bar_path: 'rise',
  lockout: 'top',
  lean_back: 'top',
  soft_knees: 'bottom',
  uneven: 'rise',
  dip_depth: 'bottom',
  dip_torso: 'bottom',
  leg_drive: 'bottom',
  bar_forward: 'top',
  chin_over: 'top',
  full_hang: 'bottom',
  kipping: 'rise',
  body_line: 'rise',
  lowering: null,
};

/** Start of the drive up and the top of it, seconds. */
export function repTimes(r: RepResult, ex: ExerciseId) {
  const concentricFirst = EXERCISES[ex]?.startsWith === 'concentric';
  const upStart = concentricFirst ? r.start : r.end - r.concentricSec;
  return { bottom: r.bottom, upStart, top: upStart + r.concentricSec };
}

/** Where a reading sits in the clip: its recorded time, else the moment it's normally read at. */
export function anchorOf(id: string, rc: RepCheck, r: RepResult, ex: ExerciseId): number | null {
  if (rc.at != null && Number.isFinite(rc.at)) return rc.at;
  const m = MOMENT[id];
  if (!m) return null;
  const t = repTimes(r, ex);
  if (m === 'bottom') return t.bottom;
  if (m === 'top') return t.top;
  return t.upStart + (m === 'drive' ? 0.25 : 0.5) * r.concentricSec;
}

export interface Mark {
  id: string;
  title: string;
  rep: number;
  status: CheckStatus;
  text: string;
  /** Seconds: when the value was read. */
  at: number;
  /** Seconds: the earlier position a change is measured from, when there is one. */
  ref?: number;
  /** True when `at` is the recorded frame, false when it's the usual moment (older checks). */
  exact: boolean;
}

/** Shown on the body: everything graded or recognised; plain notes and unmeasured reps stay in the table. */
const ON_BODY: CheckStatus[] = ['good', 'warn', 'fault', 'variant'];

/** Every reading that has a place in the clip, in time order. */
export function marksOf(a: Pick<FormAnalysis, 'checks' | 'reps' | 'exercise'>): Mark[] {
  const out: Mark[] = [];
  for (const c of a.checks) {
    if (c.perRep.length !== a.reps.length) continue;
    c.perRep.forEach((rc, k) => {
      if (!ON_BODY.includes(rc.status)) return;
      const r = a.reps[k];
      const at = anchorOf(c.id, rc, r, a.exercise);
      if (at == null) return;
      out.push({ id: c.id, title: c.title, rep: r.index, status: rc.status, text: rc.text, at, ref: rc.ref, exact: rc.at != null });
    });
  }
  return out.sort((x, y) => x.at - y.at);
}

/** Flagged or recognised: what the replay puts on the body as it plays. */
export const flagged = (m: Mark) => m.status === 'warn' || m.status === 'fault' || m.status === 'variant';

/**
 * Readings to show at clip time t during the replay: from just before the frame they were read
 * on to a second after, so each one stays up long enough to read at full speed.
 */
export function marksAt(marks: Mark[], t: number, only: (m: Mark) => boolean = flagged, before = 0.3, after = 1): Mark[] {
  const live = marks.filter((m) => only(m) && t >= m.at - before && t <= m.at + after);
  // One reading per check: the one nearest to now.
  const byId = new Map<string, Mark>();
  for (const m of live) if (!byId.has(m.id) || Math.abs(m.at - t) < Math.abs(byId.get(m.id)!.at - t)) byId.set(m.id, m);
  return [...byId.values()];
}

/** Readings that belong on a still taken at t. */
export function marksForStill(marks: Mark[], t: number, within = 0.35): Mark[] {
  return marksAt(marks, t, () => true, within, within);
}

/** The rep a moment falls in, or the nearest one. */
export function repAt(reps: RepResult[], t: number): RepResult | null {
  if (!reps.length) return null;
  const inside = reps.find((r) => t >= r.start - 0.3 && t <= r.end + 0.3);
  if (inside) return inside;
  return reps.reduce((b, r) => (Math.abs(r.bottom - t) < Math.abs(b.bottom - t) ? r : b), reps[0]);
}

/** One rep's results as status dots for the replay card: graded checks and variants, worst first. */
export function repDots(checks: CheckResult[], rep: number): CheckStatus[] {
  const RANK: Record<CheckStatus, number> = { not_visible: 0, note: 1, variant: 2, good: 3, warn: 4, fault: 5 };
  return checks
    .filter((c) => c.id !== 'lowering') // shown, not scored: a dot would sit oddly beside the score
    .map((c) => c.perRep[rep - 1]?.status)
    .filter((s): s is CheckStatus => !!s && s !== 'not_visible' && s !== 'note')
    .sort((x, y) => RANK[y] - RANK[x]);
}

/** Word in front of a reading on the picture. Colour alone isn't enough: the bar trail is red too. */
export const STATUS_WORD: Record<CheckStatus, string> = {
  good: 'On target',
  warn: 'Borderline',
  fault: 'Fix',
  variant: 'Variant',
  note: '',
  not_visible: '',
};

/**
 * Stills worth keeping for a set: where the flagged readings were taken (fixes first, then the
 * worst reps' borderline ones), so a fault at the top is seen at the top; then the best rep at
 * the bottom for comparison. At most four, never two within 0.35 s.
 */
export function keyMomentsOf(a: Pick<FormAnalysis, 'checks' | 'reps' | 'exercise'>): { t: number; label: string }[] {
  const reps = a.reps;
  if (!reps.length) return [];
  const byScore = [...reps].sort((x, y) => x.score - y.score);
  const worst = byScore[0];
  const best = byScore[byScore.length - 1];
  const last = reps[reps.length - 1];
  const out: { t: number; label: string }[] = [];
  const add = (t: number, label: string, cap = 4) => {
    if (out.length < cap && out.every((o) => Math.abs(o.t - t) > 0.35)) out.push({ t, label });
  };
  const score = new Map(reps.map((r) => [r.index, r.score]));
  const all = marksOf(a);
  const bad = all
    .filter((m) => m.status === 'fault' || m.status === 'warn')
    .sort((x, y) => (x.status !== y.status ? (x.status === 'fault' ? -1 : 1) : score.get(x.rep)! - score.get(y.rep)! || x.at - y.at));
  const phase = (m: Mark) => {
    const r = reps[m.rep - 1];
    const T = repTimes(r, a.exercise);
    const d = [
      ['bottom', Math.abs(m.at - T.bottom)],
      ['top', Math.abs(m.at - T.top)],
      ['drive', Math.abs(m.at - (T.upStart + 0.3 * r.concentricSec))],
    ] as const;
    return [...d].sort((x, y) => x[1] - y[1])[0][0];
  };
  for (const m of bad) add(m.at, `Rep ${m.rep} · ${phase(m)}`, 3);
  if (!bad.length) add(worst.bottom, `Rep ${worst.index} · bottom`);
  // The best rep at the same point of its rep as the main fault (same time after its drive
  // starts), for a like-for-like comparison. Its own reading may sit elsewhere in the rep: a clean
  // rep's worst frame is arbitrary, so the photo can come out without a mark.
  const lead = bad[0];
  if (lead && best.index !== lead.rep) {
    const from = repTimes(reps[lead.rep - 1], a.exercise);
    const to = repTimes(best, a.exercise);
    const t = Math.max(best.start - 1, Math.min(best.end + 0.5, to.upStart + (lead.at - from.upStart)));
    add(t, `Rep ${best.index} · ${phase({ ...lead, rep: best.index, at: t })}`);
  } else if (best !== worst || !bad.length) add(best.bottom, `Rep ${best.index} · bottom`);
  if (last !== best) add(last.bottom, `Rep ${last.index} · bottom`);
  return out;
}
