import { describe, expect, it } from 'vitest';
import { analyzeLab, swapSides, symmetry } from './analyze';
import { buildScene, project } from './scene';
import { jumpClip, seenKneeIn, squats, trueKneeIn } from './synthetic';

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('movement lab: single-leg squat', () => {
  const spec = [
    ...Array.from({ length: 3 }, () => ({ stance: 'left' as const, dropM: 0.22, inLeftDeg: 6, pelvisDeg: 3, trunkDeg: 2 })),
    ...Array.from({ length: 3 }, () => ({ stance: 'right' as const, dropM: 0.22, inRightDeg: 22, pelvisDeg: 9, trunkDeg: 8 })),
  ];
  const clip = squats(spec);
  const a = analyzeLab('single_leg_squat', clip.track, { heightCm: 178 });

  it('finds each rep and the leg it was on', () => {
    expect(a.reps.map((r) => r.stance)).toEqual(['left', 'left', 'left', 'right', 'right', 'right']);
    expect(a.confidence.level).toBe('high');
  });

  it('measures the knee inward angle each side, as the camera sees it', () => {
    const seenL = avg(clip.bottoms.slice(0, 3).map((p) => seenKneeIn(p, 'left')));
    const seenR = avg(clip.bottoms.slice(3).map((p) => seenKneeIn(p, 'right')));
    expect(seenR).toBeGreaterThan(seenL + 8);
    const row = a.rows.find((r) => r.label === 'Knee inward')!;
    expect(Math.abs(row.left! - seenL)).toBeLessThan(2.5);
    expect(Math.abs(row.right! - seenR)).toBeLessThan(2.5);
    expect(a.findings[0]).toMatch(/right leg the knee moves .* further inward/);
  });

  it('stays within the stated few degrees of the straight-on angle at 3.6 m', () => {
    // A 2D camera view is not the true frontal plane: the limits text says so. Keep the gap bounded.
    const row = a.rows.find((r) => r.label === 'Knee inward')!;
    const trueL = avg(clip.bottoms.slice(0, 3).map((p) => trueKneeIn(p, 'left')));
    const trueR = avg(clip.bottoms.slice(3).map((p) => trueKneeIn(p, 'right')));
    expect(Math.abs(row.left! - trueL)).toBeLessThan(6);
    expect(Math.abs(row.right! - trueR)).toBeLessThan(6);
    expect(row.right! - row.left!).toBeGreaterThan(20);
  });

  it('measures hip drop and trunk tilt from standing, worse on the right', () => {
    const hip = a.rows.find((r) => r.label === 'Hip drop')!;
    const trunk = a.rows.find((r) => r.label === 'Trunk tilt')!;
    expect(hip.left!).toBeGreaterThan(1.5);
    expect(hip.left!).toBeLessThan(4.5);
    expect(hip.right!).toBeGreaterThan(7);
    expect(hip.right!).toBeLessThan(11);
    expect(trunk.right! - trunk.left!).toBeGreaterThan(4);
  });

  it('a mirrored clip, swapped back, gives the same answer with sides exchanged', () => {
    const mirrored = swapSides(clip.track);
    const raw = analyzeLab('single_leg_squat', mirrored, { heightCm: 178 });
    expect(raw.reps.map((r) => r.stance).slice(0, 3)).toEqual(['right', 'right', 'right']);
    const back = analyzeLab('single_leg_squat', mirrored, { heightCm: 178, swapped: true });
    expect(back.rows.find((r) => r.label === 'Knee inward')!.right).toBeCloseTo(a.rows.find((r) => r.label === 'Knee inward')!.right!, 5);
  });

  it('a phone that is not level does not add hip drop', () => {
    const tilted = squats(spec.slice(0, 2));
    const t = tilted.track;
    // Roll the whole picture 4° about its centre.
    const c = Math.cos(0.07),
      s = Math.sin(0.07);
    for (const f of t.frames) {
      if (!f.img) continue;
      for (let k = 0; k < 33; k++) {
        const x = (f.img[k * 4] - 0.5) * t.width,
          y = (f.img[k * 4 + 1] - 0.5) * t.height;
        f.img[k * 4] = (x * c - y * s) / t.width + 0.5;
        f.img[k * 4 + 1] = (x * s + y * c) / t.height + 0.5;
      }
    }
    const r = analyzeLab('single_leg_squat', t, { heightCm: 178 });
    expect(r.rows.find((x) => x.label === 'Hip drop')!.left!).toBeLessThan(5);
  });
});

describe('movement lab: squat', () => {
  it('both knees, depth, and alike knees say so', () => {
    const clip = squats(Array.from({ length: 4 }, () => ({ stance: 'both' as const, dropM: 0.35, inLeftDeg: 8, inRightDeg: 9 })));
    const a = analyzeLab('squat', clip.track, { heightCm: 178 });
    expect(a.reps).toHaveLength(4);
    expect(a.reps.every((r) => r.stance === 'both')).toBe(true);
    const k = a.rows.find((r) => r.label === 'Knee inward')!;
    expect(k.left!).toBeGreaterThan(0);
    expect(Math.abs(k.left! - k.right!)).toBeLessThan(5);
    expect(a.findings[0]).toMatch(/Both knees track alike/);
    expect(a.rows.find((r) => r.label === 'Depth')!.both!).toBeGreaterThan(30);
  });
});

describe('movement lab: jumps', () => {
  it('jump height from flight time within 2 cm at 60 fps, left against right', () => {
    const T = [0.42, 0.42, 0.42, 0.36, 0.36, 0.36];
    const clip = jumpClip(T.map((f, k) => ({ stance: k < 3 ? ('left' as const) : ('right' as const), flightSec: f })));
    const a = analyzeLab('jump', clip.track, { heightCm: 178 });
    expect(a.reps.map((r) => r.stance)).toEqual(['left', 'left', 'left', 'right', 'right', 'right']);
    const h = (f: number) => ((9.81 * f * f) / 8) * 100;
    const row = a.rows.find((r) => r.label === 'Jump height')!;
    expect(Math.abs(row.left! - h(0.42))).toBeLessThan(2);
    expect(Math.abs(row.right! - h(0.36))).toBeLessThan(2);
    expect(symmetry(row.left, row.right)).toBeGreaterThan(65);
    expect(a.findings[0]).toMatch(/right-leg jumps reach 7\d% of your left/);
  });

  it('two-leg jumps at 30 fps stay within 3 cm and say the precision', () => {
    const clip = jumpClip(
      [
        { stance: 'both', flightSec: 0.5 },
        { stance: 'both', flightSec: 0.5 },
      ],
      { fps: 30 },
    );
    const a = analyzeLab('jump', clip.track, { heightCm: 178 });
    expect(a.reps).toHaveLength(2);
    expect(Math.abs(a.rows[0].both! - ((9.81 * 0.25) / 8) * 100)).toBeLessThan(3);
    expect(a.confidence.notes.join(' ')).toMatch(/about 30 frames a second, so each jump height is within about 3 cm/);
  });

  it('a 30 fps clip read at 60: repeated frames are gaps, and the note says 30', () => {
    const src = jumpClip(
      [
        { stance: 'left', flightSec: 0.42 },
        { stance: 'right', flightSec: 0.36 },
      ],
      { fps: 30 },
    ).track;
    // What extractPose returns: every second sample shows the same picture as the one before.
    const frames = Array.from({ length: src.frames.length * 2 }, (_, i) => ({ ...src.frames[i >> 1], t: i / 60, ...(i % 2 ? { repeat: true } : {}) }));
    const track = { ...src, fps: 60, sourceFps: 30, frames };
    const a = analyzeLab('jump', track, { heightCm: 178 });
    const row = a.rows.find((r) => r.label === 'Jump height')!;
    const h = (f: number) => ((9.81 * f * f) / 8) * 100;
    expect(Math.abs(row.left! - h(0.42))).toBeLessThan(3);
    expect(Math.abs(row.right! - h(0.36))).toBeLessThan(3);
    expect(a.sourceFps).toBe(30);
    expect(a.confidence.notes.join(' ')).toMatch(/about 30 frames a second/);
    expect(a.confidence.level).toBe('high');
  });

  it('a slow-motion clip is flagged, not reported as a huge jump', () => {
    const a = analyzeLab('jump', jumpClip([{ stance: 'both', flightSec: 1.3 }]).track, { heightCm: 178 });
    expect(a.confidence.level).toBe('low');
    expect(a.confidence.notes.join(' ')).toMatch(/slow-motion/);
  });

  it('landing knee inward, worse on one side', () => {
    const clip = jumpClip([
      { stance: 'both', flightSec: 0.45, landInLeftDeg: 4, landInRightDeg: 20 },
      { stance: 'both', flightSec: 0.45, landInLeftDeg: 4, landInRightDeg: 20 },
    ]);
    const a = analyzeLab('jump', clip.track, { heightCm: 178 });
    const k = a.rows.find((r) => r.label === 'Landing knee inward')!;
    expect(k.right! - k.left!).toBeGreaterThan(8);
    expect(a.findings.join(' ')).toMatch(/On landing your right knee/);
  });
});

describe('movement lab: honesty', () => {
  it('a side-view clip is flagged low confidence', async () => {
    const { squat } = await import('@/form/synthetic');
    const { track } = squat([{ ascentSec: 1 }, { ascentSec: 1 }], { view: 'side' });
    const a = analyzeLab('squat', track, { heightCm: 178 });
    expect(a.confidence.level).toBe('low');
    expect(a.confidence.notes.join(' ')).toMatch(/filmed from the side/);
    // The far leg is hidden: no left-right sentences or table.
    expect(a.findings).toEqual([]);
    expect(a.rows).toEqual([]);
  });

  it('no height: says what it assumed', () => {
    const a = analyzeLab('jump', jumpClip([{ stance: 'both', flightSec: 0.4 }]).track);
    expect(a.confidence.notes.join(' ')).toMatch(/assume 175 cm/);
    // Angles and percentages don't depend on height, so squats don't nag about it.
    const sq = analyzeLab('squat', squats([{ stance: 'both', dropM: 0.3 }]).track);
    expect(sq.confidence.notes.join(' ')).not.toMatch(/175 cm/);
  });

  it('nothing reads like a diagnosis', () => {
    const clip = squats([
      { stance: 'right', dropM: 0.2, inRightDeg: 25, pelvisDeg: 10 },
      { stance: 'left', dropM: 0.2 },
    ]);
    const a = analyzeLab('single_leg_squat', clip.track, { heightCm: 178 });
    const text = [...a.findings, ...a.rows.map((r) => r.hint), ...a.confidence.notes].join(' ');
    expect(text).not.toMatch(/injur|risk|weak glute|diagnos|ACL|patell|normal|abnormal/i);
  });
});

describe('movement lab: 3D view', () => {
  const clip = squats([{ stance: 'both', dropM: 0.3, inLeftDeg: 4, inRightDeg: 4 }]);
  const a = analyzeLab('squat', clip.track, { heightCm: 178 });
  const s = buildScene(clip.track, a);

  it('stands the body on the floor at life size, left on the image right', () => {
    const f = s.frames[5]!;
    expect(f[27][1]).toBeGreaterThan(-0.05);
    expect(f[27][1]).toBeLessThan(0.15);
    expect(f[0][1]).toBeGreaterThan(1.45);
    expect(f[0][1]).toBeLessThan(1.85);
    expect(f[23][0]).toBeGreaterThan(f[24][0]);
    expect(s.span).toBeGreaterThan(1.5);
  });

  it('projects a front view with left on the screen right, and turns', () => {
    const o = { yaw: 0, pitch: 0.2, w: 400, h: 600, span: s.span };
    const f = s.frames[5]!;
    expect(project(f[23], o)[0]).toBeGreaterThan(project(f[24], o)[0]);
    expect(project(f[0], o)[1]).toBeLessThan(project(f[27], o)[1]);
    const side = project(f[23], { ...o, yaw: Math.PI / 2 })[0] - project(f[24], { ...o, yaw: Math.PI / 2 })[0];
    expect(Math.abs(side)).toBeLessThan(Math.abs(project(f[23], o)[0] - project(f[24], o)[0]));
  });
});
