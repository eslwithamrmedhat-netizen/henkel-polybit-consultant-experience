import { Printer, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { formNotes, type FormNotes } from '@/coach/ai';
import { STILL_LIMITS, type FormStill } from '@/coach/request';
import { assessSet } from '@/form/assess';
import { EXERCISES } from '@/form/exercises';
import { deleteCheck, isMovement, loadCheck, saveCheck, type LiftCheck, type SavedCheck } from '@/form/history';
import { PRO_TIPS } from '@/form/proTips';
import type { CheckResult, CheckStatus, FormAnalysis } from '@/form/types';
import { useStore } from '@/store/store';
import { coachMode } from '../coach/runner';
import MovementReport from './MovementReport';
import Replay from './Replay';

const GRADE_COLOR: Record<string, string> = { A: 'text-go', B: 'text-go', C: 'text-caution', D: 'text-stop', F: 'text-stop' };
const STATUS: Record<CheckStatus, { label: string; cls: string; dot: string }> = {
  good: { label: 'GOOD', cls: 'text-go border-go/40', dot: 'bg-go' },
  warn: { label: 'WATCH', cls: 'text-caution border-caution/40', dot: 'bg-caution' },
  fault: { label: 'FIX', cls: 'text-stop border-stop/40', dot: 'bg-stop' },
  not_visible: { label: 'NOT MEASURED', cls: 'text-dim border-line-2', dot: 'bg-surface-3' },
};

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
  const date = new Date(check.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="pb-nav form-report">
      <ScreenHeader
        back
        eyebrow={`Form check · ${date.toUpperCase()}`}
        title={spec.name.toUpperCase()}
        right={
          <button className="no-print flex items-center gap-1.5 mono text-[13px] text-muted" onClick={() => window.print()}>
            <Printer size={15} /> PDF
          </button>
        }
      />
      <div className="px-4 space-y-3">
        <Hero a={a} />
        <Replay check={check} />
        <Card className="p-4 print-avoid">
          <Eyebrow>Assessment</Eyebrow>
          <p className="text-[15px] mt-2 leading-snug">{assessment.summary}</p>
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
          {assessment.strengths.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {assessment.strengths.map((s) => (
                <li key={s} className="flex gap-2.5 text-[13px] text-muted leading-snug">
                  <span className="mt-1.5 h-2 w-2 rounded-full shrink-0 bg-go" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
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
        <Speed a={a} />
        <Checks checks={a.checks} />
        <CoachNotes
          check={check}
          onChange={setCheck}
          ready={check.analysis.reps.length > 0}
          request={(mode, stills, signal) => formNotes(check.analysis, check.context, stills, mode, signal)}
        />
        <Card className={cx('p-4 print-avoid', check.notes && 'no-print')}>
          <Eyebrow>Pro tips · {spec.name.toUpperCase()}</Eyebrow>
          <div className="mt-3 space-y-3">
            {PRO_TIPS[check.exercise].map((t) => (
              <div key={t.title}>
                <p className="display-wide text-[12px]">{t.title}</p>
                <p className="text-[13px] text-muted mt-1 leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-4 print-avoid">
          <Eyebrow>How much to trust this · {a.confidence.level.toUpperCase()}</Eyebrow>
          <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted leading-snug">
            <li>
              Person tracked in {Math.round(a.confidence.tracked * 100)}% of frames · joint visibility {Math.round(a.confidence.jointVisibility * 100)}% · filmed from the {a.confidence.view} ·{' '}
              {check.model === 'heavy' ? 'most accurate pose model' : 'faster pose model'}.
            </li>
            {a.confidence.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Card>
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

function Hero({ a }: { a: FormAnalysis }) {
  const loss = a.velocity.lossPct;
  const left = a.velocity.rirEstimate;
  return (
    <Card className="p-4 print-avoid">
      <div className="flex items-end gap-4">
        <div className={cx('display text-[88px] leading-none', a.reps.length ? GRADE_COLOR[a.grade] : 'text-dim')}>{a.reps.length ? a.grade : '–'}</div>
        <div className="flex-1 grid grid-cols-3 gap-2 pb-1">
          <Num label="Score" value={a.reps.length ? `${a.score}` : '–'} />
          <Num label="Reps" value={`${a.reps.length}`} />
          <Num label="Speed drop" value={loss != null ? `${Math.max(0, Math.round(loss))}%` : '–'} />
        </div>
      </div>
      {left != null && <p className="text-[12.5px] text-muted mt-3">Reps left in the tank (from the speed trend): about {Math.max(0, Math.round(left))}.</p>}
    </Card>
  );
}

function Num({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mono text-[22px]">{value}</div>
      <div className="eyebrow !text-[12px] mt-0.5">{label}</div>
    </div>
  );
}

function Speed({ a }: { a: FormAnalysis }) {
  if (!a.reps.length) return null;
  const max = Math.max(...a.reps.map((r) => r.mcv), 0.01);
  const best = Math.max(...a.reps.filter((r) => !r.partial).map((r) => r.mcv), 0);
  return (
    <Card className="p-4">
      <Eyebrow>Bar speed · Every rep</Eyebrow>
      <div className="mt-3 space-y-2">
        {a.reps.map((r) => (
          <div key={r.index} className="flex items-center gap-2.5">
            <span className="mono text-[13px] text-muted w-10">Rep {r.index}</span>
            <div className="flex-1 h-5 rounded-lg bg-surface-3 overflow-hidden">
              <div className={cx('h-full rounded-lg', r.partial ? 'bg-stop/70' : 'bg-accent')} style={{ width: `${(r.mcv / max) * 100}%` }} />
            </div>
            <span className="mono text-[12px] w-[70px] text-right">{r.mcv.toFixed(2)} m/s</span>
            <span className={cx('mono text-[12px] w-4 text-right', GRADE_COLOR[r.grade])}>{r.grade}</span>
          </div>
        ))}
      </div>
      <table className="w-full mt-4 text-[13px] mono">
        <thead>
          <tr className="text-dim text-left">
            <th className="font-normal py-1">Rep</th>
            <th className="font-normal">Range</th>
            <th className="font-normal">Down</th>
            <th className="font-normal">Up</th>
            <th className="font-normal text-right">vs best</th>
          </tr>
        </thead>
        <tbody>
          {a.reps.map((r) => (
            <tr key={r.index} className="border-t border-line">
              <td className="py-1.5">{r.index}{r.partial ? ' ·½' : ''}</td>
              <td>{Math.round(r.romM * 100)} cm</td>
              <td>{r.eccentricSec != null ? `${r.eccentricSec.toFixed(1)}s` : '–'}</td>
              <td>{r.concentricSec.toFixed(1)}s</td>
              <td className="text-right">{best ? `${Math.round((r.mcv / best) * 100)}%` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[13px] text-dim mt-3 leading-relaxed">
        Mean speed while the bar moves up. ½ = a short rep. Compare reps within this set rather than against a velocity device.
      </p>
    </Card>
  );
}

function Checks({ checks }: { checks: CheckResult[] }) {
  if (!checks.length) return null;
  const hidden = checks.filter((c) => c.status === 'not_visible');
  return (
    <Card className="p-4">
      <Eyebrow>Technique · Rep by rep</Eyebrow>
      <div className="mt-2 divide-y divide-line">
        {checks.map((c) => (
          <details key={c.id} className={cx('py-3 print-avoid group', c.status === 'not_visible' && 'print:hidden')}>
            <summary className="flex items-center gap-3 cursor-pointer list-none">
              <span className="flex-1 min-w-0">
                <span className="block display-wide text-[12px]">{c.title}</span>
                {c.status === 'not_visible' ? (
                  <span className="block text-[12px] text-dim mt-1 leading-snug">{c.reason}</span>
                ) : (
                  <span className="flex gap-1 mt-1.5" aria-label={c.perRep.map((p, i) => `rep ${i + 1} ${p.status}`).join(', ')}>
                    {c.perRep.map((p, i) => (
                      <span key={i} className={cx('h-2.5 w-2.5 rounded-full', STATUS[p.status].dot)} />
                    ))}
                  </span>
                )}
              </span>
              <span className={cx('chip !text-[12px] border', STATUS[c.status].cls)}>{STATUS[c.status].label}</span>
            </summary>
            {c.cue && c.status !== 'good' && c.status !== 'not_visible' && <p className="text-[13px] mt-2 leading-snug">{c.cue}</p>}
            {c.status !== 'not_visible' && (
              <ul className="mt-2 grid grid-cols-2 print:grid-cols-4 gap-x-3 gap-y-0.5 text-[13px] print:text-[12px] mono text-muted">
                {c.perRep.map((p, i) => (
                  <li key={i}>
                    R{i + 1}: {p.text}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[13px] text-dim mt-2 leading-relaxed print:hidden">How it’s measured: {c.method}</p>
          </details>
        ))}
      </div>
      {hidden.length > 0 && (
        <p className="hidden print:block text-[13px] text-dim pt-2 border-t border-line">
          Not measured from this camera angle: {hidden.map((c) => c.title.toLowerCase()).join(', ')}.
        </p>
      )}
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
