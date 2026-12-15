import { AnimatePresence, motion } from 'framer-motion';
import SessionMuscles from './SessionMuscles';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { cx, Eyebrow, haptic, posterSize } from '@/components/ui';
import { planRows } from '../home/mission';
import type { SessionRef } from '@/domain/schedule';
import { dowLabel, fmtShort, fmtTime } from '@/domain/dates';
import { isHandled, levelFor, prEvents, scoreValue, totalXp, weekHandled } from '@/domain/metrics';
import { plannedDate, todayISO } from '@/domain/schedule';
import { findSession, PROGRAM } from '@/program/program';
import type { Section } from '@/program/types';
import { useAppState } from '@/store/hooks';
import { useStore, type Feel } from '@/store/store';
import { OverheadRetestCard, QuadRetestCard } from '../review/RetestCards';
import { GlassSlideToConfirm } from '@/components/glass';
import { MissionComplete, type CompleteInfo } from './MissionComplete';
import { PieceStep, SkillStep } from './Piece';
import { RestTimerBar } from './RestTimerBar';
import { LiftSectionStep, StopRulePanel, WarmupStep } from './Sections';
import { TempoCoach } from './TempoCoach';
import { useRestTimer } from './useRestTimer';
import { BlockTimer, useWakeLock } from '../timer/Timers';

type Step =
  | { kind: 'warmup'; label: string }
  | { kind: 'section'; label: string; section: Section }
  | { kind: 'skill'; label: string }
  | { kind: 'piece'; label: string }
  | { kind: 'finish'; label: string };

const FEELS: { v: Feel; label: string }[] = [
  { v: 'great', label: 'GREAT' },
  { v: 'normal', label: 'NORMAL' },
  { v: 'hard', label: 'HARD' },
  { v: 'bad', label: 'BAD' },
];

export default function SessionPlayer() {
  const { id = '' } = useParams();
  const ref = findSession(id);
  const nav = useNavigate();
  const state = useAppState();
  const start = useStore((s) => s.startSession);
  const update = useStore((s) => s.updateSession);
  const complete = useStore((s) => s.completeSession);
  const [stepIdx, setStepIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [tempo, setTempo] = useState<{ t: string; n: string } | null>(null);
  const [done, setDone] = useState<CompleteInfo | null>(null);
  const rest = useRestTimer();
  const liveLog = useStore((s) => s.sessions[id]);
  useWakeLock(liveLog?.status === 'in_progress');
  // Stable callbacks, so exercise cards (memoised) redraw only when their own sets change.
  const restStart = rest.start;
  const onTempo = useCallback((t: string, n: string) => setTempo({ t, n }), []);
  const onRest = useCallback((s: number, l: string) => restStart(s, l), [restStart]);

  const steps = useMemo<Step[]>(() => {
    if (!ref) return [];
    const s = ref.session;
    const out: Step[] = [{ kind: 'warmup', label: 'WARM-UP' }];
    if (s.kind === 'lift') for (const sec of s.sections) out.push({ kind: 'section', label: sec.type === 'power' ? 'POWER' : sec.type, section: sec });
    if (s.skill) out.push({ kind: 'skill', label: 'SKILL' });
    if (s.workout) out.push({ kind: 'piece', label: s.kind === 'long' ? 'EVENT' : s.workout.benchmark ? 'PIECE' : 'EASY' });
    out.push({ kind: 'finish', label: 'FINISH' });
    return out;
  }, [ref]);

  // The slide confirms, the check draws in, then finish runs. Leaving the screen in that pause
  // still completes the session, at once, rather than on a timer after the screen has gone.
  const finishTimer = useRef<number | undefined>(undefined);
  const finishRef = useRef<() => void>(() => undefined);
  useEffect(
    () => () => {
      if (finishTimer.current === undefined) return;
      window.clearTimeout(finishTimer.current);
      finishTimer.current = undefined;
      finishRef.current();
    },
    [],
  );
  if (!ref) {
    return (
      <div className="p-8 pt-safe">
        <p className="text-muted">Session not found.</p>
        <button className="btn btn-ghost mt-4" onClick={() => nav('/')}>
          Home
        </button>
      </div>
    );
  }

  const { session, week } = ref;
  const log = state.sessions[session.id];
  const started = !!log && log.status !== 'recovery';
  const isComplete = log?.status === 'complete';
  const today = todayISO(state);
  // Read the clock when it's needed; the on-screen clock ticks in its own component (ElapsedClock).
  const elapsedNow = () => (isComplete ? (log!.elapsedSec ?? 0) : log?.startedAt ? Math.floor((Date.now() - log.startedAt) / 1000) : 0);
  const step = steps[stepIdx];
  const allEx = session.sections.flatMap((x) => x.exercises);
  const setTotals = {
    total: allEx.reduce((a, e) => a + Math.max(e.sets ?? 1, log?.exercises[e.id]?.sets.length ?? 0), 0),
    done: allEx.reduce((a, e) => a + (log?.exercises[e.id]?.sets.filter((s) => s.done).length ?? 0), 0),
  };
  const quadRule = session.stopRules.includes('quad') ? findRule(ref, 'quad') : undefined;
  const hswRule = session.stopRules.includes('hsw') ? findRule(ref, 'hsw') : undefined;

  const go = (d: number) => {
    haptic(6);
    setDir(d);
    setStepIdx((i) => Math.max(0, Math.min(steps.length - 1, i + d)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finish = () => {
    const elapsed = elapsedNow();
    const xpBefore = totalXp(state);
    const prsBefore = prEvents(state).length;
    complete(session.id, log?.date ?? today, elapsed);
    const after = useStore.getState();
    const xpAfter = totalXp(after);
    const newPrs = prEvents(after).slice(prsBefore);
    const weekDone = weekHandled(after, week.number);
    haptic(40);
    setDone({
      xp: xpAfter - xpBefore,
      level: levelFor(xpAfter),
      leveledUp: levelFor(xpAfter).index > levelFor(xpBefore).index,
      elapsed,
      score: scoreValue(session, after.sessions[session.id]),
      newPrs,
      weekDone,
      week: week.number,
    });
  };
  finishRef.current = finish;

  if (!started) {
    return (
      <Intro
        refData={ref}
        onStart={() => {
          haptic(20);
          start(session.id, today);
        }}
        onClose={() => nav(-1)}
        planned={plannedDate(state, ref)}
      />
    );
  }

  if (done) {
    return (
      <MissionComplete
        info={done}
        session={session}
        onDone={() => {
          if (done.weekDone && !state.weeksAcknowledged.includes(week.number)) nav(`/week-complete/${week.number}`, { replace: true });
          else nav('/', { replace: true });
        }}
      />
    );
  }

  return (
    <div className="min-h-screen pb-[calc(env(safe-area-inset-bottom)+170px)]">
      {/* top bar */}
      <div className="sticky top-0 z-30 glass border-b border-line pt-safe">
        <div className="px-4 flex items-center justify-between h-12">
          <button aria-label="Exit session" onClick={() => nav('/')} className="h-10 w-10 -ml-2 grid place-items-center text-muted">
            <X size={20} />
          </button>
          <div className="text-center min-w-0">
            <div className="eyebrow !text-[12px] truncate">
              {dowLabel(log?.date ?? today)} · Week {week.number}
              {session.deload ? ' · Deload' : ''}
            </div>
            <div className="display-wide text-[12.5px] truncate">{session.kind === 'night' ? `PM · ${session.shortName}` : session.shortName}</div>
          </div>
          <div className="w-16 text-right">
            <ElapsedClock startedAt={log?.startedAt} doneSec={isComplete ? (log!.elapsedSec ?? 0) : undefined} />
            {setTotals.total > 0 && (
              <div className="mono text-[12px] text-muted tabular-nums">
                {setTotals.done}/{setTotals.total} sets
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-1 px-2 overflow-x-auto no-scrollbar">
          {steps.map((s, i) => (
            <button
              key={i}
              onClick={() => {
                setDir(i > stepIdx ? 1 : -1);
                setStepIdx(i);
              }}
              className={cx(
                'relative h-10 px-2.5 shrink-0 text-[14.5px] font-medium transition-colors',
                i === stepIdx ? 'text-ink after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-accent' : i < stepIdx ? 'text-muted' : 'text-dim',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {isComplete && (
        <div className="mx-4 mt-4 flex items-center gap-2 text-go text-[14px]">
          <Check size={15} /> Mission complete. Edits save automatically.
        </div>
      )}

      <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={stepIdx}
          custom={dir}
          initial={{ opacity: 0, x: dir * 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -28 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="px-4 pt-5"
        >
          <StepHeading step={step} />
          <div className="mt-4 space-y-3">
            {step.kind === 'warmup' && <WarmupStep session={session} sessionId={session.id} />}

            {step.kind === 'section' && (
              <>
                {step.section.type === 'A' && quadRule && (
                  <>
                    <QuadWarnings refData={ref} />
                    <StopRulePanel rule={quadRule} sessionId={session.id} compact />
                  </>
                )}
                <LiftSectionStep section={step.section} sessionId={session.id} week={week.number} deload={session.deload} onTempo={onTempo} onRest={onRest} />
                {step.section.type === 'A' && session.retest === 'overhead' && <OverheadRetestCard inSession />}
                {step.section.type === 'A' && session.retest === 'quad' && <QuadRetestCard inSession />}
              </>
            )}

            {step.kind === 'skill' && (
              <>
                <SkillStep session={session} sessionId={session.id} />
                {hswRule && <StopRulePanel rule={hswRule} sessionId={session.id} />}
              </>
            )}

            {step.kind === 'piece' && (
              <>
                <PieceStep session={session} sessionId={session.id} />
                {hswRule && <StopRulePanel rule={hswRule} sessionId={session.id} compact />}
              </>
            )}

            {step.kind === 'finish' && (
              <div className="space-y-3">
                {session.coachNote && <p className="text-[13.5px] italic text-muted leading-relaxed rule-red pl-3">{session.coachNote}</p>}
                <div className="card p-5">
                  <div className="display text-[34px]">How did it feel?</div>
                  <div className="grid grid-cols-4 gap-2 mt-4">
                    {FEELS.map((f) => (
                      <button
                        key={f.v}
                        onClick={() => {
                          haptic();
                          update(session.id, (s) => ({ ...s, feel: f.v }));
                        }}
                        className={cx('h-14 rounded-xl border text-[13px] font-semibold transition-all', log?.feel === f.v ? 'bg-ink text-bg border-ink' : 'border-line-2 text-muted')}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <input
                    className="field field-left mt-3 !text-[14px] !font-sans"
                    placeholder="One short note (optional)"
                    maxLength={140}
                    value={log?.note ?? ''}
                    onChange={(e) => update(session.id, (s) => ({ ...s, note: e.target.value }))}
                  />
                  <div className="eyebrow !text-[12px] mt-2 !text-dim">e.g. “Grip died on final deadlift set.”</div>
                </div>
                {!isComplete ? (
                  <GlassSlideToConfirm
                    size="lg"
                    fillClassName="bg-accent text-white"
                    successLabel="Mission complete"
                    className="w-full"
                    fallback={
                      <button className="btn btn-primary w-full !h-14 !text-[15px]" onClick={finish}>
                        Complete mission <Check size={20} />
                      </button>
                    }
                    onConfirm={() => {
                      // Let the check draw in before the debrief takes the screen.
                      haptic(12);
                      finishTimer.current = window.setTimeout(() => {
                        finishTimer.current = undefined;
                        finishRef.current();
                      }, 750);
                    }}
                  >
                    Slide to complete mission
                  </GlassSlideToConfirm>
                ) : (
                  <button className="btn btn-ghost w-full" onClick={() => nav('/')}>
                    Save & exit
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* bottom nav */}
      {step.kind !== 'finish' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 pb-safe px-4 pt-3 bg-bg border-t border-line">
          <div className="max-w-lg mx-auto flex gap-2.5">
            <button aria-label="Previous section" onClick={() => go(-1)} disabled={stepIdx === 0} className={cx('btn !w-14 !px-0 text-muted', stepIdx === 0 && 'opacity-30')}>
              <ArrowLeft size={18} />
            </button>
            <button onClick={() => go(1)} className="btn btn-primary flex-1">
              {steps[stepIdx + 1]?.kind === 'finish' ? 'Finish' : `Next · ${steps[stepIdx + 1]?.label}`} <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}

      <RestTimerBar t={rest} />
      <TempoCoach tempo={tempo?.t ?? null} exercise={tempo?.n} onClose={() => setTempo(null)} />
    </div>
  );
}

function findRule(ref: NonNullable<ReturnType<typeof findSession>>, id: string) {
  return ref.block.stopRules.find((r) => r.id === id);
}

function StepHeading({ step }: { step: Step }) {
  if (step.kind === 'section') {
    const s = step.section;
    const [head, ...rest] = s.title.split(' — ');
    return (
      <div>
        <Eyebrow className="!text-accent-hi">{s.type === 'power' ? 'Power' : `Section ${head}`}</Eyebrow>
        <h2 className="display text-[40px] mt-1.5">{rest.join(' — ').replace(/\s*\(.*\)/, '') || s.title}</h2>
        {s.durationMin && (
          <div className="flex items-center gap-3 mt-2.5 flex-wrap">
            <span className="mono text-[12px] text-muted">{s.title.match(/\((.*)\)/)?.[1]}</span>
            <BlockTimer key={s.id} minutes={s.durationMin} />
          </div>
        )}
      </div>
    );
  }
  const titles: Record<string, string> = { warmup: 'WARM-UP', skill: 'SKILL', piece: 'THE PIECE', finish: 'DEBRIEF' };
  return (
    <div>
      <Eyebrow className="!text-accent-hi">{step.label}</Eyebrow>
      <h2 className="display text-[40px] mt-1.5">{titles[step.kind]}</h2>
    </div>
  );
}

/** Previous-week stop rule + HSW reminders on squat day. */
function QuadWarnings({ refData }: { refData: NonNullable<ReturnType<typeof findSession>> }) {
  const state = useAppState();
  const prev = findSession(refData.session.id.replace(`w${refData.week.number}-`, `w${refData.week.number - 1}-`));
  if (!prev || !state.sessions[prev.session.id]?.stopRuleFired) return null;
  return (
    <div className="rounded-xl bg-caution/10 border border-caution/40 p-3.5 text-[13.5px] leading-relaxed">
      <span className="display-wide text-[12px] text-caution">Stop rule fired in week {prev.week.number} · </span>
      Repeat that week’s load this week ({prev.session.sections.find((s) => s.type === 'A')?.exercises[0]?.percentage ?? ''}).
    </div>
  );
}

function Intro({ refData, onStart, onClose, planned }: { refData: NonNullable<ReturnType<typeof findSession>>; onStart: () => void; onClose: () => void; planned: string }) {
  const state = useAppState();
  const { session, week } = refData;
  const readiness = state.readiness[todayISO(state)];
  const handled = isHandled(state.sessions[session.id]);
  const isEvent = session.kind === 'long';
  const lines = (isEvent ? session.workout!.name.split(' ') : session.shortName.split(' · ')).map((l) => l.toUpperCase());
  const rows = planRows([{ session } as SessionRef]);
  return (
    <div className="min-h-screen flex flex-col">
      <section className="bg-accent text-[#0b0b0c] pt-safe px-5 pb-7">
        <div className="flex items-center justify-between h-12">
          <button aria-label="Close" onClick={onClose} className="h-10 w-10 -ml-2 grid place-items-center">
            <X size={21} />
          </button>
          <span className="text-[15px] font-medium text-[var(--on-accent-2)]">{fmtShort(planned)}</span>
        </div>
        <div className="text-[15px] font-medium text-[var(--on-accent-2)] mt-4">
          Week {week.number} of {PROGRAM.totalWeeks} · {week.name}
          {session.deload ? ' · Absorb the work' : ''}
        </div>
        <h1 className="poster mt-3" style={{ fontSize: posterSize(lines, 96) }}>
          {lines.map((l, i) => (
            <span key={i} className="block">
              {l}
            </span>
          ))}
        </h1>
        <div className="text-[17px] font-medium mt-4 leading-snug text-[var(--on-accent-2)]">{session.header}</div>
      </section>
      <div className="flex-1 px-5 pt-4">
        {readiness && readiness.state !== 'GREEN' && (
          <p className={cx('text-[15px] leading-snug py-3 border-b border-line', readiness.state === 'RED' ? 'text-stop' : 'text-caution')}>
            {readiness.state === 'RED' ? 'Readiness red. Recovery is the priority today, and choosing it keeps you on plan.' : "Readiness yellow. Execute, don't chase numbers."}
          </p>
        )}
        {session.deload && <p className="text-[15px] text-muted py-3 border-b border-line">Deload. Move well, leave fresh.</p>}
        {!isEvent && <SessionMuscles session={session} />}
        <div className="flex items-baseline justify-between gap-4 py-3 border-b border-line">
          <span className="text-[16px] leading-snug">Warm-up</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="flex items-baseline justify-between gap-4 py-3 border-b border-line">
            <span className="text-[16px] leading-snug">{r.label}</span>
            <span className="text-[14px] text-muted whitespace-nowrap">{r.dose}</span>
          </div>
        ))}
        {isEvent &&
          session.workout!.lines.map((l) => (
            <div key={l} className="py-3 border-b border-line text-[16px] leading-snug">
              {l}
            </div>
          ))}
        {session.skill && (
          <div className="flex items-baseline justify-between gap-4 py-3 border-b border-line">
            <span className="text-[16px] leading-snug">Skill: {session.skill.name}</span>
            <span className="text-[14px] text-muted whitespace-nowrap">{session.skill.minutes ? `${session.skill.minutes} min` : ''}</span>
          </div>
        )}
      </div>
      <div className="sticky bottom-0 px-5 pt-3 pb-safe bg-bg">
        <button className="btn btn-primary w-full !h-[58px] !text-[17px]" onClick={onStart}>
          {handled ? 'Reopen' : isEvent ? 'Start event' : 'Start session'} <ArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}

/** The session clock. It ticks on its own, so the rest of the session screen doesn't redraw every second. */
function ElapsedClock({ startedAt, doneSec }: { startedAt?: number; doneSec?: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (doneSec !== undefined || !startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [doneSec, startedAt]);
  const sec = doneSec ?? (startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0);
  return <div className={cx('mono text-[15px] tabular-nums', doneSec !== undefined ? 'text-go' : 'text-ink')}>{fmtTime(sec)}</div>;
}
