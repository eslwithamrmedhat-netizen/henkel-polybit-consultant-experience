import { motion } from 'framer-motion';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';
import { cx, Eyebrow, haptic, Ring } from '@/components/ui';
import { beep } from '../session/useRestTimer';
import { useWakeLock } from './Timers';

/** "5" → [5,5]; "10–12" → [10,12]; "8/arm" → [8,8]; "AMRAP-2" / "(12 + 12)" → [24,24] / undefined. */
export function repTarget(reps?: string): [number, number] | undefined {
  if (!reps) return undefined;
  const plus = reps.match(/\((\d+)\s*\+\s*(\d+)\)/);
  if (plus) {
    const t = Number(plus[1]) + Number(plus[2]);
    return [t, t];
  }
  const range = reps.match(/^(\d+)\s*[–-]\s*(\d+)/);
  if (range) return [Number(range[1]), Number(range[2])];
  const one = reps.match(/^(\d+)(?![\ds])/);
  if (one) return [Number(one[1]), Number(one[1])];
  return undefined;
}

/**
 * Full-screen rep counter: the whole screen is one tap target (+1), with −1 and reset.
 * Cues when the prescribed target is reached. `onLog(reps)` writes the set.
 */
export function RepCounter({
  open,
  title,
  setLabel,
  reps,
  onLog,
  onClose,
}: {
  open: boolean;
  title: string;
  setLabel: string;
  reps?: string;
  onLog: (n: number) => void;
  onClose: () => void;
}) {
  const [n, setN] = useState(0);
  const target = repTarget(reps);
  useWakeLock(open);

  useEffect(() => {
    if (open) setN(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') {
        e.preventDefault();
        tap(1);
      }
      if (e.key === 'Backspace' || e.key === 'ArrowDown') tap(-1);
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tap = (d: number) => {
    setN((x) => {
      const v = Math.max(0, x + d);
      if (d > 0) {
        if (target && (v === target[0] || v === target[1])) {
          beep(v === target[1] ? 988 : 880, 160, v === target[1] ? 2 : 1);
          haptic(30);
        } else haptic(10);
      }
      return v;
    });
  };

  const hit = target && n >= target[0];
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] bg-bg flex flex-col pt-safe pb-safe" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="flex items-center justify-between px-4 h-14">
            <button aria-label="Close counter" onClick={onClose} className="h-10 w-10 grid place-items-center text-muted">
              <X size={20} />
            </button>
            <div className="text-center min-w-0">
              <div className="eyebrow !text-[9.5px]">{setLabel}</div>
              <div className="display-wide text-[12.5px] truncate">{title}</div>
            </div>
            <button aria-label="Reset count" onClick={() => setN(0)} className="h-10 w-10 grid place-items-center text-muted">
              <RotateCcw size={18} />
            </button>
          </div>

          <button aria-label="Add one rep" onClick={() => tap(1)} className="flex-1 mx-4 rounded-[28px] border border-line-2 bg-surface relative overflow-hidden active:bg-surface-2 select-none">
            <div className={cx('absolute inset-0 transition-colors', hit ? 'bg-go/10' : '')} />
            <div className="relative h-full flex flex-col items-center justify-center">
              <Ring value={target ? Math.min(1, n / target[1]) : 0} size={260} stroke={8} color={hit ? 'var(--go)' : 'var(--accent)'}>
                <motion.span key={n} initial={{ scale: 0.85, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="mono text-[110px] font-semibold leading-none">
                  {n}
                </motion.span>
              </Ring>
              <div className="eyebrow mt-6">{target ? `TARGET ${reps}` : reps ? `PRESCRIBED ${reps}` : 'TAP ANYWHERE TO COUNT'}</div>
              <div className="eyebrow !text-[9px] !text-dim mt-2">TAP = +1 REP</div>
            </div>
          </button>

          <div className="grid grid-cols-[64px_1fr] gap-2.5 px-4 pt-3">
            <button aria-label="Remove one rep" onClick={() => tap(-1)} className="btn btn-ghost !px-0">
              <Minus size={18} />
            </button>
            <button
              className={cx('btn', n ? 'btn-primary' : 'btn-ghost opacity-40 pointer-events-none')}
              onClick={() => {
                onLog(n);
                onClose();
              }}
            >
              LOG SET · {n} REPS
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Rounds + reps tally (AMRAPs, kickboxing rounds, anything). Controlled or standalone. */
export function RoundCounter({
  rounds,
  reps,
  onChange,
  title = 'ROUND COUNTER',
}: {
  rounds: number;
  reps: number;
  onChange: (rounds: number, reps: number) => void;
  title?: string;
}) {
  const bump = (r: number, p: number) => {
    haptic(r ? 25 : 8);
    if (r > 0) beep(880, 110);
    onChange(Math.max(0, rounds + r), Math.max(0, r > 0 ? 0 : reps + p));
  };
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>{title}</Eyebrow>
        <button className="eyebrow !text-[9px]" onClick={() => onChange(0, 0)}>
          RESET
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 mt-3">
        <div className="text-center">
          <div className="mono text-[56px] leading-none">{rounds}</div>
          <div className="eyebrow !text-[9px] mt-1">ROUNDS</div>
        </div>
        <div className="text-center">
          <div className="mono text-[56px] leading-none text-muted">+{reps}</div>
          <div className="eyebrow !text-[9px] mt-1">REPS</div>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1fr_56px] gap-2 mt-4">
        <button className="btn btn-primary !h-16 !text-[15px]" onClick={() => bump(1, 0)}>
          <Plus size={18} /> ROUND
        </button>
        <button className="btn btn-ghost !h-16" onClick={() => bump(0, 1)}>
          <Plus size={16} /> REP
        </button>
        <button aria-label="Undo" className="btn btn-ghost !h-16 !px-0" onClick={() => (reps > 0 ? bump(0, -1) : rounds > 0 ? onChange(rounds - 1, 0) : undefined)}>
          <Minus size={16} />
        </button>
      </div>
      <p className="text-[11px] text-dim mt-2.5">+ ROUND resets partial reps. − removes a rep, then a round.</p>
    </div>
  );
}

/** Self-contained tally for the Timer screen. */
export function StandaloneCounter() {
  const [v, setV] = useState({ rounds: 0, reps: 0 });
  return <RoundCounter rounds={v.rounds} reps={v.reps} onChange={(rounds, reps) => setV({ rounds, reps })} title="COUNTER" />;
}
