/**
 * Affirmations in the LOCK IN voice: short, grounded, about the work.
 * No hype, no quotes from famous people. Several lines lift the program PDF's own words.
 */
export type AffirmationContext = 'train' | 'heavy' | 'deload' | 'rest' | 'saturday' | 'missed' | 'streak' | 'prestart' | 'retest' | 'night';

const LINES: Record<AffirmationContext, string[]> = {
  train: [
    'You don’t need motivation. You need today’s mission.',
    'Quality over ego. Execute the plan.',
    'Discipline is the plan, repeated.',
    'Show up. Warm up. Do the work as written.',
    'Every rep the way it’s written. That’s the whole job.',
    'Tempo is the work. Own every second of it.',
    'The base gets built on ordinary days.',
    'Calm, controlled, consistent.',
  ],
  heavy: [
    'Heaviest week. Every rep crisp.',
    'Heavy is earned by the weeks before it. Trust them.',
    'Load goes up. Standards don’t come down.',
  ],
  deload: [
    'Absorb the work.',
    'Sleep is the training this week.',
    'Move well, leave fresh.',
    'Lighter by design. That’s the plan, not a step back.',
  ],
  rest: [
    'Recovery is part of the program.',
    'Rest days are on plan. The streak holds.',
    'Today the work gets absorbed.',
  ],
  saturday: [
    'Event day. Pace it, then hold it.',
    'Long day. Even splits, no hero round one.',
    'Breathe, settle, grind the back half.',
  ],
  missed: [
    'A missed session is information, not identity. Reschedule and move.',
    'Back on plan today. That’s all that matters.',
  ],
  streak: ['Keep the chain honest.', 'On plan, again.', 'Consistency is the edge.'],
  prestart: ['Enjoy the break. The build starts on time.', 'Rest now. Lock in on day one.'],
  retest: ['Re-test day. Honest numbers decide Block 2.', 'Test, don’t chase. Report what’s true.'],
  night: ['Skill first, then the piece.', 'Legs light, engine on.', 'Pace for even. Worst round is the score.'],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
}

/** Deterministic per day + context, so the line doesn't flicker between renders. */
export function affirmation(ctx: AffirmationContext, seed: string): string {
  const pool = LINES[ctx];
  return pool[hash(`${ctx}:${seed}`) % pool.length];
}
