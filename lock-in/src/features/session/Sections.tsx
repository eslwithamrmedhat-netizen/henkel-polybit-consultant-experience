import { motion } from 'framer-motion';
import { ArrowDown, Check, PersonStanding, RotateCcw, ShieldAlert } from 'lucide-react';
import { Fragment, lazy, Suspense, useState } from 'react';
import { cx, Eyebrow, haptic, Scale } from '@/components/ui';
import { isPersonalProgram, warmupTrack } from '@/program/program';
import type { Section, Session, StopRule } from '@/program/types';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { todayISO } from '@/domain/schedule';
import { ExerciseCard } from './ExerciseCard';
import { BlockTimer, HoldTimer, parseHold } from '../timer/Timers';

const MovementDemo = lazy(() => import('./MovementDemo').then((m) => ({ default: m.MovementDemo })));

/* ───────────── warm-up ───────────── */

export function WarmupStep({ session, sessionId }: { session: Session; sessionId: string }) {
  const state = useAppState();
  const update = useStore((s) => s.updateSession);
  const log = state.sessions[sessionId];
  const checked = log?.warmup ?? {};
  const blockNumber = Math.ceil(Number(sessionId.match(/^w(\d+)/)?.[1] ?? 1) / 4);
  const tracks = session.warmup.tracks.map((id) => warmupTrack(id, blockNumber)!).filter(Boolean);
  const allItems = [...tracks.flatMap((t) => t.items.map((i) => `${t.id}:${i.id}`)), ...session.warmup.extras.map((i) => `x:${i.id}`)];
  const doneCount = allItems.filter((k) => checked[k]).length;
  const allDone = !!checked['__done'];

  const toggle = (k: string) => {
    haptic();
    update(sessionId, (s) => {
      const w = { ...s.warmup, [k]: !s.warmup[k] };
      w['__done'] = allItems.every((x) => w[x]);
      return { ...s, warmup: w };
    });
  };
  const markAll = () => {
    haptic(16);
    update(sessionId, (s) => ({ ...s, warmup: Object.fromEntries([...allItems.map((k) => [k, true]), ['__done', true]]) }));
  };

  return (
    <div className="space-y-3">
      {tracks.some((t) => t.minutes) && <BlockTimer minutes={tracks.reduce((a, t) => a + (t.minutes ?? 0), 0)} />}
      <div className="text-[13.5px] text-muted leading-relaxed">{session.warmup.source.replace(/^Warm-up:\s*/, '')}</div>
      {tracks.map((t) => (
        <div key={t.id} className="card p-4">
          <div className="flex items-center justify-between">
            <div className="display-wide text-[13px]">{t.name.toUpperCase()}</div>
            {t.minutes && <span className="chip">{t.minutes} min</span>}
          </div>
          <div className="mt-2 divide-y divide-line">
            {t.items.map((i) => {
              const k = `${t.id}:${i.id}`;
              return <WarmupRow key={k} name={i.name} dose={i.dose} done={!!checked[k]} onToggle={() => toggle(k)} onTimed={() => !checked[k] && toggle(k)} />;
            })}
          </div>
        </div>
      ))}
      {session.warmup.extras.length > 0 && (
        <div className="card p-4">
          <div className="display-wide text-[13px]">Then</div>
          <div className="mt-2 divide-y divide-line">
            {session.warmup.extras.map((i) => {
              const k = `x:${i.id}`;
              return <WarmupRow key={k} name={i.name} dose={i.dose} done={!!checked[k]} onToggle={() => toggle(k)} onTimed={() => !checked[k] && toggle(k)} />;
            })}
          </div>
        </div>
      )}
      {session.kind !== 'night' && isPersonalProgram() && (
        <p className="text-[12px] text-dim leading-relaxed italic px-1">
          These are not optional and not decorative. They are the rehab plan for the shoulder and the quads, and they’re where the week-4 re-tests get decided.
        </p>
      )}
      <button onClick={markAll} className={cx('btn w-full', allDone ? 'btn-ghost !text-go' : 'btn-ghost')}>
        {allDone ? (
          <>
            <Check size={18} /> Warm-up complete
          </>
        ) : (
          `Mark warm-up complete · ${doneCount}/${allItems.length}`
        )}
      </button>
    </div>
  );
}

function WarmupRow({ name, dose, done, onToggle, onTimed }: { name: string; dose: string; done: boolean; onToggle: () => void; onTimed: () => void }) {
  const hold = parseHold(dose);
  const [demo, setDemo] = useState(false);
  return (
    <div className="w-full flex items-center gap-3 py-2">
      {demo && (
        <Suspense fallback={null}>
          <MovementDemo name={name} open={demo} onClose={() => setDemo(false)} />
        </Suspense>
      )}
      <button onClick={onToggle} className="flex flex-1 min-w-0 items-center gap-3 text-left py-0.5">
        <span className={cx('h-6 w-6 shrink-0 rounded-md border grid place-items-center', done ? 'bg-go border-go text-bg' : 'border-line-2')}>{done && <Check size={14} strokeWidth={3} />}</span>
        <span className={cx('flex-1 text-[14px]', done && 'text-muted line-through decoration-white/20')}>{name}</span>
        {!hold && <span className="mono text-[12px] text-muted">{dose}</span>}
      </button>
      {hold && <HoldTimer sec={hold.sec} sides={hold.sides} label={dose.toUpperCase()} onDone={onTimed} />}
      <button onClick={() => setDemo(true)} className="h-8 w-8 -mr-1 shrink-0 grid place-items-center rounded-full text-muted" aria-label={`How to do ${name}`}>
        <PersonStanding size={15} />
      </button>
    </div>
  );
}

/* ───────────── lift sections ───────────── */

export function LiftSectionStep({
  section,
  sessionId,
  week,
  deload,
  onTempo,
  onRest,
}: {
  section: Section;
  sessionId: string;
  week: number;
  deload?: boolean;
  onTempo: (t: string, n: string) => void;
  onRest: (s: number, l: string) => void;
}) {
  const exLogs = useStore((s) => s.sessions[sessionId]?.exercises);
  if (!section.exercises.length) {
    return (
      <div className="card p-5">
        <Eyebrow>{section.title}</Eyebrow>
        <p className="text-[15px] mt-3 leading-relaxed">{section.text}</p>
      </div>
    );
  }
  const isPower = section.type === 'power';
  const last = section.exercises.length - 1;
  const rounds = Math.max(...section.exercises.map((e) => e.sets ?? 1));
  const roundsDone = Math.min(...section.exercises.map((e) => (exLogs?.[e.id]?.sets ?? []).filter((s) => s.done).length));
  return (
    <div>
      {isPower && (
        <div className="mb-3 flex items-center justify-between rounded-xl border-l-2 border-l-accent px-4 py-3 bg-surface-2">
          <span className="display-wide text-[13px]">Quality &gt; fatigue</span>
          <span className="eyebrow">{section.exercises.length > 1 ? 'Alternate' : 'Every rep fast'}</span>
        </div>
      )}
      {section.chained && <div className="mb-3 eyebrow">Chain · {section.exercises.map((e) => e.name).join(' → ')}</div>}
      <div>
        {section.exercises.map((e, i) => (
          <Fragment key={e.id}>
            <ExerciseCard exercise={e} section={section} sessionId={sessionId} week={week} deload={deload} isLastInGroup={i === last} onTempo={onTempo} onRest={onRest} />
            {i < last && (section.superset || section.chained || isPower) && (
              <div className="flex items-center gap-3 pl-[22px] py-1.5">
                <div className="w-px h-6 bg-gradient-to-b from-accent to-accent/20" />
                <ArrowDown size={13} className="text-accent -ml-[19px]" />
                <span className="eyebrow !text-[12px]">
                  {isPower ? 'Alternate' : section.chained ? 'Then' : e.rest ? `${e.label ? e.label + ' REST' : 'REST'} ${e.rest} — Do this in it` : 'Straight into'}
                </span>
              </div>
            )}
          </Fragment>
        ))}
      </div>
      {(section.superset || section.chained) && (
        <div className="mt-3 flex items-center justify-between rounded-xl px-4 py-3 bg-surface-2">
          <span className="flex items-center gap-2 eyebrow !text-ink">
            <RotateCcw size={12} /> {roundsDone >= rounds ? `All ${rounds} rounds done` : `Round ${roundsDone + 1} of ${rounds}`}
            <span className="flex gap-1 ml-1">
              {Array.from({ length: rounds }, (_, i) => (
                <span key={i} className={cx('h-1.5 w-3 rounded-lg', i < roundsDone ? 'bg-go' : 'bg-surface-3')} />
              ))}
            </span>
          </span>
          <span className="mono text-[12px] text-muted">{section.restNote ? `Rest ${section.restNote}` : section.exercises[0].rest ? `Rest ${section.exercises[0].rest}` : ''}</span>
        </div>
      )}
    </div>
  );
}

/* ───────────── stop rules ───────────── */

export function StopRulePanel({ rule, sessionId, compact }: { rule: StopRule; sessionId: string; compact?: boolean }) {
  const state = useAppState();
  const update = useStore((s) => s.updateSession);
  const setHsw = useStore((s) => s.setHswRestricted);
  const log = state.sessions[sessionId];
  const pain = log?.pain;
  // Once fired, the rule holds for the rest of the session even if pain settles.
  const fired = !!log?.stopRuleFired;
  return (
    <div className={cx('card p-4', fired && '!border-stop/60')}>
      <div className="flex items-center justify-between">
        <Eyebrow className={fired ? '!text-stop' : ''}>{rule.title}</Eyebrow>
        <span className="mono text-[13px] text-muted">Above {rule.threshold}/10 → rule</span>
      </div>
      {!compact && <p className="text-[12.5px] text-muted mt-2 leading-relaxed">{rule.source}</p>}
      <div className="mt-3">
        <div className="display-wide text-[13px] mb-2">{rule.area.toUpperCase()} right now · 0–10</div>
        <Scale
          min={0}
          max={10}
          value={pain}
          danger={rule.threshold}
          onChange={(n) => {
            update(sessionId, (s) => ({ ...s, pain: n, stopRuleFired: s.stopRuleFired || n > rule.threshold }));
            if (rule.id === 'hsw' && n > rule.threshold && !state.hswRestricted) {
              setHsw({ since: todayISO(state), reason: `shoulder pain ${n}/10 during HSW` });
            }
          }}
        />
      </div>
      {fired && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-xl bg-stop/10 border border-stop/40 p-3.5 flex gap-3">
          <ShieldAlert className="text-stop shrink-0" size={20} />
          <div>
            <div className="display-wide text-[13px] text-stop">Stop rule active</div>
            <p className="text-[13.5px] mt-1 leading-relaxed">→ {rule.action.charAt(0).toUpperCase() + rule.action.slice(1)}</p>
          </div>
        </motion.div>
      )}
    </div>
  );
}
