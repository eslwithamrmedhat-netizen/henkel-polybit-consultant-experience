/**
 * BLOCK 1 — Weeks 1–4 · Base + Glutes
 * Source of truth: 16-Week-Build-Block-1.pdf (text extract in /source/block1-pdf.txt).
 *
 * Every `source` string below is verbatim from the PDF and is verified by
 * `src/program/validation.test.ts`. Do not edit prescriptions here without
 * changing the source document first.
 */
import {
  A,
  B,
  C,
  LIFT_HEADER,
  OFF,
  TITLES,
  day,
  ex,
  finalizeWeek,
  item,
  section,
  warmup,
  type SessionDraft,
} from './builders';
import type { Block, DecisionRule, Rule, StopRule, WarmupTrack, Workout } from './types';

/* ───────────────────────────── principles ───────────────────────────── */

export const BLOCK1_PRINCIPLES: Rule[] = [
  {
    id: 'week',
    title: 'The week.',
    body: "Mon upper push + night session · Tue lower hinge (heavy deadlift) · Wed upper pull + night session · Thu lower squat (front squat held light) · Fri off · Sat long day · Sun off. Night sessions sit on upper days so your legs are fresh for them; lower days get a clean night's recovery.",
  },
  {
    id: 'lifting',
    title: 'Lifting, 40 minutes.',
    body: 'Warm-up track (5) → power (5) → A superset: the main lift paired with a helper movement done in its rest — Pallof press with deadlifts, Y-raises with pull-ups, glute bridges with front squats (15) → B superset (12) → short C finisher (3). Block 1 methods: heavy 5s on deadlift, pull-up and the held front squat; tempo and pauses everywhere else. Every hypertrophy set stops 1–3 reps short of failure.',
  },
  {
    id: 'chest',
    title: 'Chest is hypertrophy only.',
    body: 'No strength work on bench. Monday runs moderate loads with slow eccentrics, chest-focused supersets and real tension — the goal is the chest doing the work, not the number on the bar.',
  },
  {
    id: 'arms',
    title: 'No arm work.',
    body: 'No curls, no pushdowns, no extensions anywhere. Arms get what the compound pulling and pressing gives them.',
  },
  {
    id: 'power',
    title: 'Power — once a week for cleans, and no throws, slams or swings.',
    body: 'Mon: plyo push-ups. Tue: clean pulls and broad jumps. Wed: power cleans, hang and floor alternating. Thu: nothing this block — the glute activation is the prime, and assisted jumps return only if the quad test passes.',
  },
  {
    id: 'glutes',
    title: 'Glutes are the emphasis.',
    body: 'Hip thrusts, B-stance work, kickbacks, back extensions and the sled all show up on purpose. Chest and shoulders/upper back get their emphasis in Blocks 2 and 3.',
  },
  {
    id: 'shoulder',
    title: 'Shoulder rules.',
    body: 'DB and landmine pressing only. No HSPU, snatch, overhead squat, jerk or wall walk anywhere. Handstand walk is the single exception and runs under its own rule below. The overhead track runs in the Mon and Wed warm-ups and again before the Saturday session. Week 4 re-tests overhead with a light seated DB press — that result decides whether Block 2 adds an overhead press.',
  },
  {
    id: 'quad',
    title: 'Quad rules.',
    body: 'Front squat stays the A-lift at 55–65%, tempo 32X1, no progression. Quad and hip-flexor length work runs Tue, Thu and Sat. Stop rule on every squat day: pain above 3/10 means goblet squats for the rest of that session and a repeat of the load next week. Week 4 re-tests at 70% × 3 at normal tempo.',
  },
  {
    id: 'night',
    title: 'Night sessions, Mon & Wed, ~30 minutes.',
    body: 'Eight minutes of skill progression, then one scored piece of 20 minutes. Monday is gymnastics-led — pull-ups, chest-to-bar, push-ups, handstand walk, rope, with ski and double-unders woven in. Wednesday is machine-led — row and ski, with toes-to-bar, burpees, double-unders and shuttles woven in. The two nights never share a gymnastics movement in the same week.',
  },
  {
    id: 'hsw',
    title: 'Handstand walk.',
    body: "In, because you love it — but it is an inverted overhead load on a shoulder that still can't do HSPU, so it runs on a rule: 10m segments only, skill-first in the warm-up slot, one short attempt per round inside a piece, and pain above 2/10 or next-morning soreness means wall-facing holds only until the week-4 re-test. How it tolerates HSW across the block is itself information for that re-test.",
  },
  {
    id: 'saturday',
    title: 'Saturday, 45–60 minutes.',
    body: 'A named long workout every week, never repeated. Block 1 rotates sled-and-carry → gymnastics-and-row → run-based → the week-4 2k row re-test. KB swings are subbed out of everything. Three of these come back as re-tests in Block 4.',
  },
  {
    id: 'machines',
    title: 'Machines.',
    body: 'Row and ski only. No bike anywhere in the program.',
  },
  {
    id: 'eating',
    title: 'Eating.',
    body: "Maintenance. That's what lets the A-lifts climb across the block — if loads drop two sessions running, eat more, not less.",
  },
];

/* ───────────────────────────── warm-up tracks ───────────────────────────── */

export const WARMUP_TRACKS: WarmupTrack[] = [
  {
    id: 'overhead',
    name: 'Overhead track',
    minutes: 5,
    days: 'Mon, Wed, Sat',
    source:
      'OVERHEAD TRACK (5 min) — Foam-roller thoracic extension ×10 · Lat stretch on rack 30s/side · Wall Slide ×10 · Banded External Rotation ×15/side · Serratus Push-Up ×10 · Band Pull-Apart ×20',
    items: [
      item('oh-1', 'Foam-roller thoracic extension', '×10'),
      item('oh-2', 'Lat stretch on rack', '30s/side'),
      item('oh-3', 'Wall Slide', '×10'),
      item('oh-4', 'Banded External Rotation', '×15/side'),
      item('oh-5', 'Serratus Push-Up', '×10'),
      item('oh-6', 'Band Pull-Apart', '×20'),
    ],
  },
  {
    id: 'quad',
    name: 'Quad & hip-flexor length',
    minutes: 3,
    days: 'Tue, Thu, Sat',
    source:
      'QUAD & HIP-FLEXOR LENGTH (3 min) — Couch Stretch 60s/side · Reverse Nordic ×8 (slow) · 90/90 Hip Switch ×6/side',
    items: [
      item('q-1', 'Couch Stretch', '60s/side'),
      item('q-2', 'Reverse Nordic', '×8 (slow)'),
      item('q-3', '90/90 Hip Switch', '×6/side'),
    ],
  },
  {
    id: 'glute',
    name: 'Glute activation',
    minutes: 3,
    days: 'Thu, mandatory',
    source:
      'GLUTE ACTIVATION (3 min, mandatory) — Banded Glute Bridge ×15 (2s squeeze) · Clamshell ×15/side · Monster Walk ×10/side · Goblet Squat Hold 30s',
    items: [
      item('g-1', 'Banded Glute Bridge', '×15 (2s squeeze)'),
      item('g-2', 'Clamshell', '×15/side'),
      item('g-3', 'Monster Walk', '×10/side'),
      item('g-4', 'Goblet Squat Hold', '30s'),
    ],
  },
  {
    id: 'glute-short',
    name: 'Short glute activation',
    days: 'Tue, short version',
    source: 'short glute activation: Banded Glute Bridge ×15, Monster Walk ×10/side.',
    items: [item('gs-1', 'Banded Glute Bridge', '×15'), item('gs-2', 'Monster Walk', '×10/side')],
  },
];

export const WARMUP_NOTE =
  "These are not optional and not decorative. They are the rehab plan for the shoulder and the quads, and they're where the week-4 re-tests get decided.";

/* ───────────────────────────── stop rules ───────────────────────────── */

export const STOP_RULES: StopRule[] = [
  {
    id: 'quad',
    title: 'QUAD STOP RULE',
    threshold: 3,
    area: 'Knee or quad pain',
    action:
      "finish the day on goblet squats, and repeat this week's load next week.",
    source:
      "STOP RULE: knee or quad pain above 3/10 at any point → finish the day on goblet squats, and repeat this week's load next week.",
  },
  {
    id: 'hsw',
    title: 'SHOULDER RULE',
    threshold: 2,
    area: 'Shoulder pain',
    action: 'wall-facing holds only for the rest of the session.',
    source: 'Shoulder rule: pain above 2/10 → wall-facing holds only for the rest of the session.',
  },
];

/* ───────────────────────────── decision rules ───────────────────────────── */

export const DECISION_RULES: DecisionRule[] = [
  {
    id: 'overhead',
    title: 'Overhead re-test (Mon, Week 4).',
    body: 'Pass → Block 2 adds a seated neutral-grip DB press as B1 on push day and starts a graded overhead progression. Fail → landmine stays the only overhead-ish movement, and the physio appointment stops being optional.',
  },
  {
    id: 'quad',
    title: 'Quad re-test (Thu, Week 4).',
    body: 'No escalation after 70% × 3 → Block 2 progresses front squat to 68–75% with waves, and adds band-assisted jumps as the Thursday power prime. Escalation → front squat holds at 60% tempo for another block, box squat takes over as the squat-day A-lift, and sled sprints stay shelved.',
  },
  {
    id: 'engine',
    title: '2k row (Sat, Week 4).',
    body: "Your engine baseline. Block 2's Wednesday night intervals are set off this split.",
  },
  {
    id: 'running',
    title: 'Running.',
    body: "If the Jerry run left calves and achilles quiet, Block 2's run day goes to ~4 km total inside a hero WOD. If not, it stays at two miles.",
  },
  {
    id: 'preview',
    title: 'Block 2 preview.',
    body: "Weeks 5–8: wave protocols on the A-lifts (6/4/2 × 2), chest emphasis, trains straight through Christmas, deload and re-tests in Week 8. Send me the four re-test results and how the block actually felt, and I'll build it.",
  },
];

/* ───────────────────────────── shared warm-ups ───────────────────────────── */

const WU = {
  mon: warmup('Warm-up: Overhead track (5 min), then 10 easy push-ups.', ['overhead'], [
    item('pu', 'Easy push-ups', '10'),
  ]),
  tue: warmup(
    'Warm-up: Quad & hip-flexor length (3 min) + short glute activation: Banded Glute Bridge ×15, Monster Walk ×10/side.',
    ['quad', 'glute-short'],
  ),
  wed: warmup('Warm-up: Overhead track (5 min) + Scap Pull-Up ×10 · Dead Hang 30s.', ['overhead'], [
    item('scap', 'Scap Pull-Up', '×10'),
    item('hang', 'Dead Hang', '30s'),
  ]),
  thu: warmup('Warm-up: Glute activation (3 min, mandatory) + Quad & hip-flexor length (3 min).', [
    'glute',
    'quad',
  ]),
  sat: warmup(
    'Warm-up: Overhead track (5 min) + Quad & hip-flexor length (3 min) + 5 min easy row/ski build.',
    ['overhead', 'quad'],
    [item('build', 'Easy row/ski build', '5 min')],
  ),
  night: warmup('Warm-up: 3 min easy build on row or ski, then the skill work.', [], [
    item('build', 'Easy build on row or ski', '3 min'),
  ]),
};

const NIGHT_GYM = 'NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)';
const NIGHT_MACHINE = 'NIGHT SESSION · MACHINE-LED · ~30 MIN (8 skill + 20 piece)';

function lift(
  shortName: string,
  w: SessionDraft['warmup'],
  sections: SessionDraft['sections'],
  extra: Partial<SessionDraft> = {},
): SessionDraft {
  return {
    kind: 'lift',
    slot: 'AM',
    header: LIFT_HEADER,
    shortName,
    durationMin: 40,
    warmup: w,
    sections,
    stopRules: [],
    ...extra,
  };
}

function night(
  header: string,
  shortName: string,
  skill: NonNullable<SessionDraft['skill']>,
  workout: Workout,
  extra: Partial<SessionDraft> = {},
): SessionDraft {
  return {
    kind: 'night',
    slot: 'PM',
    header,
    shortName,
    durationMin: 30,
    warmup: WU.night,
    sections: [],
    skill,
    workout,
    stopRules: [],
    ...extra,
  };
}

function long(header: string, flavor: string, workout: Workout, extra: Partial<SessionDraft> = {}): SessionDraft {
  return {
    kind: 'long',
    slot: 'AM',
    header,
    shortName: workout.name,
    durationMin: 60,
    flavor,
    warmup: WU.sat,
    sections: [],
    workout,
    stopRules: [],
    ...extra,
  };
}

/* ═════════════════════════════ WEEK 1 — ESTABLISH ═════════════════════════════ */

const week1 = finalizeWeek(1, 'ESTABLISH', [
  day('MON', {
    title: 'UPPER · Push',
    focus: 'UPPER',
    pattern: 'Push',
    sessions: [
      lift(
        'UPPER · PUSH',
        WU.mon,
        [
          section(
            'power',
            TITLES.powerPlyo,
            [
              ex('Plyo Push-Up (hands on box) 4 × 3 — fast off the box, rest 45s', {
                name: 'Plyo Push-Up (hands on box)',
                key: 'plyo-push-up',
                sets: 4,
                reps: '3',
                notes: 'fast off the box',
                rest: '45s',
                log: 'reps',
                power: true,
              }),
            ],
            { restSec: 45 },
          ),
          A([
            ex('A1 DB Bench Press 3010 · 4 × 10–12 — moderate load, chest doing the work, RPE 8', {
              label: 'A1',
              name: 'DB Bench Press',
              key: 'db-bench-press',
              tempo: '3010',
              sets: 4,
              reps: '10–12',
              load: 'moderate load',
              notes: 'chest doing the work',
              rpe: '8',
              log: 'lift',
              kpi: 'bench',
            }),
            ex('A2 Low-to-High Cable Fly 2011 · 4 × 12–15 — 1s squeeze at the top', {
              label: 'A2',
              name: 'Low-to-High Cable Fly',
              key: 'low-high-cable-fly',
              tempo: '2011',
              sets: 4,
              reps: '12–15',
              notes: '1s squeeze at the top',
              log: 'lift',
            }),
          ]),
          B([
            ex('B1 Half-Kneeling Landmine Press 31X1 · 3 × 8/arm', {
              label: 'B1',
              name: 'Half-Kneeling Landmine Press',
              key: 'landmine-press',
              tempo: '31X1',
              sets: 3,
              reps: '8/arm',
              log: 'lift',
            }),
            ex('B2 Deficit Push-Up 21X1 · 3 × 10–12 — hands on plates, chest to the floor', {
              label: 'B2',
              name: 'Deficit Push-Up',
              key: 'deficit-push-up',
              tempo: '21X1',
              sets: 3,
              reps: '10–12',
              notes: 'hands on plates, chest to the floor',
              log: 'reps',
            }),
          ]),
          C(
            [
              ex('C DB Lateral Raise 3 × 15 → Rear-Delt Fly 3 × 15 (20s rest)', {
                label: 'C',
                name: 'DB Lateral Raise',
                key: 'db-lateral-raise',
                sets: 3,
                reps: '15',
                log: 'lift',
              }),
              ex('C DB Lateral Raise 3 × 15 → Rear-Delt Fly 3 × 15 (20s rest)', {
                name: 'Rear-Delt Fly',
                key: 'rear-delt-fly',
                sets: 3,
                reps: '15',
                rest: '20s',
                log: 'lift',
              }),
            ],
            20,
          ),
        ],
        {
          coachNote:
            'No strength work on bench — this is pure chest hypertrophy. Load is whatever lets you feel the chest for every rep, not what you can move. Landmine replaces every overhead press this block.',
        },
      ),
      night(
        NIGHT_GYM,
        'GYMNASTICS',
        {
          id: 'w1-mon-skill',
          name: 'Handstand Walk',
          minutes: 8,
          description:
            'Wall-facing hold 3 × 30s, then 6–8 attempts at 10m. Kick up, walk, bail safely. Log your best unbroken distance. Shoulder rule: pain above 2/10 → wall-facing holds only for the rest of the session.',
          logPrompt: 'Log your best unbroken distance.',
          logFields: [{ id: 'distance', label: 'BEST UNBROKEN', unit: 'm', kind: 'number' }],
          kpi: 'hsw',
          hsw: true,
          source:
            'SKILL — Handstand Walk (8 min): Wall-facing hold 3 × 30s, then 6–8 attempts at 10m. Kick up, walk, bail safely. Log your best unbroken distance. Shoulder rule: pain above 2/10 → wall-facing holds only for the rest of the session.',
        },
        {
          id: 'four-way',
          name: 'FOUR-WAY',
          format: '20-min AMRAP',
          scoreType: 'rounds_reps',
          scoreLabel: 'SCORE: rounds + reps',
          lines: [
            '10 Pull-Up',
            '15 Push-Up',
            '10m Handstand Walk (sub: 3 wall-facing shoulder taps/side)',
            '250m Ski',
            '30 Double-Unders',
          ],
          substitution: '3 wall-facing shoulder taps/side',
          note: 'Gymnastics-led, legs light. The HSW is one 10m attempt per round — if it breaks down after round 3, take the sub and keep moving.',
          clock: { type: 'countdown', seconds: 20 * 60 },
          benchmark: true,
          source: '"FOUR-WAY" — 20-min AMRAP · SCORE: rounds + reps',
        },
        { stopRules: ['hsw'] },
      ),
    ],
  }),
  day('TUE', {
    title: 'LOWER · Hinge',
    focus: 'LOWER',
    pattern: 'Hinge',
    sessions: [
      lift(
        'LOWER · HINGE',
        WU.tue,
        [
          section('power', TITLES.powerPulls, [
            ex('Clean Pull 4 × 3 @ 70% of clean + Broad Jump 4 × 3 (alternate; stick every landing)', {
              name: 'Clean Pull',
              key: 'clean-pull',
              sets: 4,
              reps: '3',
              percentage: '70% of clean',
              notes: 'alternate; stick every landing',
              log: 'load',
              power: true,
            }),
            ex('Clean Pull 4 × 3 @ 70% of clean + Broad Jump 4 × 3 (alternate; stick every landing)', {
              name: 'Broad Jump',
              key: 'broad-jump',
              sets: 4,
              reps: '3',
              notes: 'stick every landing',
              log: 'distance',
              power: true,
              kpi: 'broadjump',
            }),
          ]),
          A(
            [
              ex('A1 Deadlift · 5 × 5 @ 72% · rest 2:30', {
                label: 'A1',
                name: 'Deadlift',
                key: 'deadlift',
                sets: 5,
                reps: '5',
                percentage: '72%',
                rest: '2:30',
                log: 'lift',
                kpi: 'deadlift',
              }),
              ex('A2 Half-Kneeling Pallof Press · 5 × 8/side — in the deadlift rest, light band', {
                label: 'A2',
                name: 'Half-Kneeling Pallof Press',
                key: 'pallof-press',
                sets: 5,
                reps: '8/side',
                notes: 'in the deadlift rest, light band',
                log: 'check',
              }),
            ],
            150,
          ),
          B([
            ex('B1 Barbell Hip Thrust 21X1 · 3 × 10 (1s squeeze at the top)', {
              label: 'B1',
              name: 'Barbell Hip Thrust',
              key: 'hip-thrust',
              tempo: '21X1',
              sets: 3,
              reps: '10',
              notes: '1s squeeze at the top',
              log: 'lift',
            }),
            ex('B2 DB Romanian Deadlift 40X0 · 3 × 8', {
              label: 'B2',
              name: 'DB Romanian Deadlift',
              key: 'db-rdl',
              tempo: '40X0',
              sets: 3,
              reps: '8',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Cable Glute Kickback 2 × 15/side → Copenhagen Plank 2 × 20s/side', {
              label: 'C',
              name: 'Cable Glute Kickback',
              key: 'cable-glute-kickback',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Glute Kickback 2 × 15/side → Copenhagen Plank 2 × 20s/side', {
              name: 'Copenhagen Plank',
              key: 'copenhagen-plank',
              sets: 2,
              reps: '20s/side',
              log: 'hold',
            }),
          ]),
        ],
        {
          coachNote:
            "Glutes are the Block 1 emphasis — the hip thrust and kickback aren't filler. Deadlift is unrestricted: this is where you push.",
        },
      ),
    ],
  }),
  day('WED', {
    title: 'UPPER · Pull',
    focus: 'UPPER',
    pattern: 'Pull',
    sessions: [
      lift(
        'UPPER · PULL',
        WU.wed,
        [
          section(
            'power',
            TITLES.powerCleans,
            [
              ex('Hang Power Clean · 5 × 2 @ 60–65% — fast elbows, rest 60s', {
                name: 'Hang Power Clean',
                key: 'hang-power-clean',
                sets: 5,
                reps: '2',
                percentage: '60–65%',
                notes: 'fast elbows',
                rest: '60s',
                log: 'load',
                power: true,
                kpi: 'clean',
              }),
            ],
            { restSec: 60 },
          ),
          A(
            [
              ex('A1 Weighted Pull-Up · 5 × 5 — RPE 7, 2 in reserve · rest 2:00', {
                label: 'A1',
                name: 'Weighted Pull-Up',
                key: 'weighted-pull-up',
                sets: 5,
                reps: '5',
                rpe: '7',
                notes: '2 in reserve',
                rest: '2:00',
                log: 'lift',
                kpi: 'pullup',
              }),
              ex('A2 Incline DB Y-Raise · 5 × 10 — light, in the rest; lower traps and cuff', {
                label: 'A2',
                name: 'Incline DB Y-Raise',
                key: 'incline-y-raise',
                sets: 5,
                reps: '10',
                load: 'light',
                notes: 'in the rest; lower traps and cuff',
                log: 'lift',
              }),
            ],
            120,
          ),
          B([
            ex('B1 Chest-Supported DB Row 31X1 · 3 × 8–10', {
              label: 'B1',
              name: 'Chest-Supported DB Row',
              key: 'cs-db-row',
              tempo: '31X1',
              sets: 3,
              reps: '8–10',
              log: 'lift',
            }),
            ex('B2 Half-Kneeling SA Lat Pulldown 2011 · 3 × 10/arm', {
              label: 'B2',
              name: 'Half-Kneeling SA Lat Pulldown',
              key: 'sa-lat-pulldown',
              tempo: '2011',
              sets: 3,
              reps: '10/arm',
              log: 'lift',
            }),
          ]),
          C(
            [
              ex('C Straight-Arm Pulldown 3 × 15 → Band Pull-Apart 3 × 25 (20s rest)', {
                label: 'C',
                name: 'Straight-Arm Pulldown',
                key: 'straight-arm-pulldown',
                sets: 3,
                reps: '15',
                log: 'lift',
              }),
              ex('C Straight-Arm Pulldown 3 × 15 → Band Pull-Apart 3 × 25 (20s rest)', {
                name: 'Band Pull-Apart',
                key: 'band-pull-apart',
                sets: 3,
                reps: '25',
                rest: '20s',
                log: 'check',
              }),
            ],
            20,
          ),
        ],
        { coachNote: 'The only clean day of the week. Pulling is your safest place to push — use it.' },
      ),
      night(
        NIGHT_MACHINE,
        'MACHINES',
        {
          id: 'w1-wed-skill',
          name: 'Rowing stroke rate',
          minutes: 8,
          description:
            '4 × 2 min at 20 / 24 / 28 / 24 spm holding the SAME split across all four. Log the split you held.',
          logPrompt: 'Log the split you held.',
          logFields: [{ id: 'split', label: 'SPLIT HELD', unit: '/500m', kind: 'split' }],
          kpi: 'rowsplit',
          source:
            'SKILL — Rowing stroke rate (8 min): 4 × 2 min at 20 / 24 / 28 / 24 spm holding the SAME split across all four. Log the split you held.',
        },
        {
          id: 'five-by-four',
          name: 'FIVE BY FOUR',
          format: '5 rounds, rest 1:00 (~20 min)',
          scoreType: 'slowest_round',
          scoreLabel: 'SCORE: slowest round',
          lines: ['400m Row', '12 Toes-to-Bar', '30 Double-Unders'],
          note: 'Your worst round is the score — pace for even, not for a hero round 1.',
          scoreParts: 5,
          clock: { type: 'stopwatch' },
          benchmark: true,
          source: '"FIVE BY FOUR" — 5 rounds, rest 1:00 (~20 min) · SCORE: slowest round',
        },
      ),
    ],
  }),
  day('THU', {
    title: 'LOWER · Squat',
    focus: 'LOWER',
    pattern: 'Squat',
    sessions: [
      lift(
        'LOWER · SQUAT',
        WU.thu,
        [
          section('power', TITLES.powerNone, [], {
            text: 'None this block — the glute activation is the prime. (Band-assisted jumps return only if the week-4 quad test passes.)',
          }),
          A(
            [
              ex('A1 Front Squat 32X1 · 4 × 5 @ 55% · rest 2:00 — 3s down, 2s pause, drive, 1s top', {
                label: 'A1',
                name: 'Front Squat',
                key: 'front-squat',
                tempo: '32X1',
                sets: 4,
                reps: '5',
                percentage: '55%',
                rest: '2:00',
                notes: '3s down, 2s pause, drive, 1s top',
                log: 'lift',
                kpi: 'frontsquat',
                stopRule: 'quad',
              }),
              ex('A2 Banded Glute Bridge · 4 × 10 (2s squeeze) — in the rest, keeps the hips switched on', {
                label: 'A2',
                name: 'Banded Glute Bridge',
                key: 'banded-glute-bridge',
                sets: 4,
                reps: '10',
                notes: '(2s squeeze) — in the rest, keeps the hips switched on',
                log: 'check',
              }),
            ],
            120,
          ),
          B([
            ex('B1 Dual-KB Sumo Squat 30X1 · 3 × 10', {
              label: 'B1',
              name: 'Dual-KB Sumo Squat',
              key: 'kb-sumo-squat',
              tempo: '30X1',
              sets: 3,
              reps: '10',
              log: 'lift',
            }),
            ex('B2 B-Stance Hip Thrust 21X1 · 3 × 10/side', {
              label: 'B2',
              name: 'B-Stance Hip Thrust',
              key: 'b-stance-hip-thrust',
              tempo: '21X1',
              sets: 3,
              reps: '10/side',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 15', {
              label: 'C',
              name: 'Cable Abductor',
              key: 'cable-abductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 15', {
              name: 'Adductor',
              key: 'adductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 15', {
              name: 'Standing Calf Raise',
              key: 'standing-calf-raise',
              sets: 2,
              reps: '15',
              log: 'lift',
            }),
          ]),
        ],
        {
          stopRules: ['quad'],
          coachNote:
            "STOP RULE: knee or quad pain above 3/10 at any point → finish the day on goblet squats, and repeat this week's load next week. The front squat is held here on purpose; nothing progresses until the week-4 test.",
        },
      ),
    ],
  }),
  OFF('FRI'),
  day('SAT', {
    title: 'LONG DAY',
    focus: 'LONG',
    sessions: [
      long('LONG SESSION · 45–60 MIN · Sled & carry flavor · no running', 'Sled & carry flavor · no running', {
        id: 'the-yard',
        name: 'THE YARD',
        format: 'FOR TIME, cap 50',
        scoreType: 'time',
        scoreLabel: 'SCORE: time',
        capMin: 50,
        lines: [
          '5 rounds:',
          '500m Ski',
          '50m Sled Push (moderate-heavy)',
          '100m Farmers Carry',
          '25 Wall Ball',
          '15 Burpee',
          '500m Row',
        ],
        target: 'Should land 42–48 min.',
        note: 'Hyrox stations with the runs swapped for machines. Should land 42–48 min. Sled load: heavy enough that round 5 is a grind, light enough that you never stall.',
        clock: { type: 'fortime', capSec: 50 * 60 },
        benchmark: true,
        source: '"THE YARD" — FOR TIME, cap 50 · SCORE: time',
      }),
    ],
  }),
  OFF('SUN'),
]);

/* ═════════════════════════════ WEEK 2 — BUILD ═════════════════════════════ */

const week2 = finalizeWeek(2, 'BUILD', [
  day('MON', {
    title: 'UPPER · Push',
    focus: 'UPPER',
    pattern: 'Push',
    sessions: [
      lift('UPPER · PUSH', WU.mon, [
        section(
          'power',
          TITLES.powerPlyo,
          [
            ex('Band-Resisted Speed Push-Up 4 × 5 — explode, rest 45s', {
              name: 'Band-Resisted Speed Push-Up',
              key: 'band-speed-push-up',
              sets: 4,
              reps: '5',
              notes: 'explode',
              rest: '45s',
              log: 'reps',
              power: true,
            }),
          ],
          { restSec: 45 },
        ),
        A([
          ex('A1 DB Bench Press 3010 · 4 × 10–12 — + load vs W1, same tension', {
            label: 'A1',
            name: 'DB Bench Press',
            key: 'db-bench-press',
            tempo: '3010',
            sets: 4,
            reps: '10–12',
            load: '+ load vs W1',
            notes: 'same tension',
            log: 'lift',
            kpi: 'bench',
          }),
          ex('A2 Low-to-High Cable Fly 2011 · 4 × 15', {
            label: 'A2',
            name: 'Low-to-High Cable Fly',
            key: 'low-high-cable-fly',
            tempo: '2011',
            sets: 4,
            reps: '15',
            log: 'lift',
          }),
        ]),
        B([
          ex('B1 Half-Kneeling Landmine Press 31X1 · 3 × 8/arm — + load', {
            label: 'B1',
            name: 'Half-Kneeling Landmine Press',
            key: 'landmine-press',
            tempo: '31X1',
            sets: 3,
            reps: '8/arm',
            load: '+ load',
            log: 'lift',
          }),
          ex('B2 Deficit Push-Up 21X1 · 3 × 12', {
            label: 'B2',
            name: 'Deficit Push-Up',
            key: 'deficit-push-up',
            tempo: '21X1',
            sets: 3,
            reps: '12',
            log: 'reps',
          }),
        ]),
        C(
          [
            ex('C Cable Lateral Raise 3 × 15/arm → Face Pull 3 × 20 (20s rest)', {
              label: 'C',
              name: 'Cable Lateral Raise',
              key: 'cable-lateral-raise',
              sets: 3,
              reps: '15/arm',
              log: 'lift',
            }),
            ex('C Cable Lateral Raise 3 × 15/arm → Face Pull 3 × 20 (20s rest)', {
              name: 'Face Pull',
              key: 'face-pull',
              sets: 3,
              reps: '20',
              rest: '20s',
              log: 'lift',
            }),
          ],
          20,
        ),
      ]),
      night(
        NIGHT_GYM,
        'GYMNASTICS',
        {
          id: 'w2-mon-skill',
          name: 'Double-Unders',
          minutes: 8,
          description: 'unbroken ladder 10 · 20 · 30 · 40 · 50 · 60, rest as needed. Log the highest clean rung.',
          logPrompt: 'Log the highest clean rung.',
          logFields: [{ id: 'rung', label: 'HIGHEST CLEAN RUNG', unit: 'DU', kind: 'number' }],
          kpi: 'du',
          source:
            'SKILL — Double-Unders (8 min): unbroken ladder 10 · 20 · 30 · 40 · 50 · 60, rest as needed. Log the highest clean rung.',
        },
        {
          id: 'every-four',
          name: 'EVERY FOUR',
          format: 'every 4:00 × 5 (20 min)',
          scoreType: 'total_reps',
          scoreLabel: 'SCORE: total double-unders',
          lines: [
            '12 Chest-to-Bar Pull-Up',
            '20 Push-Up',
            '200m Row',
            'then max Double-Unders in the remaining time',
          ],
          note: 'The faster the first three, the more rope you get. Score is the DU total across all 5 windows.',
          scoreParts: 5,
          clock: { type: 'intervals', rounds: 5, workSec: 240, restSec: 0 },
          benchmark: true,
          source: '"EVERY FOUR" — every 4:00 × 5 (20 min) · SCORE: total double-unders',
        },
      ),
    ],
  }),
  day('TUE', {
    title: 'LOWER · Hinge',
    focus: 'LOWER',
    pattern: 'Hinge',
    sessions: [
      lift('LOWER · HINGE', WU.tue, [
        section('power', TITLES.powerPulls, [
          ex('High Pull 4 × 3 @ 60% of clean + Broad Jump 4 × 3', {
            name: 'High Pull',
            key: 'high-pull',
            sets: 4,
            reps: '3',
            percentage: '60% of clean',
            log: 'load',
            power: true,
          }),
          ex('High Pull 4 × 3 @ 60% of clean + Broad Jump 4 × 3', {
            name: 'Broad Jump',
            key: 'broad-jump',
            sets: 4,
            reps: '3',
            log: 'distance',
            power: true,
            kpi: 'broadjump',
          }),
        ]),
        A(
          [
            ex('A1 Deadlift · 5 × 5 @ 75% · rest 2:30', {
              label: 'A1',
              name: 'Deadlift',
              key: 'deadlift',
              sets: 5,
              reps: '5',
              percentage: '75%',
              rest: '2:30',
              log: 'lift',
              kpi: 'deadlift',
            }),
            ex('A2 Bird Dog (2s hold) · 5 × 6/side — in the rest', {
              label: 'A2',
              name: 'Bird Dog (2s hold)',
              key: 'bird-dog',
              sets: 5,
              reps: '6/side',
              notes: 'in the rest',
              log: 'check',
            }),
          ],
          150,
        ),
        B([
          ex('B1 Barbell Hip Thrust 21X1 · 3 × 10 — + load', {
            label: 'B1',
            name: 'Barbell Hip Thrust',
            key: 'hip-thrust',
            tempo: '21X1',
            sets: 3,
            reps: '10',
            load: '+ load',
            log: 'lift',
          }),
          ex('B2 DB Romanian Deadlift 40X0 · 3 × 8 — + load', {
            label: 'B2',
            name: 'DB Romanian Deadlift',
            key: 'db-rdl',
            tempo: '40X0',
            sets: 3,
            reps: '8',
            load: '+ load',
            log: 'lift',
          }),
        ]),
        C([
          ex('C 45° Back Extension (glute-biased, rounded upper back) 2 × 15 → Copenhagen Plank 2 × 25s/side', {
            label: 'C',
            name: '45° Back Extension',
            key: 'back-extension',
            sets: 2,
            reps: '15',
            notes: 'glute-biased, rounded upper back',
            log: 'reps',
          }),
          ex('C 45° Back Extension (glute-biased, rounded upper back) 2 × 15 → Copenhagen Plank 2 × 25s/side', {
            name: 'Copenhagen Plank',
            key: 'copenhagen-plank',
            sets: 2,
            reps: '25s/side',
            log: 'hold',
          }),
        ]),
      ]),
    ],
  }),
  day('WED', {
    title: 'UPPER · Pull',
    focus: 'UPPER',
    pattern: 'Pull',
    sessions: [
      lift('UPPER · PULL', WU.wed, [
        section('power', TITLES.powerCleans, [
          ex('Power Clean (from floor) · 5 × 2 @ 65–70%', {
            name: 'Power Clean (from floor)',
            key: 'power-clean',
            sets: 5,
            reps: '2',
            percentage: '65–70%',
            log: 'load',
            power: true,
            kpi: 'clean',
          }),
        ]),
        A(
          [
            ex('A1 Weighted Pull-Up · 5 × 5 — + load vs W1 · rest 2:00', {
              label: 'A1',
              name: 'Weighted Pull-Up',
              key: 'weighted-pull-up',
              sets: 5,
              reps: '5',
              load: '+ load vs W1',
              rest: '2:00',
              log: 'lift',
              kpi: 'pullup',
            }),
            ex('A2 Prone Incline Y-Raise · 5 × 12 — in the rest', {
              label: 'A2',
              name: 'Prone Incline Y-Raise',
              key: 'prone-incline-y-raise',
              sets: 5,
              reps: '12',
              notes: 'in the rest',
              log: 'lift',
            }),
          ],
          120,
        ),
        B([
          ex('B1 Chest-Supported DB Row 31X1 · 3 × 10 — + load', {
            label: 'B1',
            name: 'Chest-Supported DB Row',
            key: 'cs-db-row',
            tempo: '31X1',
            sets: 3,
            reps: '10',
            load: '+ load',
            log: 'lift',
          }),
          ex('B2 Half-Kneeling SA Lat Pulldown 2011 · 3 × 12/arm', {
            label: 'B2',
            name: 'Half-Kneeling SA Lat Pulldown',
            key: 'sa-lat-pulldown',
            tempo: '2011',
            sets: 3,
            reps: '12/arm',
            log: 'lift',
          }),
        ]),
        C([
          ex('C Straight-Arm Pulldown 3 × 15 → Dead Hang 3 × 30s', {
            label: 'C',
            name: 'Straight-Arm Pulldown',
            key: 'straight-arm-pulldown',
            sets: 3,
            reps: '15',
            log: 'lift',
          }),
          ex('C Straight-Arm Pulldown 3 × 15 → Dead Hang 3 × 30s', {
            name: 'Dead Hang',
            key: 'dead-hang',
            sets: 3,
            reps: '30s',
            log: 'hold',
          }),
        ]),
      ]),
      night(
        NIGHT_MACHINE,
        'MACHINES',
        {
          id: 'w2-wed-skill',
          name: 'Ski technique',
          minutes: 8,
          description: '4 × 1 min on hip-hinge drive, rest 1 min; then 2 × 250m at a target split. Log the split.',
          logPrompt: 'Log the split.',
          logFields: [{ id: 'split', label: 'SKI SPLIT', unit: '/500m', kind: 'split' }],
          kpi: 'ski',
          source:
            'SKILL — Ski technique (8 min): 4 × 1 min on hip-hinge drive, rest 1 min; then 2 × 250m at a target split. Log the split.',
        },
        {
          id: 'ski-row-battle',
          name: 'SKI / ROW BATTLE',
          format: '14 × 1:00, 30s transition (21 min)',
          scoreType: 'total_calories',
          scoreLabel: 'SCORE: total calories',
          lines: ['Alternate: 1:00 max cal Ski · 1:00 max cal Row', '5 Burpees in every 30s transition'],
          note: 'Fourteen hard minutes. If minute 14 is 20% below minute 1, you went out too hot.',
          clock: { type: 'intervals', rounds: 14, workSec: 60, restSec: 30, restLabel: '5 BURPEES' },
          benchmark: true,
          source: '"SKI / ROW BATTLE" — 14 × 1:00, 30s transition (21 min) · SCORE: total calories',
        },
      ),
    ],
  }),
  day('THU', {
    title: 'LOWER · Squat',
    focus: 'LOWER',
    pattern: 'Squat',
    sessions: [
      lift(
        'LOWER · SQUAT',
        WU.thu,
        [
          section('power', TITLES.powerNone, [], { text: 'None.' }),
          A(
            [
              ex('A1 Front Squat 32X1 · 4 × 5 @ 60% · rest 2:00', {
                label: 'A1',
                name: 'Front Squat',
                key: 'front-squat',
                tempo: '32X1',
                sets: 4,
                reps: '5',
                percentage: '60%',
                rest: '2:00',
                log: 'lift',
                kpi: 'frontsquat',
                stopRule: 'quad',
              }),
              ex('A2 Banded Glute Bridge · 4 × 12 — in the rest', {
                label: 'A2',
                name: 'Banded Glute Bridge',
                key: 'banded-glute-bridge',
                sets: 4,
                reps: '12',
                notes: 'in the rest',
                log: 'check',
              }),
            ],
            120,
          ),
          B([
            ex('B1 Dual-KB Sumo Squat 30X1 · 3 × 12', {
              label: 'B1',
              name: 'Dual-KB Sumo Squat',
              key: 'kb-sumo-squat',
              tempo: '30X1',
              sets: 3,
              reps: '12',
              log: 'lift',
            }),
            ex('B2 B-Stance Hip Thrust 21X1 · 3 × 10/side — + load', {
              label: 'B2',
              name: 'B-Stance Hip Thrust',
              key: 'b-stance-hip-thrust',
              tempo: '21X1',
              sets: 3,
              reps: '10/side',
              load: '+ load',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Seated Calf Raise 2 × 15', {
              label: 'C',
              name: 'Cable Abductor',
              key: 'cable-abductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Seated Calf Raise 2 × 15', {
              name: 'Adductor',
              key: 'adductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Seated Calf Raise 2 × 15', {
              name: 'Seated Calf Raise',
              key: 'seated-calf-raise',
              sets: 2,
              reps: '15',
              log: 'lift',
            }),
          ]),
        ],
        { stopRules: ['quad'] },
      ),
    ],
  }),
  OFF('FRI'),
  day('SAT', {
    title: 'LONG DAY',
    focus: 'LONG',
    sessions: [
      long(
        'LONG SESSION · 45–60 MIN · Gymnastics & row flavor · no running · no squats',
        'Gymnastics & row flavor · no running · no squats',
        {
          id: 'the-hundreds',
          name: 'THE HUNDREDS',
          format: 'FOR TIME, cap 50',
          scoreType: 'time',
          scoreLabel: 'SCORE: time',
          capMin: 50,
          lines: [
            'Buy-in: 1000m Row',
            '100 Pull-Up · 100 Push-Up · 100 Toes-to-Bar — partition however you like, Murph-style',
            'Cash-out: 1000m Ski',
          ],
          note: 'The Murph structure you liked, without the squats or the running. Partition small from the start — 5/10/5 rounds work. Shoulder check: pull-ups and push-ups have been fine for you; T2B is the one to watch.',
          clock: { type: 'fortime', capSec: 50 * 60 },
          benchmark: true,
          source: '"THE HUNDREDS" — FOR TIME, cap 50 · SCORE: time',
        },
      ),
    ],
  }),
  OFF('SUN'),
]);

/* ═════════════════════════════ WEEK 3 — HEAVIEST ═════════════════════════════ */

const week3 = finalizeWeek(3, 'HEAVIEST', [
  day('MON', {
    title: 'UPPER · Push',
    focus: 'UPPER',
    pattern: 'Push',
    sessions: [
      lift(
        'UPPER · PUSH',
        WU.mon,
        [
          section('power', TITLES.powerPlyo, [
            ex('Plyo Push-Up (lower box) 5 × 3', {
              name: 'Plyo Push-Up (lower box)',
              key: 'plyo-push-up',
              sets: 5,
              reps: '3',
              log: 'reps',
              power: true,
            }),
          ]),
          A([
            ex('A1 Incline DB Bench Press 3010 · 4 × 10–12 — angle change, same intent', {
              label: 'A1',
              name: 'Incline DB Bench Press',
              key: 'incline-db-bench-press',
              tempo: '3010',
              sets: 4,
              reps: '10–12',
              notes: 'angle change, same intent',
              log: 'lift',
              kpi: 'bench',
            }),
            ex('A2 Pec-Deck or Cable Fly 2011 · 4 × 15 + 1 drop set on the last', {
              label: 'A2',
              name: 'Pec-Deck or Cable Fly',
              key: 'pec-deck-or-cable-fly',
              tempo: '2011',
              sets: 4,
              reps: '15',
              notes: '+ 1 drop set on the last',
              log: 'lift',
            }),
          ]),
          B([
            ex('B1 Half-Kneeling Landmine Press 31X1 · 3 × 10/arm', {
              label: 'B1',
              name: 'Half-Kneeling Landmine Press',
              key: 'landmine-press',
              tempo: '31X1',
              sets: 3,
              reps: '10/arm',
              log: 'lift',
            }),
            ex('B2 Deficit Push-Up 21X1 · 3 × AMRAP-2', {
              label: 'B2',
              name: 'Deficit Push-Up',
              key: 'deficit-push-up',
              tempo: '21X1',
              sets: 3,
              reps: 'AMRAP-2',
              log: 'reps',
            }),
          ]),
          C([
            ex('C DB Lateral Raise drop set 3 × (12 + 12) → Rear-Delt Fly 3 × 20', {
              label: 'C',
              name: 'DB Lateral Raise drop set',
              key: 'db-lateral-raise',
              sets: 3,
              reps: '(12 + 12)',
              log: 'lift',
            }),
            ex('C DB Lateral Raise drop set 3 × (12 + 12) → Rear-Delt Fly 3 × 20', {
              name: 'Rear-Delt Fly',
              key: 'rear-delt-fly',
              sets: 3,
              reps: '20',
              log: 'lift',
            }),
          ]),
        ],
        { coachNote: 'Most chest volume of the block. Deload next week.' },
      ),
      night(
        NIGHT_GYM,
        'GYMNASTICS',
        {
          id: 'w3-mon-skill',
          name: 'Rope Climb',
          minutes: 8,
          description:
            '4–5 climbs, rest 90s between, first one legless if you can. (No rope → HSW: 6 × 10m attempts, rest as needed.)',
          source:
            'SKILL — Rope Climb (8 min): 4–5 climbs, rest 90s between, first one legless if you can. (No rope → HSW: 6 × 10m attempts, rest as needed.)',
        },
        {
          id: 'ladder-up',
          name: 'LADDER UP',
          format: 'FOR TIME, cap 20',
          scoreType: 'time',
          scoreLabel: 'SCORE: time',
          capMin: 20,
          lines: ['Ascending 3-6-9-12-15 of Pull-Up and Push-Up', 'Between rounds: 300m Ski + 10m Handstand Walk'],
          note: 'Reps grow as you tire — bank time early. The HSW between rounds is skill under fatigue, which is where it actually improves.',
          clock: { type: 'fortime', capSec: 20 * 60 },
          benchmark: true,
          source: '"LADDER UP" — FOR TIME, cap 20 · SCORE: time',
        },
        { stopRules: ['hsw'] },
      ),
    ],
  }),
  day('TUE', {
    title: 'LOWER · Hinge',
    focus: 'LOWER',
    pattern: 'Hinge',
    sessions: [
      lift(
        'LOWER · HINGE',
        WU.tue,
        [
          section('power', TITLES.powerPulls, [
            ex('Clean Pull 4 × 2 @ 80% + Broad Jump 3 × 3', {
              name: 'Clean Pull',
              key: 'clean-pull',
              sets: 4,
              reps: '2',
              percentage: '80%',
              log: 'load',
              power: true,
            }),
            ex('Clean Pull 4 × 2 @ 80% + Broad Jump 3 × 3', {
              name: 'Broad Jump',
              key: 'broad-jump',
              sets: 3,
              reps: '3',
              log: 'distance',
              power: true,
              kpi: 'broadjump',
            }),
          ]),
          A(
            [
              ex('A1 Deadlift · 4 × 5 @ 80% · rest 3:00 — top set RPE 8', {
                label: 'A1',
                name: 'Deadlift',
                key: 'deadlift',
                sets: 4,
                reps: '5',
                percentage: '80%',
                rest: '3:00',
                rpe: '8',
                notes: 'top set RPE 8',
                log: 'lift',
                kpi: 'deadlift',
              }),
              ex('A2 Half-Kneeling Pallof Press · 4 × 10/side — in the rest', {
                label: 'A2',
                name: 'Half-Kneeling Pallof Press',
                key: 'pallof-press',
                sets: 4,
                reps: '10/side',
                notes: 'in the rest',
                log: 'check',
              }),
            ],
            180,
          ),
          B([
            ex('B1 Barbell Hip Thrust 21X1 · 3 × 12', {
              label: 'B1',
              name: 'Barbell Hip Thrust',
              key: 'hip-thrust',
              tempo: '21X1',
              sets: 3,
              reps: '12',
              log: 'lift',
            }),
            ex('B2 DB Romanian Deadlift 40X0 · 3 × 10', {
              label: 'B2',
              name: 'DB Romanian Deadlift',
              key: 'db-rdl',
              tempo: '40X0',
              sets: 3,
              reps: '10',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Cable Glute Kickback 2 × 15/side → Weighted 45° Back Extension 2 × 12', {
              label: 'C',
              name: 'Cable Glute Kickback',
              key: 'cable-glute-kickback',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Glute Kickback 2 × 15/side → Weighted 45° Back Extension 2 × 12', {
              name: 'Weighted 45° Back Extension',
              key: 'back-extension',
              sets: 2,
              reps: '12',
              log: 'lift',
            }),
          ]),
        ],
        { coachNote: 'Heaviest pull of the block.' },
      ),
    ],
  }),
  day('WED', {
    title: 'UPPER · Pull',
    focus: 'UPPER',
    pattern: 'Pull',
    sessions: [
      lift(
        'UPPER · PULL',
        WU.wed,
        [
          section('power', TITLES.powerCleans, [
            ex('Hang Power Clean · 5 × 2 @ 68–72%', {
              name: 'Hang Power Clean',
              key: 'hang-power-clean',
              sets: 5,
              reps: '2',
              percentage: '68–72%',
              log: 'load',
              power: true,
              kpi: 'clean',
            }),
          ]),
          A(
            [
              ex('A1 Weighted Pull-Up · 4 × 5 — + load, top set RPE 8 · rest 2:30', {
                label: 'A1',
                name: 'Weighted Pull-Up',
                key: 'weighted-pull-up',
                sets: 4,
                reps: '5',
                load: '+ load',
                rpe: '8',
                notes: 'top set RPE 8',
                rest: '2:30',
                log: 'lift',
                kpi: 'pullup',
              }),
              ex('A2 Incline DB Y-Raise · 4 × 12 — in the rest', {
                label: 'A2',
                name: 'Incline DB Y-Raise',
                key: 'incline-y-raise',
                sets: 4,
                reps: '12',
                notes: 'in the rest',
                log: 'lift',
              }),
            ],
            150,
          ),
          B([
            ex('B1 Chest-Supported DB Row 31X1 · 3 × 10 — + load', {
              label: 'B1',
              name: 'Chest-Supported DB Row',
              key: 'cs-db-row',
              tempo: '31X1',
              sets: 3,
              reps: '10',
              load: '+ load',
              log: 'lift',
            }),
            ex('B2 Straight-Arm Pulldown 3 × 15', {
              label: 'B2',
              name: 'Straight-Arm Pulldown',
              key: 'straight-arm-pulldown',
              sets: 3,
              reps: '15',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Straight-Arm Pulldown 3 × 18 — + load → Band Pull-Apart 3 × 25', {
              label: 'C',
              name: 'Straight-Arm Pulldown',
              key: 'straight-arm-pulldown',
              sets: 3,
              reps: '18',
              load: '+ load',
              log: 'lift',
            }),
            ex('C Straight-Arm Pulldown 3 × 18 — + load → Band Pull-Apart 3 × 25', {
              name: 'Band Pull-Apart',
              key: 'band-pull-apart',
              sets: 3,
              reps: '25',
              log: 'check',
            }),
          ]),
        ],
        { coachNote: 'Heaviest pull-ups of the block.' },
      ),
      night(
        NIGHT_MACHINE,
        'MACHINES',
        {
          id: 'w3-wed-skill',
          name: 'Row pacing',
          minutes: 8,
          description: '3 × 500m at your 2k pace + 5s, rest 90s. Three identical splits is the goal. Log them.',
          logPrompt: 'Log them.',
          logFields: [
            { id: 'split1', label: 'SPLIT 1', unit: '/500m', kind: 'split' },
            { id: 'split2', label: 'SPLIT 2', unit: '/500m', kind: 'split' },
            { id: 'split3', label: 'SPLIT 3', unit: '/500m', kind: 'split' },
          ],
          kpi: 'rowsplit',
          source:
            'SKILL — Row pacing (8 min): 3 × 500m at your 2k pace + 5s, rest 90s. Three identical splits is the goal. Log them.',
        },
        {
          id: 'four-by-four',
          name: 'FOUR BY FOUR',
          format: 'FOR TIME, cap 20',
          scoreType: 'time',
          scoreLabel: 'SCORE: time',
          capMin: 20,
          lines: ['4 rounds: 500m Row · 15 Toes-to-Bar · 40 Double-Unders · 10 Burpee · 5 × 20m Shuttle'],
          note: 'Transitions are free seconds. Off the rower and onto the rope without ceremony.',
          clock: { type: 'fortime', capSec: 20 * 60 },
          benchmark: true,
          source: '"FOUR BY FOUR" — FOR TIME, cap 20 · SCORE: time',
        },
      ),
    ],
  }),
  day('THU', {
    title: 'LOWER · Squat',
    focus: 'LOWER',
    pattern: 'Squat',
    sessions: [
      lift(
        'LOWER · SQUAT',
        WU.thu,
        [
          section('power', TITLES.powerNone, [], { text: 'None.' }),
          A(
            [
              ex('A1 Front Squat 32X1 · 4 × 5 @ 62–65% · rest 2:00', {
                label: 'A1',
                name: 'Front Squat',
                key: 'front-squat',
                tempo: '32X1',
                sets: 4,
                reps: '5',
                percentage: '62–65%',
                rest: '2:00',
                log: 'lift',
                kpi: 'frontsquat',
                stopRule: 'quad',
              }),
              ex('A2 Single-Leg Glute Bridge · 4 × 8/side — in the rest', {
                label: 'A2',
                name: 'Single-Leg Glute Bridge',
                key: 'sl-glute-bridge',
                sets: 4,
                reps: '8/side',
                notes: 'in the rest',
                log: 'check',
              }),
            ],
            120,
          ),
          B([
            ex('B1 Dual-KB Sumo Squat 30X1 · 3 × 12 — + load', {
              label: 'B1',
              name: 'Dual-KB Sumo Squat',
              key: 'kb-sumo-squat',
              tempo: '30X1',
              sets: 3,
              reps: '12',
              load: '+ load',
              log: 'lift',
            }),
            ex('B2 B-Stance Hip Thrust 21X1 · 3 × 12/side', {
              label: 'B2',
              name: 'B-Stance Hip Thrust',
              key: 'b-stance-hip-thrust',
              tempo: '21X1',
              sets: 3,
              reps: '12/side',
              log: 'lift',
            }),
          ]),
          C([
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 20', {
              label: 'C',
              name: 'Cable Abductor',
              key: 'cable-abductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 20', {
              name: 'Adductor',
              key: 'adductor',
              sets: 2,
              reps: '15/side',
              log: 'lift',
            }),
            ex('C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 20', {
              name: 'Standing Calf Raise',
              key: 'standing-calf-raise',
              sets: 2,
              reps: '20',
              log: 'lift',
            }),
          ]),
        ],
        { stopRules: ['quad'], coachNote: 'The ceiling for Block 1. Quads should feel worked, not tight.' },
      ),
    ],
  }),
  OFF('FRI'),
  day('SAT', {
    title: 'LONG DAY',
    focus: 'LONG',
    sessions: [
      long(
        "LONG SESSION · 45–60 MIN · Run flavor · the block's one running day",
        "Run flavor · the block's one running day",
        {
          id: 'jerry',
          name: 'JERRY',
          format: 'with a buy-in and cash-out — FOR TIME, cap 50',
          scoreType: 'time',
          scoreLabel: 'SCORE: time (log Jerry alone too)',
          capMin: 50,
          lines: ['Buy-in: 1000m Ski', 'JERRY: 1 mile Run · 2000m Row · 1 mile Run', 'Cash-out: 50 Toes-to-Bar'],
          secondaryScore: { id: 'jerry-alone', label: 'JERRY ALONE', scoreType: 'time' },
          note: "Your first running since Murph — two miles total, split by a row, which is a gentle reintroduction. Log the Jerry portion on its own so it can be re-tested in Block 4. If the calves or achilles complain the next day, Block 2's run stays at this volume.",
          clock: { type: 'fortime', capSec: 50 * 60 },
          benchmark: true,
          source: '"JERRY" with a buy-in and cash-out — FOR TIME, cap 50 · SCORE: time (log Jerry alone too)',
        },
      ),
    ],
  }),
  OFF('SUN'),
]);

/* ═════════════════════════════ WEEK 4 — DELOAD & RE-TESTS ═════════════════════════════ */

const DELOAD_NIGHT_GYM: Workout = {
  id: 'w4-mon-deload',
  name: 'DELOAD',
  format: '15 min easy, unscored',
  scoreType: 'none',
  scoreLabel: 'unscored',
  lines: ['Ski 2 min easy · 10 Push-Up · 5 Pull-Up · 20 DU — repeat, conversational'],
  note: 'The HSW here is pure skill practice — rested, unfatigued. This is where technique gets built.',
  clock: { type: 'countdown', seconds: 15 * 60 },
  benchmark: false,
  source: 'DELOAD — 15 min easy, unscored',
};

const DELOAD_NIGHT_MACHINE: Workout = {
  id: 'w4-wed-deload',
  name: 'DELOAD',
  format: '15 min easy, unscored',
  scoreType: 'none',
  scoreLabel: 'unscored',
  lines: ['Alternate 2 min Row / 2 min Ski, easy, with 10 slow Toes-to-Bar between'],
  clock: { type: 'countdown', seconds: 15 * 60 },
  benchmark: false,
  source: 'DELOAD — 15 min easy, unscored',
};

const week4 = finalizeWeek(
  4,
  'DELOAD & RE-TESTS',
  [
    day('MON', {
      title: 'UPPER · Push',
      focus: 'UPPER',
      pattern: 'Push',
      sessions: [
        lift(
          'UPPER · PUSH',
          WU.mon,
          [
            section('power', TITLES.powerPlyo, [
              ex('Plyo Push-Up 2 × 3, easy', {
                name: 'Plyo Push-Up',
                key: 'plyo-push-up',
                sets: 2,
                reps: '3',
                notes: 'easy',
                log: 'reps',
                power: true,
              }),
            ]),
            A([
              ex(
                '★ OVERHEAD RE-TEST — Seated Neutral-Grip DB Press to full lockout · 3 × 8, light · then 30s overhead plate hold (light)',
                {
                  label: '★',
                  name: 'Seated Neutral-Grip DB Press',
                  key: 'seated-db-press',
                  sets: 3,
                  reps: '8',
                  load: 'light',
                  notes: 'to full lockout · then 30s overhead plate hold (light)',
                  log: 'lift',
                  retest: 'overhead',
                },
              ),
              ex('A2 DB Bench Press 2 × 10 @ light', {
                label: 'A2',
                name: 'DB Bench Press',
                key: 'db-bench-press',
                sets: 2,
                reps: '10',
                load: 'light',
                log: 'lift',
              }),
            ]),
            B([
              ex('B1 Cable Fly 2 × 12 (light)', {
                label: 'B1',
                name: 'Cable Fly',
                key: 'cable-fly',
                sets: 2,
                reps: '12',
                load: 'light',
                log: 'lift',
              }),
              ex('B2 Push-Up 2 × 10', {
                label: 'B2',
                name: 'Push-Up',
                key: 'push-up',
                sets: 2,
                reps: '10',
                log: 'reps',
              }),
            ]),
            C([
              ex('C Face Pull 2 × 20', {
                label: 'C',
                name: 'Face Pull',
                key: 'face-pull',
                sets: 2,
                reps: '20',
                log: 'lift',
              }),
            ]),
          ],
          {
            retest: 'overhead',
            deload: true,
            coachNote:
              'DELOAD + RE-TEST. Score the press 0–10 during, and again tomorrow morning. Pass = 2/10 or less both times. Pass → Block 2 adds seated DB press as B1. Fail → landmine stays, and this is the week to book the physio.',
          },
        ),
        night(
          NIGHT_GYM,
          'GYMNASTICS',
          {
            id: 'w4-mon-skill',
            name: 'HSW practice',
            minutes: 8,
            description: '8 min HSW practice, fresh, no clock: wall-facing holds and 10m attempts, full rest between.',
            logFields: [{ id: 'distance', label: 'BEST UNBROKEN (optional)', unit: 'm', kind: 'number' }],
            kpi: 'hsw',
            hsw: true,
            source: 'SKILL — 8 min HSW practice, fresh, no clock: wall-facing holds and 10m attempts, full rest between.',
          },
          DELOAD_NIGHT_GYM,
          { stopRules: ['hsw'], deload: true },
        ),
      ],
    }),
    day('TUE', {
      title: 'LOWER · Hinge',
      focus: 'LOWER',
      pattern: 'Hinge',
      sessions: [
        lift(
          'LOWER · HINGE',
          WU.tue,
          [
            section('power', TITLES.powerPulls, [
              ex('Clean Pull 2 × 3 @ 50%', {
                name: 'Clean Pull',
                key: 'clean-pull',
                sets: 2,
                reps: '3',
                percentage: '50%',
                log: 'load',
                power: true,
              }),
            ]),
            A(
              [
                ex('A1 Deadlift · 2 × 5 @ 60% · rest 2:00', {
                  label: 'A1',
                  name: 'Deadlift',
                  key: 'deadlift',
                  sets: 2,
                  reps: '5',
                  percentage: '60%',
                  rest: '2:00',
                  log: 'lift',
                  kpi: 'deadlift',
                }),
                ex('A2 Dead Bug · 2 × 8/side', {
                  label: 'A2',
                  name: 'Dead Bug',
                  key: 'dead-bug',
                  sets: 2,
                  reps: '8/side',
                  log: 'check',
                }),
              ],
              120,
            ),
            B([
              ex('B1 Hip Thrust 2 × 10 (light)', {
                label: 'B1',
                name: 'Hip Thrust',
                key: 'hip-thrust',
                sets: 2,
                reps: '10',
                load: 'light',
                log: 'lift',
              }),
              ex('B2 DB RDL 2 × 8 (light)', {
                label: 'B2',
                name: 'DB RDL',
                key: 'db-rdl',
                sets: 2,
                reps: '8',
                load: 'light',
                log: 'lift',
              }),
            ]),
            C([
              ex('C Copenhagen Plank 2 × 20s/side', {
                label: 'C',
                name: 'Copenhagen Plank',
                key: 'copenhagen-plank',
                sets: 2,
                reps: '20s/side',
                log: 'hold',
              }),
            ]),
          ],
          { deload: true, coachNote: 'DELOAD. Move well, leave fresh.' },
        ),
      ],
    }),
    day('WED', {
      title: 'UPPER · Pull',
      focus: 'UPPER',
      pattern: 'Pull',
      sessions: [
        lift(
          'UPPER · PULL',
          WU.wed,
          [
            section('power', TITLES.powerCleans, [
              ex('Hang Power Clean · 3 × 2 @ 50% — speed only', {
                name: 'Hang Power Clean',
                key: 'hang-power-clean',
                sets: 3,
                reps: '2',
                percentage: '50%',
                notes: 'speed only',
                log: 'load',
                power: true,
              }),
            ]),
            A([
              ex('A1 Pull-Up · 2 × 5 bodyweight, crisp', {
                label: 'A1',
                name: 'Pull-Up',
                key: 'pull-up',
                sets: 2,
                reps: '5',
                load: 'bodyweight',
                notes: 'crisp',
                log: 'reps',
              }),
              ex('A2 Band Pull-Apart · 2 × 20', {
                label: 'A2',
                name: 'Band Pull-Apart',
                key: 'band-pull-apart',
                sets: 2,
                reps: '20',
                log: 'check',
              }),
            ]),
            B([
              ex('B1 Chest-Supported Row 2 × 10 (light)', {
                label: 'B1',
                name: 'Chest-Supported Row',
                key: 'cs-db-row',
                sets: 2,
                reps: '10',
                load: 'light',
                log: 'lift',
              }),
              ex('B2 Lat Pulldown 2 × 12 (light)', {
                label: 'B2',
                name: 'Lat Pulldown',
                key: 'lat-pulldown',
                sets: 2,
                reps: '12',
                load: 'light',
                log: 'lift',
              }),
            ]),
            C([
              ex('C Face Pull 2 × 20', {
                label: 'C',
                name: 'Face Pull',
                key: 'face-pull',
                sets: 2,
                reps: '20',
                log: 'lift',
              }),
            ]),
          ],
          { deload: true, coachNote: 'DELOAD.' },
        ),
        night(
          NIGHT_MACHINE,
          'MACHINES',
          {
            id: 'w4-wed-skill',
            name: 'Easy row/ski',
            minutes: 8,
            description: '8 min easy row/ski at conversational pace, technique only.',
            source: 'SKILL — 8 min easy row/ski at conversational pace, technique only.',
          },
          DELOAD_NIGHT_MACHINE,
          { deload: true },
        ),
      ],
    }),
    day('THU', {
      title: 'LOWER · Squat',
      focus: 'LOWER',
      pattern: 'Squat',
      sessions: [
        lift(
          'LOWER · SQUAT',
          WU.thu,
          [
            section('power', TITLES.powerNone, [], { text: 'None.' }),
            A(
              [
                ex('★ QUAD RE-TEST — Front Squat, normal tempo · build to 70% × 3 · rest 2:30 — then stop', {
                  label: '★',
                  name: 'Front Squat',
                  key: 'front-squat',
                  sets: 1,
                  reps: '3',
                  percentage: '70%',
                  rest: '2:30',
                  notes: 'normal tempo · build to 70% × 3 · then stop',
                  log: 'lift',
                  kpi: 'frontsquat',
                  retest: 'quad',
                  stopRule: 'quad',
                }),
                ex('A2 Banded Glute Bridge · 3 × 10 — in the rest', {
                  label: 'A2',
                  name: 'Banded Glute Bridge',
                  key: 'banded-glute-bridge',
                  sets: 3,
                  reps: '10',
                  notes: 'in the rest',
                  log: 'check',
                }),
              ],
              150,
            ),
            B([
              ex('B1 Goblet Squat 2 × 10 (light)', {
                label: 'B1',
                name: 'Goblet Squat',
                key: 'goblet-squat',
                sets: 2,
                reps: '10',
                load: 'light',
                log: 'lift',
              }),
              ex('B2 B-Stance Hip Thrust 2 × 10/side', {
                label: 'B2',
                name: 'B-Stance Hip Thrust',
                key: 'b-stance-hip-thrust',
                sets: 2,
                reps: '10/side',
                log: 'lift',
              }),
            ]),
            C([
              ex('C Calf Raise 2 × 15', {
                label: 'C',
                name: 'Calf Raise',
                key: 'calf-raise',
                sets: 2,
                reps: '15',
                log: 'lift',
              }),
            ]),
          ],
          {
            retest: 'quad',
            deload: true,
            stopRules: ['quad'],
            coachNote:
              'DELOAD + RE-TEST. Rate quad tightness tonight and over the next 48 hours against how week 1 felt. No escalation → Block 2 progresses the front squat and adds assisted jumps. Escalation → front squat holds at 60% tempo another block and the squat-day A-lift moves to box squat.',
          },
        ),
      ],
    }),
    OFF('FRI'),
    day('SAT', {
      title: 'LONG DAY',
      focus: 'LONG',
      sessions: [
        long(
          'LONG SESSION · 45–60 MIN · Deload Saturday',
          'Deload Saturday',
          {
            id: 'engine-retest',
            name: 'ENGINE RE-TEST',
            format: '2000m Row time trial',
            scoreType: 'time_split',
            scoreLabel: 'log the time and your average split',
            lines: [
              '10 min progressive warm-up on the rower',
              '2000m Row — all out, even splits, log the time and your average split',
              'Then: 20 min easy Ski / walk, conversational',
            ],
            note: "DELOAD + BENCHMARK. The 2k is your Block 1 engine number — it's re-tested in Block 4. Everything after it is recovery, not training.",
            clock: { type: 'stopwatch' },
            benchmark: true,
            source: '★ ENGINE RE-TEST — 2000m Row time trial',
          },
          { retest: 'engine', deload: true, shortName: '2K ROW RE-TEST' },
        ),
      ],
    }),
    OFF('SUN'),
  ],
  {
    deload: true,
    intro:
      'Deload week. Lifts drop to two working sets at ~60%, power is light, night sessions are easy and unscored, Saturday is the 2k row and nothing else hard. Three re-tests this week — overhead (Mon), quads (Thu), engine (Sat) — decide what Block 2 looks like. Eat at maintenance; sleep is the training this week.',
  },
);

/* ───────────────────────────── block ───────────────────────────── */

export const BLOCK1: Block = {
  number: 1,
  name: 'BASE + GLUTES',
  subtitle: 'Weeks 1–4 · Base + Glutes · Heavy 5s and tempo · Deload & re-tests in Week 4',
  weekNumbers: [1, 2, 3, 4],
  status: 'loaded',
  weekNames: { 1: 'ESTABLISH', 2: 'BUILD', 3: 'HEAVIEST', 4: 'DELOAD + RE-TEST' },
  principles: BLOCK1_PRINCIPLES,
  warmupTracks: WARMUP_TRACKS,
  stopRules: STOP_RULES,
  atAGlance: [
    { day: 'Mon', aLift: 'DB Bench hypertrophy superset', power: 'Plyo push-ups', engine: 'Night: gymnastics + HSW' },
    { day: 'Tue', aLift: 'Deadlift 5s + Pallof', power: 'Clean pulls · broad jumps', engine: '—' },
    { day: 'Wed', aLift: 'Weighted Pull-Up 5s + Y-raise', power: 'Power cleans', engine: 'Night: machines + T2B' },
    { day: 'Thu', aLift: 'Front Squat tempo + glute bridge', power: 'None (glute activation)', engine: '—' },
    { day: 'Sat', aLift: '—', power: '—', engine: 'Long day 45–60 min, named' },
  ],
  decisionRules: DECISION_RULES,
  weeks: [week1, week2, week3, week4],
};
