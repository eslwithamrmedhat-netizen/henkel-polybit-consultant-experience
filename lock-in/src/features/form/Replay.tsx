import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, Eyebrow } from '@/components/ui';
import { EXERCISES } from '@/form/exercises';
import { loadVideo, type LiftCheck, type MovementCheck, type SavedCheck } from '@/form/history';
import { drawMovementReplay, drawReplay, hudSeries, movementCallouts, repCallouts, type Callout } from '@/form/hud';
import { marksOf } from '@/form/marks';
import { liveSeries } from '@/form/analyze';
import { LiftPanel } from './LivePanel';
import type { PoseTrack } from '@/form/types';

const RATES = [1, 0.5, 0.25] as const;

/** Draws one frame's overlay. */
type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number, i: number, time: number, lines: boolean) => void;

/**
 * Plays the set back over your own clip with the measurements on cards: movement, reps against
 * the target, tempo and bar travel per rep, and a spoken count. The tracked skeleton can be
 * switched off. Older checks whose clip wasn't kept play as the tracked points on their own.
 */
export default function Replay({ check }: { check: LiftCheck }) {
  const track = check.track;
  const hud = useMemo(
    () => (track && track.frames.length > 2 ? hudSeries(track, check.exercise, check.analysis, check.context.heightCm) : null),
    [track, check.exercise, check.analysis, check.context.heightCm],
  );
  const callouts = useMemo(() => repCallouts(check.analysis, check.context.targetReps), [check.analysis, check.context.targetReps]);
  const readings = useMemo(() => marksOf(check.analysis), [check.analysis]);
  // The live readout re-runs the analysis once, frame by frame; it isn't saved with the check.
  const live = useMemo(() => {
    if (!track || track.frames.length < 3) return null;
    const s = liveSeries(track, check.exercise, { heightCm: check.context.heightCm });
    // Only readings the saved report could measure; a re-run on the same track should agree, but the report is what was shown.
    const measured = new Set(check.analysis.checks.filter((c) => c.status !== 'not_visible').map((c) => c.id));
    return { ...s, rows: s.rows.filter((r) => r.ids.some((id) => measured.has(id))) };
  }, [track, check.exercise, check.context.heightCm, check.analysis]);
  const name = check.analysis.variant?.name ?? check.context.exerciseName;
  const frameAt = useCallback((t: number) => (track ? frameNear(track, t) : null), [track]);
  const paint = useCallback<Paint>(
    (ctx, w, h, i, time, lines) => {
      if (!track || !hud) return;
      drawReplay(ctx, w, h, track.frames[i], i, hud, check.analysis, check.exercise, {
        name,
        muscles: check.analysis.variant ? 'shoulders · triceps · legs' : EXERCISES[check.exercise]?.muscles,
        target: check.context.targetReps,
        time,
        lines,
        callouts,
        marks: readings,
        frameAt,
        panel: { rows: live?.rows ?? [] },
      });
    },
    [track, hud, check.analysis, check.exercise, check.context, callouts, readings, frameAt, live, name],
  );
  const panel = useCallback<PanelRender>(
    (time, duration, seek) =>
      hud ? <LiftPanel a={check.analysis} ex={check.exercise} name={name} live={live} speed={hud.speed} marks={readings} time={time} duration={duration} seek={seek} /> : null,
    [hud, check.analysis, check.exercise, name, live, readings],
  );
  if (!hud) return null;
  return <ClipPlayer check={check} paint={paint} callouts={callouts} marks={[]} what="set" panel={panel} />;
}

/** The same player for a technique clip from any sport: actions, speed per action, the acting limb's path. */
export function MovementReplay({ check }: { check: MovementCheck }) {
  const track = check.track;
  const callouts = useMemo(() => movementCallouts(check.movement), [check.movement]);
  const paint = useCallback<Paint>(
    (ctx, w, h, i, time, lines) => {
      if (!track) return;
      drawMovementReplay(ctx, w, h, track, i, check.movement, { name: check.context.movement || check.context.exerciseName, time, lines, callouts });
    },
    [track, check.movement, check.context, callouts],
  );
  const marks = useMemo(() => check.movement.actions.map((a) => ({ label: `#${a.index}`, t: Math.max(0, a.start - 0.3) })), [check.movement]);
  return <ClipPlayer check={check} paint={paint} callouts={callouts} marks={marks} what="clip" />;
}

type PanelRender = (time: number, duration: number, seek: (t: number) => void) => ReactNode;

function ClipPlayer({
  check,
  paint,
  callouts,
  marks,
  what,
  panel,
}: {
  check: SavedCheck;
  paint: Paint;
  callouts: Callout[];
  marks: { label: string; t: number }[];
  what: string;
  /** Numbers beside the clip (beside a portrait clip, under a landscape one). */
  panel?: PanelRender;
}) {
  const track = check.track;
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [lines, setLines] = useState(true);
  const [voice, setVoice] = useState(true);
  const spoken = useRef(-1);
  /** The clip loops: count it once, and again only after the user plays or scrubs. */
  const quiet = useRef(false);
  const lastTime = useRef(0);
  const userMoved = useRef(false);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => {
    let u: string | null = null;
    let live = true;
    loadVideo(check.id).then((b) => {
      if (!live) return;
      if (b) setUrl((u = URL.createObjectURL(b)));
      setLoaded(true);
    });
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [check.id]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const duration = track ? track.frames.length / track.fps : 0;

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
    if (!track || track.frames.length < 3) return;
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
      // Say each rep as it finishes, at normal or slow speed, playing forwards only.
      if (time < lastTime.current - 0.5) {
        spoken.current = callouts.filter((c) => c.t <= time).length - 1;
        if (!userMoved.current) quiet.current = true;
        userMoved.current = false;
      }
      const due = callouts.filter((c) => c.t <= time).length - 1;
      if (due > spoken.current && time - lastTime.current < 0.5) {
        spoken.current = due;
        const c = callouts[due];
        if (voiceRef.current && !quiet.current && playing && time - c.t < 0.6 && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(c.text);
          u.rate = 1.05;
          window.speechSynthesis.speak(u);
        }
      } else if (due < spoken.current) spoken.current = due;
      lastTime.current = time;
      if (i !== shown) {
        shown = i;
        ctx.clearRect(0, 0, w, h);
        if (!video.current) backdrop(ctx, w, h);
        paint(ctx, w, h, i, time, lines || !video.current);
        setT(time);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [track, paint, playing, rate, duration, lines, callouts, url, loaded]);

  if (!track || track.frames.length < 3 || !loaded) return null;

  const seek = (time: number) => {
    const x = Math.max(0, Math.min(duration - 0.01, time));
    userMoved.current = true;
    quiet.current = false;
    if (video.current) video.current.currentTime = x;
    clock.current = x;
    setT(x);
  };

  const beside = !!panel && track.height > track.width * 1.1;
  const clip = (
    <div className="relative bg-black w-full" style={{ aspectRatio: `${track.width} / ${track.height}`, maxHeight: beside ? undefined : '70vh', margin: '0 auto' }}>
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
        <canvas
          ref={canvas}
          className="absolute inset-0 w-full h-full object-contain"
          aria-label="Replay with the measured body points, joint angles, bar path and bar speed"
          onClick={() => {
            quiet.current = false;
            setPlaying((p) => !p);
          }}
        />
        {beside && !playing && (
          <span aria-hidden className="pointer-events-none absolute left-2 top-2 h-7 w-7 rounded-full bg-black/55 grid place-items-center">
            <Play size={13} className="text-white" />
          </span>
        )}
    </div>
  );

  return (
    <div className={cx('card no-print', beside ? 'overflow-clip' : 'overflow-hidden')}>
      {panel ? (
        <div className={cx('bg-black', beside ? 'grid grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]' : '')}>
          <div className={cx(beside && 'sticky top-[env(safe-area-inset-top)] self-start')}>{clip}</div>
          {panel(t, duration, seek)}
        </div>
      ) : (
        clip
      )}
      <div className="p-3.5">
        <div className="flex items-center gap-3">
          <button
            className="h-10 w-10 rounded-lg bg-accent grid place-items-center shrink-0"
            onClick={() => {
              quiet.current = false;
              setPlaying((p) => !p);
            }}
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
            aria-label={`Scrub through the ${what}`}
          />
          <span className="mono text-[13px] text-muted w-10 text-right">{t.toFixed(1)}s</span>
        </div>
        <div className="flex items-center gap-1.5 mt-3 flex-wrap">
          {RATES.map((r) => (
            <button key={r} onClick={() => setRate(r)} className={cx('chip !text-[12px]', rate === r ? '!border-accent !text-ink bg-accent-soft' : '')}>
              {r === 1 ? '1×' : r === 0.5 ? '½×' : '¼×'}
            </button>
          ))}
          <span className="w-px h-4 bg-line-2 mx-1" />
          {url && (
            <button onClick={() => setLines((v) => !v)} aria-pressed={lines} className={cx('chip !text-[12px]', lines && '!border-accent !text-ink bg-accent-soft')}>
              Tracking lines
            </button>
          )}
          <button onClick={() => setVoice((v) => !v)} aria-pressed={voice} aria-label={voice ? 'Spoken count on' : 'Spoken count off'} className={cx('chip !text-[12px] inline-flex items-center gap-1', voice && '!border-accent !text-ink bg-accent-soft')}>
            {voice ? <Volume2 size={12} /> : <VolumeX size={12} />} Count
          </button>
          {marks.length > 0 && <span className="w-px h-4 bg-line-2 mx-1" />}
          {marks.map((m) => (
            <button key={m.label} onClick={() => seek(m.t)} className="chip !text-[12px]">
              {m.label}
            </button>
          ))}
        </div>
        <Eyebrow className="!text-[12px] mt-3 !text-dim">
          {url ? 'Your clip, kept on this phone, with the measurements on top' : 'Tracked points only · This clip wasn’t kept on the phone'}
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

/** Landmarks of the tracked frame at t, picked as the stills pick theirs (null when no one was tracked there). */
export function frameNear(track: PoseTrack, t: number): Float32Array | null {
  const i = Math.min(Math.max(Math.floor(t * track.fps), 0), track.frames.length - 1);
  return track.frames[i]?.img ?? null;
}
