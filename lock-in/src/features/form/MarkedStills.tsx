import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LiftCheck, MovementCheck } from '@/form/history';
import { drawActionMark, drawMarks, hudSeries } from '@/form/hud';
import { marksForStill, marksOf, type Mark } from '@/form/marks';
import { Dot, STATUS } from './reportParts';
import { frameNear } from './Replay';

interface StillLike {
  t: number;
  label: string;
  dataUrl: string;
}

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** Text on a still is sized for the photo shown about a phone's width across. */
const stillScale = (w: number) => Math.max(1, w / 380);

/**
 * One saved still with the readings taken at that moment drawn on it, at the photo's own shape
 * (no crop, so the marks stay on the joints). Composed here rather than saved, so older checks
 * get it too and the stills sent to the AI coach stay plain. Falls back to the plain still.
 */
function MarkedStill({ still, draw, drawKey, caption }: { still: StillLike; draw: Draw | null; drawKey: string; caption: ReactNode }) {
  const [src, setSrc] = useState(still.dataUrl);
  useEffect(() => {
    setSrc(still.dataUrl);
    if (!draw) return;
    let live = true;
    const img = new Image();
    img.src = still.dataUrl;
    (async () => {
      try {
        await img.decode();
        await document.fonts?.ready;
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx || !live) return;
        ctx.drawImage(img, 0, 0);
        draw(ctx, c.width, c.height);
        // a picture, not a live canvas, so it prints and saves like the rest of the report
        if (live) setSrc(c.toDataURL('image/jpeg', 0.9));
      } catch {
        /* keep the plain still */
      }
    })();
    return () => {
      live = false;
    };
    // drawKey stands for `draw`, which is a new closure on every render
  }, [still.dataUrl, drawKey]);
  return (
    <figure className="card overflow-hidden print-avoid">
      <img src={src} alt={`${still.label}, with the tracked skeleton and the readings taken at that moment`} className="block w-full h-auto bg-black" />
      <figcaption className="px-2.5 py-2">{caption}</figcaption>
    </figure>
  );
}

function Readings({ marks }: { marks: Mark[] }) {
  if (!marks.length) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {marks.map((m) => (
        <li key={m.id} className="flex items-baseline gap-2 text-[13px] leading-snug">
          <Dot s={m.status} className="translate-y-[-1px]" />
          <span>
            <span className="font-medium">{m.title}</span>
            <span className="text-muted"> · {m.text}</span>
            {m.status !== 'good' && <span className={STATUS[m.status].cell}> · {STATUS[m.status].label}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const grid = 'grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3';

/** Stills of a lift: each one shows the checks read at that moment, on the body and underneath. */
export function LiftStills({ check }: { check: LiftCheck }) {
  const a = check.analysis;
  const track = check.track;
  const readings = useMemo(() => marksOf(a), [a]);
  const side = useMemo(
    () => (track && track.frames.length > 2 ? hudSeries(track, check.exercise, a, check.context.heightCm).side : null),
    [track, check.exercise, a, check.context.heightCm],
  );
  if (!check.stills.length) return null;
  return (
    <div className={grid}>
      {check.stills.map((st) => {
        // only readings with their recorded frame: an older check's guessed moment could be the wrong frame
        const here = marksForStill(readings, st.t).filter((m) => m.exact);
        const img = track ? frameNear(track, st.t) : null;
        const draw: Draw | null =
          track && img && side && here.length ? (ctx, w, h) => drawMarks(ctx, img, here, check.exercise, side, w, h, stillScale(w), (t) => frameNear(track, t)) : null;
        return (
          <MarkedStill
            key={st.t}
            still={st}
            draw={draw}
            drawKey={`${side}:${here.map((m) => `${m.id}${m.status}${m.at}`).join('|')}`}
            caption={
              <>
                <p className="eyebrow !text-[12px]">
                  {st.label} · {st.t.toFixed(1)}s
                </p>
                <Readings marks={here} />
              </>
            }
          />
        );
      })}
    </div>
  );
}

/** Stills of a sport clip: the action's limb angle and numbers at its moment of peak speed. */
export function MovementStills({ check }: { check: MovementCheck }) {
  const track = check.track;
  if (!check.stills.length) return null;
  return (
    <div className={grid}>
      {check.stills.map((st) => {
        const act = check.movement.actions.find((x) => Math.abs(x.t - st.t) < 0.05);
        const img = track ? frameNear(track, st.t) : null;
        const draw: Draw | null = act && img ? (ctx, w, h) => drawActionMark(ctx, img, act, w, h, stillScale(w)) : null;
        return (
          <MarkedStill
            key={st.t}
            still={st}
            draw={draw}
            drawKey={act ? `${act.index}` : ''}
            caption={
              <p className="eyebrow !text-[12px]">
                {st.label} · {st.t.toFixed(1)}s
              </p>
            }
          />
        );
      })}
    </div>
  );
}
