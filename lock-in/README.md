# LOCK IN — 16-Week Hybrid Build

A private, offline-first training operating system. Mobile-first PWA (React + TypeScript + Vite + Tailwind v4 + Framer Motion). No backend, no account: all data stays on the device (localStorage + IndexedDB for photos).

> I don't need motivation. I need today's mission.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # program-integrity + domain tests
npm run build      # production build + service worker → dist/
npm run preview    # serve dist/
```

Install on iPhone: open the deployed URL in Safari → Share → **Add to Home Screen**. Any static host works (`base: './'`, hash routing).

## Program integrity

`source/block1-pdf.txt` is the text extract of `16-Week-Build-Block-1.pdf`. Every program record in `src/program/block1.ts` carries the **verbatim PDF line** it was built from (`source`), and:

- every `source` string must exist in the PDF text, and
- every structured field (sets × reps, tempo, %, RPE, rest, load cue, notes) must appear inside its own source line.

Both checks run in `npm test` and on the in-app **More → Program Validation** screen (PDF prescription next to app data, per exercise).

## Architecture

```
src/program/    Program → Block → Week → Day → Session → Section → Exercise
  types.ts      data model
  builders.ts   helpers that assign deterministic ids
  block1.ts     Weeks 1–4 (the only loaded block)
  program.ts    registry; Blocks 2–4 are locked placeholders
  validation.ts PDF ↔ data checks
src/domain/     pure logic: schedule & reschedule warnings, readiness, streak,
                consistency, XP/levels, KPIs/PRs, achievements, block review, export
src/store/      zustand store (persisted), IndexedDB photos
src/components/ UI primitives (cards, rings, counters, sheets, sparkline)
src/features/   screens: home, checkin, session player, week/calendar, progress,
                journey, review (re-tests, decision rules, week/block complete), more, dev
```

### Adding Blocks 2–4

Write `src/program/block2.ts` with the same builders (keep `source` lines verbatim, add the new PDF text to `source/`, extend the test), then replace `lockedBlock(2)` in `program.ts`. No UI changes needed.

## Rules the app enforces

- XP only for planned work (+100 lift, +75 night, +125 Saturday, +25 readiness, +25 warm-up/rehab, +150 per Week-4 re-test). XP is derived from logs, never stored.
- **Plan adherence streak**: rest days and recovery chosen on a RED/concern day keep it; only a missed planned session breaks it.
- Stop rules (quad > 3/10, shoulder/HSW > 2/10) fire in-session; the HSW rule persists until the Week-4 re-test.
- Block 2 is never generated. The Block Review exports a report for a coach.

## Developer tools

More → Settings → *Developer tools* enables time travel (preview any day / week, e.g. Week 4 deload mode).
