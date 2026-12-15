import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Pause, Play } from 'lucide-react';
import { frameAt } from '@/demo/animate';
import { DARK, LIGHT, bounds, drawFrame } from '@/demo/draw';
import { demoFor, demoKey } from '@/demo/match';
import { useTheme } from '@/components/theme';
import { Sheet, cx } from '@/components/ui';
import { useStore } from '@/store/store';
import { movementFor } from '@/demo/videoMatch';
import { VIDEOS, type MovementVideo } from '@/demo/videos';
import { isArtifact } from '@/native/artifactEnv';

/** A video link people may save: https only, so nothing else can be opened from the app. */
export function safeLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How a movement is done: a real demonstration video (or the animated figure where there is none), plus your own link. */
export function MovementDemo({ name, movement, open, onClose }: { name: string; movement?: string; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={name} tall>
      {open && <DemoBody name={name} movement={movement} />}
    </Sheet>
  );
}

function DemoBody({ name, movement }: { name: string; movement?: string }) {
  const id = movement ?? movementFor(name);
  const video = id ? VIDEOS[id] : undefined;
  const demo = useMemo(() => (video ? null : demoFor(name)), [name, video]);
  return (
    <div>
      {video ? (
        <Video video={video} />
      ) : demo ? (
        <Figure key={demo.pattern.id} name={name} demo={demo} />
      ) : (
        <p className="text-[15px] text-muted leading-snug">No video for this movement yet. Add a link below to keep one with it.</p>
      )}
      {!video && (
        <a href={searchUrl(name)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[15px] text-accent-hi">
          <ExternalLink size={14} /> Search YouTube for “{name}”
        </a>
      )}
      <VideoLink name={name} />
    </div>
  );
}

const searchUrl = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} exercise technique`)}`;

/**
 * A real demonstration video. Played in the page where frames are allowed; inside claude.ai the
 * page can't embed other sites, so it opens YouTube instead.
 */
function Video({ video }: { video: MovementVideo }) {
  const watch = `https://www.youtube.com/watch?v=${video.v}`;
  return (
    <div>
      {isArtifact() ? (
        <a href={watch} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-[14px] h-[200px] bg-[var(--surface-2)] text-ink text-[16px] font-medium">
          <Play size={20} /> Watch on YouTube
        </a>
      ) : (
        <div className="relative rounded-[14px] overflow-hidden bg-black" style={{ aspectRatio: '16 / 9' }}>
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube-nocookie.com/embed/${video.v}?rel=0&playsinline=1&modestbranding=1`}
            title={video.title}
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      )}
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="text-[14px] text-muted leading-snug min-w-0">
          <span className="text-ink/90">{video.title}</span> · {video.channel}
        </p>
        {!isArtifact() && (
          <a href={watch} target="_blank" rel="noopener noreferrer" className="shrink-0 inline-flex items-center gap-1 text-[14px] text-accent-hi">
            <ExternalLink size={13} /> YouTube
          </a>
        )}
      </div>
    </div>
  );
}

function Figure({ name, demo }: { name: string; demo: NonNullable<ReturnType<typeof demoFor>> }) {
  const pat = demo.pattern;
  const theme = useTheme();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [speed, setSpeed] = useState(1);
  const yaw = useRef(pat.view ?? 45);
  const clock = useRef(reducedMotion() ? pat.secs * 0.45 : 0);
  const frame = useMemo(() => bounds(pat), [pat]);
  const state = useRef({ playing, speed, theme });
  state.current = { playing, speed, theme };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const paint = (now: number) => {
      const { playing: on, speed: k, theme: th } = state.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (on) clock.current = (clock.current + dt * k) % pat.secs;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.clientWidth,
        h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawFrame(ctx, frameAt(pat, clock.current), { yaw: yaw.current, tilt: 12, w, h, centre: frame.centre, span: frame.span }, th === 'day' ? LIGHT : DARK);
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [pat, frame]);

  // Drag sideways to walk around the figure.
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  // Say what the figure shows only when it is not plainly the named exercise.
  const shown = !name.toLowerCase().includes(demo.label.toLowerCase());

  return (
    <div>
      <div className="relative rounded-[14px] overflow-hidden bg-[var(--surface-2)]">
        <canvas
          ref={canvas}
          className="block w-full h-[340px] touch-none cursor-grab"
          role="img"
          aria-label={`Animated figure showing ${demo.label}`}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, yaw: yaw.current };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag.current) yaw.current = drag.current.yaw - (e.clientX - drag.current.x) * 0.6;
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <span className="absolute left-3 top-3 text-[12px] text-muted">Illustration · drag to turn</span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button onClick={() => setPlaying((p) => !p)} className="h-10 px-4 rounded-full bg-[var(--line)] text-ink inline-flex items-center gap-2 text-[15px]" aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? 'Pause' : 'Play'}
        </button>
        {[0.5, 1].map((k) => (
          <button key={k} onClick={() => setSpeed(k)} className={cx('h-10 px-3 rounded-full text-[15px]', speed === k ? 'bg-[var(--line)] text-ink' : 'text-muted')} aria-pressed={speed === k}>
            {k === 1 ? 'Normal' : 'Slow'}
          </button>
        ))}
      </div>
      {shown && <p className="mt-3 text-[14px] text-muted leading-snug">Shown: {demo.label}</p>}
    </div>
  );
}

function VideoLink({ name }: { name: string }) {
  const key = demoKey(name);
  // Checked again here: restored or synced data skips the check made when saving.
  const stored = useStore((s) => s.demoLinks?.[key]);
  const saved = stored ? safeLink(stored) : null;
  const setDemoLink = useStore((s) => s.setDemoLink);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  if (saved)
    return (
      <div className="mt-5 flex items-center justify-between gap-3">
        <a href={saved} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[15px] text-accent-hi">
          <ExternalLink size={14} /> Your video
        </a>
        <button onClick={() => setDemoLink(key, null)} className="text-[14px] text-muted">
          Remove link
        </button>
      </div>
    );

  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        const url = safeLink(draft);
        if (!url) return setError('Use a full https:// link.');
        setDemoLink(key, url);
        setDraft('');
        setError('');
      }}
    >
      <label className="block text-[14px] text-muted mb-1.5" htmlFor="demo-link">
        Your own video for this movement (optional)
      </label>
      <div className="flex gap-2">
        <input
          id="demo-link"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="flex-1 min-w-0 h-11 rounded-[10px] px-3 bg-transparent border border-[var(--line-2)] text-ink text-[15px]"
        />
        <button type="submit" className="h-11 px-4 rounded-[10px] bg-[var(--line)] text-ink text-[15px]" disabled={!draft.trim()}>
          Save
        </button>
      </div>
      {error && <p className="mt-1.5 text-[14px] text-caution">{error}</p>}
    </form>
  );
}
