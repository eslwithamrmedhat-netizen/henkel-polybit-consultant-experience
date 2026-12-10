import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { cx, Eyebrow, haptic, Readout } from '@/components/ui';
import { dowLabel, fmtShort, fmtTime } from '@/domain/dates';
import { isHandled, levelFor, prEvents, scoreValue, totalXp, weekHandled } from '@/domain/metrics';
import { plannedDate, todayISO } from '@/domain/schedule';
import { findSession, PROGRAM } from '@/program/program';
import type { Section } from '@/program/types';
import { useAppState } from '@/store/hooks';
import { useStore, type Feel } from '@/store/store';
import { OverheadRetestCard, QuadRetestCard } from '../review/RetestCards';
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
  const [now, setNow] = useState(Date.now());
  const rest = useRestTimer();
  const liveLog = useStore((s) => s.sessions[id]);
  useWakeLock(liveLog?.status === 'in_progress');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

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

  if (!ref) {
    return (
      <div className="p-8 pt-safe">
        <p className="text-muted">Session not found.</p>
        <button className="btn btn-ghost mt-4" onClick={() => nav('/')}>
          HOME
        </button>
      </div>
    );
  }

  const { session, week } = ref;
  const log = state.sessions[session.id];
  const started = !!log && log.status !== 'recovery';
  const isComplete = log?.status === 'complete';
  const today = todayISO(state);
  const elapsed = isComplete ? log!.elapsedSec ?? 0 : log?.startedAt ? Math.floor((now - log.startedAt) / 1000) : 0;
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
      <div className="sticky top-0 z-30 glass !border-x-0 !border-t-0 pt-safe">
        <div className="px-4 flex items-center justify-between h-12">
          <button aria-label="Exit session" onClick={() => nav('/')} className="h-10 w-10 -ml-2 grid place-items-center text-muted">
            <X size={20} />
          </button>
          <div className="text-center min-w-0">
            <div className="eyebrow !text-[9.5px] truncate">
              {dowLabel(log?.date ?? today)} · WEEK {week.number}
              {session.deload ? ' · DELOAD' : ''}
            </div>
            <div className="display-wide text-[12.5px] truncate">{session.kind === 'night' ? `PM · ${session.shortName}` : session.shortName}</div>
          </div>
          <div className="w-16 text-right">
            <div className={cx('mono text-[15px] tabular-nums', isComplete ? 'text-go' : 'text-ink')}>{fmtTime(elapsed)}</div>
            {setTotals.total > 0 && <div className="mono text-[9.5px] text-muted tabular-nums">{setTotals.done}/{setTotals.total} SETS</div>}
          </div>
        </div>
        <div className="flex gap-1 px-4 pb-2.5 overflow-x-auto no-scrollbar">
          {steps.map((s, i) => (
            <button
              key={i}
              onClick={() => {
                setDir(i > stepIdx ? 1 : -1);
                setStepIdx(i);
              }}
              className={cx(
                'h-8 px-3 shrink-0 rounded-lg mono text-[11px] tracking-[0.08em] border transition-colors',
                i === stepIdx ? 'bg-ink text-bg border-ink font-semibold' : i < stepIdx ? 'border-line-2 text-muted' : 'border-line text-dim',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {isComplete && (
        <div className="mx-4 mt-4 rounded-xl border border-go/40 bg-go/10 px-4 py-2.5 flex items-center gap-2 text-go eyebrow">
          <Check size={13} /> MISSION COMPLETE · EDITS SAVE AUTOMATICALLY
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
                <LiftSectionStep
                  section={step.section}
                  sessionId={session.id}
                  week={week.number}
                  deload={session.deload}
                  onTempo={(t, n) => setTempo({ t, n })}
                  onRest={(s, l) => rest.start(s, l)}
                />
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
                  <div className="display text-[34px]">HOW DID IT FEEL?</div>
                  <div className="grid grid-cols-4 gap-2 mt-4">
                    {FEELS.map((f) => (
                      <button
                        key={f.v}
                        onClick={() => {
                          haptic();
                          update(session.id, (s) => ({ ...s, feel: f.v }));
                        }}
                        className={cx('h-14 rounded-xl border text-[11.5px] font-semibold tracking-[0.1em] transition-all', log?.feel === f.v ? 'bg-ink text-bg border-ink' : 'border-line-2 text-muted')}
                        style={{ fontStretch: '110%' }}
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
                  <div className="eyebrow !text-[9px] mt-2 !text-dim">e.g. “Grip died on final deadlift set.”</div>
                </div>
                {!isComplete ? (
                  <button className="btn btn-primary w-full !h-16 !text-[15px]" onClick={finish}>
                    COMPLETE MISSION <Check size={20} />
                  </button>
                ) : (
                  <button className="btn btn-ghost w-full" onClick={() => nav('/')}>
                    SAVE & EXIT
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
            <button aria-label="Previous section" onClick={() => go(-1)} disabled={stepIdx === 0} className={cx('btn btn-ghost !w-16 !px-0', stepIdx === 0 && 'opacity-30')}>
              <ArrowLeft size={18} />
            </button>
            <button onClick={() => go(1)} className="btn btn-primary flex-1">
              {steps[stepIdx + 1]?.kind === 'finish' ? 'FINISH' : `NEXT · ${steps[stepIdx + 1]?.label}`} <ArrowRight size={18} />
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
        <Eyebrow className="!text-accent-hi">{s.type === 'power' ? 'POWER' : `SECTION ${head}`}</Eyebrow>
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
      <span className="display-wide text-[12px] text-caution">STOP RULE FIRED IN WEEK {prev.week.number} · </span>
      Repeat that week’s load this week ({prev.session.sections.find((s) => s.type === 'A')?.exercises[0]?.percentage ?? ''}).
    </div>
  );
}

function Intro({
  refData,
  onStart,
  onClose,
  planned,
}: {
  refData: NonNullable<ReturnType<typeof findSession>>;
  onStart: () => void;
  onClose: () => void;
  planned: string;
}) {
  const state = useAppState();
  const { session, week } = refData;
  const readiness = state.readiness[todayISO(state)];
  const handled = isHandled(state.sessions[session.id]);
  const isEvent = session.kind === 'long';
  return (
    <div className="min-h-screen flex flex-col pt-safe pb-safe px-5 relative overflow-hidden">
      <div className="relative flex items-center justify-between h-12">
        <button aria-label="Close" onClick={onClose} className="h-10 w-10 -ml-2 grid place-items-center text-muted">
          <X size={20} />
        </button>
        <span className="chip">{fmtShort(planned)}</span>
      </div>
      <BlockPosition week={week.number} total={PROGRAM.totalWeeks} />
      <div className="relative flex-1 flex flex-col justify-end pb-6">
        <Eyebrow className="!text-accent-hi">
          WEEK {week.number} · {week.name}
          {session.deload ? ' · ABSORB THE WORK' : ''}
        </Eyebrow>
        <Readout week={week.number} day={refData.day.index} size={72} className="mt-4" />
        <h1 className={cx('display mt-5', isEvent ? 'text-[78px]' : 'text-[64px]')}>{isEvent ? session.workout!.name : session.kind === 'night' ? `${session.shortName}` : session.shortName.replace(' · ', ' — ')}</h1>
        <div className="mono text-[12px] text-muted mt-3 leading-relaxed">{session.header}</div>
        <div className="mt-6 flex flex-wrap gap-1.5">
          {['WARM-UP', ...session.sections.map((s) => (s.type === 'power' ? 'POWER' : s.type)), ...(session.skill ? ['SKILL'] : []), ...(session.workout ? [isEvent ? 'EVENT' : 'PIECE'] : [])].map((l, i) => (
            <span key={i} className="chip !text-ink/80">
              {l}
            </span>
          ))}
        </div>
        {readiness && readiness.state !== 'GREEN' && (
          <div className={cx('mt-5 rounded-xl p-3.5 text-[13px] border', readiness.state === 'RED' ? 'border-stop/40 bg-stop/10' : 'border-caution/40 bg-caution/10')}>
            <span className="display-wide text-[12px]">{readiness.state} · </span>
            {readiness.state === 'RED' ? 'Recovery priority today. Choosing recovery keeps you on plan.' : "Execute, don't chase numbers."}
          </div>
        )}
        {session.deload && <div className="mt-5 text-[13.5px] text-muted">Deload. Move well, leave fresh.</div>}
      </div>
      <button className="relative btn btn-primary w-full !h-16 !text-[16px]" onClick={onStart}>
        {handled ? 'REOPEN' : isEvent ? 'START EVENT' : 'START SESSION'} <ArrowRight size={20} />
      </button>
    </div>
  );
}

/** Where this session sits in the program: one tick per week, filled up to this one. */
function BlockPosition({ week, total }: { week: number; total: number }) {
  const n = Math.max(1, total);
  return (
    <div className="relative mt-8" aria-hidden>
      <div className="flex items-baseline justify-between mono text-[10.5px] tracking-[0.18em] text-muted">
        <span>PROGRAM POSITION</span>
        <span>
          <span className="text-ink">{String(week).padStart(2, '0')}</span> / {String(n).padStart(2, '0')}
        </span>
      </div>
      <div className="mt-2.5 flex gap-[3px]">
        {Array.from({ length: n }, (_, i) => (
          <div
            key={i}
            className={cx('h-6 flex-1 rounded-[1px]', i + 1 === week ? 'bg-accent' : i + 1 < week ? 'bg-ink/35' : 'bg-white/[0.06]')}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between mono text-[9.5px] text-dim">
        {Array.from({ length: n }, (_, i) => (
          <span key={i} className="flex-1 text-center">
            {n <= 8 || (i + 1) % 4 === 0 || i + 1 === n ? i + 1 : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
