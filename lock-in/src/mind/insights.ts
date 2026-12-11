/**
 * What the journal can say back, from the person's own entries and training log. Only patterns
 * with enough days behind them are shown, and they are worded as patterns, not causes.
 */
import { addDays, type ISODate } from '@/domain/dates';
import type { LockInState } from '@/store/store';
import { moodLabel, SCREEN_CUTOFF } from './content';
import type { JournalEntry, MindScreen } from './types';

/** Mood per day (the mean, if several entries share a day). */
export function moodByDay(entries: JournalEntry[]): Map<ISODate, number> {
  const sum = new Map<ISODate, [number, number]>();
  for (const e of entries) {
    const s = sum.get(e.date) ?? [0, 0];
    sum.set(e.date, [s[0] + e.mood, s[1] + 1]);
  }
  return new Map([...sum].map(([d, [t, n]]) => [d, t / n]));
}

/** Days with training: a completed program session or a logged extra activity. */
export function trainingDays(state: Pick<LockInState, 'sessions' | 'extras'>): Set<ISODate> {
  const days = new Set<ISODate>();
  for (const s of Object.values(state.sessions)) if (s.status === 'complete' && s.date) days.add(s.date);
  for (const [d, list] of Object.entries(state.extras)) if (list.length) days.add(d);
  return days;
}

export interface Insight {
  id: string;
  text: string;
}

const MIN_DAYS = 3;
const MIN_GAP = 0.4;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const one = (x: number) => x.toFixed(1);

/** Patterns over the last `days` days. Each needs at least 3 days on both sides and a real gap. */
export function insights(entries: JournalEntry[], state: Pick<LockInState, 'sessions' | 'extras' | 'readiness'>, today: ISODate, days = 30): Insight[] {
  const from = addDays(today, -(days - 1));
  const mood = new Map([...moodByDay(entries)].filter(([d]) => d >= from && d <= today));
  const out: Insight[] = [];
  if (mood.size < MIN_DAYS) return out;

  const trained = trainingDays(state);
  const on = [...mood].filter(([d]) => trained.has(d)).map(([, m]) => m);
  const off = [...mood].filter(([d]) => !trained.has(d)).map(([, m]) => m);
  if (on.length >= MIN_DAYS && off.length >= MIN_DAYS && Math.abs(mean(on) - mean(off)) >= MIN_GAP) {
    const better = mean(on) > mean(off);
    out.push({
      id: 'training',
      text: `Your mood averaged ${one(mean(on))} on training days and ${one(mean(off))} on rest days${better ? '.' : '. Check you are recovering well.'}`,
    });
  }

  // sleep from the morning check-in, 1–5
  const slept = [...mood].map(([d, m]) => [state.readiness[d]?.sleep, m] as const).filter(([s]) => s != null);
  const good = slept.filter(([s]) => s! >= 4).map(([, m]) => m);
  const poor = slept.filter(([s]) => s! <= 2).map(([, m]) => m);
  if (good.length >= MIN_DAYS && poor.length >= MIN_DAYS && mean(good) - mean(poor) >= MIN_GAP) {
    out.push({
      id: 'sleep',
      text: `After good sleep your mood averaged ${one(mean(good))}; after poor sleep, ${one(mean(poor))}.`,
    });
  }

  const count = new Map<string, number>();
  for (const e of entries) if (e.date >= from && e.date <= today) for (const f of e.feelings) count.set(f, (count.get(f) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  if (top.length && top[0][1] >= 2)
    out.push({
      id: 'feelings',
      text: `Most often this month: ${top.map(([f]) => f.toLowerCase()).join(', ')}.`,
    });

  // a run of low days is worth naming gently
  const recent = [...Array(7)].map((_, k) => mood.get(addDays(today, -k))).filter((m): m is number => m != null);
  if (recent.length >= 4 && mean(recent) <= 2)
    out.push({
      id: 'low',
      text: `Your mood has been ${moodLabel(mean(recent)).toLowerCase()} most of this week. Talking to someone can help.`,
    });
  return out;
}

export type ScreenResult = { phq: number; gad: number; flagged: boolean };
export function scoreScreen(s: Pick<MindScreen, 'phq' | 'gad'>): ScreenResult {
  const phq = s.phq[0] + s.phq[1];
  const gad = s.gad[0] + s.gad[1];
  return { phq, gad, flagged: phq >= SCREEN_CUTOFF || gad >= SCREEN_CUTOFF };
}

/** Days since the last screen (null if never). The screen is suggested every two weeks. */
export function daysSinceScreen(screens: MindScreen[], today: ISODate): number | null {
  if (!screens.length) return null;
  const last = screens.reduce((a, b) => (a.date > b.date ? a : b)).date;
  const ms = Date.parse(today) - Date.parse(last);
  return Math.round(ms / 86_400_000);
}

/** The journal as plain text, for the person's own export. */
export function journalMarkdown(entries: JournalEntry[]): string {
  const lines = ['# Journal', ''];
  for (const e of [...entries].sort((a, b) => a.at - b.at)) {
    lines.push(`## ${e.date} · ${moodLabel(e.mood)}${e.feelings.length ? ` · ${e.feelings.join(', ')}` : ''}`, '');
    if (e.prompt) lines.push(`*${e.prompt}*`, '');
    if (e.text.trim()) lines.push(e.text.trim(), '');
  }
  return lines.join('\n');
}
