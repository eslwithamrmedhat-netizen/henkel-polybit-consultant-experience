import { Activity, Camera, ChevronRight, Info, Upload, Video, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { analyze } from '@/form/analyze';
import { EXERCISE_LIST, EXERCISES, FILMING_TIPS, TESTED } from '@/form/exercises';
import { isMovement, listChecks, newCheckId, saveCheck, saveVideo, slimTrack, type SavedCheck } from '@/form/history';
import { drawLive, drawLiveMovement, liveReadout } from '@/form/hud';
import { analyzeMovement, MOVEMENT_TIPS } from '@/form/movement';
import { useAllActivities } from '../extra/ActivityPicker';
import { myActivities } from '@/domain/extra';
import type { ExtractProgress } from '@/form/pose';
import { PRO_TIPS } from '@/form/proTips';
import type { ExerciseId } from '@/form/types';
import { useStore } from '@/store/store';

/** The single-file claude.ai build has no pose model; the form check needs the installed app or the website. */
export const FORM_AVAILABLE = import.meta.env.MODE !== 'artifact';

/** A lift from the list, or a technique clip from any sport. */
type Target = ExerciseId | 'sport';
type Phase = { kind: 'pick' } | { kind: 'setup'; lift: Target } | { kind: 'run'; lift: Target; stage: string; progress?: ExtractProgress } | { kind: 'error'; lift: Target; message: string };

const GRADE_COLOR: Record<string, string> = { A: 'text-go', B: 'text-go', C: 'text-caution', D: 'text-stop', F: 'text-stop' };

export default function FormCheck() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const preset = params.get('lift') as Target | null;
  const targetReps = Number(params.get('reps')) || undefined;
  const [phase, setPhase] = useState<Phase>(preset && (preset === 'sport' || EXERCISES[preset]) ? { kind: 'setup', lift: preset } : { kind: 'pick' });
  const [sport, setSport] = useState(params.get('sport') ?? '');
  const [movement, setMovement] = useState(params.get('move') ?? '');
  const [history, setHistory] = useState<SavedCheck[] | null>(null);
  const heightCm = useStore((s) => s.settings.heightCm);
  const setSettings = useStore((s) => s.setSettings);
  const [height, setHeight] = useState(heightCm ? String(heightCm) : '');
  const [load, setLoad] = useState('');
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const recordRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    listChecks()
      .then(setHistory)
      .catch(() => setHistory([]));
    return () => abort.current?.abort();
  }, []);

  if (!FORM_AVAILABLE) {
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="33-point pose · Bar speed · Technique" title="Form check" />
        <Card className="mx-4 p-4 text-[14px] text-muted leading-relaxed">
          The form check runs a pose model on your phone, which this preview can’t load. Open Lock In as an app or on the website to use it.
        </Card>
      </div>
    );
  }

  const run = async (lift: Target, file: File) => {
    const h = Number(height);
    const heightOk = Number.isFinite(h) && h >= 120 && h <= 230;
    if (heightOk) setSettings({ heightCm: Math.round(h) });
    const ctrl = new AbortController();
    abort.current = ctrl;
    setPhase({ kind: 'run', lift, stage: 'Loading the pose model' });
    try {
      const pose = await import('@/form/pose');
      const { track, model } = await pose.extractPose(file, {
        signal: ctrl.signal,
        onProgress: (p) => setPhase({ kind: 'run', lift, stage: 'Tracking 33 body points', progress: p }),
        onFrame: (video, frames, total) => {
          const c = liveRef.current;
          const ctx = c?.getContext('2d');
          if (!c || !ctx || !video.videoWidth) return;
          const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.round(video.videoWidth * k);
          const h = Math.round(video.videoHeight * k);
          if (c.width !== w || c.height !== h) {
            c.width = w;
            c.height = h;
          }
          ctx.drawImage(video, 0, 0, w, h);
          if (lift === 'sport') drawLiveMovement(ctx, w, h, frames[frames.length - 1], frames.length, total);
          else drawLive(ctx, w, h, frames[frames.length - 1], liveReadout(frames, lift, w, h), lift, frames.length, total);
        },
      });
      if (lift === 'sport') {
        setPhase({ kind: 'run', lift, stage: 'Measuring every action' });
        const m = analyzeMovement(track, { heightCm: heightOk ? h : undefined });
        setPhase({ kind: 'run', lift, stage: 'Saving stills' });
        const stills = await pose.grabStills(file, track, m.keyMoments, { signal: ctrl.signal });
        const sp = sport.trim().slice(0, 60);
        const mv = movement.trim().slice(0, 60);
        const check: SavedCheck = {
          id: newCheckId(),
          kind: 'movement',
          createdAt: new Date().toISOString(),
          context: {
            exerciseName: [sp, mv].filter(Boolean).join(' · ') || 'Technique',
            sport: sp || undefined,
            movement: mv || undefined,
            heightCm: heightOk ? Math.round(h) : undefined,
            note: note.trim().slice(0, 300) || undefined,
          },
          movement: m,
          stills,
          model,
          track: slimTrack(track),
        };
        await saveCheck(check);
        await saveVideo(check.id, file);
        notifyDone(check);
        nav(`/form/r/${check.id}`, { replace: true });
        return;
      }
      setPhase({ kind: 'run', lift, stage: 'Measuring every rep' });
      const analysis = analyze(track, lift, { heightCm: heightOk ? h : undefined });
      setPhase({ kind: 'run', lift, stage: 'Saving stills' });
      const stills = await pose.grabStills(file, track, analysis.keyMoments, { signal: ctrl.signal });
      const kg = Number(load);
      const check: SavedCheck = {
        id: newCheckId(),
        createdAt: new Date().toISOString(),
        exercise: lift,
        context: {
          exerciseName: EXERCISES[lift].name,
          heightCm: heightOk ? Math.round(h) : undefined,
          loadKg: Number.isFinite(kg) && kg > 0 ? kg : undefined,
          targetReps: targetReps && targetReps <= 50 ? targetReps : undefined,
          note: note.trim().slice(0, 300) || undefined,
        },
        analysis,
        stills,
        model,
        track: slimTrack(track),
      };
      await saveCheck(check);
      await saveVideo(check.id, file);
      notifyDone(check);
      nav(`/form/r/${check.id}`, { replace: true });
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setPhase({ kind: 'error', lift, message });
    }
  };

  const onFile = (lift: Target) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) run(lift, f);
  };

  if (phase.kind === 'run') {
    const p = phase.progress;
    const pct = p ? Math.round((p.done / p.total) * 100) : 0;
    return (
      <div className="pb-nav">
        <ScreenHeader eyebrow={`${(phase.lift === 'sport' ? movement || sport || 'Technique' : EXERCISES[phase.lift].name).toUpperCase()} · Analysing`} title="Form check" />
        <div className="mx-4 mb-3 rounded-lg overflow-hidden bg-black grid place-items-center">
          <canvas ref={liveRef} width={360} height={640} className="block w-full max-h-[56vh] object-contain" aria-label="Live view of the tracked body points" />
        </div>
        <Card className="mx-4 p-5">
          <Eyebrow>{phase.stage}</Eyebrow>
          <div className="mt-4 h-2 rounded-lg bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${p ? pct : 4}%` }} />
          </div>
          <p className="mono text-[12px] text-muted mt-3">{p ? `${p.done} / ${p.total} frames${p.etaSec != null ? ` · ~${fmtEta(p.etaSec)} LEFT` : ''}` : 'First time: About 40 MB downloads once'}</p>
          {p?.model === 'full' && <p className="text-[12.5px] text-dim mt-2">This phone is slower, so the faster pose model is being used.</p>}
          <p className="text-[13px] text-muted mt-4 leading-relaxed">
            The tracking runs on this phone. Your clip stays on this phone for the replay; only a few stills go to the AI coach for notes, and only if you ask. Keep this screen open.
          </p>
          <button
            className="btn btn-quiet w-full mt-5"
            onClick={() => {
              abort.current?.abort();
              setPhase({ kind: 'setup', lift: phase.lift });
            }}
          >
            Cancel
          </button>
        </Card>
      </div>
    );
  }

  if ((phase.kind === 'setup' || phase.kind === 'error') && phase.lift === 'sport') {
    return (
      <SportSetup
        error={phase.kind === 'error' ? phase.message : null}
        sport={sport}
        setSport={setSport}
        movement={movement}
        setMovement={setMovement}
        height={height}
        setHeight={setHeight}
        note={note}
        setNote={setNote}
        onFile={onFile('sport')}
      />
    );
  }

  if ((phase.kind === 'setup' || phase.kind === 'error') && phase.lift !== 'sport') {
    const lift = phase.lift;
    const spec = EXERCISES[lift];
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="Film one set · Get every rep graded" title={spec.name.toUpperCase()} />
        <div className="px-4 space-y-3">
          {phase.kind === 'error' && (
            <Card className="p-4 border-stop/40">
              <Eyebrow className="!text-stop">Couldn’t analyse that clip</Eyebrow>
              <p className="text-[14px] mt-2 leading-relaxed">{phase.message}</p>
            </Card>
          )}
          {!TESTED.has(lift) && (
            <Card className="p-4 flex gap-3">
              <Info size={18} className="text-caution shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted leading-relaxed">Rep counting and bar speed for this lift are less tested than for squats, deadlifts and push-ups. Treat the grades as a guide.</p>
            </Card>
          )}
          <Card className="p-4">
            <Eyebrow>How to film it</Eyebrow>
            <ul className="mt-3 space-y-2 text-[13.5px] leading-snug">
              {[...spec.tips, ...FILMING_TIPS].map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="text-accent-hi">·</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-4">
            <Eyebrow>Pro tips · {spec.name.toUpperCase()}</Eyebrow>
            <div className="mt-3 space-y-3">
              {PRO_TIPS[lift].map((t) => (
                <div key={t.title}>
                  <p className="display-wide text-[12px]">{t.title}</p>
                  <p className="text-[13px] text-muted mt-1 leading-relaxed">{t.body}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-4 space-y-3">
            <Eyebrow>Optional · Makes it more accurate</Eyebrow>
            <label className="block">
              <span className="text-[13px] text-muted">Your height (cm): turns pixels into real distances and bar speed</span>
              <input
                className="field field-left mt-1.5 !font-sans !text-[15px]"
                inputMode="numeric"
                value={height}
                onChange={(e) => setHeight(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="e.g. 178"
              />
            </label>
            <label className="block">
              <span className="text-[13px] text-muted">Weight on the bar (kg)</span>
              <input
                className="field field-left mt-1.5 !font-sans !text-[15px]"
                inputMode="decimal"
                value={load}
                onChange={(e) => setLoad(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="e.g. 100"
              />
            </label>
            <label className="block">
              <span className="text-[13px] text-muted">Anything the coach should know</span>
              <input className="field field-left mt-1.5 !font-sans !text-[15px]" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. last set of 5, felt slow" />
            </label>
          </Card>
          <input ref={recordRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={onFile(lift)} aria-label="Record a video" />
          <input ref={uploadRef} type="file" accept="video/*" className="hidden" onChange={onFile(lift)} aria-label="Upload a video" />
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary !h-14" onClick={() => recordRef.current?.click()}>
              <Camera size={18} /> Record
            </button>
            <button className="btn btn-ghost !h-14" onClick={() => uploadRef.current?.click()}>
              <Upload size={18} /> Upload
            </button>
          </div>
          <p className="text-center eyebrow !text-[12px] !text-dim pt-1">Analysed on this phone · The video never leaves it</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="33-point pose · Bar speed · Technique" title="Form check" />
      <div className="px-4 space-y-3">
        <button onClick={() => setPhase({ kind: 'setup', lift: 'sport' })} className="card w-full flex items-center gap-3 p-4 text-left">
          <Zap size={20} className="text-accent-hi shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block display-wide text-[13px]">Any sport · Technique</span>
            <span className="block text-[13px] text-muted mt-1 leading-snug">A kick, a serve, a swing, a shot. Measures speed, body position and balance on every action.</span>
          </span>
          <ChevronRight size={16} className="text-dim" />
        </button>
        <button onClick={() => nav('/lab')} className="card w-full flex items-center gap-3 p-4 text-left">
          <Activity size={20} className="text-accent-hi shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block display-wide text-[13px]">Movement lab · Left vs right</span>
            <span className="block text-[13px] text-muted mt-1 leading-snug">Single-leg squats, squats and jumps for you, your trainer or physio: knee angles, hip drop, jump height, 3D view.</span>
          </span>
          <ChevronRight size={16} className="text-dim" />
        </button>
        <Card className="p-4">
          <Eyebrow>Or pick the lift</Eyebrow>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {EXERCISE_LIST.map((id) => (
              <button key={id} onClick={() => setPhase({ kind: 'setup', lift: id })} className="text-left rounded-lg bg-surface-2 px-3.5 py-3 active:bg-surface-3">
                <span className="block display-wide text-[12px]">{EXERCISES[id].name}</span>
                <span className="block eyebrow !text-[12px] mt-1">{EXERCISES[id].bestView === 'front' ? 'Film from the front' : 'Film from the side'}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex gap-3">
            <Video size={18} className="text-accent-hi shrink-0 mt-0.5" />
            <p className="text-[13px] text-muted leading-relaxed">
              Film one set. Lock In tracks 33 body points on every frame, counts your reps, measures bar speed and how much it drops, checks your technique rep by rep and grades each one. Your AI
              coach can then add notes and pro tips.
            </p>
          </div>
        </Card>
        {history && history.length > 0 && (
          <Card className="divide-y divide-line">
            <div className="px-4 pt-4 pb-2">
              <Eyebrow>Past checks</Eyebrow>
            </div>
            {history.map((c) => (
              <button key={c.id} onClick={() => nav(`/form/r/${c.id}`)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                {isMovement(c) ? (
                  <span className="display text-[24px] w-8 text-center text-ink">{c.movement.actions.length}</span>
                ) : (
                  <span className={cx('display text-[30px] w-8 text-center', GRADE_COLOR[c.analysis.grade])}>{c.analysis.reps.length ? c.analysis.grade : '–'}</span>
                )}
                <span className="flex-1 min-w-0">
                  <span className="block display-wide text-[12px] truncate">{isMovement(c) ? c.context.exerciseName : (EXERCISES[c.exercise]?.name ?? c.context.exerciseName)}</span>
                  <span className="block eyebrow !text-[12px] mt-0.5">
                    {new Date(c.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ·{' '}
                    {isMovement(c)
                      ? `${c.movement.actions.length} action${c.movement.actions.length === 1 ? '' : 's'}${c.movement.speed.bestMs ? ` · best ${c.movement.speed.bestMs} m/s` : ''}`
                      : `${c.analysis.reps.length} reps${c.analysis.velocity.lossPct != null ? ` · −${Math.round(c.analysis.velocity.lossPct)}% speed` : ''}`}
                    {c.notes ? ' · Coach notes' : ''}
                  </span>
                </span>
                <ChevronRight size={16} className="text-dim" />
              </button>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

function fmtEta(s: number) {
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

/** If the person switched away while it ran, tell them it's ready (where the browser allows it). */
function notifyDone(c: SavedCheck) {
  try {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const body = isMovement(c) ? `${c.context.exerciseName}: ${c.movement.actions.length} actions measured` : `${c.context.exerciseName}: ${c.analysis.reps.length} reps, grade ${c.analysis.grade}`;
    new Notification('Form check ready', { body, tag: c.id });
  } catch {
    /* some browsers only allow notifications from the service worker */
  }
}

const MOVE_HINTS: Record<string, string> = {
  kickboxing: 'e.g. Roundhouse kick, jab-cross',
  muay_thai: 'e.g. Teep, roundhouse',
  boxing: 'e.g. Jab-cross-hook',
  football: 'e.g. Shot on goal, sprint',
  padel: 'e.g. Bandeja, forehand',
  tennis: 'e.g. Serve, forehand',
  golf: 'e.g. Driver swing',
  running: 'e.g. Sprint start, strides',
  basketball: 'e.g. Jump shot',
};

function SportSetup(p: {
  error: string | null;
  sport: string;
  setSport: (v: string) => void;
  movement: string;
  setMovement: (v: string) => void;
  height: string;
  setHeight: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  onFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const recordRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const all = useAllActivities();
  // Read once: a selector returning a fresh array would re-render forever.
  const [mine] = useState(() => myActivities(useStore.getState()));
  const chips = (mine.length ? all.filter((a) => mine.includes(a.id)) : all.slice(0, 8)).slice(0, 10);
  const picked = all.find((a) => a.label.toLowerCase() === p.sport.trim().toLowerCase());
  const ready = p.sport.trim().length > 0 || p.movement.trim().length > 0;
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Any sport · Measured on this phone" title="Technique" />
      <div className="px-4 space-y-3">
        {p.error && (
          <Card className="p-4 border-stop/40">
            <Eyebrow className="!text-stop">Couldn’t analyse that clip</Eyebrow>
            <p className="text-[14px] mt-2 leading-relaxed">{p.error}</p>
          </Card>
        )}
        <Card className="p-4 space-y-3">
          <Eyebrow>What are you filming?</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {chips.map((a) => (
              <button
                key={a.id}
                aria-pressed={picked?.id === a.id}
                onClick={() => p.setSport(a.label)}
                className={cx('h-9 px-3 rounded-full border text-[13.5px]', picked?.id === a.id ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}
              >
                {a.label}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="text-[13px] text-muted">Sport</span>
            <input className="field field-left mt-1.5 !font-sans !text-[15px]" maxLength={60} value={p.sport} onChange={(e) => p.setSport(e.target.value)} placeholder="e.g. Kickboxing" />
          </label>
          <label className="block">
            <span className="text-[13px] text-muted">Movement</span>
            <input
              className="field field-left mt-1.5 !font-sans !text-[15px]"
              maxLength={60}
              value={p.movement}
              onChange={(e) => p.setMovement(e.target.value)}
              placeholder={(picked && MOVE_HINTS[picked.id]) || 'e.g. Roundhouse kick, tennis serve'}
            />
          </label>
        </Card>
        <Card className="p-4">
          <Eyebrow>How to film it</Eyebrow>
          <ul className="mt-3 space-y-2 text-[13.5px] leading-snug">
            {MOVEMENT_TIPS.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-accent-hi">·</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4 flex gap-3">
          <Info size={18} className="text-caution shrink-0 mt-0.5" />
          <p className="text-[13px] text-muted leading-relaxed">
            The tracking sees your body, not the ball, racket or pads. There’s no grade here: you get the measurements, and your AI coach can read them for you.
          </p>
        </Card>
        <Card className="p-4 space-y-3">
          <Eyebrow>Optional · Makes it more accurate</Eyebrow>
          <label className="block">
            <span className="text-[13px] text-muted">Your height (cm): turns pixels into real speeds</span>
            <input
              className="field field-left mt-1.5 !font-sans !text-[15px]"
              inputMode="numeric"
              value={p.height}
              onChange={(e) => p.setHeight(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder="e.g. 178"
            />
          </label>
          <label className="block">
            <span className="text-[13px] text-muted">Anything the coach should know</span>
            <input
              className="field field-left mt-1.5 !font-sans !text-[15px]"
              maxLength={300}
              value={p.note}
              onChange={(e) => p.setNote(e.target.value)}
              placeholder="e.g. my left kick feels slower"
            />
          </label>
        </Card>
        <input ref={recordRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={p.onFile} aria-label="Record a video" />
        <input ref={uploadRef} type="file" accept="video/*" className="hidden" onChange={p.onFile} aria-label="Upload a video" />
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-primary !h-14" disabled={!ready} onClick={() => recordRef.current?.click()}>
            <Camera size={18} /> Record
          </button>
          <button className="btn btn-ghost !h-14" disabled={!ready} onClick={() => uploadRef.current?.click()}>
            <Upload size={18} /> Upload
          </button>
        </div>
        <p className="text-center eyebrow !text-[12px] !text-dim pt-1">{ready ? 'Analysed on this phone · The video never leaves it' : 'Name the sport or the movement first'}</p>
      </div>
    </div>
  );
}
