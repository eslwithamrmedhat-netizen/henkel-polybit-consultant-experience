import { Printer, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { formNotes, type FormNotes } from '@/coach/ai';
import { STILL_LIMITS, type FormStill } from '@/coach/request';
import { assessSet } from '@/form/assess';
import { EXERCISES } from '@/form/exercises';
import { deleteCheck, isMovement, loadCheck, saveCheck, type LiftCheck, type SavedCheck } from '@/form/history';
import { musclesForName } from '@/body/exerciseMuscles';
import { MUSCLE_LABEL } from '@/body/muscles';
import { PRO_TIPS, VARIANT_TIPS } from '@/form/proTips';
import type { FormAnalysis } from '@/form/types';
import { useStore } from '@/store/store';
import { coachMode } from '../coach/runner';
import MovementReport from './MovementReport';
import Replay from './Replay';
import { conclusionOf, HowMeasured, rangeText, repList, RepTable, Setup, STATUS, Strip, Verdict, WhatWorks, type StripItem, type TableRow } from './reportParts';

const GRADE_COLOR: Record<string, string> = { A: 'text-go', B: 'text-go', C: 'text-caution', D: 'text-stop', F: 'text-stop' };

export default function FormReport() {
  const { id = '' } = useParams();
  const [check, setCheck] = useState<SavedCheck | null | undefined>(undefined);

  useEffect(() => {
    // Print every check's per-rep detail, not just the closed summaries.
    const open = () => document.querySelectorAll('.form-report details').forEach((d) => ((d as HTMLDetailsElement).open = true));
    window.addEventListener('beforeprint', open);
    return () => window.removeEventListener('beforeprint', open);
  }, []);

  useEffect(() => {
    loadCheck(id)
      .then((c) => setCheck(c ?? null))
      .catch(() => setCheck(null));
  }, [id]);

  if (check === undefined) return <div className="pb-nav" />;
  if (!check) {
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="Form check" title="Not found" />
        <Card className="mx-4 p-4 text-[14px] text-muted">This check isn’t on this phone any more.</Card>
      </div>
    );
  }

  if (isMovement(check)) return <MovementReport check={check} onChange={setCheck} />;
  return <LiftReport check={check} onChange={setCheck} />;
}

function LiftReport({ check, onChange: setCheck }: { check: LiftCheck; onChange: (c: SavedCheck) => void }) {
  const nav = useNavigate();
  const a = check.analysis;
  const spec = EXERCISES[check.exercise];
  const assessment = assessSet(a);
  const variant = a.variant ?? null;
  const name = variant?.name ?? spec.name;
  const tips = variant ? VARIANT_TIPS[variant.id] : PRO_TIPS[check.exercise];
  const date = new Date(check.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="pb-nav form-report">
      <ScreenHeader
        back
        eyebrow={`${variant ? `${spec.name} check` : 'Form check'} · ${date.toUpperCase()}`}
        title={name.toUpperCase()}
        right={
          <button className="no-print flex items-center gap-1.5 mono text-[13px] text-muted" onClick={() => window.print()}>
            <Printer size={15} /> PDF
          </button>
        }
      />
      <div className="px-4 space-y-3">
        <Setup>{setupLine(a, variant ? name : check.context.exerciseName || spec.name, spec.name)}</Setup>
        <Strip items={stripItems(a)} />
        <Verdict>
          <p className="text-[15px] leading-snug">{assessment.summary}</p>
          {assessment.effort && <p className="text-[13.5px] text-muted mt-2 leading-relaxed">{assessment.effort}</p>}
          {assessment.fixes.length > 0 && (
            <ul className="mt-3 space-y-2">
              {assessment.fixes.map((f) => (
                <li key={f.title} className="flex gap-2.5 text-[13.5px] leading-snug">
                  <span className={cx('mt-1.5 h-2 w-2 rounded-full shrink-0', STATUS[f.severity].dot)} />
                  <span>
                    <strong className="font-semibold">{f.title}.</strong> {f.cue}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Verdict>
        {variant && (
          <Card className="p-4 print-avoid">
            <Eyebrow>Recognised variant</Eyebrow>
            <p className="text-[15px] font-semibold mt-2 leading-snug">
              {variant.name}, not a strict {spec.name.toLowerCase()}
            </p>
            <p className="text-[13.5px] text-muted mt-1.5 leading-relaxed">{variant.evidence}</p>
          </Card>
        )}
        <Replay check={check} />
        {check.stills.length > 0 && (
          <div className="grid grid-cols-2 print:grid-cols-4 gap-2 print-avoid">
            {check.stills.map((s) => (
              <figure key={s.t} className="card overflow-hidden">
                <img src={s.dataUrl} alt={`${s.label}, with the tracked skeleton`} className="w-full aspect-[3/4] object-cover bg-black" />
                <figcaption className="eyebrow !text-[12px] px-2.5 py-2">
                  {s.label} · {s.t.toFixed(1)}s
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <RepTable
          title="What each rep showed"
          columns={a.reps.map((r) => `Rep ${r.index}${r.partial ? ' ½' : ''}`)}
          rows={repRows(a)}
          footnote={notMeasuredNote(a)}
        />
        <Speed a={a} />
        <WhatWorks
          rows={a.checks
            .filter((c) => c.status === 'good')
            .map((c) => ({ title: c.title, result: rangeText(c), norm: c.norm ?? '–' }))}
        />
        <CoachNotes
          check={check}
          onChange={setCheck}
          ready={check.analysis.reps.length > 0}
          request={(mode, stills, signal) => formNotes(check.analysis, check.context, stills, mode, signal)}
        />
        <Card className={cx('p-4 print-avoid', check.notes && 'no-print')}>
          <Eyebrow>Pro tips · {name.toUpperCase()}</Eyebrow>
          <div className="mt-3 space-y-3">
            {tips.map((t) => (
              <div key={t.title}>
                <p className="display-wide text-[12px]">{t.title}</p>
                <p className="text-[13px] text-muted mt-1 leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        </Card>
        <HowMeasured
          level={a.confidence.level}
          lines={[
            `${check.model === 'heavy' ? 'Pose model: MediaPipe Pose Landmarker, heavy (the most accurate)' : 'Pose model: MediaPipe Pose Landmarker, full (the faster one)'}. 33 body points on each of ${a.frames} frames, worked out on this phone. The video never leaves it.`,
            `Person tracked in ${Math.round(a.confidence.tracked * 100)}% of frames · key joints visible ${Math.round(a.confidence.jointVisibility * 100)}% · filmed from the ${a.confidence.view} · distances scaled from ${a.confidence.scaleFrom === 'height' ? 'your height' : 'body proportions (add your height to sharpen them)'}.`,
            'Every graded check has a target: on target, borderline, or fix. Variant and note rows are measured but not scored. The score starts at 100 per rep: −20 for each fix, −8 for each borderline, −30 for a short rep. Lowering speed is shown but not part of the score.',
            ...a.confidence.notes,
          ]}
          methods={a.checks.map((c) => ({ title: c.title, method: c.method, norm: c.norm }))}
        />
        <div className="grid grid-cols-2 gap-2 no-print">
          <button className="btn btn-ghost" onClick={() => nav(`/form?lift=${check.exercise}`)}>
            Film again
          </button>
          <button
            className="btn btn-quiet"
            onClick={async () => {
              if (!confirm('Delete this form check?')) return;
              await deleteCheck(check.id);
              nav('/form', { replace: true });
            }}
          >
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const muscleNames = (keys: string[]) => keys.map((k) => MUSCLE_LABEL[k as keyof typeof MUSCLE_LABEL].toLowerCase());

/** "Filmed from the side, 3 reps in one set (12 s). Works the shoulders and triceps; helping: …" */
export function setupLine(a: FormAnalysis, liftName: string, fallback?: string): string {
  const n = a.reps.length;
  const filmed = `Filmed from the ${a.confidence.view}, ${n} rep${n === 1 ? '' : 's'} in one set (${Math.round(a.durationSec)} s clip).`;
  const m = musclesForName(liftName) ?? (fallback ? musclesForName(fallback) : undefined);
  if (!m) return filmed;
  const helpers = m.secondary.length ? `; helping: ${list(muscleNames(m.secondary))}` : '';
  return `${filmed} Works the ${list(muscleNames(m.primary))}${helpers}.`;
}

export function stripItems(a: FormAnalysis): StripItem[] {
  const reps = a.reps;
  const graded = a.checks.filter((c) => c.status === 'fault' || c.status === 'warn');
  const fixes = graded.filter((c) => c.status === 'fault').length + (reps.some((r) => r.partial) ? 1 : 0);
  const border = graded.filter((c) => c.status === 'warn').length;
  const full = reps.filter((r) => !r.partial);
  const meanMcv = full.length ? full.reduce((s, r) => s + r.mcv, 0) / full.length : null;
  const items: StripItem[] = [
    { label: 'Reps analysed', value: `${reps.length}`, sub: reps.some((r) => r.partial) ? `${repList(reps.filter((r) => r.partial).map((r) => r.index))} short` : 'All full range' },
    { label: 'Average', value: reps.length ? `${a.score} · ${a.grade}` : '–', sub: reps.length > 1 ? reps.map((r) => r.score).join(', ') : undefined },
  ];
  if (a.variant) items.push({ label: 'Recognised', value: a.variant.name, sub: 'Leg drive allowed, not scored' });
  items.push({
    label: 'To fix',
    value: `${fixes} + ${border}`,
    sub: fixes + border ? `${fixes} to fix, ${border} borderline` : 'Nothing flagged',
  });
  if (meanMcv != null) {
    const drop = a.velocity.peakDropPct;
    const last = full[full.length - 1];
    items.push({
      label: 'Speed up',
      value: `${meanMcv.toFixed(2)} m/s`,
      sub: drop != null && full.length >= 2 ? (drop >= 5 ? `Average; peak drops ${Math.round(drop)}% by rep ${last.index}` : 'Average; peak held steady') : 'Average',
    });
  }
  return items;
}

/** One row per measured check, then lowering and speed as plain measurements. */
export function repRows(a: FormAnalysis): TableRow[] {
  const rows: TableRow[] = a.checks
    .filter((c) => c.status !== 'not_visible')
    .map((c) => ({ key: c.id, title: c.title, cells: c.perRep.map((p) => ({ text: p.status === 'not_visible' ? '–' : p.text, status: p.status })), conclusion: conclusionOf(c) }));
  if (!a.reps.length) return rows;
  const best = Math.max(...a.reps.filter((r) => !r.partial).map((r) => r.mcv), 0);
  // Checks saved before lowering became a check still show the time down.
  if (!a.checks.some((c) => c.id === 'lowering') && a.reps.some((r) => r.eccentricSec != null)) {
    rows.push({
      key: 'down',
      title: 'Time down',
      cells: a.reps.map((r) => ({ text: r.eccentricSec != null ? `${r.eccentricSec.toFixed(1)} s` : '–', status: r.eccentricSec != null ? 'note' : 'not_visible' })),
      conclusion: { status: 'note', text: 'Measured, not scored' },
    });
  }
  rows.push({
    key: 'up',
    title: 'Time up',
    cells: a.reps.map((r) => ({ text: `${r.concentricSec.toFixed(1)} s`, status: 'note' })),
    conclusion: {
      status: 'note',
      text: a.reps.length > 1 ? `${a.reps[0].concentricSec.toFixed(1)} s on rep 1, ${a.reps[a.reps.length - 1].concentricSec.toFixed(1)} s on rep ${a.reps.length}` : 'Measured, not scored',
    },
  });
  const loss = a.velocity.lossPct;
  rows.push({
    key: 'mcv',
    title: 'Speed up (average)',
    cells: a.reps.map((r) => ({ text: `${r.mcv.toFixed(2)} m/s`, status: 'note' })),
    conclusion: { status: 'note', text: loss == null ? 'Measured, not scored' : loss < 5 ? `Held within ${Math.max(0, Math.round(loss))}% of the best rep` : `Last rep ${Math.round(loss)}% slower than the best` },
  });
  const peak = a.velocity.peakDropPct;
  rows.push({
    key: 'pcv',
    title: 'Peak speed up',
    cells: a.reps.map((r) => ({ text: `${r.pcv.toFixed(2)} m/s`, status: 'note' })),
    conclusion: { status: 'note', text: peak == null ? 'Measured, not scored' : peak < 5 ? 'Steady from first rep to last' : `Drops ${Math.round(peak)}% from first rep to last` },
  });
  if (best > 0 && a.reps.length > 1) {
    rows.push({
      key: 'range',
      title: 'Range of motion',
      cells: a.reps.map((r) => ({ text: `${Math.round(r.romM * 100)} cm`, status: r.partial ? 'fault' : 'note' })),
      conclusion: a.reps.some((r) => r.partial)
        ? { status: 'fault', text: `Short on ${repList(a.reps.filter((r) => r.partial).map((r) => r.index))}` }
        : { status: 'note', text: 'Every rep full range' },
    });
  }
  return rows;
}

function notMeasuredNote(a: FormAnalysis) {
  const hidden = a.checks.filter((c) => c.status === 'not_visible');
  if (!hidden.length) return 'Speed is the bar going up, from body points: compare reps in this set rather than with a velocity device.';
  return (
    <>
      Not measured from this angle: {hidden.map((c) => `${c.title.toLowerCase()} (${(c.reason ?? '').replace(/\.$/, '').toLowerCase()})`).join('; ')}. Speed is the bar going up, from body points: compare reps in this set rather than with a velocity device.
    </>
  );
}

function Speed({ a }: { a: FormAnalysis }) {
  if (!a.reps.length) return null;
  const max = Math.max(...a.reps.map((r) => r.mcv), 0.01);
  return (
    <Card className="p-4 print-avoid">
      <Eyebrow>Bar speed · Every rep</Eyebrow>
      <div className="mt-3 space-y-2">
        {a.reps.map((r) => (
          <div key={r.index} className="flex items-center gap-2.5">
            <span className="mono text-[13px] text-muted w-12">Rep {r.index}</span>
            <div className="flex-1 h-5 rounded-lg bg-surface-3 overflow-hidden">
              <div className={cx('h-full rounded-lg', r.partial ? 'bg-stop/70' : 'bg-accent')} style={{ width: `${(r.mcv / max) * 100}%` }} />
            </div>
            <span className="mono text-[12px] w-[70px] text-right">{r.mcv.toFixed(2)} m/s</span>
            <span className={cx('mono text-[12px] w-7 text-right', GRADE_COLOR[r.grade])}>{r.score}</span>
          </div>
        ))}
      </div>
      <p className="text-[13px] text-dim mt-3 leading-relaxed">Average speed while the bar moves up, with each rep’s score.</p>
    </Card>
  );
}

type NotesRequest = (mode: Exclude<ReturnType<typeof coachMode>, { kind: 'engine' }>, stills: FormStill[], signal: AbortSignal) => Promise<FormNotes>;

/** AI coach notes for a check: shown once written, or the button to ask for them. */
export function CoachNotes({ check, onChange, ready, request, subject = 'set' }: { check: SavedCheck; onChange: (c: SavedCheck) => void; ready: boolean; request: NotesRequest; subject?: string }) {
  const nav = useNavigate();
  const coach = useStore((s) => s.coach);
  const mode = coachMode(coach);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const n = check.notes;
  const stills = check.stills.slice(0, STILL_LIMITS.count);

  if (n) {
    return (
      <Card className="p-4 border-accent/30">
        <Eyebrow className="flex items-center gap-1.5">
          <Sparkles size={12} /> AI coach notes
        </Eyebrow>
        <p className="text-[16px] font-semibold mt-2 leading-snug">{n.headline}</p>
        {n.assessment && <p className="text-[13.5px] mt-2 leading-relaxed">{n.assessment}</p>}
        {n.keep && (
          <p className="text-[13px] text-muted mt-2 leading-relaxed">
            <strong className="text-go font-semibold">Keep: </strong>
            {n.keep}
          </p>
        )}
        {n.priorities.length > 0 && (
          <ol className="mt-4 space-y-3">
            {n.priorities.map((p, i) => (
              <li key={p.title} className="print-avoid">
                <p className="display-wide text-[12px]">
                  {i + 1}. {p.title}
                </p>
                <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{p.evidence}</p>
                <p className="text-[13px] mt-1">
                  <span className="eyebrow !text-[12px] mr-1.5">Cue</span>“{p.cue}”
                </p>
                <p className="text-[13px] mt-1 leading-snug">
                  <span className="eyebrow !text-[12px] mr-1.5">Fix</span>
                  {p.drill}
                </p>
              </li>
            ))}
          </ol>
        )}
        {n.proTips.length > 0 && (
          <div className="mt-4">
            <Eyebrow>Pro tips for you</Eyebrow>
            <div className="mt-2 space-y-2.5">
              {n.proTips.map((t) => (
                <div key={t.title} className="print-avoid">
                  <p className="display-wide text-[13px]">{t.title}</p>
                  <p className="text-[13px] text-muted mt-0.5 leading-relaxed">{t.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {n.fromStills.length > 0 && (
          <div className="mt-4 print-avoid">
            <Eyebrow>From the stills (visual impression)</Eyebrow>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-snug">
              {n.fromStills.map((s) => (
                <li key={s.still + s.note}>
                  <span className="text-muted">{s.still}: </span>
                  {s.note}
                </li>
              ))}
            </ul>
          </div>
        )}
        {n.load && (
          <p className="text-[13px] mt-4 leading-relaxed">
            <span className="eyebrow !text-[12px] mr-1.5">Next time</span>
            {n.load}
          </p>
        )}
        {n.caveats && <p className="text-[13px] text-dim mt-3 leading-relaxed">{n.caveats}</p>}
        <p className="text-[13px] text-dim mt-3">Written by Claude from the measurements and stills. Not medical advice.</p>
      </Card>
    );
  }

  if (!ready) return null;

  if (mode.kind === 'engine') {
    return (
      <Card className="p-4 no-print">
        <Eyebrow className="flex items-center gap-1.5">
          <Sparkles size={12} /> AI coach notes
        </Eyebrow>
        <p className="text-[13px] text-muted mt-2 leading-relaxed">Turn on the AI coach to get a coach’s assessment, priorities and pro tips for this {subject}.</p>
        <button className="btn btn-ghost w-full mt-3" onClick={() => nav('/coach/programs')}>
          Set up the AI coach
        </button>
      </Card>
    );
  }

  const ask = async () => {
    setBusy(true);
    setError(null);
    ctrl.current = new AbortController();
    try {
      const notes = await request(
        mode,
        stills.map((s) => ({ t: s.t, label: s.label, data: s.dataUrl.split(',')[1] ?? '' })),
        ctrl.current.signal,
      );
      const next = { ...check, notes };
      await saveCheck(next);
      onChange(next);
    } catch (err) {
      if (!ctrl.current?.signal.aborted) setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4 no-print">
      <Eyebrow className="flex items-center gap-1.5">
        <Sparkles size={12} /> AI coach notes
      </Eyebrow>
      <p className="text-[13px] text-muted mt-2 leading-relaxed">
        Your coach reads the measurements and the stills, then gives an assessment, what to fix first, and pro tips for this movement.
      </p>
      <button className="btn btn-primary w-full mt-3 !h-12" disabled={busy} onClick={ask}>
        {busy ? 'Your coach is watching…' : 'Get coach notes & pro tips'}
      </button>
      {error && <p className="text-[13px] text-stop mt-2">{error}</p>}
      <p className="text-[13px] text-dim mt-3 leading-relaxed">
        Sends the numbers and {stills.length ? `${stills.length} still${stills.length === 1 ? '' : 's'} (with anyone else in shot)` : 'no stills'} to the AI coach (Claude). The video stays on this phone.
      </p>
    </Card>
  );
}
