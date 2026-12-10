import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx, Eyebrow, haptic } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import type { ClockSpec } from '@/program/types';
import { beep } from './useRestTimer';

/**
 * Workout clock derived from the printed format (AMRAP countdown, for-time with cap,
 * intervals, stopwatch with laps). It does not change the workout.
 */
export function WorkoutClock({ spec, onLap, onFinish }: { spec: ClockSpec; onLap?: (lapSec: number, index: number) => void; onFinish?: (sec: number) => void }) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds (float)
  const startRef = useRef<number | null>(null);
  const baseRef = useRef(0);
  const lastLap = useRef(0);
  const [laps, setLaps] = useState<number[]>([]);
  const lastBeep = useRef(-1);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (startRef.current !== null) setElapsed(baseRef.current + (Date.now() - startRef.current) / 1000);
    }, 100);
    return () => clearInterval(id);
  }, [running]);

  const total =
    spec.type === 'countdown'
      ? spec.seconds
      : spec.type === 'intervals'
        ? spec.rounds * (spec.workSec + spec.restSec)
        : spec.type === 'fortime'
          ? spec.capSec
          : undefined;

  // interval phase
  let phase: { round: number; work: boolean; left: number } | undefined;
  if (spec.type === 'intervals') {
    const per = spec.workSec + spec.restSec;
    const r = Math.min(spec.rounds - 1, Math.floor(elapsed / per));
    const within = elapsed - r * per;
    const work = within < spec.workSec;
    phase = { round: r + 1, work, left: work ? spec.workSec - within : per - within };
  }

  useEffect(() => {
    if (!running) return;
    const whole = Math.floor(elapsed);
    if (whole === lastBeep.current) return;
    lastBeep.current = whole;
    if (total !== undefined && elapsed >= total) {
      beep(988, 400, 2);
      haptic(300);
      setRunning(false);
      baseRef.current = total;
      setElapsed(total);
      onFinish?.(total);
      return;
    }
    if (phase && Math.ceil(phase.left) <= 3 && Math.ceil(phase.left) >= 1) beep(660, 80);
    if (phase && Math.abs(phase.left - (phase.work ? (spec as { workSec: number }).workSec : 0)) < 0.15) beep(880, 160);
  }, [elapsed]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    haptic(10);
    if (running) {
      baseRef.current = elapsed;
      startRef.current = null;
      setRunning(false);
    } else {
      startRef.current = Date.now();
      setRunning(true);
      if (elapsed === 0) beep(880, 220);
    }
  };
  const reset = () => {
    setRunning(false);
    startRef.current = null;
    baseRef.current = 0;
    lastLap.current = 0;
    setElapsed(0);
    setLaps([]);
  };
  const lap = () => {
    haptic(14);
    const l = elapsed - lastLap.current;
    lastLap.current = elapsed;
    setLaps((p) => [...p, l]);
    onLap?.(l, laps.length);
  };

  const main = spec.type === 'countdown' ? Math.max(0, spec.seconds - elapsed) : phase ? phase.left : elapsed;
  const canLap = spec.type === 'stopwatch' || spec.type === 'fortime';

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <Eyebrow>
          {spec.type === 'countdown' ? 'AMRAP / TIMED' : spec.type === 'intervals' ? 'INTERVALS' : spec.type === 'fortime' ? 'FOR TIME' : 'STOPWATCH'}
        </Eyebrow>
        {spec.type === 'fortime' && spec.capSec && <span className="chip">CAP {fmtTime(spec.capSec)}</span>}
        {phase && (
          <span className={cx('chip', phase.work ? '!text-ink !border-accent' : '')}>
            {phase.work ? `ROUND ${phase.round}/${(spec as { rounds: number }).rounds} · WORK` : (spec as { restLabel?: string }).restLabel ?? 'REST'}
          </span>
        )}
      </div>
      <div className={cx('mono text-center font-semibold tracking-tight mt-3 leading-none', 'text-[76px]', phase && !phase.work && 'text-accent-hi')}>
        {fmtTime(Math.ceil(main - 0.001))}
      </div>
      {spec.type !== 'countdown' && spec.type !== 'stopwatch' && (
        <div className="text-center mono text-[12px] text-muted mt-2">ELAPSED {fmtTime(elapsed)}</div>
      )}
      {total !== undefined && (
        <div className="mt-4 h-1 rounded-[1px] bg-surface-3 overflow-hidden">
          <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} />
        </div>
      )}
      <div className="mt-5 flex gap-2.5">
        <button onClick={reset} aria-label="Reset clock" className="btn btn-ghost !w-14 !px-0">
          <RotateCcw size={18} />
        </button>
        <button onClick={toggle} className="btn btn-primary flex-1">
          {running ? <Pause size={18} /> : <Play size={18} />} {running ? 'PAUSE' : elapsed ? 'RESUME' : 'START CLOCK'}
        </button>
        {canLap && (
          <button onClick={lap} disabled={!running} className={cx('btn btn-ghost !px-4', !running && 'opacity-40')}>
            <Flag size={16} /> {spec.type === 'stopwatch' ? 'ROUND' : 'SPLIT'}
          </button>
        )}
      </div>
      {laps.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {laps.map((l, i) => (
            <div key={i} className="rounded-lg bg-surface-3 px-2.5 py-2">
              <div className="eyebrow !text-[9px]">R{i + 1}</div>
              <div className="mono text-[14px]">{fmtTime(l)}</div>
            </div>
          ))}
        </div>
      )}
      {spec.type === 'fortime' && running && (
        <button onClick={() => { toggle(); onFinish?.(Math.round(elapsed)); }} className="btn btn-ghost w-full mt-3 !text-go">
          FINISHED — STOP AT {fmtTime(elapsed)}
        </button>
      )}
    </div>
  );
}
