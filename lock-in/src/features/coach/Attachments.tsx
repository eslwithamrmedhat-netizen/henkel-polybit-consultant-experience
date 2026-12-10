import { Camera, FileText, Images, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Eyebrow, haptic } from '@/components/ui';
import { ACCEPT, bytesLabel, dataUrlToCoachFile, FileProblem, limitProblem, readCoachFile } from '@/coach/files';
import type { CoachFile } from '@/coach/types';
import { allPhotos } from '@/store/photos';

const NOTE_HINT: Record<CoachFile['kind'], string> = {
  image: 'What is it? e.g. front, relaxed, this morning',
  pdf: 'What is it? e.g. blood test, May 2026',
  text: 'What is it? e.g. my last program',
};

/** Latest week of progress photos saved in the app, if any. */
function useLatestProgressPhotos() {
  const [latest, setLatest] = useState<{ week: number; shots: [string, string][] } | null>(null);
  useEffect(() => {
    let live = true;
    allPhotos()
      .then((all) => {
        const weeks = Object.keys(all).map((k) => Number(k.split('-')[0])).filter(Number.isFinite);
        if (!weeks.length || !live) return;
        const week = Math.max(...weeks);
        const shots = (['front', 'side', 'back'] as const).filter((a) => all[`${week}-${a}`]).map((a): [string, string] => [a, all[`${week}-${a}`]]);
        setLatest({ week, shots });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return latest;
}

export function Attachments({ files, onChange, canRead }: { files: CoachFile[]; onChange: (f: CoachFile[]) => void; canRead: boolean }) {
  const photoInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const progress = useLatestProgressPhotos();

  async function add(make: (() => Promise<CoachFile>)[]) {
    setBusy(true);
    setProblem(null);
    let next = files;
    for (const m of make) {
      try {
        const f = await m();
        const p = limitProblem(next, f);
        if (p) {
          setProblem(p);
          break;
        }
        next = [...next, f];
      } catch (err) {
        setProblem(err instanceof FileProblem ? err.message : 'Couldn’t read that file.');
      }
    }
    onChange(next);
    setBusy(false);
  }

  const pick = (list: FileList | null) => {
    if (!list?.length) return;
    haptic();
    void add([...list].map((file) => () => readCoachFile(file)));
  };

  const addProgress = () => {
    if (!progress) return;
    haptic();
    void add(progress.shots.map(([angle, url]) => () => dataUrlToCoachFile(url, `Progress photo · week ${progress.week} · ${angle}`, `${angle} view, progress photo from week ${progress.week}`)));
  };

  return (
    <div className="mt-6">
      <Eyebrow>PHOTOS & DOCUMENTS</Eyebrow>
      <p className="text-[13px] text-muted mt-1.5 leading-relaxed">
        Physique photos, InBody or DEXA scans, blood work, physio notes, an old program. Your coach assesses them first and builds around what it sees.
      </p>

      <div className="grid grid-cols-2 gap-2 mt-3">
        <button className="btn btn-ghost !h-12 !text-[12px]" disabled={busy} onClick={() => photoInput.current?.click()}>
          <Camera size={16} /> ADD PHOTOS
        </button>
        <button className="btn btn-ghost !h-12 !text-[12px]" disabled={busy} onClick={() => docInput.current?.click()}>
          <FileText size={16} /> ADD DOCUMENT
        </button>
        {progress && progress.shots.length > 0 && (
          <button className="btn btn-ghost !h-12 !text-[12px] col-span-2" disabled={busy} onClick={addProgress}>
            <Images size={16} /> USE MY WEEK {progress.week} PROGRESS PHOTOS
          </button>
        )}
      </div>
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={docInput}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />

      {busy && (
        <div className="flex items-center gap-2 mt-3 text-[12.5px] text-muted">
          <Loader2 size={14} className="animate-spin" /> Reading…
        </div>
      )}
      {problem && (
        <p role="alert" className="text-[12.5px] text-caution mt-3">
          {problem}
        </p>
      )}

      {files.length > 0 && (
        <ul className="grid gap-2 mt-3" aria-label="Attached files">
          {files.map((f) => (
            <li key={f.id} className="flex gap-3 items-start rounded-[14px] border border-line p-2.5">
              {f.kind === 'image' ? (
                <img src={`data:${f.mediaType};base64,${f.data}`} alt="" className="h-14 w-14 rounded-[10px] object-cover shrink-0" />
              ) : (
                <div className="h-14 w-14 rounded-[10px] bg-surface-2 grid place-items-center shrink-0">
                  <FileText size={20} className="text-muted" />
                  <span className="mono text-[8.5px] text-dim -mt-2">{f.kind === 'pdf' ? 'PDF' : 'TEXT'}</span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] truncate flex-1">{f.name}</span>
                  <span className="mono text-[10px] text-dim shrink-0">{bytesLabel(Math.round(f.kind === 'text' ? f.bytes : (f.bytes * 3) / 4))}</span>
                  <button
                    className="h-7 w-7 -mr-1 grid place-items-center text-muted shrink-0"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => {
                      haptic();
                      setProblem(null);
                      onChange(files.filter((x) => x.id !== f.id));
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
                <input
                  className="field field-left !h-9 !text-[12.5px] !font-sans mt-1.5 w-full"
                  maxLength={200}
                  value={f.note}
                  placeholder={NOTE_HINT[f.kind]}
                  aria-label={`What is ${f.name}?`}
                  onChange={(e) => onChange(files.map((x) => (x.id === f.id ? { ...x, note: e.target.value } : x)))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {files.length > 0 && !canRead && (
        <p className="text-[12.5px] text-caution mt-3 leading-relaxed">
          The on-device coach can’t read files. Turn on the AI coach in Programs → Coach settings to have them assessed.
        </p>
      )}
      <p className="text-[11.5px] text-dim mt-3 leading-relaxed">
        Files stay on this phone until you remove them. When you build, they’re sent to the AI coach (Claude) for this program only; the LOCK IN server doesn’t keep them.
      </p>
    </div>
  );
}
