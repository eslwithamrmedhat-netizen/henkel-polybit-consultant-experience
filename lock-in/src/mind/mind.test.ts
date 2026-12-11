/** The journal's read-back: patterns only with enough days behind them, the screen's cut-off, help on urgent words. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import { promptFor, PROMPTS } from './content';
import { needsHelpNow } from './help';
import { daysSinceScreen, insights, journalMarkdown, moodByDay, scoreScreen, trainingDays } from './insights';
import type { JournalEntry } from './types';

const TODAY = '2026-12-11';
const e = (daysAgo: number, mood: number, feelings: string[] = [], text = ''): JournalEntry => ({
  id: `${daysAgo}-${mood}`,
  date: addDays(TODAY, -daysAgo),
  at: 1e12 - daysAgo,
  mood,
  feelings,
  text,
});
const empty = { sessions: {}, extras: {}, readiness: {} } as never;

describe('journal insights', () => {
  it('averages several entries on one day', () => {
    expect(moodByDay([e(0, 2), e(0, 4)]).get(TODAY)).toBe(3);
  });

  it('says nothing with too few days', () => {
    expect(insights([e(0, 4), e(1, 2)], empty, TODAY)).toEqual([]);
  });

  it('compares training and rest days only with 3+ days each and a real gap', () => {
    const entries = [0, 1, 2, 3, 4, 5].map((k) => e(k, k % 2 ? 2 : 4));
    const sessions = Object.fromEntries([0, 2, 4].map((k) => [`s${k}`, { status: 'complete', date: addDays(TODAY, -k) }]));
    const state = { sessions, extras: {}, readiness: {} } as never;
    expect(trainingDays(state).size).toBe(3);
    const out = insights(entries, state, TODAY);
    expect(out.find((i) => i.id === 'training')?.text).toBe('Your mood averaged 4.0 on training days and 2.0 on rest days.');
    // same mood on both: no pattern
    expect(
      insights(
        [0, 1, 2, 3, 4, 5].map((k) => e(k, 3)),
        state,
        TODAY,
      ).find((i) => i.id === 'training'),
    ).toBeUndefined();
  });

  it('links mood to the morning check-in sleep score', () => {
    const entries = [0, 1, 2, 3, 4, 5].map((k) => e(k, k < 3 ? 4 : 2));
    const readiness = Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [addDays(TODAY, -k), { sleep: k < 3 ? 5 : 1 }]));
    const out = insights(entries, { sessions: {}, extras: {}, readiness } as never, TODAY);
    expect(out.find((i) => i.id === 'sleep')?.text).toBe('After good sleep your mood averaged 4.0; after poor sleep, 2.0.');
  });

  it('names a low week gently and lists frequent feelings', () => {
    const entries = [0, 1, 2, 3].map((k) => e(k, 1, ['Tired', 'Lonely']));
    const out = insights(entries, empty, TODAY);
    expect(out.find((i) => i.id === 'low')?.text).toContain('Talking to someone can help');
    expect(out.find((i) => i.id === 'feelings')?.text).toBe('Most often this month: lonely, tired.');
  });

  it('ignores entries outside the window', () => {
    expect(
      insights(
        [40, 41, 42, 43].map((k) => e(k, 1)),
        empty,
        TODAY,
      ),
    ).toEqual([]);
  });
});

describe('two-week screen', () => {
  it('flags a total of 3 or more on either pair', () => {
    expect(scoreScreen({ phq: [1, 1], gad: [1, 1] }).flagged).toBe(false);
    expect(scoreScreen({ phq: [2, 1], gad: [0, 0] })).toEqual({
      phq: 3,
      gad: 0,
      flagged: true,
    });
    expect(scoreScreen({ phq: [0, 0], gad: [3, 0] }).flagged).toBe(true);
  });
  it('counts days since the latest screen', () => {
    expect(daysSinceScreen([], TODAY)).toBeNull();
    expect(
      daysSinceScreen(
        [
          { date: addDays(TODAY, -20), at: 1, phq: [0, 0], gad: [0, 0] },
          { date: addDays(TODAY, -3), at: 2, phq: [0, 0], gad: [0, 0] },
        ],
        TODAY,
      ),
    ).toBe(3);
  });
});

describe('help and prompts', () => {
  it('brings help forward on urgent words, not on everyday ones', () => {
    for (const t of ['I want to kill myself', 'thinking about suicide', "I don't want to be alive", 'everyone is better off without me', 'I self-harm sometimes'])
      expect(needsHelpNow(t), t).toBe(true);
    for (const t of ['killed my legs at the gym', 'this workout is killing me', 'long day, tired', 'ended my streak']) expect(needsHelpNow(t), t).toBe(false);
  });
  it('one prompt per day, stable', () => {
    expect(promptFor(TODAY)).toBe(promptFor(TODAY));
    expect(PROMPTS).toContain(promptFor(TODAY));
    expect(new Set([...Array(30)].map((_, k) => promptFor(addDays(TODAY, k)))).size).toBeGreaterThan(5);
  });
  it('exports oldest first with mood, feelings, prompt and text', () => {
    const md = journalMarkdown([{ ...e(0, 4, ['Calm'], 'Good session.'), prompt: 'What went well?' }, e(2, 2)]);
    expect(md.indexOf(addDays(TODAY, -2))).toBeLessThan(md.indexOf(TODAY));
    expect(md).toContain(`## ${TODAY} · Good · Calm`);
    expect(md).toContain('*What went well?*');
    expect(md).toContain('Good session.');
  });
});
