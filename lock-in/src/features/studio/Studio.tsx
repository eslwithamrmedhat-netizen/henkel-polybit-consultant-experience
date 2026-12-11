import { Columns2, ImagePlus, Plus, RotateCcw, Share2, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cx, Eyebrow, haptic, ScreenHeader, Segmented, Sheet } from '@/components/ui';
import { saveFile } from '@/native/artifactEnv';
import { autoGrade, buildLut, cubeFile, type Grade, lookGrade, LOOKS, NEUTRAL } from '@/studio/grade';
import { ASPECTS, type Aspect, frameFor } from '@/studio/frame';
import { Grader } from '@/studio/gl';
import { exportClip, exportPhoto, loadMedia, type Media, MediaError, recorderFormat, startExportSession, type VideoExport } from '@/studio/media';
import { addMyLook, aiConsented, loadMyLooks, loadStyle, removeMyLook, saveStyle, setAiConsent, type MyLook } from '@/studio/myLooks';
import { aiGrade } from '@/studio/ai';
import { CoachError } from '@/coach/ai';
import { WISH_MAX } from '@/coach/gradePrompt';
import { useStore } from '@/store/store';
import { coachMode } from '../coach/runner';

interface Edit {
  lookId: string;
  strength: number;
  adjust: Grade;
  aspect: Aspect;
  pos: number;
}

interface Item {
  id: string;
  media: Media;
  edit: Edit;
  thumb: string;
  /** What the AI said about its grade. */
  ai?: string;
}

const START: Edit = { lookId: 'natural', strength: 100, adjust: NEUTRAL, aspect: 'full', pos: 0 };

type Key = keyof Grade;
const SLIDERS: { group: string; rows: { k: Key; label: string; min: number; max: number; step: number }[] }[] = [
  {
    group: 'Light',
    rows: [
      { k: 'exposure', label: 'Exposure', min: -2, max: 2, step: 0.05 },
      { k: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1 },
      { k: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1 },
      { k: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1 },
      { k: 'whites', label: 'Whites', min: -100, max: 100, step: 1 },
      { k: 'blacks', label: 'Blacks', min: -100, max: 100, step: 1 },
    ],
  },
  {
    group: 'Colour',
    rows: [
      { k: 'temp', label: 'Warmth', min: -100, max: 100, step: 1 },
      { k: 'tint', label: 'Tint', min: -100, max: 100, step: 1 },
      { k: 'vibrance', label: 'Vibrance', min: -100, max: 100, step: 1 },
      { k: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1 },
      { k: 'sky', label: 'Blue sky', min: 0, max: 100, step: 1 },
      { k: 'skin', label: 'Skin warmth', min: 0, max: 100, step: 1 },
    ],
  },
  { group: 'Detail', rows: [{ k: 'sharpen', label: 'Sharpen', min: 0, max: 100, step: 1 }] },
];
const RANGE = Object.fromEntries(SLIDERS.flatMap((g) => g.rows.map((r) => [r.k, r]))) as unknown as Record<Key, { min: number; max: number }>;

function lookById(id: string, mine: MyLook[]) {
  return LOOKS.find((l) => l.id === id) ?? mine.find((l) => l.id === id) ?? LOOKS[0];
}

/** Look at its strength, plus the sliders, kept inside each control's range. */
function finalGrade(e: Edit, mine: MyLook[]): Grade {
  const base = lookGrade(lookById(e.lookId, mine), e.strength / 100);
  const g = { ...NEUTRAL };
  for (const k of Object.keys(NEUTRAL) as Key[]) g[k] = Math.max(RANGE[k].min, Math.min(RANGE[k].max, base[k] + e.adjust[k]));
  return g;
}

/** What to tell the user about a video file that may not be what Instagram expects. */
function noteFor(r: VideoExport) {
  if (r.instagramReady) return '';
  if (r.ext === 'webm') return 'Saved as WebM. Instagram may not take it; open it in CapCut and export as MP4.';
  if (r.audio === 'opus') return 'Sound is saved as Opus, not AAC. If Instagram refuses it, open it in CapCut and export again.';
  return 'If Instagram refuses this file, open it in CapCut and export again.';
}

const sourceOf = (m: Media) => (m.kind === 'photo' ? m.image : m.poster);

function smallPixels(m: Media, size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(sourceOf(m), 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

function thumbOf(m: Media, size = 120) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const f = frameFor(m.width, m.height, '1:1');
  c.getContext('2d')!.drawImage(sourceOf(m), f.crop.x * m.width, f.crop.y * m.height, f.crop.w * m.width, f.crop.h * m.height, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.8);
}

/** Small previews of every look on the current picture. */
function useLookThumbs(item: Item | undefined, mine: MyLook[]) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!item) return;
    const c = document.createElement('canvas');
    c.width = 112;
    c.height = 112;
    let g: Grader | null = null;
    try {
      g = new Grader(c);
      const m = item.media;
      g.setSource(sourceOf(m), m.width, m.height);
      const f = frameFor(m.width, m.height, '1:1');
      const out: Record<string, string> = {};
      for (const l of [...LOOKS, ...mine]) {
        g.setLut(buildLut(lookGrade(l), 17), 17);
        g.draw(f, 0);
        out[l.id] = c.toDataURL('image/jpeg', 0.8);
      }
      setThumbs(out);
    } catch {
      setThumbs({});
    } finally {
      g?.dispose();
    }
  }, [item?.id, mine]);
  return thumbs;
}

function Preview({ item, grade }: { item: Item; grade: Grade }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const grader = useRef<Grader | null>(null);
  const [failed, setFailed] = useState(false);
  const [hold, setHold] = useState(false);
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(0.5);
  const m = item.media;
  const frame = frameFor(m.width, m.height, item.edit.aspect, item.edit.pos);
  const ratio = frame.outW / frame.outH;
  const lutKey = JSON.stringify({ ...grade, sharpen: 0 });

  // canvas size: the long side at most 1400 px
  const s = Math.min(1, 1400 / Math.max(frame.outW, frame.outH));
  const cw = Math.round(frame.outW * s);
  const ch = Math.round(frame.outH * s);

  useEffect(() => {
    if (!canvas.current) return;
    try {
      grader.current = new Grader(canvas.current);
    } catch {
      setFailed(true);
    }
    return () => {
      grader.current?.dispose();
      grader.current = null;
    };
  }, []);
  useEffect(() => {
    grader.current?.setSource(sourceOf(m), m.width, m.height);
  }, [m]);
  useEffect(() => {
    grader.current?.setLut(buildLut(grade), 33);
  }, [lutKey]);
  useEffect(() => {
    const id = requestAnimationFrame(() => grader.current?.draw(frame, grade.sharpen, hold ? 2 : compare ? split : -1));
    return () => cancelAnimationFrame(id);
  });

  const move = (e: React.PointerEvent) => {
    if (!compare) return;
    const r = e.currentTarget.getBoundingClientRect();
    setSplit(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };

  if (failed) return <p className="text-[14.5px] text-muted">This phone can’t run the editor (it needs WebGL 2).</p>;
  return (
    <div>
      <div className="relative mx-auto touch-pan-y select-none" style={{ width: `min(100%, calc(56vh * ${ratio}))`, aspectRatio: `${frame.outW} / ${frame.outH}` }}>
        <canvas
          ref={canvas}
          width={cw}
          height={ch}
          className="block w-full h-full bg-surface-2"
          onPointerDown={(e) => {
            if (compare) {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            } else setHold(true);
          }}
          onPointerMove={(e) => e.buttons && move(e)}
          onPointerUp={() => setHold(false)}
          onPointerCancel={() => setHold(false)}
          onPointerLeave={() => setHold(false)}
          aria-label={compare ? 'Drag to compare before and after' : 'Hold to see the original'}
          role="img"
        />
        {compare && <div className="pointer-events-none absolute inset-y-0 w-px bg-white/90 shadow-[0_0_0_0.5px_rgba(0,0,0,0.4)]" style={{ left: `${split * 100}%` }} />}
        {hold && <span className="pointer-events-none absolute left-2 top-2 eyebrow !text-[11px] text-white drop-shadow">Original</span>}
      </div>
      <div className="flex items-center justify-between mt-2 text-[13px] text-muted">
        <span>
          {compare ? 'Left of the line is the original' : 'Hold to see the original'}
          {m.kind === 'video' && ' · still from the clip'}
        </span>
        <button onClick={() => setCompare((c) => !c)} className={cx('flex items-center gap-1 h-9 font-semibold', compare ? 'text-accent-hi' : 'text-muted')} aria-pressed={compare}>
          <Columns2 size={16} /> Compare
        </button>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const shown = step < 1 ? value.toFixed(2) : String(Math.round(value));
  return (
    <label className="block py-1.5">
      <span className="flex items-baseline justify-between text-[14.5px]">
        <span>{label}</span>
        <span className="mono text-[13px] text-muted" data-raw>
          {value > 0 && min < 0 ? `+${shown}` : shown}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(0)}
        className="w-full accent-[var(--accent)]"
      />
    </label>
  );
}

interface Result {
  file: File;
  note?: string;
}

export default function Studio() {
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const [tab, setTab] = useState<'looks' | 'adjust' | 'frame'>('looks');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mine, setMine] = useState<MyLook[]>(() => loadMyLooks());
  const [busy, setBusy] = useState<{ i: number; n: number; f: number; video: boolean } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const mode = coachMode(useStore((st) => st.coach));
  const [wish, setWish] = useState('');
  const [style, setStyle] = useState(() => loadStyle());
  const [styleOpen, setStyleOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState<{ i: number; n: number } | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [consent, setConsent] = useState<'one' | 'all' | null>(null);
  const aiAbort = useRef<AbortController | null>(null);
  const abort = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const item = items[active];
  const grade = useMemo(() => (item ? finalGrade(item.edit, mine) : NEUTRAL), [item, mine]);
  const thumbs = useLookThumbs(item, mine);

  // free video memory when leaving
  const live = useRef(items);
  live.current = items;
  useEffect(() => () => live.current.forEach((it) => it.media.kind === 'video' && URL.revokeObjectURL(it.media.url)), []);

  const setEdit = (patch: Partial<Edit>) => setItems((xs) => xs.map((x, i) => (i === active ? { ...x, edit: { ...x.edit, ...patch } } : x)));
  const setAdjust = (k: Key, v: number) => item && setEdit({ adjust: { ...item.edit.adjust, [k]: v } });

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setLoading(true);
    const added: Item[] = [];
    const errors: string[] = [];
    for (const f of Array.from(files)) {
      try {
        const media = await loadMedia(f);
        added.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, media, edit: item ? { ...item.edit, pos: 0 } : START, thumb: thumbOf(media) });
      } catch (e) {
        errors.push(e instanceof MediaError ? e.message : `${f.name} couldn’t be opened.`);
      }
    }
    setLoading(false);
    if (errors.length) setError(errors[0] + (errors.length > 1 ? ` (${errors.length - 1} more)` : ''));
    if (added.length) {
      setItems((xs) => [...xs, ...added]);
      setActive(items.length);
    }
  }

  function remove(i: number) {
    const it = items[i];
    if (it.media.kind === 'video') URL.revokeObjectURL(it.media.url);
    setItems((xs) => xs.filter((_, j) => j !== i));
    setActive((a) => Math.max(0, Math.min(a > i ? a - 1 : a, items.length - 2)));
  }

  /** AI grade for the current picture or all of them, one at a time. Only from a tap. */
  async function runAi(which: 'one' | 'all') {
    if (!item || aiBusy) return;
    setAiNote(null);
    if (mode.kind === 'engine') {
      auto();
      setAiNote('The AI isn’t connected in this app, so the on-device auto fix was used. Set up the AI coach to use it.');
      return;
    }
    if (!aiConsented()) {
      setConsent(which);
      return;
    }
    haptic();
    const targets = which === 'all' ? items.map((_, i) => i) : [active];
    const ctrl = new AbortController();
    aiAbort.current = ctrl;
    try {
      for (let k = 0; k < targets.length; k++) {
        const it = items[targets[k]];
        setAiBusy({ i: k, n: targets.length });
        const m = it.media;
        const r = await aiGrade({ source: sourceOf(m), width: m.width, height: m.height, media: m.kind, wish, style }, mode, ctrl.signal);
        setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, edit: { ...x.edit, lookId: 'original', strength: 100, adjust: r.grade }, ai: r.why || r.scene } : x)));
      }
    } catch (e) {
      if (!ctrl.signal.aborted) setAiNote(e instanceof CoachError ? e.message : 'The AI grade didn’t work. Try again.');
    } finally {
      setAiBusy(null);
      aiAbort.current = null;
    }
  }

  /** A look picked after an AI grade replaces it, so the two never stack unseen. */
  function pickLook(id: string) {
    setItems((xs) =>
      xs.map((x, i) => (i !== active ? x : x.ai ? { ...x, ai: undefined, edit: { ...x.edit, lookId: id, strength: 100, adjust: NEUTRAL } } : { ...x, edit: { ...x.edit, lookId: id, strength: 100 } })),
    );
  }

  function auto() {
    if (!item) return;
    haptic();
    const adjust = { ...NEUTRAL, ...autoGrade(smallPixels(item.media)), sharpen: item.edit.adjust.sharpen };
    setItems((xs) => xs.map((x, i) => (i === active ? { ...x, ai: undefined, edit: { ...x.edit, adjust } } : x)));
  }

  function applyToAll() {
    if (!item) return;
    haptic();
    setItems((xs) => xs.map((x) => ({ ...x, ai: item.ai, edit: { ...item.edit, pos: x === item ? item.edit.pos : 0 } })));
  }

  function saveLook() {
    if (!item) return;
    const look = addMyLook(grade);
    setMine(loadMyLooks());
    setEdit({ lookId: look.id, strength: 100, adjust: NEUTRAL });
  }

  async function exportAll() {
    if (!items.length) return;
    setError(null);
    const out: Result[] = [];
    const ctrl = new AbortController();
    abort.current = ctrl;
    // made here, inside the tap, so phones allow the clips' sound for the whole batch
    const firstClip = items.find((x) => x.media.kind === 'video')?.media;
    const session = firstClip?.kind === 'video' ? startExportSession(firstClip.url) : null;
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const g = finalGrade(it.edit, mine);
        const look = { grade: g, aspect: it.edit.aspect, pos: it.edit.pos };
        setBusy({ i, n: items.length, f: 0, video: it.media.kind === 'video' });
        if (it.media.kind === 'photo') {
          const blob = await exportPhoto(it.media, look);
          out.push({ file: new File([blob], `${it.media.name}-lockin.jpg`, { type: 'image/jpeg' }) });
        } else {
          const r = await exportClip(it.media, look, (f) => setBusy((b) => b && { ...b, f }), ctrl.signal, session);
          out.push({
            file: new File([r.blob], `${it.media.name}-lockin.${r.ext}`, { type: r.blob.type }),
            note:
              [r.fps < 24 && `This phone drew ${r.fps} frames a second, so motion may look choppy. Closing other apps and trying again can help.`, noteFor(r)].filter(Boolean).join(' ') || undefined,
          });
        }
      }
      setResults(out);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e instanceof MediaError ? e.message : 'Export stopped: ' + ((e as Error).message || 'unknown error'));
      if (out.length) setResults(out);
    } finally {
      session?.close();
      setBusy(null);
      abort.current = null;
    }
  }

  const files = results?.map((r) => r.file) ?? [];
  const canShare = files.length > 0 && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  async function share() {
    try {
      await navigator.share({ files });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('Sharing didn’t work here. Use Save instead.');
    }
  }
  async function saveAll() {
    for (const f of files) await saveFile(f.name, f, f.type);
  }

  const photos = items.filter((x) => x.media.kind === 'photo').length;
  const videos = items.length - photos;
  const exportLabel =
    items.length === 1
      ? photos
        ? 'Export photo'
        : 'Export video'
      : `Export ${[photos && `${photos} photo${photos > 1 ? 's' : ''}`, videos && `${videos} video${videos > 1 ? 's' : ''}`].filter(Boolean).join(' + ')}`;
  const look = item ? lookById(item.edit.lookId, mine) : LOOKS[0];
  const frame = item ? frameFor(item.media.width, item.media.height, item.edit.aspect, item.edit.pos) : null;
  const cuts = frame ? (frame.crop.w < 0.999 ? 'x' : frame.crop.h < 0.999 ? 'y' : null) : null;
  const videoOk = recorderFormat() != null;

  return (
    <div className="pb-6">
      <ScreenHeader back eyebrow="Studio · AI colour" title={items.length ? 'Edit' : 'Studio'} />
      <input
        ref={picker}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void add(e.target.files);
          e.target.value = '';
        }}
      />

      {!items.length ? (
        <div className="px-5 space-y-6">
          <p className="text-[17px] leading-snug display-wide">Pick photos or videos and let the AI grade them, or choose a look yourself. Export sized for Instagram.</p>
          <button className="btn btn-primary w-full" onClick={() => picker.current?.click()} disabled={loading}>
            <ImagePlus size={18} /> {loading ? 'Opening…' : 'Choose photos or videos'}
          </button>
          {error && <p className="text-[14px] text-accent-hi">{error}</p>}
          <ul className="rule-top space-y-2 text-[14.5px] text-muted leading-relaxed">
            <li>Natural looks: true blacks, clean whites, no fade or grain.</li>
            <li>Full frame by default, at the picture’s own shape. 4:5, 1:1 and 9:16 if you want them.</li>
            <li>Videos keep their sound. Export plays the clip once, so it takes as long as the clip (up to 3 minutes).</li>
            <li>Editing and export happen on this phone. AI grade sends a small copy of a picture to Claude, only when you tap it.</li>
          </ul>
        </div>
      ) : (
        <div className="px-5 space-y-5">
          {item && <Preview key={item.id} item={item} grade={grade} />}

          <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1 no-scrollbar">
            {items.map((it, i) => (
              <button
                key={it.id}
                onClick={() => setActive(i)}
                className={cx('relative shrink-0 h-14 w-14 overflow-hidden', i === active ? 'ring-2 ring-accent' : 'opacity-70')}
                aria-label={`${it.media.kind === 'video' ? 'Video' : 'Photo'} ${i + 1}`}
              >
                <img src={it.thumb} alt="" className="h-full w-full object-cover" />
                {it.media.kind === 'video' && (
                  <span className="absolute bottom-0.5 right-1 mono text-[10px] text-white drop-shadow" data-raw>
                    {Math.round(it.media.duration)}s
                  </span>
                )}
              </button>
            ))}
            <button onClick={() => picker.current?.click()} className="shrink-0 h-14 w-14 grid place-items-center border border-line-2 text-muted" aria-label="Add more">
              <Plus size={20} />
            </button>
          </div>

          <div className="flex items-center justify-between text-[14px] -mt-2">
            <button className="btn-quiet text-muted flex items-center gap-1" onClick={() => remove(active)}>
              <Trash2 size={15} /> Remove
            </button>
            {items.length > 1 && (
              <button className="btn-quiet font-semibold text-accent-hi" onClick={applyToAll}>
                Apply this edit to all {items.length}
              </button>
            )}
          </div>
          {error && <p className="text-[14px] text-accent-hi">{error}</p>}

          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'looks', label: 'Looks' },
              { value: 'adjust', label: 'Adjust' },
              { value: 'frame', label: 'Frame' },
            ]}
          />

          {item && tab === 'looks' && (
            <section className="space-y-4">
              <div className="space-y-3">
                <input
                  className="field field-left w-full !text-[15.5px]"
                  value={wish}
                  maxLength={WISH_MAX}
                  onChange={(e) => setWish(e.target.value)}
                  placeholder="What you want (optional): warmer, deeper blue sea…"
                  aria-label="What you want from the AI grade"
                />
                <div className="flex gap-2">
                  <button className="btn btn-primary flex-1" onClick={() => void runAi('one')} disabled={!!aiBusy}>
                    <Wand2 size={18} /> {aiBusy ? (aiBusy.n > 1 ? `Grading ${aiBusy.i + 1} of ${aiBusy.n}…` : 'Grading…') : 'AI grade'}
                  </button>
                  {aiBusy ? (
                    <button className="btn btn-ghost" onClick={() => aiAbort.current?.abort()}>
                      Stop
                    </button>
                  ) : (
                    items.length > 1 && (
                      <button className="btn btn-ghost" onClick={() => void runAi('all')}>
                        All {items.length}
                      </button>
                    )
                  )}
                </div>
                {item.ai && item.edit.lookId === 'original' && (
                  <p className="text-[14px] leading-relaxed">
                    <span className="eyebrow !text-[11px] mr-1.5">AI</span>
                    <span data-raw>{item.ai}</span>
                  </p>
                )}
                {aiNote && <p className="text-[13.5px] text-muted">{aiNote}</p>}
                <button className="btn-quiet text-muted text-[14px]" onClick={() => setStyleOpen((o) => !o)} aria-expanded={styleOpen}>
                  {style ? 'Your usual style · edit' : 'Add your usual style'}
                </button>
                {styleOpen && (
                  <textarea
                    className="field field-left w-full !h-auto min-h-[76px] py-2 !text-[15px]"
                    value={style}
                    maxLength={WISH_MAX}
                    onChange={(e) => {
                      setStyle(e.target.value);
                      saveStyle(e.target.value);
                    }}
                    placeholder="Sent with every AI grade. e.g. warm and vivid, deep blue skies, a light natural tan, never faded."
                    aria-label="Your usual style"
                  />
                )}
              </div>
              <Eyebrow>Or pick a look</Eyebrow>
              <div className="flex gap-3 overflow-x-auto -mx-5 px-5 pb-1 no-scrollbar">
                {[...LOOKS, ...mine].map((l) => (
                  <button key={l.id} onClick={() => pickLook(l.id)} className="shrink-0 w-[76px] text-left" aria-pressed={item.edit.lookId === l.id}>
                    <span className={cx('block h-[76px] w-[76px] overflow-hidden bg-surface-2', item.edit.lookId === l.id && 'ring-2 ring-accent')}>
                      {thumbs[l.id] && <img src={thumbs[l.id]} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <span className={cx('block text-[12.5px] mt-1.5 leading-tight', item.edit.lookId === l.id ? 'font-semibold' : 'text-muted')}>{l.name}</span>
                  </button>
                ))}
              </div>
              {look.id !== 'original' && <Slider label={`${look.name} strength`} value={item.edit.strength} min={0} max={100} step={1} onChange={(v) => setEdit({ strength: v })} />}
              <div className="flex items-center gap-4">
                <button className="btn btn-ghost flex-1" onClick={auto}>
                  <Sparkles size={17} /> Auto fix, on this phone
                </button>
              </div>
              <div className="flex items-center justify-between text-[14px]">
                <button className="btn-quiet font-semibold text-accent-hi" onClick={saveLook}>
                  Save as my look
                </button>
                {mine.some((m) => m.id === item.edit.lookId) && (
                  <button
                    className="btn-quiet text-muted flex items-center gap-1"
                    onClick={() => {
                      removeMyLook(item.edit.lookId);
                      setMine(loadMyLooks());
                      setEdit({ lookId: 'natural' });
                    }}
                  >
                    <X size={15} /> Delete this look
                  </button>
                )}
              </div>
            </section>
          )}

          {item && tab === 'adjust' && (
            <section className="space-y-5">
              {SLIDERS.map((g) => (
                <div key={g.group}>
                  <Eyebrow>{g.group}</Eyebrow>
                  {g.rows.map((r) => (
                    <Slider key={r.k} label={r.label} value={item.edit.adjust[r.k]} min={r.min} max={r.max} step={r.step} onChange={(v) => setAdjust(r.k, v)} />
                  ))}
                </div>
              ))}
              <p className="text-[13px] text-muted">On top of the look. Double-tap a slider to zero it.</p>
              <div className="flex items-center justify-between text-[14px]">
                <button className="btn-quiet text-muted flex items-center gap-1" onClick={() => setEdit({ adjust: NEUTRAL })}>
                  <RotateCcw size={15} /> Reset sliders
                </button>
                <button className="btn-quiet font-semibold text-accent-hi" onClick={() => saveFile('lockin-look.cube', cubeFile(grade, 'LOCK IN look'), 'text/plain')}>
                  Save look as .cube
                </button>
              </div>
              <p className="text-[13px] text-muted -mt-3">The .cube file works in CapCut, Premiere and DaVinci. Colour only; sharpening isn’t in it.</p>
            </section>
          )}

          {item && tab === 'frame' && frame && (
            <section>
              <ul className="divide-y divide-line">
                {ASPECTS.map((a) => {
                  const f = frameFor(item.media.width, item.media.height, a.id, 0);
                  return (
                    <li key={a.id}>
                      <button className="w-full flex items-center justify-between py-3 text-left" onClick={() => setEdit({ aspect: a.id, pos: 0 })} aria-pressed={item.edit.aspect === a.id}>
                        <span>
                          <span className={cx('block text-[15.5px]', item.edit.aspect === a.id && 'font-semibold')}>{a.label}</span>
                          <span className="block text-[13px] text-muted">{a.hint}</span>
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="mono text-[12.5px] text-muted" data-raw>
                            {f.outW}×{f.outH}
                          </span>
                          <span className={cx('h-4 w-4 rounded-full border-2', item.edit.aspect === a.id ? 'border-accent bg-accent' : 'border-line-2')} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {cuts && (
                <div className="mt-3">
                  <Slider
                    label={cuts === 'x' ? 'Position · left to right' : 'Position · top to bottom'}
                    value={Math.round(item.edit.pos * 100)}
                    min={-100}
                    max={100}
                    step={1}
                    onChange={(v) => setEdit({ pos: v / 100 })}
                  />
                </div>
              )}
              {item.edit.aspect !== 'full' && <p className="text-[13px] text-muted mt-2">Crops cut the picture. Full frame keeps all of it.</p>}
            </section>
          )}

          <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-4 bg-bg border-t border-line">
            {busy ? (
              <div>
                <div className="flex items-baseline justify-between text-[14px]">
                  <span>
                    {busy.video ? 'Grading video' : 'Saving photo'} {busy.n > 1 && `${busy.i + 1} of ${busy.n}`}
                  </span>
                  {busy.video && (
                    <button className="btn-quiet text-muted" onClick={() => abort.current?.abort()}>
                      Stop
                    </button>
                  )}
                </div>
                <div className="h-1 bg-surface-3 mt-2">
                  <div className="h-1 bg-accent transition-[width]" style={{ width: `${Math.round(((busy.i + busy.f) / busy.n) * 100)}%` }} />
                </div>
                {busy.video && <p className="text-[12.5px] text-muted mt-2">Keep the app open; the clip plays through once.</p>}
              </div>
            ) : (
              <>
                <button className="btn btn-primary w-full" onClick={exportAll} disabled={!videoOk && videos > 0 && !photos}>
                  {exportLabel}
                </button>
                <p className="text-[12.5px] text-muted mt-2 text-center">
                  {!videoOk && videos > 0 ? 'This phone can’t export video from the app yet. Photos still work.' : 'Made on this phone, at full quality.'}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <Sheet open={!!consent} onClose={() => setConsent(null)} title="AI grade">
        <p className="text-[15px] leading-relaxed">
          AI grade sends a small copy of each picture you grade (768 pixels, a still for videos) and a few colour measurements to Claude, Anthropic’s AI, which suggests the settings. Your full-size
          photos and videos never leave this phone.
        </p>
        <p className="text-[13.5px] text-muted mt-3">Asked once. It only runs when you tap AI grade.</p>
        <button
          className="btn btn-primary w-full mt-5"
          onClick={() => {
            const which = consent;
            setAiConsent();
            setConsent(null);
            if (which) void runAi(which);
          }}
        >
          Send and grade
        </button>
      </Sheet>

      <Sheet open={!!results} onClose={() => setResults(null)} title="Ready">
        <ul className="divide-y divide-line">
          {results?.map((r) => (
            <li key={r.file.name} className="py-2.5">
              <span className="flex items-baseline justify-between gap-3 text-[14.5px]">
                <span className="truncate" data-raw>
                  {r.file.name}
                </span>
                <span className="mono text-[12.5px] text-muted shrink-0" data-raw>
                  {r.file.size < 1e6 ? `${Math.max(1, Math.round(r.file.size / 1e3))} KB` : `${(r.file.size / 1e6).toFixed(1)} MB`}
                </span>
              </span>
              {r.note && <span className="block text-[13px] text-muted mt-1">{r.note}</span>}
            </li>
          ))}
        </ul>
        <div className="space-y-2 mt-4">
          {canShare && (
            <button className="btn btn-primary w-full" onClick={share}>
              <Share2 size={18} /> Share to Instagram or Photos
            </button>
          )}
          <button className={cx('btn w-full', canShare ? 'btn-ghost' : 'btn-primary')} onClick={saveAll}>
            Save to this phone
          </button>
        </div>
      </Sheet>
    </div>
  );
}
