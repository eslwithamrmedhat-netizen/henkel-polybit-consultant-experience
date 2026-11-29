import { Pause, Play, RotateCcw, Timer as TimerIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx, haptic, Ring } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import { beep } from '../session/useRestTimer';

/** "30s", "20s/side", "60s/side", "30s overhead…" → seconds and how many sides. */
export function parseHold(text?: string): { sec: number; sides: 1 | 2 } | undefined {
  if (!text) return undefined;
  const min = text.match(/(\d+)\s*min\b/);
  if (min) return Number(min[1]) <= 10 ? { sec: Number(min[1]) * 60, sides: 1 } : undefined;
  const m = text.match(/(\d+)\s*s\b(\s*\/\s*side)?/);
  if (!m) return undefined;
  const sec = Number(m[1]);
  if (!sec || sec > 600) return undefined;
  return { sec, sides: m[2] ? 2 : 1 };
}

/** Keeps the screen on while `active` (where the browser allows it). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: { release(): Promise<void> } | undefined;
    let cancelled = false;
    const request = async () => {
      try {
        const wl = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
        const l = await wl?.request('screen');
        if (cancelled) l?.release();
        else lock = l;
      } catch {
        /* not granted — fine */
      }
    };
    request();
    const onVis = () => document.visibilityState === 'visible' && request();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => undefined);
    };
  }, [active]);
}

/** Wall-clock countdown (survives the phone locking / tab throttling). */
function useCountdown(total: number) {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(total);
  const [paused, setPaused] = useState<number | null>(null);
  useEffect(() => {
    if (endAt === null) return;
    const id = setInterval(() => setLeft(Math.max(0, (endAt - Date.now()) / 1000)), 100);
    return () => clearInterval(id);
  }, [endAt]);
  return {
    left: paused ?? left,
    running: endAt !== null,
    paused: paused !== null,
    start: () => {
      setPaused(null);
      setLeft(total);
      setEndAt(Date.now() + total * 1000);
    },
    pause: () => {
      if (endAt === null) return;
      setPaused(Math.max(0, (endAt - Date.now()) / 1000));
      setEndAt(null);
    },
    resume: () => {
      if (paused === null) return;
      setEndAt(Date.now() + paused * 1000);
      setLeft(paused);
      setPaused(null);
    },
    reset: () => {
      setEndAt(null);
      setPaused(null);
      setLeft(total);
    },
  };
}

/**
 * Hold timer for timed work ("20s/side", "30s"): counts each side, cues the switch,
 * and calls `onDone` at the end (e.g. to tick the set).
 */
export function HoldTimer({ sec, sides, onDone, label }: { sec: number; sides: 1 | 2; onDone?: () => void; label?: string }) {
  const total = sec * sides;
  const t = useCountdown(total);
  const lastCue = useRef(-1);
  const fired = useRef(false);
  const elapsed = total - t.left;
  const side = Math.min(sides, Math.floor(elapsed / sec) + 1);
  const sideLeft = Math.max(0, sec * side - elapsed);
  useWakeLock(t.running);

  useEffect(() => {
    if (!t.running) return;
    const whole = Math.ceil(t.left);
    if (whole === lastCue.current) return;
    lastCue.current = whole;
    if (t.left <= 0.05 && !fired.current) {
      fired.current = true;
      beep(988, 260, 2);
      haptic(40);
      t.reset();
      onDone?.();
      return;
    }
    const s = Math.ceil(sideLeft);
    if (sides === 2 && side === 1 && s === 0) {
      beep(880, 200, 2);
      haptic(30);
    } else if (s <= 3 && s >= 1) beep(660, 80);
  }, [t.left]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!t.running && !t.paused)
    return (
      <button
        onClick={() => {
          fired.current = false;
          lastCue.current = -1;
          haptic(10);
          beep(880, 120);
          t.start();
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-accent/60 bg-accent-soft mono text-[11.5px] text-ink"
      >
        <TimerIcon size={13} /> {label ?? `${sec}s${sides === 2 ? '/SIDE' : ''}`}
      </button>
    );
  return (
    <span className="inline-flex items-center gap-2">
      <Ring value={sideLeft / sec} size={36} stroke={3}>
        <span className="mono text-[11px]">{Math.ceil(sideLeft)}</span>
      </Ring>
      {sides === 2 && <span className="eyebrow !text-[9px] !text-ink">{side === 1 ? 'SIDE 1' : 'SIDE 2'}</span>}
      <button aria-label={t.paused ? 'Resume' : 'Pause'} onClick={t.paused ? t.resume : t.pause} className="h-8 w-8 grid place-items-center rounded-lg bg-white/5">
        {t.paused ? <Play size={13} /> : <Pause size={13} />}
      </button>
      <button aria-label="Stop timer" onClick={t.reset} className="h-8 w-8 grid place-items-center rounded-lg bg-white/5">
        <X size={13} />
      </button>
    </span>
  );
}

/** The program's time box for a section (A = 15 min, B = 12, C = 3, skill = 8). */
export function BlockTimer({ minutes, label = 'TIME BOX' }: { minutes: number; label?: string }) {
  const total = minutes * 60;
  const t = useCountdown(total);
  const cued = useRef<Set<number>>(new Set());
  useWakeLock(t.running);
  useEffect(() => {
    if (!t.running) return;
    const left = Math.ceil(t.left);
    for (const mark of [60, 0]) {
      if (left === mark && !cued.current.has(mark)) {
        cued.current.add(mark);
        beep(mark ? 740 : 988, mark ? 160 : 320, mark ? 1 : 2);
        haptic(mark ? 20 : 50);
      }
    }
    if (t.left <= 0) t.pause();
  }, [t.left]); // eslint-disable-line react-hooks/exhaustive-deps
  const over = t.left <= 0 && (t.running || t.paused);
  return (
    <div className={cx('inline-flex items-center gap-2 rounded-xl border px-2.5 h-10', over ? 'border-caution text-caution' : t.running ? 'border-accent/60' : 'border-line-2')}>
      <TimerIcon size={14} className={t.running ? 'text-accent-hi' : 'text-muted'} />
      <span className="mono text-[13px] tabular-nums w-12">{fmtTime(Math.ceil(t.left))}</span>
      <span className="eyebrow !text-[9px]">{over ? 'TIME' : label}</span>
      {!t.running && !t.paused ? (
        <button aria-label={`Start ${minutes}-minute time box`} onClick={() => { cued.current.clear(); t.start(); haptic(10); }} className="h-7 w-7 grid place-items-center rounded-md bg-white/5">
          <Play size={12} />
        </button>
      ) : (
        <>
          <button aria-label={t.paused ? 'Resume' : 'Pause'} onClick={t.paused ? t.resume : t.pause} className="h-7 w-7 grid place-items-center rounded-md bg-white/5">
            {t.paused ? <Play size={12} /> : <Pause size={12} />}
          </button>
          <button aria-label="Reset time box" onClick={t.reset} className="h-7 w-7 grid place-items-center rounded-md bg-white/5">
            <RotateCcw size={12} />
          </button>
        </>
      )}
    </div>
  );
}
