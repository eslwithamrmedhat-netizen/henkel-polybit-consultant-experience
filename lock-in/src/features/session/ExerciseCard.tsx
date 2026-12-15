import { motion } from 'framer-motion';
import { Check, Plus, Zap, Hash, ScanLine, PersonStanding } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { exerciseFromName } from '@/form/exercises';
import { FORM_AVAILABLE } from '../form/FormCheck';
import { cx, haptic } from '@/components/ui';
import { compareTop, previousPerformance, suggestedLoad, topSet, type Trend } from '@/domain/metrics';
import type { Exercise, Section } from '@/program/types';
import { useStore, type SetLog } from '@/store/store';
import { parseRest } from './useRestTimer';
import { HoldTimer, parseHold } from '../timer/Timers';
import { RepCounter } from '../timer/Counter';
import { lazy, memo, Suspense, useMemo, useState } from 'react';

const MovementDemo = lazy(() => import('./MovementDemo').then((m) => ({ default: m.MovementDemo })));

interface Props {
  exercise: Exercise;
  section: Section;
  sessionId: string;
  week: number;
  deload?: boolean;
  isLastInGroup: boolean;
  onTempo: (tempo: string, name: string) => void;
  onRest: (sec: number, label: string) => void;
}

const TREND_COPY: Record<Trend, [string, string]> = {
  up: ['↑ progression', 'text-go'],
  same: ['= matched', 'text-muted'],
  down: ['↓ below last', 'text-caution'],
  none: ['', ''],
};

// Memoised with narrow store reads: typing in one set redraws only that exercise's card.
export const ExerciseCard = memo(function ExerciseCard({ exercise: e, section, sessionId, week, deload, isLastInGroup, onTempo, onRest }: Props) {
  const setSet = useStore((s) => s.setSet);
  const addSet = useStore((s) => s.addSet);
  const log = useStore((s) => s.sessions[sessionId]?.exercises[e.id]);
  const maxes = useStore((s) => s.settings.maxes);
  const nSets = Math.max(e.sets ?? 1, log?.sets.length ?? 0);
  const sets: SetLog[] = Array.from({ length: nSets }, (_, i) => log?.sets[i] ?? {});
  // Earlier weeks don't change while this session is open, so look them up once.
  const prev = useMemo(() => previousPerformance(useStore.getState(), e, week), [e, week]);
  const suggestion = useMemo(() => suggestedLoad({ settings: { maxes } } as never, e), [maxes, e]);
  const today = topSet(sets);
  const trend = compareTop(today, prev?.top);
  const showLoad = e.log === 'lift' || e.log === 'load';
  const showReps = e.log === 'lift' || e.log === 'load' || e.log === 'reps';
  const showRpe = e.log === 'lift';
  const showDist = e.log === 'distance';
  const numericReps = e.reps && /^\d+$/.test(e.reps) ? e.reps : undefined;

  const restSec = parseRest(e.rest) ?? (isLastInGroup && section.restSec ? section.restSec : undefined);

  const hold = e.log === 'hold' ? parseHold(e.reps) : undefined;
  const [counting, setCounting] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const doneCount = sets.filter((s) => s.done).length;
  const nav = useNavigate();
  const formLift = FORM_AVAILABLE ? exerciseFromName(e.name) : null;

  const toggleDone = (i: number, countedReps?: number) => {
    const cur = sets[i];
    const done = countedReps !== undefined ? true : !cur.done;
    const patch: Partial<SetLog> = { done };
    if (done) {
      haptic(12);
      const hint = e.repScheme?.[i] ?? numericReps;
      if (countedReps !== undefined) patch.reps = String(countedReps);
      else if (showReps && !cur.reps && hint) patch.reps = hint;
      if (showLoad && !cur.load) {
        const prevLoad = sets
          .slice(0, i)
          .reverse()
          .find((s) => s.load)?.load;
        if (prevLoad) patch.load = prevLoad;
      }
      if (restSec) onRest(restSec, isLastInGroup && section.superset ? `${section.type} — repeat` : e.name);
    }
    setSet(sessionId, e.id, i, patch);
  };

  const chips: string[] = [];
  if (e.repScheme && e.reps) chips.push(`Wave ${e.reps}`);
  else if (e.sets !== undefined && e.reps) chips.push(e.sets === 1 && e.retest === 'quad' ? `Build to × ${e.reps}` : `${e.sets} × ${e.reps}`);
  if (e.percentage) chips.push(`at ${e.percentage}`);
  if (e.rpe) chips.push(`RPE ${e.rpe}`);
  if (e.rest) chips.push(`rest ${e.rest}`);

  const current = sets.findIndex((x) => !x.done);
  const cols = gridCols(showLoad, showReps, showRpe, showDist);

  return (
    <div className="card pt-5 pb-4">
      {demoOpen && (
        <Suspense fallback={null}>
          <MovementDemo name={e.name} open={demoOpen} onClose={() => setDemoOpen(false)} />
        </Suspense>
      )}
      {(e.power || e.retest) && (
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-accent-hi mb-1">
          {e.power && (
            <>
              <Zap size={12} /> Power
            </>
          )}
          {e.retest && <>Re-test · {e.retest}</>}
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="display text-[24px] leading-[1.08]">
          {e.label && <span className="text-muted font-medium mr-2">{e.label}</span>}
          {e.name}
        </h3>
        <span className={cx('text-[14px] shrink-0', doneCount === nSets ? 'text-go' : 'text-muted')}>{doneCount === nSets ? 'Done' : `Set ${Math.min(doneCount + 1, nSets)} of ${nSets}`}</span>
      </div>
      <div className="mt-1.5 text-[15px] text-muted leading-snug flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {chips.length > 0 && <span className="text-ink/90">{chips.join(' · ')}</span>}
        {e.tempo && (
          <button onClick={() => onTempo(e.tempo!, e.name)} className="text-accent-hi font-medium">
            Tempo {e.tempo}
          </button>
        )}
        <button onClick={() => setDemoOpen(true)} className="inline-flex items-center gap-1 text-ink/80" aria-label={`How to do ${e.name}`}>
          <PersonStanding size={13} /> How it's done
        </button>
        {formLift && (
          <button
            onClick={() => nav(`/form?lift=${formLift}${targetReps(e.reps) ? `&reps=${targetReps(e.reps)}` : ''}`)}
            className="inline-flex items-center gap-1 text-ink/80"
            aria-label={`Check your ${e.name} form`}
          >
            <ScanLine size={13} /> Check form
          </button>
        )}
      </div>
      {(e.load || e.notes) && <div className="mt-1.5 text-[14px] leading-snug text-muted">{[e.load, e.notes].filter(Boolean).join(' · ')}</div>}
      {e.sets === undefined && <div className="mt-2 text-[14px] leading-snug text-ink/90">{e.source}</div>}
      {suggestion && (
        <div className="mt-1.5 text-[14px] text-accent-hi">
          {e.percentage} → {suggestion}
        </div>
      )}

      {/* last time vs today, as one line each */}
      {(prev || today) && (showLoad || showReps) && (
        <div className="mt-3 text-[14px] leading-relaxed">
          <div className="text-muted">
            {prev ? `Last time (W${prev.week}): ` : 'Last time: '}
            <span className="text-ink/90">{prev?.top ? `${prev.top.load} kg × ${prev.top.reps}` : prev ? `${prev.sets.length} sets` : '—'}</span>
            {prev?.top?.rpe !== undefined && <span> · RPE {prev.top.rpe}</span>}
          </div>
          {today && (
            <div className="text-muted">
              Today: <span className="text-ink/90">{`${today.load} kg × ${today.reps}`}</span>
              {deload && prev ? <span className="text-accent-hi"> · light by design</span> : trend !== 'none' && <span className={TREND_COPY[trend][1]}> · {TREND_COPY[trend][0]}</span>}
            </div>
          )}
        </div>
      )}

      {hold && (
        <div className="mt-3 flex items-center justify-between gap-3 py-2 border-y border-line">
          <span className="text-[14px] text-muted">Hold timer ticks the next set</span>
          <HoldTimer
            sec={hold.sec}
            sides={hold.sides}
            onDone={() => {
              const next = sets.findIndex((x) => !x.done);
              if (next >= 0) toggleDone(next);
            }}
          />
        </div>
      )}

      {/* set rows: the set you're on is big, the rest stay small */}
      <div className="mt-4">
        <div className="grid gap-2 text-[12.5px] text-dim pb-1.5" style={{ gridTemplateColumns: cols }}>
          <span>Set</span>
          {showLoad && <span className="text-center">{e.kpi === 'pullup' ? '+kg' : 'kg'}</span>}
          {showDist && <span className="text-center">metres</span>}
          {showReps && <span className="text-center">reps</span>}
          {showRpe && <span className="text-center">RPE</span>}
          {!showLoad && !showReps && !showDist && <span>{e.reps ?? ''}</span>}
          <span />
        </div>
        <div className="border-t border-line">
          {sets.map((x, i) => {
            const prevSet = prev?.sets[i];
            const repsHint = e.repScheme?.[i] ?? numericReps;
            const cur = i === current;
            const field = cur ? 'field !h-16 !text-[28px] !font-bold !px-1' : 'field !h-11 !text-[18px] !px-1 !bg-transparent';
            return (
              <div key={i} className={cx('grid gap-2 items-center border-b border-line', cur ? 'py-3' : 'py-1', !cur && !x.done && 'opacity-60')} style={{ gridTemplateColumns: cols }}>
                <span className={cx('mono text-[15px]', x.done ? 'text-go' : cur ? 'text-accent-hi font-semibold' : 'text-muted')}>{i + 1}</span>
                {showLoad && (
                  <input
                    className={field}
                    inputMode="decimal"
                    placeholder={prevSet?.load ?? (e.load === 'bodyweight' ? 'BW' : '—')}
                    value={x.load ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { load: ev.target.value })}
                  />
                )}
                {showDist && (
                  <input
                    className={field}
                    inputMode="decimal"
                    placeholder={prevSet?.distance ?? 'opt.'}
                    value={x.distance ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { distance: ev.target.value })}
                  />
                )}
                {showReps && (
                  <input
                    className={field}
                    inputMode="numeric"
                    placeholder={repsHint ?? prevSet?.reps ?? e.reps ?? '—'}
                    value={x.reps ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { reps: ev.target.value })}
                  />
                )}
                {showRpe && (
                  <input className={field} inputMode="decimal" placeholder={e.rpe ?? prevSet?.rpe ?? '—'} value={x.rpe ?? ''} onChange={(ev) => setSet(sessionId, e.id, i, { rpe: ev.target.value })} />
                )}
                {!showLoad && !showReps && !showDist && <span className={cx(cur ? 'text-[20px] font-semibold' : 'text-[15px] text-muted')}>{e.reps}</span>}
                <button
                  aria-label={`Set ${i + 1} done`}
                  onClick={() => toggleDone(i)}
                  className={cx(
                    'justify-self-end grid place-items-center transition-all',
                    cur ? 'h-16 w-14 rounded-[10px] bg-accent text-on-accent' : 'h-11 w-11 rounded-full',
                    x.done ? 'text-go' : !cur && 'text-dim',
                  )}
                >
                  <motion.span animate={{ scale: x.done ? [1.4, 1] : 1 }}>
                    <Check size={cur ? 24 : 18} strokeWidth={cur ? 3 : 2.5} />
                  </motion.span>
                </button>
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button onClick={() => addSet(sessionId, e.id)} className="text-[14px] flex items-center gap-1 py-1 text-muted">
            <Plus size={14} /> {e.retest === 'quad' ? 'Add build-up set' : 'Add set'}
          </button>
          {showReps && doneCount < nSets && (
            <button onClick={() => setCounting(true)} className="inline-flex items-center gap-1.5 h-9 text-[14px] text-ink/85">
              <Hash size={14} /> Count reps for set {doneCount + 1}
            </button>
          )}
        </div>
        <RepCounter
          open={counting}
          title={e.name}
          setLabel={`Set ${doneCount + 1} of ${nSets}`}
          reps={e.repScheme?.[doneCount] ?? e.reps}
          onClose={() => setCounting(false)}
          onLog={(n) => {
            const next = sets.findIndex((x) => !x.done);
            if (next >= 0) toggleDone(next, n);
          }}
        />
      </div>
    </div>
  );
});

function gridCols(load: boolean, reps: boolean, rpe: boolean, dist: boolean) {
  const cols = ['24px'];
  if (load) cols.push('1fr');
  if (dist) cols.push('1fr');
  if (reps) cols.push('1fr');
  if (rpe) cols.push('0.8fr');
  if (!load && !reps && !dist) cols.push('1fr');
  cols.push('56px');
  return cols.join(' ');
}

/** Top of the prescribed rep range (“8–10” → 10), for the form check's rep target. */
function targetReps(reps?: string): number | undefined {
  const n = (reps ?? '').match(/\d+/g)?.map(Number) ?? [];
  return n.length && n.length <= 2 ? Math.max(...n) : undefined;
}
