export type ReadinessState = 'GREEN' | 'YELLOW' | 'RED';

export interface ReadinessInput {
  sleep: number;
  energy: number;
  stress: number;
  soreness: number;
  motivation: number;
  concern?: boolean;
}

/**
 * Simple, explainable readiness state. Not a medical assessment.
 * Higher is better for sleep / energy / motivation; stress and soreness are inverted.
 */
export function readinessScore(r: ReadinessInput): number {
  const vals = [r.sleep, r.energy, 6 - r.stress, 6 - r.soreness, r.motivation];
  return vals.reduce((a, b) => a + b, 0) / vals.length; // 1–5
}

export function readinessState(r: ReadinessInput): ReadinessState {
  if (r.concern) return 'RED';
  const score = readinessScore(r);
  const worst = Math.min(r.sleep, r.energy, 6 - r.stress, 6 - r.soreness);
  if (score < 2.6) return 'RED';
  if (score < 3.6 || worst <= 1) return 'YELLOW';
  return 'GREEN';
}

export const READINESS_COPY: Record<ReadinessState, { title: string; line: string }> = {
  GREEN: { title: 'TRAIN AS PLANNED', line: 'Everything is lined up. Execute the plan.' },
  YELLOW: { title: "EXECUTE, DON'T CHASE NUMBERS", line: 'Run the session as written. Hold loads, keep quality — no hero sets.' },
  RED: { title: 'RECOVERY PRIORITY', line: 'Choosing recovery today keeps you on plan. Your streak is protected.' },
};

export const CONCERN_DISCLAIMER =
  'Training recommendations are secondary to recovery. Use your program’s stop rules and seek professional assessment when appropriate.';
