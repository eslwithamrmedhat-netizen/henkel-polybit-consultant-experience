import { useEffect, useState } from 'react';
import type { BodyShape, BodySide, BodyView } from './outlines';
import { MUSCLE_LABEL, muscleForSlug, type MuscleKey } from './muscles';

type Outlines = Record<BodyShape, Record<BodySide, BodyView>>;
let loaded: Outlines | undefined;
let loading: Promise<Outlines> | undefined;

/** The outlines are ~40 KB gzipped, so they load with the first map, not with the app. */
export function useOutlines(): Outlines | undefined {
  const [o, setO] = useState(loaded);
  useEffect(() => {
    if (loaded) return;
    let live = true;
    loading ??= import('./outlines').then((m) => (loaded = m.BODY));
    loading.then((b) => live && setO(b)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return o;
}

/** 0 = not worked, 1–3 = increasing. */
export type Shade = 0 | 1 | 2 | 3;

const FILL: Record<Shade, string> = {
  0: 'var(--tile-3)',
  1: 'color-mix(in srgb, var(--accent) 38%, var(--tile-3))',
  2: 'color-mix(in srgb, var(--accent) 68%, var(--tile-3))',
  3: 'var(--accent)',
};

export const shadeFill = (s: Shade) => FILL[s];

export function BodyFigure({
  shape,
  side,
  shade,
  selected,
  onPick,
  className,
}: {
  shape: BodyShape;
  side: BodySide;
  shade: (m: MuscleKey) => Shade;
  selected?: MuscleKey;
  onPick?: (m: MuscleKey) => void;
  className?: string;
}) {
  const outlines = useOutlines();
  const view = outlines?.[shape][side];
  const [x, y, w, h] = view?.viewBox ?? [0, 0, 727, 1280];
  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      className={className}
      role={onPick ? 'group' : 'img'}
      aria-label={`${side === 'front' ? 'Front' : 'Back'} of the body`}
    >
      {view?.parts.map((p) => {
        const m = muscleForSlug(p.slug);
        if (!m) {
          return (
            <g key={p.slug} aria-hidden="true">
              {p.d.map((d, i) => (
                <path key={i} d={d} fill="var(--tile-2)" stroke="var(--line-2)" strokeWidth={2} />
              ))}
            </g>
          );
        }
        const on = selected === m;
        return (
          <g
            key={p.slug}
            role={onPick ? 'button' : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-label={onPick ? MUSCLE_LABEL[m] : undefined}
            aria-pressed={onPick ? on : undefined}
            onClick={onPick ? () => onPick(m) : undefined}
            onKeyDown={
              onPick
                ? (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      onPick(m);
                    }
                  }
                : undefined
            }
            className={onPick ? 'cursor-pointer outline-none' : undefined}
          >
            {p.d.map((d, i) => (
              <path
                key={i}
                d={d}
                fill={FILL[shade(m)]}
                stroke={on ? 'var(--text)' : 'var(--line-2)'}
                strokeWidth={on ? 6 : 2}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** Front and back side by side. */
export function BodyPair(props: Omit<Parameters<typeof BodyFigure>[0], 'side'>) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <BodyFigure {...props} side="front" className={props.className ?? 'w-full h-auto'} />
      <BodyFigure {...props} side="back" className={props.className ?? 'w-full h-auto'} />
    </div>
  );
}

export function ShadeKey({ items }: { items: [Shade, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
      {items.map(([s, l]) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: FILL[s] }} />
          {l}
        </span>
      ))}
    </div>
  );
}
