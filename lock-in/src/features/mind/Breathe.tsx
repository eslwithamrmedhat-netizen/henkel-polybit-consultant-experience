import { useEffect, useRef, useState } from 'react';
import { ScreenHeader } from '@/components/ui';

const PHASES = ['Breathe in', 'Hold', 'Breathe out', 'Hold'];
const SIDE = 4; // seconds per side of the box
const ROUNDS = 8; // 8 × 16 s ≈ 2 minutes

/** Box breathing: a dot travels round a square, four seconds a side. */
export default function Breathe() {
  const [t, setT] = useState(0);
  const [running, setRunning] = useState(false);
  const start = useRef(0);
  const total = ROUNDS * SIDE * 4;

  useEffect(() => {
    if (!running) return;
    start.current = performance.now() - t * 1000;
    let raf = 0;
    const tick = () => {
      const now = (performance.now() - start.current) / 1000;
      if (now >= total) {
        setT(total);
        setRunning(false);
        return;
      }
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const phase = Math.floor(t / SIDE) % 4;
  const within = (t % SIDE) / SIDE;
  const S = 200;
  // round the square: top edge left→right (in), right edge down (hold), bottom right→left (out), left edge up (hold)
  const pos = [
    [within * S, 0],
    [S, within * S],
    [S - within * S, S],
    [0, S - within * S],
  ][phase];
  const finished = t >= total;
  const left = Math.ceil(SIDE - (t % SIDE));

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="About two minutes" title="Box breathing" />
      <div className="px-5 flex flex-col items-center">
        <svg viewBox={`-12 -12 ${S + 24} ${S + 24}`} className="w-[240px] h-[240px] mt-6" aria-hidden>
          <rect x={0} y={0} width={S} height={S} fill="none" stroke="var(--line-2)" strokeWidth={2} />
          <circle cx={pos[0]} cy={pos[1]} r={9} fill="var(--accent)" />
        </svg>
        <p className="display text-[30px] mt-8" aria-live="polite">
          {finished ? 'Done' : running || t > 0 ? PHASES[phase] : 'Ready'}
        </p>
        <p className="mono text-[15px] text-muted mt-1 h-5">{running ? left : finished ? 'Notice how you feel now.' : ''}</p>
        <button
          className="btn btn-primary w-full mt-10"
          onClick={() => {
            if (finished) setT(0);
            setRunning((r) => !r);
          }}
        >
          {running ? 'Pause' : finished ? 'Again' : t > 0 ? 'Resume' : 'Start'}
        </button>
        <p className="text-[13.5px] text-muted mt-5 leading-relaxed text-center max-w-xs">
          In through the nose for 4, hold for 4, out slowly for 4, hold for 4. If holding feels uncomfortable, just breathe slowly.
        </p>
      </div>
    </div>
  );
}
