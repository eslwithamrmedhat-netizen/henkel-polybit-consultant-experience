import { Camera, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader, Toggle } from '@/components/ui';
import type { ExtractProgress } from '@/form/pose';
import { analyzeLab } from '@/lab/analyze';
import { newLabId, saveLab, saveLabVideo } from '@/lab/history';
import { FILMING, LAB_TESTS, labTest } from '@/lab/tests';
import type { LabResult, LabTestId } from '@/lab/types';
import { useStore } from '@/store/store';

type Phase = { kind: 'setup'; error?: string } | { kind: 'run'; stage: string; progress?: ExtractProgress };

export default function LabRun() {
  const { test } = useParams();
  const valid = LAB_TESTS.some((t) => t.id === test);
  const nav = useNavigate();
  const heightCm = useStore((s) => s.settings.heightCm);
  const setSettings = useStore((s) => s.setSettings);
  const [height, setHeight] = useState(heightCm ? String(heightCm) : '');
  const [selfie, setSelfie] = useState(false);
  const [note, setNote] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const abort = useRef<AbortController | null>(null);
  const recordRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  // Once the result is saved the screen is leaving: ignore any late progress or frame callbacks.
  const leaving = useRef(false);
  useEffect(() => () => abort.current?.abort(), []);
  if (!valid) return <Navigate to="/lab" replace />;
  const def = labTest(test as LabTestId);

  const run = async (file: File) => {
    const h = Number(height);
    const heightOk = Number.isFinite(h) && h >= 120 && h <= 230;
    if (heightOk) setSettings({ heightCm: Math.round(h) });
    const ctrl = new AbortController();
    abort.current = ctrl;
    setPhase({ kind: 'run', stage: 'Loading the pose model' });
    try {
      const pose = await import('@/form/pose');
      const { track, model } = await pose.extractPose(file, {
        signal: ctrl.signal,
        fps: def.fps,
        maxSec: def.maxSec,
        onProgress: (p) => !leaving.current && setPhase({ kind: 'run', stage: 'Tracking 33 body points', progress: p }),
        onFrame: (video, frames) => {
          const c = liveRef.current;
          const ctx = c?.getContext('2d');
          if (leaving.current || !c || !ctx || !video.videoWidth) return;
          const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.round(video.videoWidth * k);
          const hh = Math.round(video.videoHeight * k);
          if (c.width !== w || c.height !== hh) {
            c.width = w;
            c.height = hh;
          }
          ctx.drawImage(video, 0, 0, w, hh);
          const f = frames[frames.length - 1];
          if (f) pose.drawSkeleton(ctx, f, w, hh);
        },
      });
      setPhase({ kind: 'run', stage: def.id === 'jump' ? 'Measuring every jump' : 'Measuring every rep' });
      const analysis = analyzeLab(def.id, track, { heightCm: heightOk ? h : undefined, swapped: selfie });
      const result: LabResult = {
        id: newLabId(),
        createdAt: new Date().toISOString(),
        test: def.id,
        heightCm: heightOk ? Math.round(h) : undefined,
        note: note.trim().slice(0, 300) || undefined,
        analysis,
        track,
        model,
      };
      await saveLab(result);
      await saveLabVideo(result.id, file);
      leaving.current = true;
      nav(`/lab/r/${result.id}`, { replace: true });
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setPhase({ kind: 'setup', error: err instanceof Error ? err.message : 'Something went wrong.' });
    }
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) run(f);
  };

  if (phase.kind === 'run') {
    const p = phase.progress;
    const pct = p ? Math.round((p.done / p.total) * 100) : 0;
    return (
      <div className="pb-nav">
        <ScreenHeader eyebrow={`${def.name} · Analysing`} title="Movement lab" />
        <div className="mx-4 mb-3 rounded-lg overflow-hidden bg-black grid place-items-center">
          <canvas ref={liveRef} width={360} height={640} className="block w-full max-h-[56vh] object-contain" aria-label="Live view of the tracked body points" />
        </div>
        <Card className="mx-4 p-5">
          <Eyebrow>{phase.stage}</Eyebrow>
          <div className="mt-4 h-2 rounded-lg bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${p ? pct : 4}%` }} />
          </div>
          <p className="mono text-[12px] text-muted mt-3">{p ? `${p.done} / ${p.total} frames` : 'First time: About 40 MB downloads once'}</p>
          {def.fps > 30 && <p className="text-[12.5px] text-dim mt-2">Jumps are tracked at {def.fps} frames a second for take-off and landing, so this takes longer.</p>}
          <p className="text-[13px] text-muted mt-4 leading-relaxed">The tracking runs on this phone and the clip stays on it. Keep this screen open.</p>
          <button
            className="btn btn-quiet w-full mt-5"
            onClick={() => {
              abort.current?.abort();
              setPhase({ kind: 'setup' });
            }}
          >
            Cancel
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow={`Movement lab · ${def.sub}`} title={def.name} />
      <div className="px-4 space-y-3">
        {phase.error && (
          <Card className="p-4 border-stop/40">
            <Eyebrow className="!text-stop">Couldn’t analyse that clip</Eyebrow>
            <p className="text-[14px] mt-2 leading-relaxed">{phase.error}</p>
          </Card>
        )}
        <Card className="p-4">
          <Eyebrow>On camera</Eyebrow>
          <ol className="mt-3 space-y-2 text-[14px] leading-snug">
            {def.steps.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="mono text-accent-hi w-4 shrink-0">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="p-4">
          <Eyebrow>How to film it</Eyebrow>
          <ul className="mt-3 space-y-2 text-[13.5px] leading-snug">
            {FILMING.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-accent-hi">·</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4">
          <Eyebrow>What you get</Eyebrow>
          <ul className="mt-3 space-y-1.5 text-[13.5px] text-muted leading-snug">
            {def.measures.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Card>
        <Card className="p-4 space-y-3">
          <label className="block">
            <span className="text-[13px] text-muted">Your height (cm): turns pixels into centimetres</span>
            <input
              className="field field-left mt-1.5 !font-sans !text-[15px]"
              inputMode="numeric"
              value={height}
              onChange={(e) => setHeight(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder="e.g. 178"
            />
          </label>
          <Toggle on={selfie} onChange={setSelfie} label="Filmed with the selfie camera (swaps left and right)" />
          <label className="block">
            <span className="text-[13px] text-muted">Note for you or your trainer</span>
            <input className="field field-left mt-1.5 !font-sans !text-[15px]" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. week 3 of rehab, right knee" />
          </label>
        </Card>
        <input ref={recordRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={onFile} aria-label="Record a video" />
        <input ref={uploadRef} type="file" accept="video/*" className="hidden" onChange={onFile} aria-label="Upload a video" />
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
