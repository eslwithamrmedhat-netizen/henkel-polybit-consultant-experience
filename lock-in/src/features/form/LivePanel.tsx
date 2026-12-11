import { useMemo } from 'react';
import type { LiveSeries } from '@/form/analyze';
import { badgeStatus, MARK_COLOR } from '@/form/hud';
import { checkStates, phaseAt, phaseNames, repNumbers, repOwning, speedState } from '@/form/live';
import { marksAt, type Mark } from '@/form/marks';
import type { CheckStatus, ExerciseId, FormAnalysis } from '@/form/types';
import { cx } from '@/components/ui';

const WORD: Record<CheckStatus, string> = { good: 'On target', warn: 'Borderline', fault: 'Fix', variant: 'Variant', note: 'Note', not_visible: 'Not measured' };
const BONE = MARK_COLOR.variant;

function Head({ children, right }: { children: string; right?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-white/15 pb-1 mt-3.5 mb-1.5">
      <h4 className="text-[12px] font-semibold text-white">{children}</h4>
      {right && <span className="text-[10.5px] text-white/45">{right}</span>}
    </div>
  );
}

function Dot({ status }: { status: CheckStatus }) {
  const c = MARK_COLOR[status];
  return <span aria-hidden className="inline-block h-2 w-2 rounded-full shrink-0" style={status === 'variant' ? { border: `1.5px solid ${c}` } : { background: c }} />;
}

/** The bar's height over the whole clip, each rep shaded, with a cursor at now. Tap to jump. */
function HeightGraph({ series, a, time, duration, seek, owner }: { series: number[]; a: FormAnalysis; time: number; duration: number; seek: (t: number) => void; owner: number }) {
  const W = 200;
  const H = 56;
  const { path, max } = useMemo(() => {
    const n = series.length;
    const step = Math.max(1, Math.floor(n / 240));
    const vals = series.filter(Number.isFinite);
    const max = Math.max(0.05, ...vals);
    let d = '';
    for (let i = 0; i < n; i += step) {
      const v = series[i];
      if (!Number.isFinite(v)) continue;
      d += `${d ? 'L' : 'M'}${((i / n) * W).toFixed(1)},${(H - 4 - (v / max) * (H - 14)).toFixed(1)}`;
    }
    return { path: d, max };
  }, [series]);
  const X = (t: number) => (t / Math.max(duration, 1e-3)) * W;
  const now = Math.min(series.length - 1, Math.max(0, Math.floor((time / Math.max(duration, 1e-3)) * series.length)));
  const nowV = series[now];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-14 block cursor-pointer"
      preserveAspectRatio="none"
      role="img"
      aria-label="Bar height over the clip; tap to jump"
      onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        seek(((e.clientX - r.left) / r.width) * duration);
      }}
    >
      {a.reps.map((r) => (
        <g key={r.index}>
          <rect x={X(r.start)} y={0} width={Math.max(1, X(r.end) - X(r.start))} height={H} fill={r.index === owner ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)'} />
          <text x={X(r.start) + 1.5} y={8} fontSize={7} fill="rgba(255,255,255,0.5)">
            {r.index}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="rgba(126,170,255,0.95)" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      <line x1={X(time)} x2={X(time)} y1={0} y2={H} stroke="#fff" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {Number.isFinite(nowV) && <circle cx={X(time)} cy={H - 4 - (nowV / max) * (H - 14)} r={2.2} fill="#fff" />}
    </svg>
  );
}

/**
 * The numbers beside the clip, as it plays: the rep and its phase, the bar's height and speed,
 * the live readings numbered as on the body, and each check of this rep as it is read.
 */
export function LiftPanel({
  a,
  ex,
  name,
  live,
  speed,
  marks,
  time,
  duration,
  seek,
}: {
  a: FormAnalysis;
  ex: ExerciseId;
  name: string;
  live: LiveSeries | null;
  speed: number[];
  marks: Mark[];
  time: number;
  duration: number;
  seek: (t: number) => void;
}) {
  const fi = Math.max(0, Math.floor(time * a.fps));
  const owner = repOwning(a.reps, time);
  const done = owner ? time >= owner.end - 1e-3 : false;
  const phases = phaseNames(ex, a.variant);
  const phase = phaseAt(owner, ex, time);
  const v = speed[Math.min(speed.length - 1, fi)];
  const now = marksAt(marks, time);
  const view = a.confidence.view === 'oblique' ? 'Angled view' : a.confidence.view === 'front' ? 'Front view' : 'Side view';
  const rows = live?.rows ?? [];
  const height = live?.barHeight[Math.min((live?.barHeight.length ?? 1) - 1, fi)];
  // a rep with nothing measured on it has no score to show
  const scored = (r: FormAnalysis['reps'][number]) => a.checks.some((c) => c.id !== 'lowering' && !['not_visible', 'note'].includes(c.perRep[r.index - 1]?.status ?? 'not_visible'));
  return (
    <div className="@container bg-[#0e0f12] text-white p-3 min-w-0 text-[12px] leading-snug">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold leading-tight break-words">{name}</h3>
          <p className="text-[11px] text-white/55 mt-0.5">
            {view}
            {owner ? ` · rep\u00a0${owner.index}\u00a0of\u00a0${a.reps.length}` : ''}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[26px] font-extrabold leading-none tabular-nums">{owner && done && scored(owner) ? owner.score : '–'}</p>
          <p className="text-[10px] text-white/45 mt-0.5">rep score</p>
        </div>
      </div>

      <div className="grid grid-cols-2 @[230px]:grid-cols-4 gap-x-2 mt-3" role="list" aria-label="Phase of the rep">
        {phases.map((p, k) => (
          <span key={p} role="listitem" aria-current={k === phase || undefined} className={cx('text-center text-[11px] pb-1 border-b-2', k === phase ? 'border-white text-white font-semibold' : 'border-white/15 text-white/45')}>
            {p}
          </span>
        ))}
      </div>

      {a.reps.length > 0 && (
        <div className="grid grid-cols-5 gap-x-1.5 gap-y-1 mt-2.5">
          {a.reps.map((r) => {
            const shown = time >= r.end - 1e-3 && scored(r);
            return (
              <button
                key={r.index}
                onClick={() => seek(Math.max(0, r.start - 0.3))}
                aria-label={`Jump to rep ${r.index}`}
                className={cx('text-left pt-1 border-t-2', r === owner ? 'border-white' : 'border-white/15')}
              >
                <span className="block text-[9.5px] text-white/45">{r.index}</span>
                <span className="block text-[13px] font-bold tabular-nums leading-tight">{shown ? r.score : '–'}</span>
              </button>
            );
          })}
        </div>
      )}

      <Head right={`${time.toFixed(1)} of ${duration.toFixed(0)} s`}>Bar height</Head>
      {live && <HeightGraph series={live.barHeight} a={a} time={time} duration={duration} seek={seek} owner={owner?.index ?? 0} />}

      <div className="flex items-end gap-2 mt-2">
        <p className="text-[30px] font-extrabold leading-none tabular-nums">{Number.isFinite(v) ? Math.abs(v).toFixed(2) : '–'}</p>
        <p className="text-[11px] text-white/55 pb-0.5">
          m/s
          <br />
          <span className="text-[rgb(126,170,255)]">{speedState(v)}</span>
        </p>
      </div>

      {owner && (
        <>
          <Head>{`Rep ${owner.index} numbers`}</Head>
          <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
            {repNumbers(owner, ex, time).map((n) => (
              <div key={n.label} className="min-w-0">
                <dt className="text-[10.5px] text-white/50">{n.label}</dt>
                <dd className="text-[12.5px] font-semibold tabular-nums">{n.value ?? '…'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {(rows.length > 0 || height != null) && (
        <>
          <Head right="now">Live</Head>
          <ul className="space-y-1">
            {rows.map((r, k) => {
              const st = badgeStatus(r, now);
              return (
                <li key={r.label} className="flex items-center gap-1.5">
                  <span className="grid place-items-center h-4 w-4 rounded-full text-[9.5px] font-extrabold text-[#0b0c0f] shrink-0" style={{ background: st ? MARK_COLOR[st] : BONE }}>
                    {k + 1}
                  </span>
                  <span className="flex-1 min-w-0 text-white/85 break-words">{r.label}</span>
                  <span data-raw className="font-semibold tabular-nums shrink-0" style={st ? { color: MARK_COLOR[st] } : undefined}>
                    {r.show(Math.min(r.values.length - 1, fi))}
                  </span>
                </li>
              );
            })}
            {height != null && Number.isFinite(height) && (
              <li className="flex items-center gap-1.5">
                <span className="grid place-items-center h-4 w-4 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-[rgb(126,170,255)]" />
                </span>
                <span className="flex-1 min-w-0 text-white/85">Bar height</span>
                <span data-raw className="font-semibold tabular-nums shrink-0 text-[rgb(126,170,255)]">
                  {Math.max(0, Math.round(height * 100))} cm
                </span>
              </li>
            )}
          </ul>
        </>
      )}

      {owner && (
        <>
          <Head>{`Rep ${owner.index} checks`}</Head>
          <ul className="space-y-1">
            {checkStates(a, owner, time).map(({ id, title, state }) => (
              <li key={id} className="flex items-start gap-1.5">
                <span className="mt-[5px]">
                  {state.kind === 'done' ? <Dot status={state.status} /> : <span aria-hidden className="block h-2 w-2 border border-white/30" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={cx('block', state.kind === 'done' ? 'text-white' : 'text-white/55')}>{title}</span>
                  {state.kind === 'done' && <span className="block text-[10.5px] text-white/50">{state.text}</span>}
                </span>
                <span className="shrink-0 text-[10.5px]" style={state.kind === 'done' ? { color: MARK_COLOR[state.status] } : undefined}>
                  {state.kind === 'done' ? WORD[state.status] : state.kind === 'waiting' ? <span className="text-white/40">waiting</span> : <span className="text-white/40">not measured</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
