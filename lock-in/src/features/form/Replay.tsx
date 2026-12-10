import { Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx, Eyebrow } from '@/components/ui';
import { sessionVideos, type SavedCheck } from '@/form/history';
import { drawReplay, hudSeries } from '@/form/hud';

const RATES = [1, 0.5, 0.25] as const;

/**
 * Plays the set back with the measurements drawn on: skeleton, joint angles, bar path, rep
 * counter and live bar speed. Over the real video when it was filmed in this app session,
 * otherwise as a skeleton on its own (the video is never stored).
 */
export default function Replay({ check }: { check: SavedCheck }) {
  const track = check.track;
  const hud = useMemo(
    () => (track && track.frames.length > 2 ? hudSeries(track, check.exercise, check.analysis, check.context.heightCm) : null),
    [track, check.exercise, check.analysis, check.context.heightCm],
  );
  const [url] = useState(() => {
    const b = sessionVideos.get(check.id);
    return b ? URL.createObjectURL(b) : null;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const duration = track ? track.frames.length / track.fps : 0;

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [playing]);

  useEffect(() => {
    if (!track || !hud) return;
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const k = Math.min(1, 720 / Math.max(track.width, track.height));
    c.width = Math.round(track.width * k);
    c.height = Math.round(track.height * k);
    const w = c.width;
    const h = c.height;
    let raf = 0;
    let last = performance.now();
    let shown = -1;
    const draw = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      let time: number;
      if (video.current) time = video.current.currentTime;
      else {
        if (playing) clock.current = (clock.current + dt * rate) % duration;
        time = clock.current;
      }
      const i = Math.min(track.frames.length - 1, Math.max(0, Math.floor(time * track.fps)));
      if (i !== shown) {
        shown = i;
        ctx.clearRect(0, 0, w, h);
        if (!video.current) backdrop(ctx, w, h);
        drawReplay(ctx, w, h, track.frames[i], i, hud, check.analysis.reps.length, check.exercise);
        setT(time);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [track, hud, playing, rate, duration, check.analysis.reps.length, check.exercise]);

  if (!track || !hud) return null;

  const seek = (time: number) => {
    const x = Math.max(0, Math.min(duration - 0.01, time));
    if (video.current) video.current.currentTime = x;
    clock.current = x;
    setT(x);
  };

  return (
    <div className="card overflow-hidden no-print">
      <div className="relative bg-black" style={{ aspectRatio: `${track.width} / ${track.height}`, maxHeight: '70vh', margin: '0 auto' }}>
        {url && (
          <video
            ref={video}
            src={url}
            muted
            playsInline
            loop
            autoPlay
            className="absolute inset-0 w-full h-full object-contain"
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
          />
        )}
        <canvas ref={canvas} className="absolute inset-0 w-full h-full object-contain" aria-label="Replay with the measured body points, joint angles, bar path and bar speed" />
      </div>
      <div className="p-3.5">
        <div className="flex items-center gap-3">
          <button
            className="h-10 w-10 rounded-[3px] bg-accent grid place-items-center shrink-0"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <input
            type="range"
            min={0}
            max={duration}
            step={1 / track.fps}
            value={Math.min(t, duration)}
            onChange={(e) => {
              setPlaying(false);
              seek(Number(e.target.value));
            }}
            className="flex-1 accent-[var(--accent)]"
            aria-label="Scrub through the set"
          />
          <span className="mono text-[11px] text-muted w-10 text-right">{t.toFixed(1)}s</span>
        </div>
        <div className="flex items-center gap-1.5 mt-3 flex-wrap">
          {RATES.map((r) => (
            <button key={r} onClick={() => setRate(r)} className={cx('chip !text-[10px]', rate === r ? '!border-accent !text-ink bg-accent-soft' : '')}>
              {r === 1 ? '1×' : r === 0.5 ? '½×' : '¼×'}
            </button>
          ))}
          <span className="w-px h-4 bg-line-2 mx-1" />
          {check.analysis.reps.map((r) => (
            <button key={r.index} onClick={() => seek(Math.max(0, r.start - 0.2))} className="chip !text-[10px]">
              REP {r.index}
            </button>
          ))}
        </div>
        <Eyebrow className="!text-[9px] mt-3 !text-dim">
          {url ? 'YOUR CLIP WITH THE MEASUREMENTS DRAWN ON' : 'SKELETON REPLAY · THE VIDEO ISN’T KEPT, ONLY THE 33 TRACKED POINTS'}
        </Eyebrow>
      </div>
    </div>
  );
}

function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0d0d10');
  g.addColorStop(1, '#16161a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  const step = Math.round(Math.min(w, h) / 12);
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}
