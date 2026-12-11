/** The report's table, summary strip and setup line, from simulated clips. */
import { describe, expect, it } from 'vitest';
import { analyze } from '@/form/analyze';
import { analyzeMovement } from '@/form/movement';
import { kickClip, press } from '@/form/synthetic';
import { repRows, setupLine, stripItems } from './FormReport';
import { actionRows, movementStrip, movementVerdict } from './MovementReport';
import { conclusionOf, rangeText } from './reportParts';

const pushPress = () =>
  analyze(press([0.6, 0.66, 0.78].map((ascentSec, i) => ({ ascentSec, dipKneeDeg: 130, dipLeanDeg: i === 2 ? 14 : 2 })), { view: 'side', noisePx: 1.5, seed: 3 }).track, 'ohp', { heightCm: 178 });

describe('lift report', () => {
  it('collapses a row of rep results into one range', () => {
    const c = (texts: string[]) => ({ perRep: texts.map((text) => ({ status: 'good' as const, value: 0, text })) });
    expect(rangeText(c(['Knee 128°', 'Knee 131°', 'Knee 129°']))).toBe('Knee 128–131°');
    expect(rangeText(c(['Elbow 179°', 'Elbow 179°']))).toBe('Elbow 179°');
    expect(rangeText(c(['Upright', '2° forward', '10° forward']))).toBe('Up to 10° forward');
    expect(rangeText(c(['1.0 s', '1.1 s']))).toBe('1–1.1 s');
  });

  it('names the reps in each conclusion', () => {
    const perRep = (s: ('good' | 'warn' | 'fault')[]) => s.map((status) => ({ status, value: 0, text: '' }));
    expect(conclusionOf({ status: 'fault', perRep: perRep(['good', 'fault', 'warn']) }).text).toBe('Fix on rep 2; borderline on rep 3');
    expect(conclusionOf({ status: 'good', perRep: perRep(['good', 'good']) }).text).toBe('On target every rep');
  });

  it('push press: muscles of the variant, variant tile, a row per check plus speed', () => {
    const a = pushPress();
    expect(setupLine(a, 'Push press')).toMatch(/^Filmed from the side, 3 reps in one set .* Works the shoulders and triceps; helping: quads, glutes and traps\.$/);
    const strip = stripItems(a);
    expect(strip.map((x) => x.label)).toEqual(['Reps analysed', 'Average', 'Recognised', 'To fix', 'Speed up']);
    expect(strip.find((x) => x.label === 'To fix')!.value).toBe('0 + 1');
    const rows = repRows(a);
    expect(rows.find((r) => r.key === 'dip_depth')!.conclusion.status).toBe('variant');
    expect(rows.find((r) => r.key === 'dip_torso')!.conclusion.text).toBe('Borderline on rep 3');
    expect(rows.map((r) => r.key)).toEqual(expect.arrayContaining(['lowering', 'mcv', 'pcv', 'range']));
    for (const r of rows) expect(r.cells).toHaveLength(3);
  });

  it('a lift with no known muscles still gets a setup line', () => {
    expect(setupLine(pushPress(), 'Mystery move')).toMatch(/^Filmed from the side, 3 reps in one set \(\d+ s clip\)\.$/);
  });
});

describe('sport report', () => {
  it('measurements only: every row is a note, the strip and verdict read the clip', () => {
    const m = analyzeMovement(kickClip([0.8, 2.0, 3.25, 4.4, 5.7, 6.8], 30, 8, 1.5), { heightCm: 178 });
    const rows = actionRows(m);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const r of rows) {
      expect(r.conclusion.status).toBe('note');
      expect(r.cells).toHaveLength(m.actions.length);
    }
    expect(rows[0].conclusion.text).toBe('Right foot on 6 of 6');
    expect(movementStrip(m)[0].sub).toBe('All right foot');
    expect(movementVerdict(m)).toMatch(/^6 actions, all with the right foot; the fastest was #\d/);
  });
});
