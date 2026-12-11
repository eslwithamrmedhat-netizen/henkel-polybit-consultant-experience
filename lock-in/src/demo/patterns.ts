/**
 * The movement library: one looped pattern per family of exercises, with variants for the
 * equipment. Angles are in degrees; see animate.ts for what each key field means.
 */
import { mid, type Key, type Pattern, type Prop } from './animate';
import { add, type Joints, type V3 } from './rig';

type Arms = 'back' | 'front' | 'goblet' | 'none' | 'hang' | 'handles';

const BAR_Y = 2.25;
const BENCH_Y = 0.45;

const onBack = (j: Joints) => [j.chest, j.pelvis, ...j.shoulder];
const onSeat = (j: Joints) => [j.pelvis];
const onFront = (j: Joints) => [j.chest, j.pelvis];

/** Arm positions that move with the trunk, for holding a bar or a weight during lower-body work. */
const HOLD: Record<Arms, Key['both'] | undefined> = {
  back: { shAbd: 62, shHoriz: -42, shRot: 80, elbow: 100 },
  front: { shFlex: 88, shAbd: 18, elbow: 148, shHoriz: 10 },
  goblet: { shFlex: 28, shAbd: 12, elbow: 138, shHoriz: 22 },
  handles: { shFlex: 22, shAbd: 25, elbow: 125, shHoriz: 15 },
  hang: undefined,
  none: undefined,
};

function held(arms: Arms, k: Key): Key {
  if (arms === 'hang') return { ...k, arms: k.arms ?? [0, 4], both: { shAbd: 9, ...k.both } };
  const h = HOLD[arms];
  return h ? { ...k, both: { ...h, ...k.both } } : k;
}

/** Where a bar rests on the trunk: across the upper back, or the front of the shoulders. */
export function rackBar(j: Joints, where: 'back' | 'front'): V3 {
  const up = norm3([j.neck[0] - j.pelvis[0], j.neck[1] - j.pelvis[1], j.neck[2] - j.pelvis[2]]);
  const front: V3 = [0, -up[2], up[1]];
  const s = mid(j.shoulder);
  const k = where === 'back' ? -0.08 : 0.09;
  return [s[0] + front[0] * k + up[0] * 0.02, s[1] + front[1] * k + up[1] * 0.02, s[2] + front[2] * k + up[2] * 0.02];
}

function loadProps(arms: Arms, kit: 'barbell' | 'dumbbells' | 'kettlebells' | 'dumbbell' | 'none'): Pattern['props'] {
  if (kit === 'none') return undefined;
  if (kit === 'barbell' && (arms === 'back' || arms === 'front')) return (j) => [{ kind: 'barbell', at: rackBar(j, arms) }];
  if (kit === 'dumbbell') return () => [{ kind: 'dumbbell', hand: 'L', axis: 'up' }];
  return () => [{ kind: kit, axis: arms === 'goblet' ? 'up' : undefined }];
}

const STANCE = { hipAbd: 13, hipRot: 16 };

// ——— Squats ———

export function squat(arms: Arms, kit: 'barbell' | 'dumbbells' | 'kettlebells' | 'dumbbell' | 'none', opts: { box?: boolean; wide?: boolean } = {}): Pattern {
  const stance = opts.wide ? { hipAbd: 26, hipRot: 30 } : STANCE;
  const lean = arms === 'back' ? 36 : arms === 'hang' ? 22 : 16;
  const depth: [number, number] = opts.box ? [88, -18] : [104, -32];
  const top = held(arms, { t: 0, legs: [0, 0], both: stance });
  const bottom = held(arms, { t: 0.45, pitch: lean, legs: depth, both: stance, ...(arms === 'none' ? { arms: [92, 92] } : {}) });
  const box: Pattern['props'] = opts.box ? (_j, f) => [{ kind: 'box', at: [0, 0.44, f.pelvis[2] - 0.38], size: [0.42, 0.44, 0.4] }] : undefined;
  const load = loadProps(arms, kit);
  return {
    id: `squat.${arms}.${kit}${opts.box ? '.box' : ''}${opts.wide ? '.wide' : ''}`,
    secs: 3.2,
    keys: [top, bottom, { ...bottom, t: 0.56 }],
    contact: { kind: 'ground' },
    props: (j, f) => [...(load?.(j, f) ?? []), ...(box?.(j, f) ?? [])],
    view: 50,
  };
}

export function squatHold(kind: 'deep' | 'wall'): Pattern {
  if (kind === 'wall')
    return {
      id: 'hold.wallsit',
      secs: 4,
      hold: true,
      keys: [{ t: 0, legs: [90, 0], both: { ...STANCE, hipAbd: 8 }, arms: [0, 0] }],
      contact: { kind: 'ground' },
      props: (_j, f) => [{ kind: 'wall', at: [0, 0, f.pelvis[2] - 0.14] }],
      view: 70,
    };
  return {
    id: 'hold.deepsquat',
    secs: 4,
    hold: true,
    keys: [{ t: 0, pitch: 22, legs: [118, -38], both: { ...STANCE, hipAbd: 24, shFlex: 45, elbow: 115, shHoriz: 35 } }],
    contact: { kind: 'ground' },
    view: 40,
  };
}

// ——— Hinges ———

export function deadlift(kit: 'barbell' | 'trapbar' | 'kettlebells' | 'dumbbells'): Pattern {
  const trap = kit === 'trapbar';
  const handY = kit === 'barbell' ? 0.235 : trap ? 0.26 : 0.28;
  const top: Key = { t: 0, legs: [0, 0], arms: [0, 2], both: { hipAbd: 6, shAbd: trap ? 12 : 6 } };
  const bottom: Key = { t: 0.45, pitch: 45, legs: trap ? [82, -30] : [72, -22], arms: [0, 2], both: { hipAbd: 6, shAbd: trap ? 12 : 6 }, pin: [['hands', handY, 'pitch']] };
  return {
    id: `deadlift.${kit}`,
    secs: 3.4,
    keys: [bottom, { ...bottom, t: 0.12 }, { ...top, t: 0.5 }, { ...top, t: 0.62 }],
    contact: { kind: 'ground' },
    props: () => [{ kind: kit }],
    view: 70,
  };
}

export function rdl(kit: 'barbell' | 'dumbbells' | 'kettlebells' | 'none', single = false): Pattern {
  const top: Key = { t: 0, legs: [4, 4], arms: [0, 2], both: { hipAbd: 5, shAbd: 6 } };
  const bottom: Key = { t: 0.45, pitch: 70, legs: [16, -12], arms: [0, 2], both: { hipAbd: 5, shAbd: 6 }, pin: [['hands', single ? 0.42 : 0.36, 'pitch']] };
  if (single) {
    top.R = { hipFlex: -4, knee: 38, ankle: -10 };
    bottom.R = { hipFlex: 0, knee: 8, ankle: -10 };
  }
  const k = (x: Key): Key => (single ? { ...x, legs: undefined, legL: x.legs, R: x.R } : x);
  return {
    id: `rdl.${kit}${single ? '.single' : ''}`,
    secs: 3.6,
    keys: [k(top), k(bottom), k({ ...bottom, t: 0.55 })],
    contact: { kind: 'ground', side: single ? 'L' : 'both' },
    props: kit === 'none' ? undefined : () => [{ kind: kit }],
    view: 75,
  };
}

export function goodMorning(): Pattern {
  const top = held('back', { t: 0, legs: [3, 3], both: { hipAbd: 8 } });
  const bottom = held('back', { t: 0.45, pitch: 72, legs: [16, -10], both: { hipAbd: 8 } });
  return { id: 'hinge.goodmorning', secs: 3.4, keys: [top, bottom, { ...bottom, t: 0.55 }], contact: { kind: 'ground' }, props: (j) => [{ kind: 'barbell', at: rackBar(j, 'back') }], view: 75 };
}

// ——— Hip thrusts and bridges ———

export function hipThrust(kit: 'barbell' | 'dumbbell' | 'none', opts: { floor?: boolean; single?: boolean } = {}): Pattern {
  const sh = opts.floor ? 0.07 : BENCH_Y + 0.05;
  const arms: Key['both'] = opts.floor ? { shAbd: 25, elbow: 5 } : { shAbd: 70, shFlex: -10, elbow: 70 };
  const legsTop: [number, number] = opts.floor ? [112, 8] : [90, 0];
  const legsLow: [number, number] = opts.floor ? [132, 18] : [118, 2];
  const top: Key = {
    t: 0.42,
    pitch: opts.floor ? -115 : 0,
    legs: legsTop,
    both: { hipAbd: 10, ...arms },
    pin: opts.floor
      ? [
          ['shoulders', sh, 'pitch'],
          ['head', 0.1, 'neck'],
        ]
      : [['shoulders', sh, 'pitch']],
  };
  const low: Key = {
    t: 0,
    pitch: opts.floor ? -95 : 0,
    legs: legsLow,
    both: { hipAbd: 10, ...arms },
    pin: opts.floor
      ? [
          ['pelvis', 0.11, 'thighs'],
          ['shoulders', sh, 'pitch'],
          ['head', 0.1, 'neck'],
        ]
      : [['shoulders', sh, 'pitch']],
  };
  if (opts.single) {
    top.legR = [top.legs![0] + 10, top.legs![0] + 10];
    low.legR = [low.legs![0] + 8, low.legs![0] + 8];
  }
  const props: Pattern['props'] = (j, f) => {
    const out: Prop[] = [];
    if (!opts.floor) out.push({ kind: 'box', at: [0, BENCH_Y, mid(f.shoulder)[2] - 0.16], size: [1.1, BENCH_Y, 0.38] });
    if (kit === 'barbell') out.push({ kind: 'barbell', at: add(j.pelvis, [0, 0.13, 0]) });
    if (kit === 'dumbbell') out.push({ kind: 'dumbbell', at: add(j.pelvis, [0, 0.12, 0]) });
    return out;
  };
  return {
    id: `bridge.${opts.floor ? 'floor' : 'bench'}.${kit}${opts.single ? '.single' : ''}`,
    secs: 3,
    keys: [low, top, { ...top, t: 0.58 }],
    contact: { kind: 'ground', side: opts.single ? 'L' : 'both' },
    props,
    view: 80,
  };
}

// ——— Lunges and single-leg ———

export function splitSquat(kit: 'dumbbells' | 'barbell' | 'none', opts: { rearY?: number; hold?: boolean } = {}): Pattern {
  const rear = opts.rearY ?? 0;
  const elevated = rear > 0.1;
  const arms: Arms = kit === 'barbell' ? 'back' : 'hang';
  const top = held(
    arms,
    elevated
      ? { t: 0, legL: [12, 12], legR: [-24, -84], R: { ankle: -70 }, pin: [['toeR', rear, 'thighR']] }
      : { t: 0, legL: [14, 14], legR: [-22, -22], R: { ankle: -38 }, pin: [['toeR', rear, 'ankleR']] },
  );
  const bottom = held(arms, elevated ? { t: 0.45, pitch: 8, legL: [86, -14], legR: [-6, -132], R: { ankle: -60 } } : { t: 0.45, pitch: 6, legL: [84, -12], legR: [-12, -100], R: { ankle: -45 } });
  return {
    id: `split.${kit}${elevated ? '.rear' : ''}${opts.hold ? '.hold' : ''}`,
    secs: 3.2,
    hold: opts.hold,
    keys: opts.hold ? [{ ...bottom, t: 0 }] : [top, bottom, { ...bottom, t: 0.55 }],
    contact: { kind: 'ground', side: 'L', plant: { side: 'R', y: rear } },
    props: (j, f) => {
      const out: Prop[] = kit === 'none' ? [] : kit === 'barbell' ? [{ kind: 'barbell', at: rackBar(j, 'back') }] : [{ kind: kit }];
      if (elevated) out.push({ kind: 'box', at: [f.toe[1][0], rear - 0.03, f.toe[1][2] - 0.12], size: [0.4, rear - 0.03, 0.5] });
      return out;
    },
    view: 80,
  };
}

export function stepUp(kit: 'dumbbells' | 'none'): Pattern {
  const H = 0.45;
  const low: Key = held('hang', { t: 0, pitch: 12, legL: [78, -8], legR: [-6, -6], R: { ankle: -20 }, pin: [['toeR', 0, 'ankleR']] });
  const high: Key = held('hang', { t: 0.45, legL: [0, 0], legR: [78, -5] });
  return {
    id: `stepup.${kit}`,
    secs: 3.2,
    keys: [low, { ...low, t: 0.08 }, high, { ...high, t: 0.6 }],
    contact: { kind: 'ground', side: 'L', y: H },
    props: () => [{ kind: 'box', at: [0.05, H, -0.12], size: [0.6, H, 0.42] }, ...(kit === 'none' ? [] : [{ kind: kit } as Prop])],
    view: 75,
  };
}

export function pistol(): Pattern {
  const top: Key = { t: 0, legL: [0, 0], legR: [40, 40], R: { ankle: 10 }, arms: [70, 80] };
  const bottom: Key = { t: 0.45, pitch: 28, legL: [100, -34], legR: [82, 82], R: { ankle: 15 }, arms: [95, 95] };
  return {
    id: 'pistol.box',
    secs: 3.4,
    keys: [top, bottom, { ...bottom, t: 0.55 }],
    contact: { kind: 'ground', side: 'L' },
    props: (_j, f) => [{ kind: 'box', at: [f.pelvis[0], 0.4, f.pelvis[2] - 0.4], size: [0.42, 0.4, 0.4] }],
    view: 80,
  };
}

// ——— Calves ———

export function calfRaise(opts: { seated?: boolean; single?: boolean } = {}): Pattern {
  if (opts.seated) {
    const k = (t: number, ankle: number): Key => ({ t, legs: [90, 0], both: { ankle, shFlex: 30, elbow: 60 }, pin: [['toes', 0, 'thighs']] });
    return {
      id: 'calf.seated',
      secs: 2.4,
      keys: [k(0, 0), k(0.45, -32), k(0.6, -32)],
      contact: { kind: 'rest', on: onSeat, y: BENCH_Y },
      props: (_j, f) => [{ kind: 'box', at: [0, BENCH_Y, f.pelvis[2] + 0.1], size: [0.42, BENCH_Y, 0.5] }],
      view: 80,
    };
  }
  const k = (t: number, ankle: number): Key => ({ t, legs: [0, 0], both: { ankle, hipAbd: 5 }, ...(opts.single ? { legR: [10, -70] as [number, number], R: { ankle: -20 } } : {}), arms: [0, 4] });
  return {
    id: `calf.${opts.single ? 'single' : 'standing'}`,
    secs: 2.4,
    keys: [k(0, 0), k(0.45, -34), k(0.6, -34)],
    contact: { kind: 'ground', side: opts.single ? 'L' : 'both' },
    view: 80,
  };
}

// ——— Presses ———

/** Bench, floor and incline presses share one arm path, written in the trunk's frame. */
export function press(kit: 'barbell' | 'dumbbells' | 'machine', incline: 'flat' | 'incline' | 'floor' | 'seated'): Pattern {
  const pitch = incline === 'flat' || incline === 'floor' ? -90 : incline === 'incline' ? -52 : -8;
  const y = incline === 'floor' ? 0 : BENCH_Y;
  const legs: [number, number] = incline === 'floor' ? [140, 40] : incline === 'flat' ? [60, 0] : [88, 0];
  const pin: Key['pin'] = incline === 'floor' ? [] : [['toes', 0, 'thighs']];
  const low: Key = { t: 0.45, pitch, legs, both: { shAbd: 72, shHoriz: -6, elbow: 96, hipAbd: 14 }, pin };
  const top: Key = { t: 0, pitch, legs, both: { shAbd: 72, shHoriz: 86, elbow: 4, hipAbd: 14 }, pin };
  const seatOnly = incline === 'incline' || incline === 'seated';
  return {
    id: `press.${incline}.${kit}`,
    secs: 3,
    keys: [top, low, { ...low, t: 0.52 }],
    contact: { kind: 'rest', on: seatOnly ? onSeat : onBack, y },
    flat: incline !== 'floor',
    props: (_j, f) => {
      const out: Prop[] = [];
      if (incline === 'flat') out.push({ kind: 'slab', from: [0, y, f.head[2] - 0.1], to: [0, y, f.pelvis[2] + 0.2], size: [0.3, y, 0] });
      if (seatOnly) {
        out.push({ kind: 'box', at: [0, y, f.pelvis[2] + 0.12], size: [0.34, y, 0.42] });
        const back = backSlab(f);
        out.push(back);
      }
      if (kit !== 'machine') out.push({ kind: kit });
      return out;
    },
    view: incline === 'seated' ? 60 : 30,
  };
}

/** A pad behind the trunk, from the pelvis to above the shoulders. */
function backSlab(f: Joints): Prop {
  const up = norm3([f.chest[0] - f.pelvis[0], f.chest[1] - f.pelvis[1], f.chest[2] - f.pelvis[2]]);
  const back: V3 = [0, -up[2], up[1]].map((v) => -v) as V3;
  // Behind the back: opposite the way the trunk faces. The trunk faces forward-down from "up" turned by 90° about x.
  const off = (p: V3, k: number): V3 => [p[0], p[1] + back[1] * k, p[2] + back[2] * k];
  return { kind: 'slab', from: off(f.pelvis, 0.09), to: off(add(f.chest, [up[0] * 0.25, up[1] * 0.25, up[2] * 0.25]), 0.09), size: [0.32, 0.05, 0] };
}

function norm3(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function overheadPress(kit: 'barbell' | 'dumbbells' | 'none', seated = false, wall = false): Pattern {
  const low: Key = { t: 0, both: { shAbd: 55, shRot: 90, elbow: 124, shHoriz: kit === 'barbell' ? 38 : 22 } };
  const high: Key = { t: 0.42, both: { shAbd: wall ? 160 : 172, shRot: 90, elbow: wall ? 25 : 6, shHoriz: wall ? 0 : 6 } };
  const base: Key = seated ? { t: 0, legs: [88, 0], both: { hipAbd: 14 }, pin: [['toes', 0, 'thighs']] } : { t: 0, legs: [0, 0], both: { hipAbd: 8 } };
  const mk = (k: Key): Key => ({ ...base, ...k, both: { ...base.both, ...k.both }, t: k.t });
  return {
    id: `ohp.${kit}${seated ? '.seated' : ''}${wall ? '.wall' : ''}`,
    secs: 3,
    keys: [mk(low), mk(high), mk({ ...high, t: 0.55 })],
    contact: seated ? { kind: 'rest', on: onSeat, y: BENCH_Y } : { kind: 'ground' },
    props: (_j, f) => {
      const out: Prop[] = [];
      if (seated) out.push({ kind: 'box', at: [0, BENCH_Y, f.pelvis[2] + 0.12], size: [0.34, BENCH_Y, 0.42] }, backSlab(f));
      if (wall) out.push({ kind: 'wall', at: [0, 0, f.pelvis[2] - 0.15] });
      if (kit !== 'none') out.push({ kind: kit });
      return out;
    },
    view: 35,
  };
}

export function pushUp(opts: { knees?: boolean; feetY?: number; tuck?: boolean } = {}): Pattern {
  const abd = opts.tuck ? 50 : 70;
  const top: Key = { t: 0, pitch: 72, both: { shAbd: abd, shHoriz: 86, elbow: 4, ankle: 0 }, pin: [['hands', 0, 'pitch']] };
  const low: Key = { t: 0.45, pitch: 82, both: { shAbd: abd, shHoriz: 6, elbow: 94, ankle: 0 }, pin: [['hands', 0, 'pitch']] };
  return {
    id: `pushup${opts.feetY ? '.feetup' : ''}${opts.tuck ? '.close' : ''}`,
    secs: 2.6,
    keys: [top, low, { ...low, t: 0.52 }],
    contact: { kind: 'ground', y: opts.feetY ?? 0 },
    flat: false,
    props: opts.feetY ? (_j, f) => [{ kind: 'box', at: [0, opts.feetY!, f.toe[0][2] + 0.1], size: [0.5, opts.feetY!, 0.4] }] : undefined,
    view: 75,
  };
}

// ——— Pulls ———

export function pullUp(grip: 'over' | 'under', mode: 'reps' | 'hang' | 'top' | 'scap' = 'reps'): Pattern {
  const legs: Key['both'] = { hipFlex: 12, knee: 55, ankle: -25 };
  const low: Key = grip === 'over' ? { t: 0, both: { ...legs, shAbd: 168, shRot: 90, elbow: 10 } } : { t: 0, both: { ...legs, shFlex: 172, shAbd: 12, elbow: 6 } };
  const high: Key =
    grip === 'over' ? { t: 0.45, pitch: -6, both: { ...legs, shAbd: 58, shRot: 90, elbow: 122, shHoriz: 10 } } : { t: 0.45, pitch: -8, both: { ...legs, shFlex: 32, shAbd: 14, elbow: 142 } };
  const keys =
    mode === 'hang'
      ? [low]
      : mode === 'top'
        ? [{ ...high, t: 0 }]
        : mode === 'scap'
          ? [low, { ...low, t: 0.45, both: { ...low.both, shAbd: grip === 'over' ? 156 : undefined, elbow: 8 } }]
          : [low, high, { ...high, t: 0.55 }];
  return {
    id: `pullup.${grip}.${mode}`,
    secs: 3,
    hold: mode === 'hang' || mode === 'top',
    keys,
    contact: { kind: 'hands', y: BAR_Y },
    flat: false,
    props: () => [{ kind: 'bar', at: [0, BAR_Y, 0] }],
    view: 30,
  };
}

export function pulldown(grip: 'over' | 'neutral' | 'single' | 'straight'): Pattern {
  const seat: Key = { t: 0, pitch: -10, legs: [90, 0], both: { hipAbd: 12 }, pin: [['toes', 0, 'thighs']] };
  if (grip === 'straight') {
    const a: Key = { t: 0, pitch: 22, legs: [12, -6], arms: [150, 150], both: { hipAbd: 8, shAbd: 10 } };
    const b: Key = { ...a, t: 0.45, arms: [8, 8] };
    return { id: 'pulldown.straight', secs: 3, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground' }, props: () => [{ kind: 'cable', from: [0, 2.3, 0.75] }], view: 75 };
  }
  const up: Key = grip === 'neutral' ? { ...seat, both: { ...seat.both, shFlex: 165, shAbd: 18, elbow: 10 } } : { ...seat, both: { ...seat.both, shAbd: 160, shRot: 90, elbow: 16 } };
  const down: Key =
    grip === 'neutral' ? { ...seat, t: 0.45, both: { ...seat.both, shFlex: 25, shAbd: 18, elbow: 140 } } : { ...seat, t: 0.45, both: { ...seat.both, shAbd: 52, shRot: 90, elbow: 128, shHoriz: 12 } };
  return {
    id: `pulldown.${grip}`,
    secs: 3,
    keys: [up, down, { ...down, t: 0.55 }],
    contact: { kind: 'rest', on: onSeat, y: BENCH_Y },
    props: (j, f) => [
      { kind: 'box', at: [0, BENCH_Y, f.pelvis[2] + 0.12], size: [0.36, BENCH_Y, 0.42] },
      { kind: 'cable', from: [mid(j.hand)[0], 2.4, mid(j.hand)[2]], column: false },
      ...(grip === 'over' ? [{ kind: 'bar' as const }] : []),
    ],
    view: 30,
  };
}

export function row(kind: 'bent' | 'chest' | 'seal' | 'single' | 'inverted' | 'seated', kit: 'barbell' | 'dumbbells' | 'dumbbell' | 'cable' | 'none'): Pattern {
  if (kind === 'inverted') {
    const low: Key = { t: 0, both: { shAbd: 70, shHoriz: 86, elbow: 4, ankle: 5 }, pin: [['heels', 0, 'pitch']] };
    const high: Key = { t: 0.45, both: { shAbd: 66, shHoriz: 2, elbow: 92, ankle: 5 }, pin: [['heels', 0, 'pitch']] };
    low.pitch = -70;
    high.pitch = -70;
    return { id: 'row.inverted', secs: 2.8, keys: [low, high, { ...high, t: 0.55 }], contact: { kind: 'hands', y: 1.0 }, flat: false, props: () => [{ kind: 'bar', at: [0, 1.0, 0] }], view: 80 };
  }
  if (kind === 'seated') {
    const a: Key = { t: 0, legs: [80, 80], arms: [86, 86], both: { hipAbd: 10, shAbd: 10, ankle: 0 } };
    const b: Key = { ...a, t: 0.45, pitch: -6, arms: [-38, 88] };
    return {
      id: 'row.seated',
      secs: 3,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'rest', on: onSeat, y: 0.25 },
      flat: false,
      props: (_j, f) => [
        { kind: 'box', at: [0, 0.25, f.pelvis[2] + 0.05], size: [0.34, 0.25, 0.5] },
        { kind: 'cable', from: [0, 0.45, f.toe[0][2] + 0.3] },
      ],
      view: 80,
    };
  }
  const single = kind === 'single' || kit === 'dumbbell';
  const pitch = kind === 'bent' ? 58 : kind === 'chest' ? 45 : kind === 'seal' ? 90 : 72;
  const legs: [number, number] = kind === 'bent' || kind === 'single' ? [24, -14] : [0, 0];
  const lowArms: [number, number] = [0, 3];
  const highArms: [number, number] = [-62, -6];
  const mk = (t: number, up: boolean): Key => ({
    t,
    pitch,
    ...(kind === 'seal' ? { both: { ankle: 0 } } : { legs }),
    armL: single ? lowArms : up ? highArms : lowArms,
    armR: up ? highArms : lowArms,
    L: { shAbd: up && !single ? 22 : 10 },
    R: { shAbd: up ? 22 : 10 },
  });
  const contact: Pattern['contact'] = kind === 'seal' ? { kind: 'rest', on: onFront, y: 0.85 } : { kind: 'ground' };
  return {
    id: `row.${kind}.${kit}`,
    secs: 2.8,
    keys: [mk(0, false), mk(0.45, true), mk(0.55, true)],
    contact,
    flat: kind !== 'seal',
    props: (_j, f) => {
      const out: Prop[] = [];
      if (kit === 'barbell') out.push({ kind: 'barbell' });
      if (kit === 'dumbbells') out.push({ kind: 'dumbbells' });
      if (single && kit !== 'barbell') out.push({ kind: 'dumbbell', hand: 'R' });
      if (kind === 'single') out.push({ kind: 'box', at: [f.hand[0][0], f.hand[0][1], f.hand[0][2] - 0.1], size: [0.36, f.hand[0][1], 0.55] });
      if (kind === 'seal') out.push({ kind: 'slab', from: [0, 0.85, f.head[2] + 0.05], to: [0, 0.85, f.pelvis[2] - 0.25], size: [0.32, 0.85, 0] });
      if (kind === 'chest') out.push(frontSlab(f));
      return out;
    },
    view: 80,
  };
}

/** An incline pad under the chest of a face-down body. */
function frontSlab(f: Joints): Prop {
  const up = norm3([f.chest[0] - f.pelvis[0], f.chest[1] - f.pelvis[1], f.chest[2] - f.pelvis[2]]);
  // The trunk faces "front": "up" turned forward by 90° about x.
  const front: V3 = [0, -up[2], up[1]];
  const off = (p: V3, k: number): V3 => [p[0], p[1] + front[1] * k, p[2] + front[2] * k];
  return { kind: 'slab', from: off(add(f.chest, [0, up[1] * 0.1, up[2] * 0.1]), 0.1), to: off(add(f.pelvis, [0, -up[1] * 0.15, -up[2] * 0.15]), 0.1), size: [0.32, 0.05, 0] };
}

// ——— Arms and shoulders ———

export function curl(kit: 'dumbbells' | 'barbell' | 'none', hammer = false): Pattern {
  const a: Key = { t: 0, legs: [0, 0], arms: [0, 8], both: { shAbd: 8, hipAbd: 6 } };
  const b: Key = { ...a, t: 0.45, arms: [4, 140] };
  return {
    id: `curl.${kit}${hammer ? '.hammer' : ''}`,
    secs: 2.6,
    keys: [a, b, { ...b, t: 0.55 }],
    contact: { kind: 'ground' },
    props: kit === 'none' ? undefined : () => [{ kind: kit, axis: hammer ? 'forward' : undefined }],
    view: 60,
  };
}

export function triceps(kind: 'pushdown' | 'overhead' | 'skull' | 'kickback', kit: 'cable' | 'dumbbell' | 'barbell' | 'dumbbells'): Pattern {
  if (kind === 'pushdown') {
    const a: Key = { t: 0, pitch: 8, legs: [6, 0], arms: [6, 100], both: { shAbd: 8, hipAbd: 6 } };
    const b: Key = { ...a, t: 0.45, arms: [6, 4] };
    return { id: 'triceps.pushdown', secs: 2.6, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground' }, props: (_j, f) => [{ kind: 'cable', from: [0, 2.2, mid(f.hand)[2] + 0.12] }], view: 70 };
  }
  if (kind === 'overhead') {
    const a: Key = { t: 0, legs: [0, 0], arms: [172, 325], both: { shAbd: 12, hipAbd: 8 } };
    const b: Key = { ...a, t: 0.45, arms: [172, 176] };
    return {
      id: `triceps.overhead.${kit}`,
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'ground' },
      props: () => (kit === 'cable' ? [{ kind: 'cable', from: [0, 0.3, -0.7] }] : [{ kind: 'dumbbell', hand: 'L', axis: 'up' }]),
      view: 75,
    };
  }
  if (kind === 'skull') {
    const base: Key = { t: 0, pitch: -90, legs: [60, 0], pin: [['toes', 0, 'thighs']] };
    const a: Key = { ...base, both: { shFlex: 105, shAbd: 8, elbow: 125, hipAbd: 14 } };
    const b: Key = { ...base, t: 0.45, both: { shFlex: 95, shAbd: 8, elbow: 4, hipAbd: 14 } };
    return {
      id: `triceps.skull.${kit}`,
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'rest', on: onBack, y: BENCH_Y },
      props: (_j, f) => [{ kind: 'slab', from: [0, BENCH_Y, f.head[2] - 0.1], to: [0, BENCH_Y, f.pelvis[2] + 0.2], size: [0.3, BENCH_Y, 0] }, { kind: kit === 'dumbbells' ? 'dumbbells' : 'barbell' }],
      view: 25,
    };
  }
  const a: Key = { t: 0, pitch: 55, legs: [24, -14], both: { shFlex: -10, shAbd: 8, elbow: 95, hipAbd: 6 } };
  const b: Key = { ...a, t: 0.45, both: { shFlex: -10, shAbd: 8, elbow: 4, hipAbd: 6 } };
  return { id: 'triceps.kickback', secs: 2.6, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground' }, props: () => [{ kind: 'dumbbells', axis: 'forward' }], view: 80 };
}

export function raise(kind: 'lateral' | 'leanaway' | 'cable' | 'rear' | 'y_incline' | 'pullapart' | 'facepull' | 'yt_floor'): Pattern {
  if (kind === 'rear') {
    const a: Key = { t: 0, pitch: 68, legs: [22, -12], arms: [0, 14], both: { shHoriz: 0, shAbd: 4 } };
    const b: Key = { ...a, t: 0.45, both: { shHoriz: -78, shAbd: 4 } };
    return { id: 'raise.rear', secs: 2.6, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground' }, props: () => [{ kind: 'dumbbells', axis: 'forward' }], view: 15 };
  }
  if (kind === 'y_incline') {
    const a: Key = { t: 0, pitch: 45, arms: [0, 0], both: { shAbd: 8, ankle: -30 } };
    const b: Key = { ...a, t: 0.45, arms: [135, 135], both: { shAbd: 32, ankle: -30 } };
    return {
      id: 'raise.y_incline',
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'ground', on: 'toes' },
      flat: false,
      props: (_j, f) => [frontSlab(f), { kind: 'dumbbells' }],
      view: 70,
    };
  }
  if (kind === 'yt_floor') {
    const base: Key = { t: 0, pitch: 90, both: { ankle: -40 } };
    const yDown: Key = { ...base, both: { ...base.both, shFlex: 180, shAbd: -35, elbow: 0 } };
    const yUp: Key = { ...base, t: 0.22, both: { ...base.both, shFlex: 196, shAbd: -35, elbow: 0 } };
    const tDown: Key = { ...base, t: 0.5, both: { ...base.both, shFlex: 180, shAbd: -90, shHoriz: 0, elbow: 0 } };
    const tUp: Key = { ...base, t: 0.72, both: { ...base.both, shFlex: 180, shAbd: -90, shHoriz: -18, elbow: 0 } };
    return { id: 'raise.yt_floor', secs: 4, keys: [yDown, yUp, tDown, tUp], contact: { kind: 'rest', on: onFront, y: 0 }, flat: false, view: 40 };
  }
  if (kind === 'pullapart' || kind === 'facepull') {
    const a: Key = { t: 0, legs: [0, 0], both: { shAbd: 90, shHoriz: 74, shRot: kind === 'facepull' ? 90 : 0, elbow: 4, hipAbd: 8 } };
    const b: Key =
      kind === 'facepull' ? { ...a, t: 0.45, both: { shAbd: 90, shHoriz: -12, shRot: 90, elbow: 105, hipAbd: 8 } } : { ...a, t: 0.45, both: { shAbd: 90, shHoriz: -6, elbow: 4, hipAbd: 8 } };
    return {
      id: `raise.${kind}`,
      secs: 2.6,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'ground' },
      props: kind === 'facepull' ? () => [{ kind: 'cable', from: [0, 1.75, 1.5] }] : undefined,
      view: 25,
    };
  }
  // Lean-away: the trunk leans off the post from the hips; the feet stay flat.
  const lean = kind === 'leanaway' ? -14 : 0;
  const one = kind === 'cable' || kind === 'leanaway';
  const a: Key = { t: 0, side: lean, legs: [0, 0], both: { hipAbd: 6 }, L: { shAbd: one ? 25 : 8, elbow: 14 }, R: { shAbd: 8, elbow: 14 } };
  const b: Key = { ...a, t: 0.45, L: { shAbd: one ? 25 : 86, elbow: 14, shFlex: one ? 10 : 0 }, R: { shAbd: 86, elbow: 14 } };
  return {
    id: `raise.${kind}`,
    secs: 2.6,
    keys: [a, b, { ...b, t: 0.55 }],
    contact: { kind: 'ground' },
    props: (_j, f) => {
      if (kind === 'cable') return [{ kind: 'cable', from: [0.9, 0.12, 0.05], hand: 'R' }];
      if (!one) return [{ kind: 'dumbbells' }];
      // Lean-away: the free hand holds a post just beyond it.
      const out = Math.sign(f.hand[0][0] - f.pelvis[0]) || 1;
      return [
        { kind: 'dumbbell', hand: 'R' },
        { kind: 'cable', from: [f.hand[0][0] + out * 0.06, f.hand[0][1], f.hand[0][2]], hand: 'L' },
      ];
    },
    view: 10,
  };
}

export function fly(kind: 'bench' | 'cable' | 'low_high' | 'pullover' | 'machine'): Pattern {
  if (kind === 'bench' || kind === 'pullover') {
    const base: Key = { t: 0, pitch: -90, legs: [60, 0], pin: [['toes', 0, 'thighs']] };
    const a: Key = kind === 'bench' ? { ...base, both: { shFlex: 90, shHoriz: 0, elbow: 14, hipAbd: 14 } } : { ...base, both: { shFlex: 95, shAbd: 10, elbow: 15, hipAbd: 14 } };
    const b: Key = kind === 'bench' ? { ...base, t: 0.45, both: { shFlex: 90, shHoriz: -78, elbow: 22, hipAbd: 14 } } : { ...base, t: 0.45, both: { shFlex: 200, shAbd: 10, elbow: 18, hipAbd: 14 } };
    return {
      id: `fly.${kind}`,
      secs: 3,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'rest', on: onBack, y: BENCH_Y },
      props: (_j, f) => [
        { kind: 'slab', from: [0, BENCH_Y, f.head[2] - 0.1], to: [0, BENCH_Y, f.pelvis[2] + 0.2], size: [0.3, BENCH_Y, 0] },
        kind === 'bench' ? { kind: 'dumbbells', axis: 'forward' } : { kind: 'dumbbell', hand: 'L', axis: 'lateral' },
      ],
      view: 25,
    };
  }
  const seated = kind === 'machine';
  const low = kind === 'low_high';
  const base: Key = seated
    ? { t: 0, legs: [90, 0], both: { hipAbd: 12 }, pin: [['toes', 0, 'thighs']] }
    : { t: 0, pitch: 10, legL: [14, 14], legR: [-10, -10], R: { ankle: -10 }, pin: [['toeR', 0, 'ankleR']] };
  const a: Key = { ...base, both: { ...base.both, shFlex: low ? 35 : 88, shHoriz: -72, elbow: 18 } };
  const b: Key = { ...base, t: 0.45, both: { ...base.both, shFlex: low ? 115 : 88, shHoriz: 6, elbow: 14 } };
  return {
    id: `fly.${kind}`,
    secs: 3,
    keys: [a, b, { ...b, t: 0.55 }],
    contact: seated ? { kind: 'rest', on: onSeat, y: BENCH_Y } : { kind: 'ground', side: 'L' },
    props: (_j, f) =>
      seated
        ? [{ kind: 'box', at: [0, BENCH_Y, f.pelvis[2] + 0.12], size: [0.34, BENCH_Y, 0.42] }, backSlab(f)]
        : [
            { kind: 'cable', from: [1.0, low ? 0.2 : 2.0, f.pelvis[2] - 0.1], hand: 'L' },
            { kind: 'cable', from: [-1.0, low ? 0.2 : 2.0, f.pelvis[2] - 0.1], hand: 'R' },
          ],
    view: 20,
  };
}

// ——— Trunk ———

export function plank(kind: 'front' | 'side' | 'hollow' | 'deadbug' | 'birddog' | 'rollout' | 'lsit' | 'crunch'): Pattern {
  switch (kind) {
    case 'front':
      return {
        id: 'plank.front',
        secs: 4,
        hold: true,
        keys: [{ t: 0, pitch: 80, both: { shFlex: 90, shAbd: 12, elbow: 90, ankle: 0 }, pin: [['elbows', 0.05, 'pitch']] }],
        contact: { kind: 'ground' },
        flat: false,
        view: 80,
      };
    case 'side':
      return {
        id: 'plank.side',
        secs: 4,
        hold: true,
        keys: [{ t: 0, roll: -75, L: { shAbd: 78, elbow: 90, ankle: 0, hipAbd: 0 }, R: { shAbd: 165, elbow: 0, ankle: 0, hipAbd: 0 }, pin: [['elbowL', 0.05, 'roll']] }],
        contact: { kind: 'ground' },
        flat: false,
        view: 0,
      };
    case 'hollow':
      return {
        id: 'plank.hollow',
        secs: 4,
        hold: true,
        keys: [{ t: 0, pitch: -78, legs: [104, 104], arms: [252, 252], both: { ankle: -30 } }],
        contact: { kind: 'rest', on: (j) => [j.pelvis], y: 0 },
        flat: false,
        view: 80,
      };
    case 'deadbug': {
      const base: Key = { t: 0, pitch: -90, legs: [180, 90], arms: [180, 180], both: { ankle: -10 } };
      const a: Key = { ...base, t: 0.25, armL: [262, 262], legR: [100, 100] };
      const b: Key = { ...base, t: 0.75, armR: [262, 262], legL: [100, 100] };
      return { id: 'plank.deadbug', secs: 4.4, keys: [base, a, { ...base, t: 0.5 }, b], contact: { kind: 'rest', on: onBack, y: 0 }, flat: false, view: 60 };
    }
    case 'birddog': {
      const base: Key = {
        t: 0,
        pitch: 90,
        legs: [0, -90],
        arms: [0, 0],
        both: { shAbd: 4, ankle: 0 },
        pin: [
          ['hands', 0, 'pitch'],
          ['toes', 0.01, 'ankles'],
        ],
      };
      const a: Key = {
        ...base,
        t: 0.25,
        armL: [90, 90],
        legR: [-90, -90],
        pin: [
          ['handR', 0, 'pitch'],
          ['toeL', 0.01, 'ankleL'],
        ],
      };
      const b: Key = {
        ...base,
        t: 0.75,
        armR: [90, 90],
        legL: [-90, -90],
        pin: [
          ['handL', 0, 'pitch'],
          ['toeR', 0.01, 'ankleR'],
        ],
      };
      return { id: 'plank.birddog', secs: 4.4, keys: [base, a, { ...base, t: 0.5 }, b], contact: { kind: 'ground', on: 'knees' }, flat: false, view: 70 };
    }
    case 'rollout': {
      const a: Key = {
        t: 0,
        pitch: 50,
        legs: [-15, -90],
        arms: [0, 0],
        both: { ankle: 0 },
        pin: [
          ['hands', 0.09, 'pitch'],
          ['toes', 0.01, 'ankles'],
        ],
      };
      const b: Key = {
        t: 0.45,
        pitch: 70,
        legs: [-42, -90],
        arms: [150, 150],
        both: { ankle: 0 },
        pin: [
          ['hands', 0.09, 'arms'],
          ['toes', 0.01, 'ankles'],
        ],
      };
      return { id: 'plank.rollout', secs: 3.4, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground', on: 'knees' }, flat: false, props: () => [{ kind: 'wheel' }], view: 80 };
    }
    case 'lsit':
      return {
        id: 'plank.lsit',
        secs: 4,
        hold: true,
        keys: [{ t: 0, arms: [0, 0], both: { shAbd: 6, ankle: -30 }, legs: [102, 40] }],
        contact: { kind: 'hands', y: 0.35 },
        flat: false,
        props: () => [{ kind: 'bars', at: [0.25, 0.35, 0] }],
        view: 70,
      };
    case 'crunch': {
      const a: Key = { t: 0, pitch: 15, legs: [0, -90], both: { shFlex: 170, shAbd: 20, elbow: 150, ankle: 0 }, pin: [['toes', 0.01, 'ankles']] };
      const b: Key = { ...a, t: 0.45, pitch: 30, spine: 55 };
      return {
        id: 'plank.crunch',
        secs: 2.8,
        keys: [a, b, { ...b, t: 0.55 }],
        contact: { kind: 'ground', on: 'knees' },
        flat: false,
        props: (_j, f) => [{ kind: 'cable', from: [0, 2.3, mid(f.hand)[2] + 0.25] }],
        view: 80,
      };
    }
  }
}

export function hangingRaise(kind: 'knee' | 'toes' | 'oblique'): Pattern {
  const arms: Key['both'] = { shFlex: 172, shAbd: 16, elbow: 4, ankle: -25 };
  const a: Key = { t: 0, legs: [0, 0], both: arms };
  const b: Key = kind === 'toes' ? { t: 0.45, pitch: -35, legs: [130, 130], both: arms } : { t: 0.45, pitch: -12, legs: [102, 0], both: arms, twist: kind === 'oblique' ? 28 : 0 };
  return { id: `hang.${kind}`, secs: 3, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'hands', y: BAR_Y }, flat: false, props: () => [{ kind: 'bar', at: [0, BAR_Y, 0] }], view: 70 };
}

// ——— Dips and supports ———

export function dip(kind: 'bars' | 'bench' | 'support'): Pattern {
  if (kind === 'bench') {
    const a: Key = { t: 0, legs: [84, 0], arms: [-28, -28], both: { shAbd: 10 }, pin: [['heels', 0, 'thighs']] };
    const b: Key = { ...a, t: 0.45, arms: [-78, -4] };
    return {
      id: 'dip.bench',
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'hands', y: BENCH_Y + 0.02, z: 0 },
      props: () => [{ kind: 'box', at: [0, BENCH_Y, -0.08], size: [1.0, BENCH_Y, 0.36] }],
      view: 80,
    };
  }
  const legs: Key['both'] = { hipFlex: 8, knee: 75, ankle: -25 };
  const top: Key = { t: 0, pitch: 8, arms: [0, 0], both: { ...legs, shAbd: 14 } };
  const low: Key = { t: 0.45, pitch: 24, arms: [-78, 0], both: { ...legs, shAbd: 14 } };
  return {
    id: `dip.${kind}`,
    secs: 3,
    hold: kind === 'support',
    keys: kind === 'support' ? [top] : [top, low, { ...low, t: 0.55 }],
    contact: { kind: 'hands', y: 1.25 },
    flat: false,
    props: () => [{ kind: 'bars' }],
    view: 70,
  };
}

export function handstand(kind: 'wall' | 'pike' | 'pike_feetup'): Pattern {
  if (kind === 'wall')
    return {
      id: 'handstand.wall',
      secs: 4,
      hold: true,
      keys: [{ t: 0, pitch: 180, both: { shFlex: 178, shAbd: 14, elbow: 0, ankle: -30 } }],
      contact: { kind: 'hands', y: 0 },
      flat: false,
      props: (_j, f) => [{ kind: 'wall', at: [0, 0, Math.max(f.heel[0][2], f.heel[1][2], f.pelvis[2]) + 0.08] }],
      view: 80,
    };
  const feet = kind === 'pike_feetup' ? 0.45 : 0;
  const legs: [number, number] = kind === 'pike_feetup' ? [-80, -80] : [-40, -40];
  const top: Key = { t: 0, pitch: 128, legs, both: { shAbd: 172, shRot: 90, elbow: 6, shHoriz: 10, ankle: kind === 'pike_feetup' ? 0 : -10 }, pin: [['hands', 0, 'thighs']] };
  const low: Key = { ...top, t: 0.45, pitch: 152, both: { shAbd: 62, shRot: 90, elbow: 116, shHoriz: 30, ankle: top.both!.ankle }, pin: [['hands', 0, 'thighs']] };
  return {
    id: `handstand.${kind}`,
    secs: 3,
    keys: [top, low, { ...low, t: 0.55 }],
    contact: { kind: 'ground', y: feet },
    flat: false,
    props: feet ? (_j, f) => [{ kind: 'box', at: [0, feet, f.toe[0][2] - 0.1], size: [0.5, feet, 0.45] }] : undefined,
    view: 80,
  };
}

// ——— Legs on machines and the floor ———

export function legCurl(kind: 'lying' | 'seated' | 'nordic' | 'slider'): Pattern {
  if (kind === 'lying') {
    const a: Key = { t: 0, pitch: 90, both: { knee: 4, ankle: 0, shFlex: 170, shAbd: 20, elbow: 30 } };
    const b: Key = { ...a, t: 0.45, both: { ...a.both, knee: 112 } };
    return {
      id: 'curl.leg.lying',
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'rest', on: onFront, y: 0.55 },
      flat: false,
      props: (_j, f) => [{ kind: 'slab', from: [0, 0.55, f.head[2] + 0.1], to: [0, 0.55, f.knee[0][2] - 0.05], size: [0.32, 0.55, 0] }],
      view: 80,
    };
  }
  if (kind === 'seated') {
    const a: Key = { t: 0, legs: [90, 88], both: { hipAbd: 10, ankle: 0, shAbd: 25, elbow: 10 } };
    const b: Key = { ...a, t: 0.45, legs: [90, -15] };
    return {
      id: 'curl.leg.seated',
      secs: 2.8,
      keys: [a, b, { ...b, t: 0.55 }],
      contact: { kind: 'rest', on: onSeat, y: BENCH_Y },
      flat: false,
      props: (_j, f) => [{ kind: 'box', at: [0, BENCH_Y, f.pelvis[2] + 0.15], size: [0.38, BENCH_Y, 0.48] }, backSlab(f)],
      view: 80,
    };
  }
  if (kind === 'nordic') {
    const a: Key = { t: 0, pitch: 0, legs: [0, -90], both: { shFlex: 40, elbow: 80, ankle: 0 }, pin: [['toes', 0.01, 'ankles']] };
    const b: Key = { t: 0.6, pitch: 62, legs: [-62, -90], both: { shFlex: 100, elbow: 50, ankle: 0 }, pin: [['toes', 0.01, 'ankles']] };
    return { id: 'curl.leg.nordic', secs: 4.2, keys: [a, b, { ...b, t: 0.7 }], contact: { kind: 'ground', on: 'knees' }, flat: false, view: 85 };
  }
  // Slider curl: hips up, heels slide out and back.
  const a: Key = {
    t: 0,
    pitch: -70,
    legs: [118, 12],
    both: { shAbd: 25, ankle: 20 },
    pin: [
      ['shoulders', 0.07, 'pitch'],
      ['heels', 0, 'thighs'],
    ],
  };
  const b: Key = {
    t: 0.45,
    pitch: -80,
    legs: [96, 88],
    both: { shAbd: 25, ankle: 20 },
    pin: [
      ['shoulders', 0.07, 'pitch'],
      ['heels', 0, 'thighs'],
    ],
  };
  return { id: 'curl.leg.slider', secs: 3, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'rest', on: (j) => j.shoulder, y: 0 }, flat: false, view: 80 };
}

export function backExtension(weighted: boolean): Pattern {
  const a: Key = { t: 0, pitch: 45, spine: 0, both: { ankle: 45, shFlex: weighted ? 20 : 0, elbow: weighted ? 140 : 70, shAbd: 20 } };
  const b: Key = { ...a, t: 0.45, spine: 65, pitch: 50 };
  return {
    id: `backext${weighted ? '.weighted' : ''}`,
    secs: 3,
    keys: [b, { ...b, t: 0.1 }, { ...a, t: 0.55 }, { ...a, t: 0.65 }],
    contact: { kind: 'ground', y: 0.12 },
    flat: false,
    props: (_j, f) => {
      const h = mid(f.hip),
        k = mid(f.knee);
      const n: V3 = [0, -0.07, 0.07];
      return [
        { kind: 'slab', from: add(h, n), to: add(k, [n[0], n[1] + 0.05, n[2] - 0.05]), size: [0.4, 0.06, 0] },
        { kind: 'box', at: [0, 0.12, mid(f.toe)[2] - 0.05], size: [0.5, 0.12, 0.4] },
        ...(weighted ? [{ kind: 'dumbbell' as const, at: add(f.chest, [0, 0, 0.12]) }] : []),
      ];
    },
    view: 85,
  };
}

export function legPress(): Pattern {
  const a: Key = { t: 0, pitch: -55, legs: [138, 132], both: { hipAbd: 10, ankle: 0, shAbd: 20, elbow: 20 } };
  const b: Key = { ...a, t: 0.45, legs: [176, 82] };
  return {
    id: 'legpress',
    secs: 3,
    keys: [a, b, { ...b, t: 0.55 }],
    contact: { kind: 'rest', on: (j) => [j.pelvis, j.chest], y: 0.4 },
    flat: false,
    props: (j, f) => {
      const c = mid([...j.heel, ...j.toe]);
      const d = norm3([mid(f.ankle)[0] - f.pelvis[0], mid(f.ankle)[1] - f.pelvis[1], mid(f.ankle)[2] - f.pelvis[2]]);
      const perp: V3 = [0, d[2], -d[1]];
      const at = add(c, [d[0] * 0.04, d[1] * 0.04, d[2] * 0.04]);
      return [
        { kind: 'slab', from: add(at, [0, perp[1] * -0.3, perp[2] * -0.3]), to: add(at, [0, perp[1] * 0.3, perp[2] * 0.3]), size: [0.6, 0.04, 0] },
        backSlab(f),
        { kind: 'box', at: [0, 0.4, f.pelvis[2] + 0.05], size: [0.4, 0.4, 0.4] },
      ];
    },
    view: 85,
  };
}

export function hipAbduction(kind: 'abduct' | 'kickback'): Pattern {
  if (kind === 'abduct') {
    const a: Key = { t: 0, legs: [0, 0], R: { hipAbd: 3 }, L: { hipAbd: 4 }, both: { shAbd: 10 } };
    const b: Key = { ...a, t: 0.45, L: { hipAbd: 38, ankle: 0 } };
    return { id: 'hip.abduct', secs: 2.6, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground', side: 'R' }, view: 0 };
  }
  const a: Key = { t: 0, pitch: 22, legR: [8, -4], legL: [6, -40], L: { ankle: -10 }, arms: [40, 60] };
  const b: Key = { ...a, t: 0.45, legL: [-38, -50] };
  return { id: 'hip.kickback', secs: 2.6, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground', side: 'R' }, view: 85 };
}

// ——— Half-kneeling ———

export function halfKneeling(kind: 'press' | 'landmine' | 'pallof' | 'pulldown'): Pattern {
  const base: Key = {
    t: 0,
    legL: [90, 0],
    legR: [0, -90],
    R: { ankle: -30 },
    pin: [
      ['heelL', 0, 'thighL'],
      ['toeR', 0.01, 'ankleR'],
    ],
  };
  const mk = (t: number, arms: Partial<Key>): Key => ({ ...base, ...arms, t, L: { ...arms.L }, R: { ...base.R, ...arms.R } });
  let a: Key, b: Key, props: Pattern['props'];
  switch (kind) {
    case 'press':
    case 'landmine':
      a = mk(0, { R: { shFlex: 30, shAbd: 30, elbow: 130 }, L: { shAbd: 10 } });
      b = mk(0.45, { R: { shFlex: kind === 'press' ? 165 : 125, shAbd: 15, elbow: 6 }, L: { shAbd: 10 } });
      props = kind === 'press' ? () => [{ kind: 'dumbbell', hand: 'R', axis: 'forward' }] : () => [{ kind: 'landmine', from: [0, 0, 1.6] }];
      break;
    case 'pallof':
      a = mk(0, { arms: [25, 150], both: { shAbd: 10 } });
      b = mk(0.45, { arms: [88, 88], both: { shAbd: 5 } });
      props = (_j, f) => [{ kind: 'cable', from: [1.1, 1.0, mid(f.shoulder)[2] + 0.1] }];
      break;
    case 'pulldown':
      a = mk(0, { R: { shFlex: 165, shAbd: 20, elbow: 8 }, L: { shAbd: 10 } });
      b = mk(0.45, { R: { shFlex: 20, shAbd: 20, elbow: 120 }, L: { shAbd: 10 } });
      props = (_j, f) => [{ kind: 'cable', from: [f.hand[1][0], 2.4, f.hand[1][2] + 0.1], hand: 'R', column: false }];
      break;
  }
  return { id: `kneel.${kind}`, secs: 3, keys: [a, b, { ...b, t: 0.55 }], contact: { kind: 'ground', on: 'knees', side: 'R' }, props, view: 40 };
}

// ——— Power and conditioning ———

export function jump(kind: 'squat' | 'box' | 'broad' | 'trapbar'): Pattern {
  const hang = kind === 'trapbar';
  const swing = (a: [number, number]): Partial<Key> => (hang ? { arms: [0, 2], both: { shAbd: 12 } } : { arms: a });
  const stand: Key = { t: 0, legs: [0, 0], ...swing([0, 6]) };
  const crouch: Key = { t: 0.28, pitch: 30, legs: [82, -30], ...swing([-45, -40]) };
  const off: Key = { t: 0.4, pitch: 2, legs: [0, 0], both: { ankle: -35, ...(hang ? { shAbd: 12 } : {}) }, ...swing([165, 170]), lift: 0.04 };
  const far = kind === 'broad' ? 1.1 : kind === 'box' ? 0.62 : 0;
  const top = kind === 'box' ? 0.5 : 0;
  const air: Key = {
    t: 0.55,
    legs: kind === 'squat' || hang ? [10, 0] : [75, -10],
    both: { ankle: -20, ...(hang ? { shAbd: 12 } : {}) },
    ...swing([120, 130]),
    lift: kind === 'box' ? 0.75 : 0.45,
    fwd: far * 0.55,
  };
  const land: Key = { t: 0.7, pitch: 28, legs: [80, -28], ...swing([60, 70]), lift: top, fwd: far };
  const settle: Key = { t: 0.88, legs: [0, 0], ...swing([0, 6]), lift: top, fwd: far };
  const keys = far ? [stand, crouch, off, air, land, settle, { ...settle, t: 0.95 }] : [stand, crouch, off, air, { ...land, t: 0.72 }, { ...settle, t: 0.9 }];
  return {
    id: `jump.${kind}`,
    secs: 2.6,
    keys,
    contact: { kind: 'ground' },
    props: () => [...(kind === 'box' ? [{ kind: 'box' as const, at: [0, 0.5, 0.58] as V3, size: [0.6, 0.5, 0.5] as V3 }] : []), ...(hang ? [{ kind: 'trapbar' as const }] : [])],
    view: 80,
  };
}

/** Running and walking on the spot: the figure stays put and the feet cycle beneath it. */
export function gait(kind: 'run' | 'jog' | 'sprint' | 'carry' | 'suitcase'): Pattern {
  const walk = kind === 'carry' || kind === 'suitcase';
  const s = kind === 'sprint' ? 1.3 : kind === 'jog' ? 0.75 : walk ? 0.55 : 1;
  const lean = kind === 'sprint' ? 12 : walk ? 0 : 6;
  const armsFor = (fwd: boolean): [number, number] => (walk ? [0, 4] : fwd ? [38 * s, 110] : [-34 * s, 50]);
  const strike = (lead: 'L' | 'R', t: number): Key => {
    const back = lead === 'L' ? 'R' : 'L';
    return {
      t,
      pitch: lean,
      [`leg${lead}`]: [26 * s, 18 * s],
      [`leg${back}`]: walk ? [-18, -24] : [-22 * s, -95 * s],
      [`arm${lead}`]: armsFor(false),
      [`arm${back}`]: armsFor(true),
      [lead]: { ankle: 10 },
      [back]: { ankle: walk ? -15 : -35 },
      both: { shAbd: walk ? 10 : 6 },
    } as Key;
  };
  const pass = (stance: 'L' | 'R', t: number): Key => {
    const swing = stance === 'L' ? 'R' : 'L';
    return {
      t,
      pitch: lean,
      [`leg${stance}`]: [2, -6],
      [`leg${swing}`]: walk ? [22, -30] : [62 * s, -40],
      [`arm${stance}`]: walk ? [0, 4] : [0, 80],
      [`arm${swing}`]: walk ? [0, 4] : [0, 80],
      [swing]: { ankle: 0 },
      both: { shAbd: walk ? 10 : 6 },
      lift: walk ? 0.01 : 0.04,
    } as Key;
  };
  return {
    id: `gait.${kind}`,
    secs: kind === 'sprint' ? 0.62 : kind === 'jog' ? 0.85 : walk ? 1.2 : 0.72,
    keys: [strike('L', 0), pass('L', 0.25), strike('R', 0.5), pass('R', 0.75)],
    contact: { kind: 'ground', slide: true },
    props: kind === 'carry' ? () => [{ kind: 'kettlebells' }] : kind === 'suitcase' ? () => [{ kind: 'kettlebell', hand: 'R' }] : undefined,
    view: 80,
  };
}

export function clean(kind: 'power' | 'hang' | 'pull' | 'highpull'): Pattern {
  const floor: Key = { t: 0, pitch: 45, legs: [72, -24], arms: [0, 2], both: { hipAbd: 8, shAbd: 8 }, pin: [['hands', 0.235, 'pitch']] };
  const knee: Key = { t: 0.2, pitch: 38, legs: [28, -8], arms: [0, 2], both: { hipAbd: 8, shAbd: 8 } };
  const ext: Key = { t: 0.38, pitch: -6, legs: [0, 0], arms: [0, 2], both: { hipAbd: 8, shAbd: 8, ankle: -28 } };
  const high: Key = { t: 0.5, pitch: -2, legs: [4, 0], both: { hipAbd: 8, shAbd: 82, shRot: 70, elbow: 105, ankle: -18 } };
  const rack: Key = { t: 0.62, pitch: 12, legs: [58, -28], both: { hipAbd: 14, hipRot: 16, ...HOLD.front } };
  const stand: Key = { t: 0.8, legs: [0, 0], both: { hipAbd: 10, ...HOLD.front } };
  const start = kind === 'hang' ? { ...knee, t: 0 } : floor;
  const keys =
    kind === 'pull'
      ? [floor, { ...knee, t: 0.25 }, { ...ext, t: 0.45 }, { ...ext, t: 0.55 }]
      : kind === 'highpull'
        ? [start, { ...ext, t: 0.3 }, { ...high, t: 0.42 }, { ...high, t: 0.5 }]
        : [start, ...(kind === 'hang' ? [] : [knee]), ext, high, rack, stand, { ...stand, t: 0.88 }];
  return {
    id: `clean.${kind}`,
    secs: kind === 'pull' || kind === 'highpull' ? 2.6 : 3.4,
    keys,
    contact: { kind: 'ground' },
    props: (j) => [{ kind: 'barbell', ...(j.hand[0][1] > mid(j.shoulder)[1] - 0.12 ? { at: rackBar(j, 'front') } : {}) }],
    view: 80,
  };
}

export function medball(kind: 'slam' | 'chest' | 'rotate' | 'woodchop' | 'pallof'): Pattern {
  switch (kind) {
    case 'slam': {
      const a: Key = { t: 0, pitch: -4, spine: -6, legs: [0, 0], arms: [172, 176], both: { ankle: -15, shAbd: 15 } };
      const b: Key = { t: 0.35, pitch: 48, legs: [62, -22], arms: [40, 40], both: { shAbd: 15 } };
      return { id: 'ball.slam', secs: 1.8, keys: [a, b, { ...b, t: 0.5 }], contact: { kind: 'ground' }, props: () => [{ kind: 'medball' }], view: 80 };
    }
    case 'chest': {
      const a: Key = { t: 0, pitch: 8, legL: [20, 10], legR: [-12, -12], R: { ankle: -15 }, arms: [25, 150], both: { shAbd: 25 }, pin: [['toeR', 0, 'thighR']] };
      const b: Key = { ...a, t: 0.3, pitch: 14, arms: [88, 90] };
      return { id: 'ball.chest', secs: 1.8, keys: [a, b, { ...b, t: 0.45 }], contact: { kind: 'ground', side: 'L' }, props: () => [{ kind: 'medball' }], view: 80 };
    }
    case 'rotate':
    case 'woodchop': {
      const chop = kind === 'woodchop';
      const a: Key = { t: 0, twist: 50, legs: [14, -8], arms: chop ? [150, 155] : [45, 75], both: { hipAbd: 14, shAbd: 8 } };
      const b: Key = { t: 0.4, twist: -45, legs: chop ? [40, -18] : [10, -6], pitch: chop ? 18 : 0, arms: chop ? [30, 30] : [60, 80], both: { hipAbd: 14, shAbd: 8 } };
      return {
        id: `ball.${kind}`,
        secs: 2.4,
        keys: [a, b, { ...b, t: 0.5 }],
        contact: { kind: 'ground' },
        props: () => (chop ? [{ kind: 'cable', from: [0.8, 2.2, 0.2] }] : [{ kind: 'medball' }]),
        view: 20,
      };
    }
    case 'pallof': {
      const a: Key = { t: 0, legs: [14, -8], arms: [25, 150], both: { hipAbd: 16, shAbd: 10 } };
      const b: Key = { ...a, t: 0.45, arms: [88, 88], both: { hipAbd: 16, shAbd: 5 } };
      return { id: 'ball.pallof', secs: 3, keys: [a, b, { ...b, t: 0.6 }], contact: { kind: 'ground' }, props: (_j, f) => [{ kind: 'cable', from: [1.1, 1.15, mid(f.shoulder)[2] + 0.1] }], view: 20 };
    }
  }
}

export function standingHold(kit: 'kettlebell'): Pattern {
  return {
    id: `hold.stand.${kit}`,
    secs: 4,
    hold: true,
    keys: [{ t: 0, legs: [0, 0], arms: [0, 2], both: { shAbd: 8, hipAbd: 6 } }],
    contact: { kind: 'ground' },
    props: () => [{ kind: kit, hand: 'R' }],
    view: 20,
  };
}
