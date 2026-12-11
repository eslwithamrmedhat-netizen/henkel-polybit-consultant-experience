import { FileUp, Link2, Loader2, Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader, Segmented, haptic } from '@/components/ui';
import { DEFAULT_COACH_URL } from '@/coach/ai';
import { SERVER_DOWN } from '@/coach/jobClient';
import { FileProblem, readCoachFile } from '@/coach/files';
import { newProgramId } from '@/coach/library';
import type { CoachAnswers, CoachFile } from '@/coach/types';
import { nextMonday, toISO } from '@/domain/dates';
import { directLink, type LinkFile } from '@/program/link';
import { parseProgramFile, ProgramFileProblem } from '@/program/share';
import { useStore } from '@/store/store';
import { Generating } from '../coach/CoachPage';
import { coachMode, resetRun, startRun, useCoachRun } from '../coach/runner';

type Way = 'file' | 'link' | 'text';

const ACCEPT_UPLOAD = 'application/pdf,.pdf,image/*,.txt,.csv,.md,text/plain,text/csv,text/markdown,.json,application/json';

/** The server that fetches links: the coach server's site when one is set, else this site. */
export function apiUrl(path: string): string {
  try {
    if (DEFAULT_COACH_URL) return new URL(path, DEFAULT_COACH_URL).toString();
  } catch {
    /* relative coach url */
  }
  return path;
}

const isProgramFile = (f: File) => /\.lockin\.json$/i.test(f.name) || (f.type === 'application/json' && /lockin/i.test(f.name));

/** Path 3 of 3: bring the program you already have (PDF, photo, text, link, or a LOCK IN program file). */
export default function UploadProgram() {
  const nav = useNavigate();
  const run = useCoachRun();
  const coach = useStore((s) => s.coach);
  const save = useStore((s) => s.saveCustomProgram);
  const devDate = useStore((s) => s.settings.devDate);
  const inputRef = useRef<HTMLInputElement>(null);
  const [way, setWay] = useState<Way>('file');
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [days, setDays] = useState('4');
  const [weeks, setWeeks] = useState('8');
  const [minutes, setMinutes] = useState('60');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const offline = coachMode(coach).kind === 'engine';
  const programFile = !!file && isProgramFile(file);

  useEffect(() => {
    if (run.status === 'done' && run.resultId) {
      const id = run.resultId;
      resetRun();
      nav(`/coach/p/${id}`, { replace: true });
    }
  }, [run.status, run.resultId, nav]);

  if (run.status === 'running') return <Generating />;

  const ready = way === 'file' ? !!file : way === 'link' ? /^https:\/\/\S+\.\S+/.test(link.trim()) : text.trim().length >= 40;

  async function importProgramFile(f: File) {
    const id = newProgramId();
    const parsed = parseProgramFile(await f.text(), id);
    const today = devDate ?? toISO(new Date());
    save({ id, plan: parsed.plan, answers: parsed.answers, source: parsed.plan.source, createdAt: new Date().toISOString(), startDate: nextMonday(today) });
    nav(`/coach/p/${id}`, { replace: true });
  }

  async function fetchLink(): Promise<CoachFile> {
    const res = await fetch(apiUrl('/api/program-link'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: directLink(link) }) });
    const body = (await res.json().catch(() => ({}))) as Partial<LinkFile> & { error?: string };
    if (body.error === 'usage_exceeded') throw new FileProblem(SERVER_DOWN);
    if (!res.ok || !body.data || !body.kind) throw new FileProblem(body.error ?? 'Couldn’t open that link. Download the file and upload it instead.');
    const pdf = body.kind === 'pdf';
    return {
      id: `link-${Date.now()}`,
      name: body.name ?? 'program',
      kind: body.kind,
      mediaType: pdf ? 'application/pdf' : 'text/plain',
      data: body.data,
      note: 'the uploaded program',
      bytes: body.data.length,
    };
  }

  async function go() {
    setError('');
    haptic(10);
    setBusy(true);
    try {
      if (way === 'file' && file && programFile) return await importProgramFile(file);
      if (offline)
        throw new FileProblem(
          coach.offline
            ? 'Reading a program needs the AI coach. Turn off on-device mode in Programs → settings, or upload a .lockin.json program file.'
            : 'Reading a program needs the AI coach, and this copy of the app isn’t connected to one. Add your Anthropic API key in Programs → settings, or upload a .lockin.json program file.',
        );
      const f: CoachFile =
        way === 'file' && file
          ? await readCoachFile(file, 'the uploaded program')
          : way === 'link'
            ? await fetchLink()
            : { id: `text-${Date.now()}`, name: 'pasted program', kind: 'text', mediaType: 'text/plain', data: text.trim().slice(0, 150_000), note: 'the uploaded program', bytes: text.length };
      const answers: CoachAnswers = {
        style: 'hybrid',
        goal: 'Follow the program I uploaded',
        level: 'intermediate',
        days: Number(days),
        minutes: Number(minutes),
        preferredDays: [],
        equipment: 'full_gym',
        weeks: Number(weeks),
        limits: [],
        limitNote: '',
        otherSports: '',
        prompt: note.trim(),
        from: 'upload',
      };
      void startRun(answers, [f]);
    } catch (e) {
      setError(e instanceof FileProblem || e instanceof ProgramFileProblem ? e.message : 'Something went wrong reading that. Try another format.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Your program" title="Upload a program" />
      <div className="px-4 space-y-4">
        <p className="text-[14px] text-muted leading-relaxed px-1">
          Bring the program you already follow: a PDF, a photo of the pages, a link, or the text. The AI coach copies it into the app as written, session by session, so you can log every set. Nothing
          goes live until you review it.
        </p>

        <Segmented<Way>
          label="Upload from"
          value={way}
          onChange={setWay}
          options={[
            { value: 'file', label: 'File' },
            { value: 'link', label: 'Link' },
            { value: 'text', label: 'Text' },
          ]}
        />

        {way === 'file' && (
          <Card className="p-4">
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT_UPLOAD}
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError('');
              }}
            />
            <button className="btn btn-ghost w-full !h-14" onClick={() => inputRef.current?.click()}>
              <FileUp size={18} /> {file ? 'Choose another file' : 'Choose a file'}
            </button>
            {file && (
              <div className="mt-3 text-[13.5px]" data-raw>
                <span className="text-ink">{file.name}</span>
                <span className="text-dim"> · {programFile ? 'LOCK IN program file, opens as is' : 'the AI coach reads it'}</span>
              </div>
            )}
            <p className="text-[12.5px] text-dim mt-3">PDF, photo, text or CSV. A .lockin.json file from a coach opens directly, without AI.</p>
          </Card>
        )}

        {way === 'link' && (
          <Card className="p-4">
            <label className="flex items-center gap-2 text-[13px] text-muted mb-2">
              <Link2 size={14} /> Public link
            </label>
            <input className="field field-left" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} data-raw />
            <p className="text-[12.5px] text-dim mt-3">A PDF, a Google Doc or Sheet, Dropbox, or a web page. It must be open to anyone with the link.</p>
          </Card>
        )}

        {way === 'text' && (
          <Card className="p-4">
            <label className="flex items-center gap-2 text-[13px] text-muted mb-2">
              <Type size={14} /> Paste your program
            </label>
            <textarea
              className="field field-left !h-48 py-3 leading-relaxed"
              placeholder={'Week 1\nMon · Upper: bench 4×6, row 4×8…'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              data-raw
            />
          </Card>
        )}

        {!programFile && (
          <Card className="p-4 space-y-4">
            <Eyebrow>As written in your program</Eyebrow>
            <div>
              <div className="text-[13px] text-muted mb-2">Training days a week</div>
              <Segmented label="Training days a week" value={days} onChange={setDays} options={['2', '3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} />
            </div>
            <div>
              <div className="text-[13px] text-muted mb-2">Length in weeks</div>
              <Segmented label="Length in weeks" value={weeks} onChange={setWeeks} options={['4', '6', '8', '12', '16'].map((v) => ({ value: v, label: v }))} />
            </div>
            <div>
              <div className="text-[13px] text-muted mb-2">Minutes a session</div>
              <Segmented label="Minutes a session" value={minutes} onChange={setMinutes} options={['45', '60', '75', '90'].map((v) => ({ value: v, label: v }))} />
            </div>
            <div>
              <div className="text-[13px] text-muted mb-2">Anything the coach should know (optional)</div>
              <input className="field field-left" placeholder="e.g. skip the Saturday run, I do padel then" value={note} onChange={(e) => setNote(e.target.value)} data-raw />
            </div>
          </Card>
        )}

        {error && <p className="text-[13.5px] text-stop px-1">{error}</p>}
        {run.status === 'error' && run.error && <p className="text-[13.5px] text-stop px-1">{run.error}</p>}

        <button className="btn btn-primary w-full !h-14" disabled={!ready || busy} onClick={go}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <FileUp size={18} />} {programFile ? 'Open program' : 'Read my program'}
        </button>
      </div>
    </div>
  );
}
