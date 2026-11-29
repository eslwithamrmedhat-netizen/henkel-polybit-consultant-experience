import { useMemo, useState } from 'react';
import { cx, Eyebrow, ScreenHeader, Segmented } from '@/components/ui';
import { ALL_SESSIONS } from '@/program/program';
import type { ClockSpec } from '@/program/types';
import { WorkoutClock } from '../session/WorkoutClock';
import { useWakeLock } from './Timers';
import { StandaloneCounter } from './Counter';

type Mode = 'countdown' | 'stopwatch' | 'intervals' | 'program';

const COUNTDOWNS = [1, 2, 3, 5, 8, 10, 12, 15, 20];
const INTERVAL_PRESETS: { label: string; spec: Extract<ClockSpec, { type: 'intervals' }> }[] = [
  { label: 'EMOM × 10', spec: { type: 'intervals', rounds: 10, workSec: 60, restSec: 0 } },
  { label: 'EMOM × 20', spec: { type: 'intervals', rounds: 20, workSec: 60, restSec: 0 } },
  { label: 'TABATA 20/10 × 8', spec: { type: 'intervals', rounds: 8, workSec: 20, restSec: 10 } },
  { label: '40/20 × 10', spec: { type: 'intervals', rounds: 10, workSec: 40, restSec: 20 } },
  { label: 'E2MOM × 6', spec: { type: 'intervals', rounds: 6, workSec: 120, restSec: 0 } },
];

/** Standalone timer: countdown, stopwatch, intervals / EMOM, and every program piece preloaded. */
export default function TimerPage() {
  const [mode, setMode] = useState<Mode>('countdown');
  const [minutes, setMinutes] = useState(5);
  const [iv, setIv] = useState({ rounds: 8, workSec: 20, restSec: 10 });
  const [pieceId, setPieceId] = useState<string | null>(null);
  useWakeLock(true);

  const pieces = useMemo(
    () =>
      ALL_SESSIONS.filter((r) => r.session.workout && r.session.workout.clock.type !== 'stopwatch').map((r) => ({
        id: r.session.id,
        label: `W${r.week.number} ${r.day.code} · ${r.session.workout!.name}`,
        format: r.session.workout!.format,
        spec: r.session.workout!.clock,
      })),
    [],
  );
  const piece = pieces.find((p) => p.id === pieceId) ?? pieces[0];

  const spec: ClockSpec =
    mode === 'countdown'
      ? { type: 'countdown', seconds: minutes * 60 }
      : mode === 'stopwatch'
        ? { type: 'stopwatch' }
        : mode === 'intervals'
          ? { type: 'intervals', ...iv }
          : piece.spec;

  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Number(v) || min));

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="SCREEN STAYS ON" title="TIMER" />
      <div className="px-4 space-y-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'countdown', label: 'TIMER' },
            { value: 'stopwatch', label: 'WATCH' },
            { value: 'intervals', label: 'INTERVAL' },
            { value: 'program', label: 'PIECES' },
          ]}
        />

        {mode === 'countdown' && (
          <div className="grid grid-cols-5 gap-1.5">
            {COUNTDOWNS.map((m) => (
              <button key={m} onClick={() => setMinutes(m)} className={cx('h-11 rounded-[10px] mono text-[14px] border', minutes === m ? 'bg-ink text-bg border-ink' : 'bg-surface-3 border-line text-muted')}>
                {m}′
              </button>
            ))}
          </div>
        )}

        {mode === 'intervals' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {INTERVAL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => setIv({ rounds: p.spec.rounds, workSec: p.spec.workSec, restSec: p.spec.restSec })}
                  className={cx('chip !h-8', iv.rounds === p.spec.rounds && iv.workSec === p.spec.workSec && iv.restSec === p.spec.restSec && '!border-accent !text-ink bg-accent-soft')}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['rounds', 'ROUNDS', 1, 60],
                  ['workSec', 'WORK (S)', 5, 600],
                  ['restSec', 'REST (S)', 0, 600],
                ] as const
              ).map(([k, l, min, max]) => (
                <label key={k}>
                  <span className="eyebrow !text-[9px]">{l}</span>
                  <input id={`iv-${k}`} className="field mt-1.5" inputMode="numeric" value={iv[k]} onChange={(e) => setIv((x) => ({ ...x, [k]: num(e.target.value, min, max) }))} />
                </label>
              ))}
            </div>
          </div>
        )}

        {mode === 'program' && (
          <div>
            <Eyebrow className="mb-2">PIECES FROM THE PROGRAM</Eyebrow>
            <select id="piece" className="field field-left !text-[13px]" value={piece.id} onChange={(e) => setPieceId(e.target.value)}>
              {pieces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <div className="mono text-[11.5px] text-muted mt-2">{piece.format}</div>
          </div>
        )}

        <WorkoutClock key={JSON.stringify(spec)} spec={spec} />
        <StandaloneCounter />
        <p className="text-[11.5px] text-dim px-1">Time is kept by the clock, not the screen, so it stays right if you lock the phone. Cues sound only while LOCK IN is open — turn sound up and keep it on screen.</p>
      </div>
    </div>
  );
}
