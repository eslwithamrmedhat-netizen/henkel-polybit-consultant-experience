import { motion } from 'framer-motion';
import { Check, Plus, Zap, Hash, ScanLine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { exerciseFromName } from '@/form/exercises';
import { FORM_AVAILABLE } from '../form/FormCheck';
import { cx, Eyebrow, haptic } from '@/components/ui';
import { compareTop, previousPerformance, suggestedLoad, topSet, type Trend } from '@/domain/metrics';
import type { Exercise, Section } from '@/program/types';
import { useAppState } from '@/store/hooks';
import { useStore, type SetLog } from '@/store/store';
import { parseRest } from './useRestTimer';
import { HoldTimer, parseHold } from '../timer/Timers';
import { RepCounter } from '../timer/Counter';
import { useState } from 'react';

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
  up: ['↑ PROGRESSION', 'text-go'],
  same: ['= MATCHED', 'text-muted'],
  down: ['↓ BELOW LAST', 'text-caution'],
  none: ['', ''],
};

export function ExerciseCard({ exercise: e, section, sessionId, week, deload, isLastInGroup, onTempo, onRest }: Props) {
  const state = useAppState();
  const setSet = useStore((s) => s.setSet);
  const addSet = useStore((s) => s.addSet);
  const log = state.sessions[sessionId]?.exercises[e.id];
  const nSets = Math.max(e.sets ?? 1, log?.sets.length ?? 0);
  const sets: SetLog[] = Array.from({ length: nSets }, (_, i) => log?.sets[i] ?? {});
  const prev = previousPerformance(state, e, week);
  const suggestion = suggestedLoad(state, e);
  const today = topSet(sets);
  const trend = compareTop(today, prev?.top);
  const showLoad = e.log === 'lift' || e.log === 'load';
  const showReps = e.log === 'lift' || e.log === 'load' || e.log === 'reps';
  const showRpe = e.log === 'lift';
  const showDist = e.log === 'distance';
  const numericReps = e.reps && /^\d+$/.test(e.reps) ? e.reps : undefined;

  const restSec =
    parseRest(e.rest) ?? (isLastInGroup && section.restSec ? section.restSec : undefined);

  const hold = e.log === 'hold' ? parseHold(e.reps) : undefined;
  const [counting, setCounting] = useState(false);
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
        const prevLoad = sets.slice(0, i).reverse().find((s) => s.load)?.load;
        if (prevLoad) patch.load = prevLoad;
      }
      if (restSec) onRest(restSec, isLastInGroup && section.superset ? `${section.type} — REPEAT` : e.name);
    }
    setSet(sessionId, e.id, i, patch);
  };

  const chips: string[] = [];
  if (e.repScheme && e.reps) chips.push(`WAVE ${e.reps}`);
  else if (e.sets !== undefined && e.reps) chips.push(e.sets === 1 && e.retest === 'quad' ? `BUILD TO × ${e.reps}` : `${e.sets} × ${e.reps}`);
  if (e.percentage) chips.push(`@ ${e.percentage}`);
  if (e.rpe) chips.push(`RPE ${e.rpe}`);
  if (e.rest) chips.push(`REST ${e.rest}`);

  return (
    <div className={cx('card p-4', e.power && 'border-white/15 bg-[linear-gradient(135deg,rgba(255,255,255,0.05),transparent_50%)]', e.retest && '!border-accent/50')}>
      <div className="flex items-start gap-3">
        {e.label && (
          <div className={cx('shrink-0 h-9 min-w-9 px-2 rounded-[10px] grid place-items-center mono text-[13px] font-semibold', e.retest ? 'bg-accent text-white' : 'bg-surface-3 border border-line-2')}>
            {e.label}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {e.power && (
              <span className="chip !h-5 !text-[9.5px] !border-white/30 !text-ink">
                <Zap size={10} /> POWER
              </span>
            )}
            {e.retest && <span className="chip !h-5 !text-[9.5px] !border-accent !text-accent-hi">★ {e.retest.toUpperCase()} RE-TEST</span>}
          </div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="display text-[25px] mt-1 leading-[0.95]">{e.name}</h3>
            <span className={cx('mono text-[11px] mt-1.5 shrink-0', doneCount === nSets ? 'text-go' : 'text-muted')}>
              SET {Math.min(doneCount + 1, nSets)}/{nSets}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {chips.map((c) => (
              <span key={c} className="chip !text-ink/90">
                {c}
              </span>
            ))}
            {e.tempo && (
              <button onClick={() => onTempo(e.tempo!, e.name)} className="chip !border-accent/60 !text-ink bg-accent-soft">
                TEMPO <span className="font-semibold">{e.tempo}</span>
              </button>
            )}
            {formLift && (
              <button onClick={() => nav(`/form?lift=${formLift}`)} className="chip !text-ink/90" aria-label={`Check your ${e.name} form`}>
                <ScanLine size={11} /> CHECK FORM
              </button>
            )}
          </div>
          {(e.load || e.notes) && (
            <div className="mt-2.5 text-[12.5px] leading-snug text-muted uppercase tracking-[0.04em]">
              {[e.load, e.notes].filter(Boolean).join(' · ')}
            </div>
          )}
          {e.sets === undefined && <div className="mt-2.5 text-[13px] leading-snug text-ink/90 border-l border-line-2 pl-3">{e.source}</div>}
          {suggestion && (
            <div className="mt-1.5 mono text-[11px] text-accent-hi">
              {e.percentage} → {suggestion}
            </div>
          )}
        </div>
      </div>

      {/* comparison */}
      {(prev || today) && (showLoad || showReps) && (
        <div className="mt-3.5 grid grid-cols-2 gap-2 rounded-xl bg-surface-3/60 border border-line p-3">
          <div>
            <Eyebrow className="!text-[9px]">{prev ? `LAST · W${prev.week}` : 'LAST'}</Eyebrow>
            <div className="mono text-[13px] mt-1">{prev?.top ? `${prev.top.load} KG × ${prev.top.reps}` : prev ? `${prev.sets.length} SETS` : '—'}</div>
            {prev?.top?.rpe !== undefined && <div className="mono text-[10.5px] text-muted">RPE {prev.top.rpe}</div>}
          </div>
          <div>
            <Eyebrow className="!text-[9px]">TODAY</Eyebrow>
            <div className="mono text-[13px] mt-1">{today ? `${today.load} KG × ${today.reps}` : '—'}</div>
            {deload && prev ? (
              <div className="mono text-[10.5px] text-accent-hi">DELOAD — LIGHT BY DESIGN</div>
            ) : (
              trend !== 'none' && <div className={cx('mono text-[10.5px]', TREND_COPY[trend][1])}>{TREND_COPY[trend][0]}</div>
            )}
          </div>
        </div>
      )}

      {hold && (
        <div className="mt-3.5 flex items-center justify-between rounded-xl border border-line px-3 py-2">
          <span className="eyebrow !text-[9.5px]">HOLD TIMER · TICKS THE NEXT SET</span>
          <HoldTimer
            sec={hold.sec}
            sides={hold.sides}
            onDone={() => {
              const next = sets.findIndex((s) => !s.done);
              if (next >= 0) toggleDone(next);
            }}
          />
        </div>
      )}

      {/* set rows */}
      <div className="mt-3.5">
        <div className="grid gap-2 px-1 mb-1.5" style={{ gridTemplateColumns: gridCols(showLoad, showReps, showRpe, showDist) }}>
          <span className="eyebrow !text-[9px]">SET</span>
          {showLoad && <span className="eyebrow !text-[9px] text-center">{e.kpi === 'pullup' ? '+KG' : 'KG'}</span>}
          {showDist && <span className="eyebrow !text-[9px] text-center">DIST (M)</span>}
          {showReps && <span className="eyebrow !text-[9px] text-center">REPS</span>}
          {showRpe && <span className="eyebrow !text-[9px] text-center">RPE</span>}
          {!showLoad && !showReps && !showDist && <span className="eyebrow !text-[9px]">{e.reps ?? ''}</span>}
          <span />
        </div>
        <div className="space-y-1.5">
          {sets.map((s, i) => {
            const prevSet = prev?.sets[i];
            const repsHint = e.repScheme?.[i] ?? numericReps;
            return (
              <motion.div
                key={i}
                layout
                className={cx('grid gap-2 items-center rounded-xl px-1 py-0.5 transition-colors', s.done && 'bg-go/[0.06]')}
                style={{ gridTemplateColumns: gridCols(showLoad, showReps, showRpe, showDist) }}
              >
                <span className={cx('mono text-[13px] pl-1.5', s.done ? 'text-go' : 'text-muted')}>{i + 1}</span>
                {showLoad && (
                  <input
                    className="field !h-11"
                    inputMode="decimal"
                    placeholder={prevSet?.load ?? (e.load === 'bodyweight' ? 'BW' : '—')}
                    value={s.load ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { load: ev.target.value })}
                  />
                )}
                {showDist && (
                  <input
                    className="field !h-11"
                    inputMode="decimal"
                    placeholder={prevSet?.distance ?? 'opt.'}
                    value={s.distance ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { distance: ev.target.value })}
                  />
                )}
                {showReps && (
                  <input
                    className="field !h-11"
                    inputMode="numeric"
                    placeholder={repsHint ?? prevSet?.reps ?? e.reps ?? '—'}
                    value={s.reps ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { reps: ev.target.value })}
                  />
                )}
                {showRpe && (
                  <input
                    className="field !h-11"
                    inputMode="decimal"
                    placeholder={e.rpe ?? prevSet?.rpe ?? '—'}
                    value={s.rpe ?? ''}
                    onChange={(ev) => setSet(sessionId, e.id, i, { rpe: ev.target.value })}
                  />
                )}
                {!showLoad && !showReps && !showDist && <span className="mono text-[12px] text-muted">{e.reps}</span>}
                <button
                  aria-label={`Set ${i + 1} done`}
                  onClick={() => toggleDone(i)}
                  className={cx('h-11 w-11 rounded-xl grid place-items-center border transition-all', s.done ? 'bg-go border-go text-black' : 'border-line-2 text-dim')}
                >
                  <motion.span animate={{ scale: s.done ? [1.4, 1] : 1 }}>
                    <Check size={18} strokeWidth={3} />
                  </motion.span>
                </button>
              </motion.div>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button onClick={() => addSet(sessionId, e.id)} className="eyebrow !text-[9.5px] flex items-center gap-1 px-1.5 py-1 text-dim">
            <Plus size={11} /> {e.retest === 'quad' ? 'ADD BUILD-UP SET' : 'ADD SET'}
          </button>
          {showReps && doneCount < nSets && (
            <button onClick={() => setCounting(true)} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-line-2 mono text-[11.5px] text-ink">
              <Hash size={13} /> COUNT REPS · SET {doneCount + 1}
            </button>
          )}
        </div>
        <RepCounter
          open={counting}
          title={e.name}
          setLabel={`SET ${doneCount + 1} OF ${nSets}`}
          reps={e.repScheme?.[doneCount] ?? e.reps}
          onClose={() => setCounting(false)}
          onLog={(n) => {
            const next = sets.findIndex((s) => !s.done);
            if (next >= 0) toggleDone(next, n);
          }}
        />
      </div>
    </div>
  );
}

function gridCols(load: boolean, reps: boolean, rpe: boolean, dist: boolean) {
  const cols = ['28px'];
  if (load) cols.push('1fr');
  if (dist) cols.push('1fr');
  if (reps) cols.push('1fr');
  if (rpe) cols.push('0.8fr');
  if (!load && !reps && !dist) cols.push('1fr');
  cols.push('44px');
  return cols.join(' ');
}
