import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { Trend } from '@/domain/metrics';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function haptic(ms = 8) {
  if (Capacitor.isNativePlatform()) {
    Haptics.impact({ style: ms >= 30 ? ImpactStyle.Heavy : ms >= 14 ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => undefined);
    return;
  }
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('eyebrow', className)}>{children}</div>;
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div className={cx('card', onClick && 'cursor-pointer active:scale-[0.99] transition-transform', className)} onClick={onClick}>
      {children}
    </div>
  );
}

/** Animated number counter. */
export function Counter({ value, decimals = 0, className, duration = 0.9 }: { value: number; decimals?: number; className?: string; duration?: number }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => v.toFixed(decimals));
  const [out, setOut] = useState((0).toFixed(decimals));
  useEffect(() => {
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    const unsub = text.on('change', setOut);
    return () => {
      c.stop();
      unsub();
    };
  }, [value, duration, mv, text]);
  return <span className={cx('mono', className)}>{out}</span>;
}

/** Progress ring. */
export function Ring({
  value,
  size = 64,
  stroke = 5,
  color = 'var(--accent)',
  track = 'var(--track)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

export function TrendMark({ trend, className }: { trend: Trend; className?: string }) {
  const map: Record<Trend, [string, string]> = {
    up: ['↑', 'text-go'],
    same: ['→', 'text-muted'],
    down: ['↓', 'text-caution'],
    none: ['—', 'text-dim'],
  };
  const [g, c] = map[trend];
  return <span className={cx('mono', c, className)}>{g}</span>;
}

/** Bottom sheet modal. */
export function Sheet({ open, onClose, title, children, tall }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; tall?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/75" onClick={onClose} />
          <motion.div
            role="dialog"
            className={cx('relative w-full max-w-lg glass rounded-t-[18px] md:rounded-[14px] pb-safe overflow-y-auto', tall ? 'max-h-[92vh]' : 'max-h-[85vh]')}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 pt-5 pb-3 bg-bg">
              <div className="mx-auto absolute left-1/2 -translate-x-1/2 top-2 h-1 w-9 rounded-full bg-[var(--line-2)] md:hidden" />
              <div className="text-[17px] font-semibold text-ink">{title}</div>
              <button aria-label="Close" onClick={onClose} className="-mr-2 h-9 w-9 grid place-items-center rounded-full text-muted">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 pb-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** 1–5 / 0–10 tap scale. */
export function Scale({
  value,
  onChange,
  min = 1,
  max = 5,
  low,
  high,
  danger,
}: {
  value?: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  low?: string;
  high?: string;
  /** Values above this render as warning. */
  danger?: number;
}) {
  const items = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div>
      <div className="flex gap-1.5">
        {items.map((n) => {
          const active = value === n;
          const hot = danger !== undefined && n > danger;
          return (
            <button
              key={n}
              onClick={() => {
                haptic();
                onChange(n);
              }}
              className={cx('flex-1 h-11 rounded-[10px] mono text-[16px] transition-all', active ? (hot ? 'bg-stop text-white' : 'bg-ink text-bg font-semibold') : 'bg-surface-2 text-muted')}
            >
              {n}
            </button>
          );
        })}
      </div>
      {(low || high) && (
        <div className="flex justify-between mt-1.5 text-[12px] text-dim">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('flex border-b border-line-2', className)}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cx('relative flex-1 h-11 text-[15px] font-semibold transition-colors', value === o.value ? 'text-ink' : 'text-muted')}>
          {/* CSS, not a shared-layout animation: switching tabs unmounts a layoutId element, which
              leaves the page's exit waiting forever, so the next navigation stalls. */}
          <span aria-hidden className={cx('absolute inset-x-0 -bottom-px h-0.5 bg-accent transition-opacity duration-200', value === o.value ? 'opacity-100' : 'opacity-0')} />
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ScreenHeader({ eyebrow, title, back, right }: { eyebrow?: ReactNode; title: ReactNode; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="pt-safe px-5 pb-4">
      <div className="flex items-center justify-between h-10">
        {back ? (
          <button onClick={() => nav(-1)} className="-ml-2 h-10 w-10 grid place-items-center text-muted" aria-label="Back">
            <ChevronLeft size={22} />
          </button>
        ) : (
          <span />
        )}
        {right}
      </div>
      {eyebrow && <Eyebrow className="mt-3">{eyebrow}</Eyebrow>}
      <h1 className="display text-[34px] mt-1">{title}</h1>
    </header>
  );
}

/** Minimal line chart. */
export function Sparkline({ values, width = 280, height = 64, lowerBetter, labels }: { values: number[]; width?: number; height?: number; lowerBetter?: boolean; labels?: string[] }) {
  if (values.length === 0)
    return (
      <div className="grid place-items-center text-dim eyebrow" style={{ height }}>
        No data yet
      </div>
    );
  const pad = 8;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xs = values.map((_, i) => (values.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1)));
  const ys = values.map((v) => {
    const t = (v - min) / span;
    const y = lowerBetter ? t : 1 - t;
    return pad + y * (height - pad * 2 - 12);
  });
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none">
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke="var(--line)" strokeDasharray="2 4" />
      ))}
      {values.length > 1 && (
        <motion.path
          d={d}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.8}
          initial={{ pathLength: 0 } as never}
          animate={{ pathLength: 1 } as never}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      )}
      {xs.map((x, i) => (
        <g key={i}>
          <circle cx={x} cy={ys[i]} r={i === xs.length - 1 ? 3.6 : 2.4} fill={i === xs.length - 1 ? 'var(--text)' : 'var(--accent)'} />
          {labels?.[i] && (
            <text x={x} y={height - 1} textAnchor="middle" fontSize="9" fill="var(--dim)" fontFamily="var(--font-mono)">
              {labels[i]}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function Stat({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Eyebrow>{label}</Eyebrow>
      <div className="mono text-[24px] font-semibold mt-1 text-ink leading-none">{value}</div>
      {sub && <div className="text-[12.5px] text-dim mt-1.5">{sub}</div>}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
      <span className="text-[15px] text-ink">{label}</span>
      <Switch on={on} />
    </button>
  );
}

export function Switch({ on, danger }: { on: boolean; danger?: boolean }) {
  return (
    <span className={cx('relative h-[28px] w-[48px] rounded-full transition-colors shrink-0', on ? (danger ? 'bg-stop' : 'bg-accent') : 'bg-surface-3')}>
      {/* CSS, not a framer-motion layout element: one that unmounts inside a page (a setup step
          giving way to a progress step) leaves the page's exit waiting forever, and navigation stalls. */}
      <span className={cx('absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-[left] duration-200', on ? 'left-[23px]' : 'left-[3px]')} />
    </span>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cx('h-px bg-line', className)} />;
}

/**
 * Font size for a poster headline (Tektur at 75% width, capitals ≈ 0.52em each),
 * so the longest line fills the screen width without overflowing.
 */
export function posterSize(lines: string[], max = 104) {
  const longest = Math.max(4, ...lines.map((l) => l.length));
  return `min(${max}px, calc((min(100vw, 512px) - 40px) / ${(longest * 0.52).toFixed(2)}))`;
}
