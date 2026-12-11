/**
 * Words for the journal: moods, feelings, writing prompts and the two-week screen.
 * Plain wording, no diagnosis. Not clinically reviewed.
 */
import type { ISODate } from '@/domain/dates';

export const MOODS: { value: number; label: string }[] = [
  { value: 1, label: 'Low' },
  { value: 2, label: 'Down' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];
export const moodLabel = (m: number) => MOODS.find((x) => x.value === Math.round(m))?.label ?? '–';

export const FEELINGS = ['Calm', 'Grateful', 'Proud', 'Motivated', 'Connected', 'Tired', 'Stressed', 'Anxious', 'Lonely', 'Frustrated', 'Sad', 'Restless'];

/** One prompt per day, the same all day. Training, people and the day itself. */
export const PROMPTS = [
  'What went well today, even something small?',
  'What is taking up most of your head right now?',
  'Who did you talk to today, and how did it feel?',
  'How did your body feel in training, and how did your mood follow?',
  'What drained your energy today? What gave some back?',
  'Name three things you are grateful for.',
  'What would make tomorrow a good day?',
  'What are you avoiding, and what is one small step towards it?',
  'When did you feel most like yourself today?',
  'What did you do today that future you will thank you for?',
  'Is there someone you have been meaning to reach out to?',
  'What is one thing you can let go of tonight?',
  'How did you sleep, and what might help tonight?',
  'What are you proud of this week?',
];

export function promptFor(date: ISODate): string {
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PROMPTS[h % PROMPTS.length];
}

/**
 * The two-week screen: PHQ-2 (Kroenke, Spitzer & Williams, 2003) and GAD-2 (Kroenke et al., 2007).
 * Each item 0–3; a total of 3 or more on either pair is the usual cut-off for a fuller assessment.
 */
export const SCREEN_INTRO = 'Over the last 2 weeks, how often have you been bothered by the following problems?';
export const SCREEN_ANSWERS = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];
export const PHQ2 = ['Little interest or pleasure in doing things', 'Feeling down, depressed, or hopeless'];
export const GAD2 = ['Feeling nervous, anxious, or on edge', 'Not being able to stop or control worrying'];
export const SCREEN_CUTOFF = 3;

/** Short, practical things to do now. */
export const TOOLS = [
  {
    id: 'breathe',
    title: 'Box breathing',
    line: 'In 4, hold 4, out 4, hold 4. Two minutes.',
  },
  {
    id: 'ground',
    title: '5-4-3-2-1',
    line: 'Name 5 things you see, 4 you hear, 3 you can touch, 2 you smell, 1 you taste.',
  },
  {
    id: 'walk',
    title: 'Ten-minute walk',
    line: 'Outside if you can, no phone. Movement lifts mood within minutes.',
  },
  {
    id: 'reach',
    title: 'Message one person',
    line: 'A short “thinking of you” counts. Connection is protective.',
  },
] as const;
