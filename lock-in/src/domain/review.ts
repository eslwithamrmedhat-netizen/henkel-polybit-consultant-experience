import { ALL_SESSIONS, PROGRAM } from '@/program/program';
import type { LockInState } from '@/store/store';
import { addDays, fmtShort, fmtTime, parseTime } from './dates';
import {
  benchmarks,
  consistency,
  dueRefs,
  isHandled,
  kpiSummary,
  KPI_DEFS,
  personalRecords,
  prEvents,
  readinessAverage,
  retestDone,
  topSet,
  warmupDone,
  weekSummary,
} from './metrics';
import { plannedDate, startDate, todayISO } from './schedule';

export type OverheadResult = 'PASS' | 'FAIL' | 'PENDING';
export type QuadResult = 'PASS' | 'HOLD' | 'PENDING';

export function overheadResult(state: LockInState): OverheadResult {
  const { painDuring, painMorning } = state.retests.overhead;
  if (painDuring === undefined || painMorning === undefined) return 'PENDING';
  return painDuring <= 2 && painMorning <= 2 ? 'PASS' : 'FAIL';
}

export function quadResult(state: LockInState): QuadResult {
  const q = state.retests.quad;
  if (q.escalation === undefined) return 'PENDING';
  return q.escalation ? 'HOLD' : 'PASS';
}

export function engineResult(state: LockInState) {
  const ref = ALL_SESSIONS.find((r) => r.session.retest === 'engine');
  const log = ref ? state.sessions[ref.session.id] : undefined;
  const t = parseTime(log?.score?.time);
  const split = parseTime(log?.score?.split) ?? (t !== undefined ? t / 4 : undefined);
  return { time: t, split };
}

function retestExerciseTop(state: LockInState, id: 'overhead' | 'quad') {
  const ref = ALL_SESSIONS.find((r) => r.session.retest === id);
  if (!ref) return undefined;
  const ex = ref.session.sections.flatMap((s) => s.exercises).find((e) => e.retest === id);
  if (!ex) return undefined;
  const sets = state.sessions[ref.session.id]?.exercises[ex.id]?.sets ?? [];
  return { top: topSet(sets), sets };
}

const arrow = (n?: number) => (n === undefined ? '' : n > 0 ? `+${n}` : `${n}`);

/** Markdown summary meant to be handed to a coach or AI to write Block 2. */
export function blockReviewMarkdown(state: LockInState): string {
  const block = PROGRAM.blocks[0];
  const start = startDate(state);
  const end = addDays(start, 27);
  const today = todayISO(state);
  const c = consistency(state, today, 10_000);
  const eng = engineResult(state);
  const oh = retestExerciseTop(state, 'overhead');
  const qd = retestExerciseTop(state, 'quad');
  const r = state.retests;
  const lines: string[] = [];
  const L = (s = '') => lines.push(s);

  L(`# BLOCK 1 REVIEW — ${block.name}`);
  L(`${PROGRAM.name} · Weeks 1–4 · ${fmtShort(start)} → ${fmtShort(end)}`);
  L(`Generated ${fmtShort(today)} by LOCK IN.`);
  L();
  L('## Re-test results (the four inputs for Block 2)');
  L(`1. **Overhead re-test (Mon, Week 4): ${overheadResult(state)}**`);
  L(`   - Seated neutral-grip DB press: ${oh?.top ? `${oh.top.load} kg × ${oh.top.reps}` : 'not logged'}`);
  L(`   - Pain during: ${r.overhead.painDuring ?? '—'}/10 · next morning: ${r.overhead.painMorning ?? '—'}/10 (pass = 2/10 or less both times)`);
  L(`   - 30s overhead plate hold: ${r.overhead.plateHold ? 'done' : 'not logged'}`);
  L(`2. **Quad re-test (Thu, Week 4): ${quadResult(state)}**`);
  L(`   - Front squat build to 70% × 3: ${qd?.top ? `${qd.top.load} kg × ${qd.top.reps}` : 'not logged'}`);
  L(`   - Quad tightness — tonight: ${r.quad.tightTonight ?? '—'}/10 · 24h: ${r.quad.tight24 ?? '—'}/10 · 48h: ${r.quad.tight48 ?? '—'}/10 · week 1 reference: ${r.quad.week1 ?? '—'}/10`);
  L(`   - Escalation vs week 1: ${r.quad.escalation === undefined ? 'not decided' : r.quad.escalation ? 'YES' : 'NO'}`);
  L(`3. **2k row (Sat, Week 4):** ${eng.time !== undefined ? `${fmtTime(eng.time)} · avg split ${fmtTime(eng.split)}/500m` : 'not logged'}`);
  L(`4. **Running (Jerry):** calves/achilles quiet the next day: ${r.running.calvesOk === undefined ? 'not answered' : r.running.calvesOk ? 'YES' : 'NO'}`);
  L();
  L('## Decision rules (verbatim from the Block 1 program)');
  for (const d of block.decisionRules) L(`- **${d.title}** ${d.body}`);
  L();
  L('## Adherence');
  L(`- Planned sessions handled: ${c.sessions.done}/${c.sessions.due}`);
  L(`- Warm-up / rehab tracks completed: ${c.warmups.done}/${c.warmups.due}`);
  L(`- Re-tests completed: ${(['overhead', 'quad', 'engine'] as const).filter((id) => retestDone(state, id)).length}/3`);
  L(`- Consistency: ${c.score}%`);
  for (const w of [1, 2, 3, 4]) {
    const s = weekSummary(state, w);
    L(`- Week ${w}: lifts ${s.lifts.done}/${s.lifts.total} · nights ${s.engine.done}/${s.engine.total} · long ${s.long.done}/${s.long.total} · ${s.consistency}%`);
  }
  const recovery = ALL_SESSIONS.filter((x) => state.sessions[x.session.id]?.status === 'recovery');
  if (recovery.length) L(`- Recovery chosen instead of training: ${recovery.map((x) => `W${x.week.number} ${x.day.code} ${x.session.shortName}`).join(', ')}`);
  L();
  L('## Main lift progression (top set per session)');
  for (const def of KPI_DEFS.filter((d) => ['STRENGTH', 'POWER'].includes(d.category))) {
    const s = kpiSummary(state, def);
    if (!s.points.length) continue;
    L(`- **${def.name}:** ${s.points.map((p) => `W${p.week} ${p.display}${p.note ? ` (${p.note})` : ''}`).join(' → ')}${def.unit === 'kg' ? ` · change ${arrow(s.change)} kg` : ''}`);
  }
  L();
  L('## Engine & gymnastics');
  for (const def of KPI_DEFS.filter((d) => ['ENGINE', 'GYMNASTICS'].includes(d.category))) {
    const s = kpiSummary(state, def);
    if (!s.points.length) continue;
    L(`- **${def.name}:** ${s.points.map((p) => `W${p.week} ${p.display}`).join(' → ')}`);
  }
  L();
  L('## Benchmark scores');
  for (const b of benchmarks(state)) {
    const w = b.ref.session.workout!;
    L(`- W${b.ref.week.number} ${b.ref.day.code} **${w.name}** (${w.scoreLabel}): ${b.score?.display ?? 'not logged'}${b.secondary ? ` · Jerry alone ${b.secondary}` : ''}`);
  }
  L();
  L('## Personal records');
  const prs = personalRecords(state);
  if (!prs.length) L('- none logged');
  for (const p of prs) L(`- ${p.def.name}: ${p.best!.display} (W${p.best!.week})`);
  L(`- PR events during the block: ${prEvents(state).length}`);
  L();
  L('## Readiness');
  for (const w of [1, 2, 3, 4]) {
    const ws = addDays(start, (w - 1) * 7);
    const avg = readinessAverage(state, ws, addDays(ws, 6));
    L(`- Week ${w}: ${avg !== undefined ? `${avg.toFixed(1)}/5` : '—'}`);
  }
  const red = Object.values(state.readiness).filter((x) => x.date >= start && x.date <= end && x.state === 'RED');
  if (red.length) L(`- RED days: ${red.map((x) => fmtShort(x.date)).join(', ')}`);
  L();
  L('## Stop rules & shoulder flags');
  const fired = ALL_SESSIONS.filter((x) => state.sessions[x.session.id]?.stopRuleFired);
  L(fired.length ? fired.map((x) => `- W${x.week.number} ${x.day.code} ${x.session.shortName}: stop rule fired (pain ${state.sessions[x.session.id]?.pain}/10)`).join('\n') : '- none fired');
  if (state.hswRestricted) L(`- HSW restricted to wall-facing holds since ${fmtShort(state.hswRestricted.since)} — ${state.hswRestricted.reason}`);
  L();
  L('## Session notes');
  const noted = ALL_SESSIONS.filter((x) => state.sessions[x.session.id]?.feel || state.sessions[x.session.id]?.note);
  if (!noted.length) L('- none');
  for (const x of noted) {
    const l = state.sessions[x.session.id]!;
    L(`- W${x.week.number} ${x.day.code} ${x.session.shortName}: ${l.feel?.toUpperCase() ?? ''}${l.note ? ` — “${l.note}”` : ''}`);
  }
  const extras = Object.entries(state.extras ?? {}).filter(([d]) => d >= start && d <= end);
  if (extras.length) {
    L();
    L('## Other sport during the block (not programmed; tracked for load)');
    for (const [d, list] of extras.sort(([a], [b]) => a.localeCompare(b)))
      for (const a of list) L(`- ${fmtShort(d)}: ${a.sport} (${a.kind}) ${a.minutes} min @ RPE ${a.rpe}, ${a.timing} — load ${a.minutes * a.rpe} AU`);
  }
  if (state.retests.notes) {
    L();
    L('## How the block actually felt');
    L(state.retests.notes);
  }
  const bw = state.physique.filter((p) => p.bodyweight && p.date >= start && p.date <= addDays(end, 3));
  const rbw = Object.values(state.readiness).filter((x) => x.bodyweight && x.date >= start && x.date <= end);
  const all = [...bw.map((p) => ({ date: p.date, v: p.bodyweight! })), ...rbw.map((x) => ({ date: x.date, v: x.bodyweight! }))].sort((a, b) => a.date.localeCompare(b.date));
  if (all.length) {
    L();
    L('## Bodyweight trend (maintenance phase)');
    L(`- ${all[0].v} kg (${fmtShort(all[0].date)}) → ${all[all.length - 1].v} kg (${fmtShort(all[all.length - 1].date)})`);
  }
  L();
  L('---');
  L('Block 1 complete. Results ready for Block 2. Block 2 programming has not been generated by this app.');
  return lines.join('\n');
}

export function adherenceRows(state: LockInState) {
  const due = new Set(dueRefs(state).map((r) => r.session.id));
  return ALL_SESSIONS.map((r) => {
    const l = state.sessions[r.session.id];
    return {
      week: r.week.number,
      day: r.day.code,
      session: r.session.shortName,
      planned: plannedDate(state, r),
      status: l?.status ?? (due.has(r.session.id) ? 'missed' : 'upcoming'),
      warmup: warmupDone(r, l),
      handled: isHandled(l),
    };
  });
}
