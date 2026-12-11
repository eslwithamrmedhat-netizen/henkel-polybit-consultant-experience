import{q as P,P as b,g as x,j as l,a as o,S as N,s as E,C as k,E as f,c as S,F as D}from"./index-BNRbxoJ9.js";import{a as y}from"./motion-C6XL_knx.js";import{a as T}from"./react-BV6F8HnU.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const R=P("CircleCheck",[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"m9 12 2 2 4-4",key:"dzmm74"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const C=P("CircleX",[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"m15 9-6 6",key:"1uzhvr"}],["path",{d:"m9 9 6 6",key:"z0biqf"}]]);function w(n){return n.replace(/16-Week Build — Block 1\s*·\s*Page \d+/g," ").replace(/(\w)-[ \t]*\n\s*(\w)/g,"$1-$2").replace(/★\s*/g,"★ ").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ").trim()}function v(n){const e=w(n.source),a=r=>e.includes(w(r)),t=[],s=(r,i,h)=>{i===void 0||i===""||t.push({field:r,value:i,ok:h(i)})};if(s("name",n.name,a),s("tempo",n.tempo,a),n.repScheme&&n.reps)s("wave",n.reps,a);else if(n.sets!==void 0&&n.reps!==void 0){const r=`${n.sets} × ${n.reps}`;s("sets × reps",r,i=>a(i)||n.sets===1&&a(`× ${n.reps}`))}return s("percentage",n.percentage,a),s("RPE",n.rpe,r=>a(`RPE ${r}`)),s("rest",n.rest,a),s("load",n.load,a),n.notes&&s("notes",n.notes,r=>r.split(" · ").every(i=>a(i))),t}function W(n=b.blocks){const e=[];for(const a of n){for(const t of a.principles)e.push({where:`principle ${t.id}`,text:`${t.title} ${t.body}`});for(const t of a.warmupTracks)e.push({where:`warm-up ${t.id}`,text:t.source});for(const t of a.stopRules)e.push({where:`stop rule ${t.id}`,text:t.source});for(const t of a.decisionRules)e.push({where:`decision ${t.id}`,text:`${t.title} ${t.body}`});for(const t of a.weeks){t.intro&&e.push({where:`W${t.number} intro`,text:t.intro});for(const s of t.days)for(const r of s.sessions){const i=`W${t.number} ${s.code} ${r.slot}`;e.push({where:`${i} header`,text:r.header}),e.push({where:`${i} warm-up`,text:r.warmup.source}),r.coachNote&&e.push({where:`${i} note`,text:r.coachNote});for(const h of r.sections){e.push({where:`${i} ${h.type} title`,text:h.title}),h.text&&e.push({where:`${i} ${h.type} text`,text:h.text});for(const d of h.exercises)e.push({where:`${i} ${d.label??""} ${d.name}`,text:d.source})}if(r.skill&&e.push({where:`${i} skill`,text:r.skill.source}),r.workout){const h=r.workout;e.push({where:`${i} workout`,text:h.source}),h.lines.forEach((d,c)=>e.push({where:`${i} workout line ${c+1}`,text:d})),h.note&&e.push({where:`${i} workout note`,text:h.note}),h.target&&e.push({where:`${i} workout target`,text:h.target}),e.push({where:`${i} score label`,text:h.scoreLabel}),e.push({where:`${i} format`,text:h.format})}}}}return e}function I(n,e=[b.blocks[0]]){const a=w(n);return W(e).map(t=>({...t,ok:a.includes(w(t.text))}))}function L(n){return n.weeks.flatMap(e=>e.days.flatMap(a=>a.sessions.flatMap(t=>t.sections.flatMap(s=>s.exercises))))}const H=`16-WEEK BUILD · BLOCK 1
Weeks 1–4 · Base + Glutes · Heavy 5s and tempo · Deload & re-tests in Week 4
HOW THIS BLOCK WORKS
The week. Mon upper push + night session · Tue lower hinge (heavy deadlift) · Wed upper pull + night
session · Thu lower squat (front squat held light) · Fri off · Sat long day · Sun off. Night sessions sit on upper
days so your legs are fresh for them; lower days get a clean night's recovery.
Lifting, 40 minutes. Warm-up track (5) → power (5) → A superset: the main lift paired with a helper
movement done in its rest — Pallof press with deadlifts, Y-raises with pull-ups, glute bridges with front squats
(15) → B superset (12) → short C finisher (3). Block 1 methods: heavy 5s on deadlift, pull-up and the held
front squat; tempo and pauses everywhere else. Every hypertrophy set stops 1–3 reps short of failure.
Chest is hypertrophy only. No strength work on bench. Monday runs moderate loads with slow eccentrics,
chest-focused supersets and real tension — the goal is the chest doing the work, not the number on the bar.
No arm work. No curls, no pushdowns, no extensions anywhere. Arms get what the compound pulling and
pressing gives them.
Power — once a week for cleans, and no throws, slams or swings. Mon: plyo push-ups. Tue: clean pulls
and broad jumps. Wed: power cleans, hang and floor alternating. Thu: nothing this block — the glute
activation is the prime, and assisted jumps return only if the quad test passes.
Glutes are the emphasis. Hip thrusts, B-stance work, kickbacks, back extensions and the sled all show up
on purpose. Chest and shoulders/upper back get their emphasis in Blocks 2 and 3.
Shoulder rules. DB and landmine pressing only. No HSPU, snatch, overhead squat, jerk or wall walk
anywhere. Handstand walk is the single exception and runs under its own rule below. The overhead track
runs in the Mon and Wed warm-ups and again before the Saturday session. Week 4 re-tests overhead with a
light seated DB press — that result decides whether Block 2 adds an overhead press.
Quad rules. Front squat stays the A-lift at 55–65%, tempo 32X1, no progression. Quad and hip-flexor length
work runs Tue, Thu and Sat. Stop rule on every squat day: pain above 3/10 means goblet squats for the rest
of that session and a repeat of the load next week. Week 4 re-tests at 70% × 3 at normal tempo.
Night sessions, Mon & Wed, ~30 minutes. Eight minutes of skill progression, then one scored piece of 20
minutes. Monday is gymnastics-led — pull-ups, chest-to-bar, push-ups, handstand walk, rope, with ski and
double-unders woven in. Wednesday is machine-led — row and ski, with toes-to-bar, burpees, double-
unders and shuttles woven in. The two nights never share a gymnastics movement in the same week.
Handstand walk. In, because you love it — but it is an inverted overhead load on a shoulder that still can't
do HSPU, so it runs on a rule: 10m segments only, skill-first in the warm-up slot, one short attempt per round
inside a piece, and pain above 2/10 or next-morning soreness means wall-facing holds only until the week-4
re-test. How it tolerates HSW across the block is itself information for that re-test.
Saturday, 45–60 minutes. A named long workout every week, never repeated. Block 1 rotates sled-and-
carry → gymnastics-and-row → run-based → the week-4 2k row re-test. KB swings are subbed out of
everything. Three of these come back as re-tests in Block 4.
Machines. Row and ski only. No bike anywhere in the program.
Eating. Maintenance. That's what lets the A-lifts climb across the block — if loads drop two sessions
running, eat more, not less.
WARM-UP TRACKS (referenced in every session)
Overhead track — Mon, Wed, Sat
OVERHEAD TRACK (5 min) — Foam-roller thoracic extension ×10 · Lat stretch on rack 30s/side · Wall
Slide ×10 · Banded External Rotation ×15/side · Serratus Push-Up ×10 · Band Pull-Apart ×20
Quad & hip-flexor length — Tue, Thu, Sat
QUAD & HIP-FLEXOR LENGTH (3 min) — Couch Stretch 60s/side · Reverse Nordic ×8 (slow) · 90/90 Hip
Switch ×6/side
Glute activation — Thu, mandatory; Tue, short version


                                         16-Week Build — Block 1 · Page 1
\fGLUTE ACTIVATION (3 min, mandatory) — Banded Glute Bridge ×15 (2s squeeze) · Clamshell ×15/side ·
Monster Walk ×10/side · Goblet Squat Hold 30s
These are not optional and not decorative. They are the rehab plan for the shoulder and the quads, and they're where
the week-4 re-tests get decided.

AT A GLANCE
Day             A-lift                       Power                            Engine
Mon             DB Bench hypertrophy         Plyo push-ups                    Night: gymnastics + HSW
                superset
Tue             Deadlift 5s + Pallof         Clean pulls · broad jumps        —
Wed             Weighted Pull-Up 5s + Y-     Power cleans                     Night: machines + T2B
                raise
Thu             Front Squat tempo +          None (glute activation)          —
                glute bridge
Sat             —                            —                                Long day 45–60 min, named




                                           16-Week Build — Block 1 · Page 2
\f                                    WEEK 1 — ESTABLISH
MONDAY — UPPER · Push
LIFT · 40 MIN
Warm-up: Overhead track (5 min), then 10 easy push-ups.
Power — Plyo push
Plyo Push-Up (hands on box) 4 × 3 — fast off the box, rest 45s
A — Main lift + helper superset (15 min)
A1 DB Bench Press 3010 · 4 × 10–12 — moderate load, chest doing the work, RPE 8
A2 Low-to-High Cable Fly 2011 · 4 × 12–15 — 1s squeeze at the top
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Half-Kneeling Landmine Press 31X1 · 3 × 8/arm
B2 Deficit Push-Up 21X1 · 3 × 10–12 — hands on plates, chest to the floor
C — Finisher (3 min)
C DB Lateral Raise 3 × 15 → Rear-Delt Fly 3 × 15 (20s rest)
No strength work on bench — this is pure chest hypertrophy. Load is whatever lets you feel the chest for every rep, not
what you can move. Landmine replaces every overhead press this block.

NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Handstand Walk (8 min): Wall-facing hold 3 × 30s, then 6–8 attempts at 10m. Kick up, walk, bail
safely. Log your best unbroken distance. Shoulder rule: pain above 2/10 → wall-facing holds only for the
rest of the session.
"FOUR-WAY" — 20-min AMRAP · SCORE: rounds + reps
10 Pull-Up · 15 Push-Up · 10m Handstand Walk (sub: 3 wall-facing shoulder taps/side) · 250m Ski · 30
Double-Unders
Gymnastics-led, legs light. The HSW is one 10m attempt per round — if it breaks down after round 3, take the sub and
keep moving.

TUESDAY — LOWER · Hinge
LIFT · 40 MIN
Warm-up: Quad & hip-flexor length (3 min) + short glute activation: Banded Glute Bridge ×15, Monster Walk
×10/side.
Power — Pulls & jumps
Clean Pull 4 × 3 @ 70% of clean + Broad Jump 4 × 3 (alternate; stick every landing)
A — Main lift + helper superset (15 min)
A1 Deadlift · 5 × 5 @ 72% · rest 2:30
A2 Half-Kneeling Pallof Press · 5 × 8/side — in the deadlift rest, light band
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Barbell Hip Thrust 21X1 · 3 × 10 (1s squeeze at the top)
B2 DB Romanian Deadlift 40X0 · 3 × 8
C — Finisher (3 min)
C Cable Glute Kickback 2 × 15/side → Copenhagen Plank 2 × 20s/side
Glutes are the Block 1 emphasis — the hip thrust and kickback aren't filler. Deadlift is unrestricted: this is where you
push.

WEDNESDAY — UPPER · Pull
LIFT · 40 MIN
Warm-up: Overhead track (5 min) + Scap Pull-Up ×10 · Dead Hang 30s.
Power — Cleans (the one clean day)

                                            16-Week Build — Block 1 · Page 3
\fHang Power Clean · 5 × 2 @ 60–65% — fast elbows, rest 60s
A — Main lift + helper superset (15 min)
A1 Weighted Pull-Up · 5 × 5 — RPE 7, 2 in reserve · rest 2:00
A2 Incline DB Y-Raise · 5 × 10 — light, in the rest; lower traps and cuff
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Chest-Supported DB Row 31X1 · 3 × 8–10
B2 Half-Kneeling SA Lat Pulldown 2011 · 3 × 10/arm
C — Finisher (3 min)
C Straight-Arm Pulldown 3 × 15 → Band Pull-Apart 3 × 25 (20s rest)
The only clean day of the week. Pulling is your safest place to push — use it.

NIGHT SESSION · MACHINE-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Rowing stroke rate (8 min): 4 × 2 min at 20 / 24 / 28 / 24 spm holding the SAME split across all
four. Log the split you held.
"FIVE BY FOUR" — 5 rounds, rest 1:00 (~20 min) · SCORE: slowest round
400m Row · 12 Toes-to-Bar · 30 Double-Unders
Your worst round is the score — pace for even, not for a hero round 1.

THURSDAY — LOWER · Squat
LIFT · 40 MIN
Warm-up: Glute activation (3 min, mandatory) + Quad & hip-flexor length (3 min).
Power — None this block
None this block — the glute activation is the prime. (Band-assisted jumps return only if the week-4 quad test
passes.)
A — Main lift + helper superset (15 min)
A1 Front Squat 32X1 · 4 × 5 @ 55% · rest 2:00 — 3s down, 2s pause, drive, 1s top
A2 Banded Glute Bridge · 4 × 10 (2s squeeze) — in the rest, keeps the hips switched on
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Dual-KB Sumo Squat 30X1 · 3 × 10
B2 B-Stance Hip Thrust 21X1 · 3 × 10/side
C — Finisher (3 min)
C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 15
STOP RULE: knee or quad pain above 3/10 at any point → finish the day on goblet squats, and repeat this week's load
next week. The front squat is held here on purpose; nothing progresses until the week-4 test.

SATURDAY — LONG DAY
LONG SESSION · 45–60 MIN · Sled & carry flavor · no running
Warm-up: Overhead track (5 min) + Quad & hip-flexor length (3 min) + 5 min easy row/ski build.
"THE YARD" — FOR TIME, cap 50 · SCORE: time
5 rounds:
500m Ski · 50m Sled Push (moderate-heavy) · 100m Farmers Carry · 25 Wall Ball · 15 Burpee ·
500m Row
Hyrox stations with the runs swapped for machines. Should land 42–48 min. Sled load: heavy enough that round 5 is a
grind, light enough that you never stall.




                                           16-Week Build — Block 1 · Page 4
\f                                         WEEK 2 — BUILD
MONDAY — UPPER · Push
LIFT · 40 MIN
Warm-up: Overhead track (5 min), then 10 easy push-ups.
Power — Plyo push
Band-Resisted Speed Push-Up 4 × 5 — explode, rest 45s
A — Main lift + helper superset (15 min)
A1 DB Bench Press 3010 · 4 × 10–12 — + load vs W1, same tension
A2 Low-to-High Cable Fly 2011 · 4 × 15
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Half-Kneeling Landmine Press 31X1 · 3 × 8/arm — + load
B2 Deficit Push-Up 21X1 · 3 × 12
C — Finisher (3 min)
C Cable Lateral Raise 3 × 15/arm → Face Pull 3 × 20 (20s rest)
NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Double-Unders (8 min): unbroken ladder 10 · 20 · 30 · 40 · 50 · 60, rest as needed. Log the
highest clean rung.
"EVERY FOUR" — every 4:00 × 5 (20 min) · SCORE: total double-unders
12 Chest-to-Bar Pull-Up · 20 Push-Up · 200m Row · then max Double-Unders in the remaining time
The faster the first three, the more rope you get. Score is the DU total across all 5 windows.

TUESDAY — LOWER · Hinge
LIFT · 40 MIN
Warm-up: Quad & hip-flexor length (3 min) + short glute activation: Banded Glute Bridge ×15, Monster Walk
×10/side.
Power — Pulls & jumps
High Pull 4 × 3 @ 60% of clean + Broad Jump 4 × 3
A — Main lift + helper superset (15 min)
A1 Deadlift · 5 × 5 @ 75% · rest 2:30
A2 Bird Dog (2s hold) · 5 × 6/side — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Barbell Hip Thrust 21X1 · 3 × 10 — + load
B2 DB Romanian Deadlift 40X0 · 3 × 8 — + load
C — Finisher (3 min)
C 45° Back Extension (glute-biased, rounded upper back) 2 × 15 → Copenhagen Plank 2 × 25s/side

WEDNESDAY — UPPER · Pull
LIFT · 40 MIN
Warm-up: Overhead track (5 min) + Scap Pull-Up ×10 · Dead Hang 30s.
Power — Cleans (the one clean day)
Power Clean (from floor) · 5 × 2 @ 65–70%
A — Main lift + helper superset (15 min)
A1 Weighted Pull-Up · 5 × 5 — + load vs W1 · rest 2:00
A2 Prone Incline Y-Raise · 5 × 12 — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Chest-Supported DB Row 31X1 · 3 × 10 — + load
                                            16-Week Build — Block 1 · Page 5
\fB2 Half-Kneeling SA Lat Pulldown 2011 · 3 × 12/arm
C — Finisher (3 min)
C Straight-Arm Pulldown 3 × 15 → Dead Hang 3 × 30s
NIGHT SESSION · MACHINE-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Ski technique (8 min): 4 × 1 min on hip-hinge drive, rest 1 min; then 2 × 250m at a target split. Log
the split.
"SKI / ROW BATTLE" — 14 × 1:00, 30s transition (21 min) · SCORE: total calories
Alternate: 1:00 max cal Ski · 1:00 max cal Row
5 Burpees in every 30s transition
Fourteen hard minutes. If minute 14 is 20% below minute 1, you went out too hot.

THURSDAY — LOWER · Squat
LIFT · 40 MIN
Warm-up: Glute activation (3 min, mandatory) + Quad & hip-flexor length (3 min).
Power — None this block
None.
A — Main lift + helper superset (15 min)
A1 Front Squat 32X1 · 4 × 5 @ 60% · rest 2:00
A2 Banded Glute Bridge · 4 × 12 — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Dual-KB Sumo Squat 30X1 · 3 × 12
B2 B-Stance Hip Thrust 21X1 · 3 × 10/side — + load
C — Finisher (3 min)
C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Seated Calf Raise 2 × 15

SATURDAY — LONG DAY
LONG SESSION · 45–60 MIN · Gymnastics & row flavor · no running · no squats
Warm-up: Overhead track (5 min) + Quad & hip-flexor length (3 min) + 5 min easy row/ski build.
"THE HUNDREDS" — FOR TIME, cap 50 · SCORE: time
Buy-in: 1000m Row
100 Pull-Up · 100 Push-Up · 100 Toes-to-Bar — partition however you like, Murph-style
Cash-out: 1000m Ski
The Murph structure you liked, without the squats or the running. Partition small from the start — 5/10/5 rounds work.
Shoulder check: pull-ups and push-ups have been fine for you; T2B is the one to watch.




                                           16-Week Build — Block 1 · Page 6
\f                                    WEEK 3 — HEAVIEST
MONDAY — UPPER · Push
LIFT · 40 MIN
Warm-up: Overhead track (5 min), then 10 easy push-ups.
Power — Plyo push
Plyo Push-Up (lower box) 5 × 3
A — Main lift + helper superset (15 min)
A1 Incline DB Bench Press 3010 · 4 × 10–12 — angle change, same intent
A2 Pec-Deck or Cable Fly 2011 · 4 × 15 + 1 drop set on the last
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Half-Kneeling Landmine Press 31X1 · 3 × 10/arm
B2 Deficit Push-Up 21X1 · 3 × AMRAP-2
C — Finisher (3 min)
C DB Lateral Raise drop set 3 × (12 + 12) → Rear-Delt Fly 3 × 20
Most chest volume of the block. Deload next week.

NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Rope Climb (8 min): 4–5 climbs, rest 90s between, first one legless if you can. (No rope → HSW:
6 × 10m attempts, rest as needed.)
"LADDER UP" — FOR TIME, cap 20 · SCORE: time
Ascending 3-6-9-12-15 of Pull-Up and Push-Up
Between rounds: 300m Ski + 10m Handstand Walk
Reps grow as you tire — bank time early. The HSW between rounds is skill under fatigue, which is where it actually
improves.

TUESDAY — LOWER · Hinge
LIFT · 40 MIN
Warm-up: Quad & hip-flexor length (3 min) + short glute activation: Banded Glute Bridge ×15, Monster Walk
×10/side.
Power — Pulls & jumps
Clean Pull 4 × 2 @ 80% + Broad Jump 3 × 3
A — Main lift + helper superset (15 min)
A1 Deadlift · 4 × 5 @ 80% · rest 3:00 — top set RPE 8
A2 Half-Kneeling Pallof Press · 4 × 10/side — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Barbell Hip Thrust 21X1 · 3 × 12
B2 DB Romanian Deadlift 40X0 · 3 × 10
C — Finisher (3 min)
C Cable Glute Kickback 2 × 15/side → Weighted 45° Back Extension 2 × 12
Heaviest pull of the block.

WEDNESDAY — UPPER · Pull
LIFT · 40 MIN
Warm-up: Overhead track (5 min) + Scap Pull-Up ×10 · Dead Hang 30s.
Power — Cleans (the one clean day)
Hang Power Clean · 5 × 2 @ 68–72%
A — Main lift + helper superset (15 min)

                                          16-Week Build — Block 1 · Page 7
\fA1 Weighted Pull-Up · 4 × 5 — + load, top set RPE 8 · rest 2:30
A2 Incline DB Y-Raise · 4 × 12 — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Chest-Supported DB Row 31X1 · 3 × 10 — + load
B2 Straight-Arm Pulldown 3 × 15
C — Finisher (3 min)
C Straight-Arm Pulldown 3 × 18 — + load → Band Pull-Apart 3 × 25
Heaviest pull-ups of the block.

NIGHT SESSION · MACHINE-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — Row pacing (8 min): 3 × 500m at your 2k pace + 5s, rest 90s. Three identical splits is the goal.
Log them.
"FOUR BY FOUR" — FOR TIME, cap 20 · SCORE: time
4 rounds: 500m Row · 15 Toes-to-Bar · 40 Double-Unders · 10 Burpee · 5 × 20m Shuttle
Transitions are free seconds. Off the rower and onto the rope without ceremony.

THURSDAY — LOWER · Squat
LIFT · 40 MIN
Warm-up: Glute activation (3 min, mandatory) + Quad & hip-flexor length (3 min).
Power — None this block
None.
A — Main lift + helper superset (15 min)
A1 Front Squat 32X1 · 4 × 5 @ 62–65% · rest 2:00
A2 Single-Leg Glute Bridge · 4 × 8/side — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Dual-KB Sumo Squat 30X1 · 3 × 12 — + load
B2 B-Stance Hip Thrust 21X1 · 3 × 12/side
C — Finisher (3 min)
C Cable Abductor 2 × 15/side → Adductor 2 × 15/side → Standing Calf Raise 2 × 20
The ceiling for Block 1. Quads should feel worked, not tight.

SATURDAY — LONG DAY
LONG SESSION · 45–60 MIN · Run flavor · the block's one running day
Warm-up: Overhead track (5 min) + Quad & hip-flexor length (3 min) + 5 min easy row/ski build.
"JERRY" with a buy-in and cash-out — FOR TIME, cap 50 · SCORE: time (log Jerry alone too)
Buy-in: 1000m Ski
JERRY: 1 mile Run · 2000m Row · 1 mile Run
Cash-out: 50 Toes-to-Bar
Your first running since Murph — two miles total, split by a row, which is a gentle reintroduction. Log the Jerry portion
on its own so it can be re-tested in Block 4. If the calves or achilles complain the next day, Block 2's run stays at this
volume.




                                            16-Week Build — Block 1 · Page 8
\f                         WEEK 4 — DELOAD & RE-TESTS
Deload week. Lifts drop to two working sets at ~60%, power is light, night sessions are easy and unscored,
Saturday is the 2k row and nothing else hard. Three re-tests this week — overhead (Mon), quads (Thu),
engine (Sat) — decide what Block 2 looks like. Eat at maintenance; sleep is the training this week.

MONDAY — UPPER · Push
LIFT · 40 MIN
Warm-up: Overhead track (5 min), then 10 easy push-ups.
Power — Plyo push
Plyo Push-Up 2 × 3, easy
A — Main lift + helper superset (15 min)
★ OVERHEAD RE-TEST — Seated Neutral-Grip DB Press to full lockout · 3 × 8, light · then 30s overhead
plate hold (light)
A2 DB Bench Press 2 × 10 @ light
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Cable Fly 2 × 12 (light)
B2 Push-Up 2 × 10
C — Finisher (3 min)
C Face Pull 2 × 20
DELOAD + RE-TEST. Score the press 0–10 during, and again tomorrow morning. Pass = 2/10 or less both times. Pass
→ Block 2 adds seated DB press as B1. Fail → landmine stays, and this is the week to book the physio.

NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — 8 min HSW practice, fresh, no clock: wall-facing holds and 10m attempts, full rest between.
DELOAD — 15 min easy, unscored
Ski 2 min easy · 10 Push-Up · 5 Pull-Up · 20 DU — repeat, conversational
The HSW here is pure skill practice — rested, unfatigued. This is where technique gets built.

TUESDAY — LOWER · Hinge
LIFT · 40 MIN
Warm-up: Quad & hip-flexor length (3 min) + short glute activation: Banded Glute Bridge ×15, Monster Walk
×10/side.
Power — Pulls & jumps
Clean Pull 2 × 3 @ 50%
A — Main lift + helper superset (15 min)
A1 Deadlift · 2 × 5 @ 60% · rest 2:00
A2 Dead Bug · 2 × 8/side
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Hip Thrust 2 × 10 (light)
B2 DB RDL 2 × 8 (light)
C — Finisher (3 min)
C Copenhagen Plank 2 × 20s/side
DELOAD. Move well, leave fresh.

WEDNESDAY — UPPER · Pull
LIFT · 40 MIN
Warm-up: Overhead track (5 min) + Scap Pull-Up ×10 · Dead Hang 30s.
Power — Cleans (the one clean day)

                                           16-Week Build — Block 1 · Page 9
\fHang Power Clean · 3 × 2 @ 50% — speed only
A — Main lift + helper superset (15 min)
A1 Pull-Up · 2 × 5 bodyweight, crisp
A2 Band Pull-Apart · 2 × 20
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Chest-Supported Row 2 × 10 (light)
B2 Lat Pulldown 2 × 12 (light)
C — Finisher (3 min)
C Face Pull 2 × 20
DELOAD.

NIGHT SESSION · MACHINE-LED · ~30 MIN (8 skill + 20 piece)
Warm-up: 3 min easy build on row or ski, then the skill work.
SKILL — 8 min easy row/ski at conversational pace, technique only.
DELOAD — 15 min easy, unscored
Alternate 2 min Row / 2 min Ski, easy, with 10 slow Toes-to-Bar between

THURSDAY — LOWER · Squat
LIFT · 40 MIN
Warm-up: Glute activation (3 min, mandatory) + Quad & hip-flexor length (3 min).
Power — None this block
None.
A — Main lift + helper superset (15 min)
★ QUAD RE-TEST — Front Squat, normal tempo · build to 70% × 3 · rest 2:30 — then stop
A2 Banded Glute Bridge · 3 × 10 — in the rest
B — Hypertrophy superset (12 min, rest 60s between pairs)
B1 Goblet Squat 2 × 10 (light)
B2 B-Stance Hip Thrust 2 × 10/side
C — Finisher (3 min)
C Calf Raise 2 × 15
DELOAD + RE-TEST. Rate quad tightness tonight and over the next 48 hours against how week 1 felt. No escalation →
Block 2 progresses the front squat and adds assisted jumps. Escalation → front squat holds at 60% tempo another
block and the squat-day A-lift moves to box squat.

SATURDAY — LONG DAY
LONG SESSION · 45–60 MIN · Deload Saturday
Warm-up: Overhead track (5 min) + Quad & hip-flexor length (3 min) + 5 min easy row/ski build.
★ ENGINE RE-TEST — 2000m Row time trial
10 min progressive warm-up on the rower
2000m Row — all out, even splits, log the time and your average split
Then: 20 min easy Ski / walk, conversational
DELOAD + BENCHMARK. The 2k is your Block 1 engine number — it's re-tested in Block 4. Everything after it is
recovery, not training.




                                        16-Week Build — Block 1 · Page 10
\fWHAT DECIDES BLOCK 2
Overhead re-test (Mon, Week 4). Pass → Block 2 adds a seated neutral-grip DB press as B1 on push day
and starts a graded overhead progression. Fail → landmine stays the only overhead-ish movement, and the
physio appointment stops being optional.
Quad re-test (Thu, Week 4). No escalation after 70% × 3 → Block 2 progresses front squat to 68–75% with
waves, and adds band-assisted jumps as the Thursday power prime. Escalation → front squat holds at 60%
tempo for another block, box squat takes over as the squat-day A-lift, and sled sprints stay shelved.
2k row (Sat, Week 4). Your engine baseline. Block 2's Wednesday night intervals are set off this split.
Running. If the Jerry run left calves and achilles quiet, Block 2's run day goes to ~4 km total inside a hero
WOD. If not, it stays at two miles.
Block 2 preview. Weeks 5–8: wave protocols on the A-lifts (6/4/2 × 2), chest emphasis, trains straight
through Christmas, deload and re-tests in Week 8. Send me the four re-test results and how the block
actually felt, and I'll build it.




                                        16-Week Build — Block 1 · Page 11
\f`;function M(){var h;const n=x(),[e,a]=T(),t=b.blocks.filter(d=>d.status==="loaded"),s=Number(e.get("b"))||1,r=t.find(d=>d.number===s)??t[0],i=r.number===1?H:((h=n.importedBlocks[r.number])==null?void 0:h.rawText)??"";return l("div",{className:"pb-nav",children:[o(N,{back:!0,eyebrow:"Developer",title:"Validation"}),l("div",{className:"px-4 space-y-3",children:[t.length>1&&o(E,{value:String(r.number),onChange:d=>a({b:d}),options:t.map(d=>({value:String(d.number),label:`BLOCK ${d.number}`}))}),o(A,{block:r,rawText:i},r.number)]})]})}function A({block:n,rawText:e}){var B;const a=y.useMemo(()=>I(e,[n]),[n,e]),t=a.filter(u=>!u.ok),[s,r]=y.useState(String(((B=n.weeks[0])==null?void 0:B.number)??"")),[i,h]=y.useState(!1),d=L(n).flatMap(u=>v(u)),c=d.filter(u=>!u.ok),m=n.weeks.find(u=>String(u.number)===s)??n.weeks[0];return l("div",{className:"space-y-3",children:[l("div",{className:"grid grid-cols-2 gap-3",children:[l(k,{className:"p-4",children:[o(f,{children:"Source lines in PDF"}),l("div",{className:S("mono text-[26px] mt-2",t.length?"text-stop":"text-go"),children:[a.length-t.length,"/",a.length]})]}),l(k,{className:"p-4",children:[o(f,{children:"Fields traceable"}),l("div",{className:S("mono text-[26px] mt-2",c.length?"text-stop":"text-go"),children:[d.length-c.length,"/",d.length]})]})]}),o("p",{className:"text-[12.5px] text-muted px-1 leading-relaxed",children:"Each record keeps the verbatim PDF line it was built from. Every structured field (sets × reps, tempo, %, RPE, rest, load, notes) must appear inside that line, and every line must exist in the PDF text."}),t.length>0&&l(k,{className:"p-4 !border-stop/50",children:[o(f,{className:"!text-stop",children:"Not found in PDF"}),t.map(u=>l("div",{className:"mt-2 text-[12px]",children:[l("span",{className:"mono text-muted",children:[u.where,": "]}),u.text]},u.where+u.text))]}),n.weeks.length>0&&l(D,{children:[o(E,{value:s,onChange:r,options:n.weeks.map(u=>({value:String(u.number),label:`W${u.number}`}))}),o("button",{onClick:()=>h(u=>!u),className:"chip",children:i?"Showing failures only":"Showing all"}),m.intro&&o(p,{label:"Week intro",pdf:m.intro,app:l("span",{children:["deload: ",String(!!m.deload)]}),ok:!0}),m.days.map(u=>u.sessions.map(g=>o(O,{title:`${u.code} · ${g.slot} · ${u.title}`,session:g,onlyFails:i},g.id)))]})]})}function O({title:n,session:e,onlyFails:a}){var t;return l(k,{className:"p-4",children:[o("div",{className:"display-wide text-[13px]",children:n}),o("div",{className:"mono text-[12px] text-muted mt-1",children:e.header}),!a&&o(p,{label:"Warm-up",pdf:e.warmup.source,app:l("span",{children:["tracks: ",e.warmup.tracks.join(", ")||"—"," · extras: ",e.warmup.extras.map(s=>`${s.name} ${s.dose}`).join(", ")||"—"]}),ok:!0}),e.sections.map(s=>l("div",{className:"mt-3",children:[o("div",{className:"eyebrow !text-[12px]",children:s.title}),s.text&&!a&&o(p,{label:"Text",pdf:s.text,app:o("span",{children:"no exercises"}),ok:!0}),s.exercises.map(r=>o(F,{e:r,onlyFails:a},r.id))]},s.id)),e.skill&&!a&&o(p,{label:"Skill",pdf:e.skill.source,app:l("span",{children:[e.skill.name," · ",e.skill.minutes??"—"," min · log: ",((t=e.skill.logFields)==null?void 0:t.map(s=>s.label).join(", "))??"—"]}),ok:!0}),e.workout&&!a&&o(p,{label:"Piece",pdf:[e.workout.source,...e.workout.lines].join(`
`),app:l("span",{children:[e.workout.name," · ",e.workout.format," · scoreType ",o("b",{children:e.workout.scoreType}),e.workout.capMin?` · cap ${e.workout.capMin}`:""," · clock ",e.workout.clock.type,e.workout.secondaryScore?` · + ${e.workout.secondaryScore.label}`:""]}),ok:!0}),e.coachNote&&!a&&o(p,{label:"Note",pdf:e.coachNote,app:l("span",{children:["stop rules: ",e.stopRules.join(", ")||"—",e.retest?` · re-test: ${e.retest}`:""]}),ok:!0})]})}function F({e:n,onlyFails:e}){const a=v(n),t=a.every(s=>s.ok)&&n.sets!==void 0;return e&&t?null:o(p,{label:n.label??"·",pdf:n.source,ok:t,app:l("div",{className:"flex flex-wrap gap-1",children:[o("span",{className:"mono text-[12px] px-1.5 py-0.5 rounded text-ink bg-surface-2",children:n.name}),a.filter(s=>s.field!=="name").map(s=>l("span",{className:S("mono text-[12px] px-1.5 py-0.5 rounded border",s.ok?"border-go/30 text-ink":"border-stop text-stop"),children:[s.field,": ",s.value]},s.field)),n.sets===void 0&&o("span",{className:"mono text-[12px] px-1.5 py-0.5 rounded border border-caution text-caution",children:"no sets × reps — shown as written"}),l("span",{className:"mono text-[12px] px-1.5 py-0.5 rounded text-muted bg-surface-2",children:["log: ",n.log]}),n.kpi&&l("span",{className:"mono text-[12px] px-1.5 py-0.5 rounded text-muted bg-surface-2",children:["kpi: ",n.kpi]})]})})}function p({label:n,pdf:e,app:a,ok:t}){return l("div",{className:"mt-2 grid md:grid-cols-2 gap-2 rounded-xl p-2.5 bg-surface-2",children:[l("div",{children:[l("div",{className:"flex items-center gap-1.5 eyebrow !text-[12px]",children:[t?o(R,{size:11,className:"text-go"}):o(C,{size:11,className:"text-stop"})," PDF · ",n]}),o("div",{className:"text-[12px] mt-1 whitespace-pre-line text-ink/90",children:e})]}),l("div",{children:[o("div",{className:"eyebrow !text-[12px]",children:"App data"}),o("div",{className:"text-[12px] mt-1 text-muted",children:a})]})]})}const $=Object.freeze(Object.defineProperty({__proto__:null,BlockValidation:A,default:M},Symbol.toStringTag,{value:"Module"}));export{A as B,$ as V,v as a,L as b,I as c};
