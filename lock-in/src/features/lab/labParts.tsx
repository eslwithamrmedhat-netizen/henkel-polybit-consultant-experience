import { Rotate3d } from 'lucide-react';
import { GlassButton } from '@/components/glass';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '@/components/ui';
import { drawSkeleton, nearestFrame } from '@/form/pose';
import type { PoseTrack } from '@/form/types';
import { symmetry } from '@/lab/analyze';
import { drawScene, sceneFrame, type Scene } from '@/lab/scene';
import type { LabAnalysis, LabRep, LabRow, LabTestId } from '@/lab/types';

const fin = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
export const fmt = (v: number | null | undefined, unit = '') => (fin(v) ? `${Math.round(v * 10) / 10}${unit}` : '–');
const signed = (v: number | null | undefined, unit = '') => (fin(v) ? `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}${unit}` : '–');

/** One line for lists: the measure that matters most for the test. */
export function headline(a: LabAnalysis): string {
  if (!a.reps.length) return a.test === 'jump' ? 'No jumps found' : 'No reps found';
  const row = (l: string) => a.rows.find((r) => r.label === l);
  if (a.test === 'jump') {
    const h = row('Jump height');
    if (fin(h?.left) && fin(h?.right)) return `Jump L ${fmt(h!.left, ' cm')} · R ${fmt(h!.right, ' cm')}`;
    return `Jump ${fmt(h?.both ?? h?.left ?? h?.right, ' cm')} · ${a.reps.length} jumps`;
  }
  const k = row('Knee inward');
  return `Knee inward L ${signed(k?.left, '°')} · R ${signed(k?.right, '°')}`;
}

/** Theme colours for canvases (CSS variables don't reach canvas). */
export function useThemeColors() {
  const [c, setC] = useState(read);
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = () => setC(read());
    m?.addEventListener?.('change', on);
    return () => m?.removeEventListener?.('change', on);
  }, []);
  return c;
}
function read() {
  const s = typeof window === 'undefined' ? null : getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => s?.getPropertyValue(n).trim() || d;
  return { left: v('--accent-hi', '#f2525c'), right: v('--text', '#eeece7'), mid: v('--muted', '#a19f9a'), floor: v('--surface-2', '#1a1a1c'), floorAlt: v('--surface-3', '#232326') };
}

/** Left and right side by side, with the gap and a symmetry figure. */
export function LrTable({ rows }: { rows: LabRow[] }) {
  return (
    <table className="w-full text-[13.5px]" data-raw>
      <thead>
        <tr className="eyebrow !text-[11px]">
          <th className="text-left font-normal pb-2">Measure</th>
          <th className="text-right font-normal pb-2 pl-3 text-accent-hi">Left</th>
          <th className="text-right font-normal pb-2 pl-3">Right</th>
          <th className="text-right font-normal pb-2 pl-3">Gap</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((r) => {
          const both = r.left == null && r.right == null;
          const gap = fin(r.left) && fin(r.right) ? r.right - r.left : null;
          const sym = r.unit === 'cm' ? symmetry(r.left, r.right) : null;
          return (
            <tr key={r.label} className="align-top">
              <td className="py-2.5 pr-2">
                <span className="block">{r.label}</span>
                <span className="block text-[12px] text-dim leading-snug mt-0.5">{r.hint}</span>
              </td>
              {both ? (
                <td colSpan={3} className="py-2.5 pl-3 text-right mono whitespace-nowrap">
                  {fmt(r.both, unitOf(r))}
                </td>
              ) : (
                <>
                  <td className="py-2.5 pl-3 text-right mono whitespace-nowrap text-accent-hi">{fmt(r.left, unitOf(r))}</td>
                  <td className="py-2.5 pl-3 text-right mono whitespace-nowrap">{fmt(r.right, unitOf(r))}</td>
                  <td className="py-2.5 pl-3 text-right mono whitespace-nowrap text-muted">{sym != null ? `${Math.round(sym)}%` : r.label === 'Reps' ? '' : signed(gap, unitOf(r))}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
const unitOf = (r: LabRow) => (r.unit === '°' || r.unit === '%' ? r.unit : r.unit ? ` ${r.unit}` : '');

export function RepTable({ test, reps, onPick }: { test: LabTestId; reps: LabRep[]; onPick: (t: number) => void }) {
  const jump = test === 'jump';
  const single = test === 'single_leg_squat';
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-[13px] min-w-[300px]" data-raw>
        <thead>
          <tr className="eyebrow !text-[11px]">
            <th className="text-left font-normal pb-2 px-1">#</th>
            <th className="text-left font-normal pb-2 px-1">Leg</th>
            {jump ? (
              <>
                <th className="text-right font-normal pb-2 px-1">Height</th>
                <th className="text-right font-normal pb-2 px-1">Air</th>
              </>
            ) : (
              <th className="text-right font-normal pb-2 px-1">Depth</th>
            )}
            <th className="text-right font-normal pb-2 px-1">Knee in</th>
            {single && <th className="text-right font-normal pb-2 px-1">Hip drop</th>}
            {single && <th className="text-right font-normal pb-2 px-1">Trunk</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {reps.map((r, i) => {
            const knee = r.stance === 'left' ? r.kneeInLeft : r.stance === 'right' ? r.kneeInRight : null;
            return (
              <tr key={i} onClick={() => onPick(r.tKey)} className="cursor-pointer active:bg-surface-2">
                <td className="py-2 px-1 mono text-dim">{i + 1}</td>
                <td className={cx('py-2 px-1', r.stance === 'left' && 'text-accent-hi')}>{r.stance === 'both' ? 'Both' : r.stance === 'left' ? 'Left' : 'Right'}</td>
                {jump ? (
                  <>
                    <td className="py-2 px-1 text-right mono">{fmt(r.heightCm, ' cm')}</td>
                    <td className="py-2 px-1 text-right mono text-muted">{fmt(r.flightMs, ' ms')}</td>
                  </>
                ) : (
                  <td className="py-2 px-1 text-right mono">{fmt(r.depthPct, '%')}</td>
                )}
                <td className="py-2 px-1 text-right mono">{r.stance === 'both' ? `${signed(r.kneeInLeft, '°')} / ${signed(r.kneeInRight, '°')}` : signed(knee, '°')}</td>
                {single && <td className="py-2 px-1 text-right mono">{fmt(r.pelvisDrop, '°')}</td>}
                {single && <td className="py-2 px-1 text-right mono">{fmt(r.trunkLean, '°')}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export interface ChartLine {
  label: string;
  values: number[];
  tone: 'left' | 'right' | 'mid';
}

/** A curve over the clip, with the play cursor. Tap or drag to move the cursor. */
export function LabChart({
  title,
  unit,
  t,
  lines,
  time,
  onSeek,
  zero = true,
}: {
  title: string;
  unit: string;
  t: number[];
  lines: ChartLine[];
  time: number;
  onSeek: (t: number) => void;
  zero?: boolean;
}) {
  const W = 340,
    H = 120,
    pad = { l: 34, r: 8, t: 8, b: 18 };
  const all = lines.flatMap((l) => l.values.filter(Number.isFinite));
  if (!all.length || t.length < 2) return null;
  let lo = Math.min(...all, zero ? 0 : Infinity),
    hi = Math.max(...all, zero ? 0 : -Infinity);
  if (hi - lo < 4) [lo, hi] = [lo - 2, hi + 2];
  const span = hi - lo;
  lo -= span * 0.08;
  hi += span * 0.08;
  const t0 = t[0],
    t1 = t[t.length - 1];
  const X = (v: number) => pad.l + ((v - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const stroke = { left: 'var(--accent-hi)', right: 'var(--text)', mid: 'var(--muted)' } as const;
  const path = (vals: number[]) => {
    let d = '',
      pen = false;
    const step = Math.max(1, Math.floor(vals.length / 400));
    for (let i = 0; i < vals.length; i += step) {
      const v = vals[i];
      if (!Number.isFinite(v)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${X(t[i]).toFixed(1)},${Y(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const seek = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    onSeek(Math.max(t0, Math.min(t1, t0 + ((x - pad.l) / (W - pad.l - pad.r)) * (t1 - t0))));
  };
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1].map((v) => Math.round(v));
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="eyebrow">{title}</span>
        <span className="flex gap-3 text-[11.5px] text-muted">
          {lines.map((l) => (
            <span key={l.label} className="flex items-center gap-1">
              <span className="inline-block w-3 h-[2px]" style={{ background: stroke[l.tone] }} />
              {l.label}
            </span>
          ))}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full mt-2 touch-none select-none"
        role="img"
        aria-label={`${title} over the clip`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seek(e);
        }}
        onPointerMove={(e) => e.buttons && seek(e)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
            <text x={pad.l - 5} y={Y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--dim)" className="mono">
              {v}
              {unit}
            </text>
          </g>
        ))}
        {zero && lo < 0 && hi > 0 && <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--line-2)" />}
        {lines.map((l) => (
          <path key={l.label} d={path(l.values)} fill="none" stroke={stroke[l.tone]} strokeWidth="1.8" strokeLinejoin="round" />
        ))}
        <line x1={X(time)} x2={X(time)} y1={pad.t} y2={H - pad.b} stroke="var(--accent)" strokeWidth="1.2" />
        <text x={pad.l} y={H - 4} fontSize="10" fill="var(--dim)" className="mono">
          0 s
        </text>
        <text x={W - pad.r} y={H - 4} fontSize="10" fill="var(--dim)" textAnchor="end" className="mono">
          {(t1 - t0).toFixed(1)} s
        </text>
      </svg>
    </figure>
  );
}

/** The 3D skeleton on a floor. Drag to turn it. */
export function Viewer3D({ scene, time }: { scene: Scene; time: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const colors = useThemeColors();
  const [view, setView] = useState({ yaw: 0.5, pitch: 0.22 });
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const pts = useMemo(() => sceneFrame(scene, time), [scene, time]);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth,
      h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, pts, { ...view, w, h, span: scene.span, colors });
  }, [pts, view, scene.span, colors]);
  return (
    <div className="relative">
      <canvas
        ref={ref}
        className="block w-full h-[360px] touch-none cursor-grab rounded-lg bg-surface"
        aria-label="3D view of the tracked body. Drag to turn it."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, ...view };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setView({ yaw: d.yaw + (e.clientX - d.x) * 0.01, pitch: Math.max(-0.1, Math.min(1.2, d.pitch + (e.clientY - d.y) * 0.006)) });
        }}
        onPointerUp={() => (drag.current = null)}
      />
      <div className="absolute top-2 left-3 right-3 flex justify-between text-[11.5px] pointer-events-none">
        <span className="flex gap-3">
          <span className="flex items-center gap-1.5 text-accent-hi">
            <span className="inline-block h-2 w-2 rounded-full bg-accent-hi" /> Left
          </span>
          <span className="flex items-center gap-1.5 text-ink">
            <span className="inline-block h-2 w-2 rounded-full bg-ink" /> Right
          </span>
        </span>
        <span className="text-muted flex items-center gap-1">
          <Rotate3d size={13} /> Drag to turn · Depth is an estimate
        </span>
      </div>
      <div className="absolute bottom-2 right-2 flex gap-2">
        {[
          ['Front', 0, 0.12],
          ['Side', Math.PI / 2, 0.12],
          ['Above', 0.3, 1.1],
        ].map(([label, yaw, pitch]) => (
          <GlassButton
            key={label as string}
            size="sm"
            pull={false}
            onClick={() => setView({ yaw: yaw as number, pitch: pitch as number })}
            fallback={
              <button className="h-8 px-4 rounded-full bg-surface-3 text-[13px] font-semibold text-muted" onClick={() => setView({ yaw: yaw as number, pitch: pitch as number })}>
                {label}
              </button>
            }
          >
            {label}
          </GlassButton>
        ))}
      </div>
    </div>
  );
}

/** The clip with the tracked points drawn on, kept in step with the shared clock. */
export function VideoOverlay({ src, track, time, playing, onTime, onEnd }: { src: string; track: PoseTrack; time: number; playing: boolean; onTime: (t: number) => void; onEnd: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (playing) el.play().catch(() => undefined);
    else el.pause();
  }, [playing]);
  useEffect(() => {
    const el = v.current;
    if (el && !playing && Math.abs(el.currentTime - time) > 0.04) el.currentTime = time;
  }, [time, playing]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      if (v.current) onTime(v.current.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, onTime]);
  useEffect(() => {
    const cv = c.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const f = nearestFrame(track, time);
    if (f) drawSkeleton(ctx, f, cv.width, cv.height);
  }, [time, track]);
  const k = Math.min(1, 720 / Math.max(track.width, track.height));
  return (
    <div className="relative rounded-lg overflow-hidden bg-black mx-auto" style={{ aspectRatio: `${track.width} / ${track.height}`, maxHeight: '60vh' }}>
      <video ref={v} src={src} playsInline muted onEnded={onEnd} className="absolute inset-0 w-full h-full object-contain" />
      <canvas ref={c} width={Math.round(track.width * k)} height={Math.round(track.height * k)} className="absolute inset-0 w-full h-full" aria-hidden />
    </div>
  );
}
