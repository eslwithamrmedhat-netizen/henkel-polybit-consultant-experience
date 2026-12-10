import { Camera, ChevronRight, Info, Upload, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { analyze } from '@/form/analyze';
import { EXERCISE_LIST, EXERCISES, FILMING_TIPS, TESTED } from '@/form/exercises';
import { listChecks, newCheckId, saveCheck, sessionVideos, slimTrack, type SavedCheck } from '@/form/history';
import { drawLive, liveReadout } from '@/form/hud';
import type { ExtractProgress } from '@/form/pose';
import { PRO_TIPS } from '@/form/proTips';
import type { ExerciseId } from '@/form/types';
import { useStore } from '@/store/store';

/** The single-file claude.ai build has no pose model; the form check needs the installed app or the website. */
export const FORM_AVAILABLE = import.meta.env.MODE !== 'artifact';

type Phase = { kind: 'pick' } | { kind: 'setup'; lift: ExerciseId } | { kind: 'run'; lift: ExerciseId; stage: string; progress?: ExtractProgress } | { kind: 'error'; lift: ExerciseId; message: string };

const GRADE_COLOR: Record<string, string> = { A: 'text-go', B: 'text-go', C: 'text-caution', D: 'text-stop', F: 'text-stop' };

export default function FormCheck() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const preset = params.get('lift') as ExerciseId | null;
  const [phase, setPhase] = useState<Phase>(preset && EXERCISES[preset] ? { kind: 'setup', lift: preset } : { kind: 'pick' });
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
    listChecks().then(setHistory).catch(() => setHistory([]));
    return () => abort.current?.abort();
  }, []);

  if (!FORM_AVAILABLE) {
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="33-POINT POSE · BAR SPEED · TECHNIQUE" title="FORM CHECK" />
        <Card className="mx-4 p-4 text-[14px] text-muted leading-relaxed">
          The form check runs a pose model on your phone, which this preview can’t load. Open LOCK IN as an app or on the website to use it.
        </Card>
      </div>
    );
  }

  const run = async (lift: ExerciseId, file: File) => {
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
          drawLive(ctx, w, h, frames[frames.length - 1], liveReadout(frames, lift, w, h), lift, frames.length, total);
        },
      });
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
          note: note.trim().slice(0, 300) || undefined,
        },
        analysis,
        stills,
        model,
        track: slimTrack(track),
      };
      sessionVideos.set(check.id, file);
      await saveCheck(check);
      notifyDone(check);
      nav(`/form/r/${check.id}`, { replace: true });
    } catch (err) {
      if (ctrl.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setPhase({ kind: 'error', lift, message });
    }
  };

  const onFile = (lift: ExerciseId) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) run(lift, f);
  };

  if (phase.kind === 'run') {
    const p = phase.progress;
    const pct = p ? Math.round((p.done / p.total) * 100) : 0;
    return (
      <div className="pb-nav">
        <ScreenHeader eyebrow={`${EXERCISES[phase.lift].name.toUpperCase()} · ANALYSING`} title="FORM CHECK" />
        <div className="mx-4 mb-3 rounded-[18px] overflow-hidden border border-line bg-black grid place-items-center">
          <canvas ref={liveRef} width={360} height={640} className="block w-full max-h-[56vh] object-contain" aria-label="Live view of the tracked body points" />
        </div>
        <Card className="mx-4 p-5">
          <Eyebrow>{phase.stage}</Eyebrow>
          <div className="mt-4 h-2 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${p ? pct : 4}%` }} />
          </div>
          <p className="mono text-[12px] text-muted mt-3">
            {p ? `${p.done} / ${p.total} FRAMES${p.etaSec != null ? ` · ~${fmtEta(p.etaSec)} LEFT` : ''}` : 'FIRST TIME: ABOUT 40 MB DOWNLOADS ONCE'}
          </p>
          {p?.model === 'full' && <p className="text-[12.5px] text-dim mt-2">This phone is slower, so the faster pose model is being used.</p>}
          <p className="text-[13px] text-muted mt-4 leading-relaxed">Everything runs on this phone. The video isn’t uploaded or kept. Keep this screen open.</p>
          <button
            className="btn btn-quiet w-full mt-5"
            onClick={() => {
              abort.current?.abort();
              setPhase({ kind: 'setup', lift: phase.lift });
            }}
          >
            CANCEL
          </button>
        </Card>
      </div>
    );
  }

  if (phase.kind === 'setup' || phase.kind === 'error') {
    const spec = EXERCISES[phase.lift];
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="FILM ONE SET · GET EVERY REP GRADED" title={spec.name.toUpperCase()} />
        <div className="px-4 space-y-3">
          {phase.kind === 'error' && (
            <Card className="p-4 border-stop/40">
              <Eyebrow className="!text-stop">COULDN’T ANALYSE THAT CLIP</Eyebrow>
              <p className="text-[14px] mt-2 leading-relaxed">{phase.message}</p>
            </Card>
          )}
          {!TESTED.has(phase.lift) && (
            <Card className="p-4 flex gap-3">
              <Info size={18} className="text-caution shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted leading-relaxed">
                Rep counting and bar speed for this lift are less tested than for squats, deadlifts and push-ups. Treat the grades as a guide.
              </p>
            </Card>
          )}
          <Card className="p-4">
            <Eyebrow>HOW TO FILM IT</Eyebrow>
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
            <Eyebrow>PRO TIPS · {spec.name.toUpperCase()}</Eyebrow>
            <div className="mt-3 space-y-3">
              {PRO_TIPS[phase.lift].map((t) => (
                <div key={t.title}>
                  <p className="display-wide text-[12px]">{t.title}</p>
                  <p className="text-[13px] text-muted mt-1 leading-relaxed">{t.body}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-4 space-y-3">
            <Eyebrow>OPTIONAL · MAKES IT MORE ACCURATE</Eyebrow>
            <label className="block">
              <span className="text-[13px] text-muted">Your height (cm): turns pixels into real distances and bar speed</span>
              <input className="field field-left mt-1.5 !font-sans !text-[15px]" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 178" />
            </label>
            <label className="block">
              <span className="text-[13px] text-muted">Weight on the bar (kg)</span>
              <input className="field field-left mt-1.5 !font-sans !text-[15px]" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 100" />
            </label>
            <label className="block">
              <span className="text-[13px] text-muted">Anything the coach should know</span>
              <input className="field field-left mt-1.5 !font-sans !text-[15px]" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. last set of 5, felt slow" />
            </label>
          </Card>
          <input ref={recordRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={onFile(phase.lift)} aria-label="Record a video" />
          <input ref={uploadRef} type="file" accept="video/*" className="hidden" onChange={onFile(phase.lift)} aria-label="Upload a video" />
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary !h-14" onClick={() => recordRef.current?.click()}>
              <Camera size={18} /> RECORD
            </button>
            <button className="btn btn-ghost !h-14" onClick={() => uploadRef.current?.click()}>
              <Upload size={18} /> UPLOAD
            </button>
          </div>
          <p className="text-center eyebrow !text-[9px] !text-dim pt-1">ANALYSED ON THIS PHONE · THE VIDEO IS NEVER UPLOADED</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="33-POINT POSE · BAR SPEED · TECHNIQUE" title="FORM CHECK" />
      <div className="px-4 space-y-3">
        <Card className="p-4">
          <Eyebrow>PICK THE LIFT</Eyebrow>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {EXERCISE_LIST.map((id) => (
              <button
                key={id}
                onClick={() => setPhase({ kind: 'setup', lift: id })}
                className="text-left rounded-[12px] border border-line bg-surface-2 px-3.5 py-3 active:bg-surface-3"
              >
                <span className="block display-wide text-[12px]">{EXERCISES[id].name}</span>
                <span className="block eyebrow !text-[9px] mt-1">{EXERCISES[id].bestView === 'front' ? 'FILM FROM THE FRONT' : 'FILM FROM THE SIDE'}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex gap-3">
            <Video size={18} className="text-accent-hi shrink-0 mt-0.5" />
            <p className="text-[13px] text-muted leading-relaxed">
              Film one set. LOCK IN tracks 33 body points on every frame, counts your reps, measures bar speed and how much it drops, checks your technique rep by rep and grades each one. Your AI coach can then add notes and pro tips.
            </p>
          </div>
        </Card>
        {history && history.length > 0 && (
          <Card className="divide-y divide-line">
            <div className="px-4 pt-4 pb-2">
              <Eyebrow>PAST CHECKS</Eyebrow>
            </div>
            {history.map((c) => (
              <button key={c.id} onClick={() => nav(`/form/r/${c.id}`)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                <span className={cx('display text-[30px] w-8 text-center', GRADE_COLOR[c.analysis.grade])}>{c.analysis.reps.length ? c.analysis.grade : '–'}</span>
                <span className="flex-1 min-w-0">
                  <span className="block display-wide text-[12px] truncate">{EXERCISES[c.exercise].name}</span>
                  <span className="block eyebrow !text-[9px] mt-0.5">
                    {new Date(c.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {c.analysis.reps.length} REPS
                    {c.analysis.velocity.lossPct != null ? ` · −${Math.round(c.analysis.velocity.lossPct)}% SPEED` : ''}
                    {c.notes ? ' · COACH NOTES' : ''}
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
    new Notification('Form check ready', { body: `${c.context.exerciseName}: ${c.analysis.reps.length} reps, grade ${c.analysis.grade}`, tag: c.id });
  } catch {
    /* some browsers only allow notifications from the service worker */
  }
}
