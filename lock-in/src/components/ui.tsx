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
  track = 'rgba(255,255,255,0.07)',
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
  const ticks = 40;
  const inner = r - stroke / 2 - 2.5;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * 2 * Math.PI;
          const len = i % 10 === 0 ? 3.5 : 1.8;
          return (
            <line
              key={i}
              x1={size / 2 + Math.cos(a) * inner}
              y1={size / 2 + Math.sin(a) * inner}
              x2={size / 2 + Math.cos(a) * (inner - len)}
              y2={size / 2 + Math.sin(a) * (inner - len)}
              stroke={i / ticks < v ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)'}
              strokeWidth={1}
            />
          );
        })}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="butt"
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
export function Sheet({
  open,
  onClose,
  title,
  children,
  tall,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  tall?: boolean;
}) {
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
            className={cx(
              'relative w-full max-w-lg glass rounded-t-[6px] md:rounded-[4px] pb-safe overflow-y-auto',
              tall ? 'max-h-[92vh]' : 'max-h-[85vh]',
            )}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 pt-4 pb-3 bg-bg border-b border-line">
              <div className="absolute left-0 top-0 h-px w-10 bg-accent" />
              <div className="mx-auto absolute left-1/2 -translate-x-1/2 top-2 h-[3px] w-10 rounded-[1px] bg-white/15 md:hidden" />
              <div className="eyebrow text-ink">{title}</div>
              <button aria-label="Close" onClick={onClose} className="h-9 w-9 grid place-items-center rounded-[3px] border border-line-2 text-muted">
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
              className={cx(
                'flex-1 h-11 rounded-[3px] mono text-[15px] border transition-all',
                active
                  ? hot
                    ? 'bg-stop text-white border-stop'
                    : 'bg-ink text-bg border-ink font-semibold'
                  : 'bg-surface-3 border-line text-muted',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      {(low || high) && (
        <div className="flex justify-between mt-1.5 eyebrow !text-[9.5px] !text-dim">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cx('flex rounded-[3px] border border-line-2 divide-x divide-line', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative flex-1 h-10 text-[11.5px] font-semibold tracking-[0.12em] uppercase transition-colors',
            value === o.value ? 'text-ink' : 'text-dim',
          )}
          style={{ fontStretch: '110%' }}
        >
          {value === o.value && (
            <motion.div layoutId={`seg-${options.map((x) => x.value).join('')}`} className="absolute inset-0 bg-surface-3 border-b-2 border-accent" />
          )}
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
      {eyebrow && <Eyebrow className="mt-2">{eyebrow}</Eyebrow>}
      <h1 className="display text-[44px] mt-2">{title}</h1>
      <div className="ruler mt-3" aria-hidden />
    </header>
  );
}

/** Minimal line chart. */
export function Sparkline({
  values,
  width = 280,
  height = 64,
  lowerBetter,
  labels,
}: {
  values: number[];
  width?: number;
  height?: number;
  lowerBetter?: boolean;
  labels?: string[];
}) {
  if (values.length === 0)
    return (
      <div className="grid place-items-center text-dim eyebrow" style={{ height }}>
        NO DATA YET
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
        <line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke="rgba(255,255,255,0.05)" strokeDasharray="2 4" />
      ))}
      {values.length > 1 && (
        <motion.path d={d} fill="none" stroke="var(--accent)" strokeWidth={1.8} initial={{ pathLength: 0 } as never} animate={{ pathLength: 1 } as never} transition={{ duration: 1, ease: 'easeOut' }} />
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
      <div className="mono text-[22px] mt-1 text-ink leading-none">{value}</div>
      {sub && <div className="eyebrow !text-[9.5px] mt-1.5">{sub}</div>}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
      <span className="text-[14px] text-ink">{label}</span>
      <Switch on={on} />
    </button>
  );
}

/** Rectangular switch with a square knob (the look of a hardware toggle). */
export function Switch({ on, danger }: { on: boolean; danger?: boolean }) {
  return (
    <span className={cx('relative h-6 w-11 rounded-[2px] border transition-colors shrink-0', on ? (danger ? 'bg-stop border-stop' : 'bg-accent border-accent') : 'bg-surface-3 border-line-2')}>
      <motion.span layout className={cx('absolute top-[3px] h-4 w-4 rounded-[1px]', on ? 'right-[3px] bg-white' : 'left-[3px] bg-muted')} />
    </span>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cx('h-px bg-line', className)} />;
}

/**
 * The instrument readout: week.day as a thin mono numeral (02.3), with a caption under it.
 * The visible digits are decorative; the label carries the meaning for screen readers.
 */
export function Readout({ week, day, caption, size = 86, side, className }: { week: number; day: number; caption?: string; size?: number; side?: boolean; className?: string }) {
  return (
    <div className={cx(side && 'flex items-end gap-3', className)} role="img" aria-label={`Week ${week}, day ${day}`}>
      <div className="readout shrink-0" style={{ fontSize: size }} aria-hidden>
        {String(week).padStart(2, '0')}
        <span className="pt">.</span>
        {day}
      </div>
      {caption && (
        <div className={cx('mono text-[10px] tracking-[0.1em] text-muted uppercase leading-snug whitespace-pre-line', side ? 'pb-0.5 min-w-0' : 'mt-2')} aria-hidden>
          {caption}
        </div>
      )}
    </div>
  );
}
