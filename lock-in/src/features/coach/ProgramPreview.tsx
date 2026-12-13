import { motion } from 'framer-motion';
import { ArrowRight, Pencil, Play, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, cx, Eyebrow, haptic, ScreenHeader } from '@/components/ui';
import { startOptions, programFor } from '@/coach/library';
import { fmtShort, toISO } from '@/domain/dates';
import type { Exercise, Session, Week } from '@/program/types';
import { useStore } from '@/store/store';
import { downloadText } from '@/domain/export';
import { exportProgramFile, programFileName } from '@/program/share';
import { seedDraft } from './CoachPage';

export default function ProgramPreview() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const p = useStore((s) => s.customPrograms[id]);
  const activeId = useStore((s) => s.activeProgramId);
  const devDate = useStore((s) => s.settings.devDate);
  const activate = useStore((s) => s.activateProgram);
  const remove = useStore((s) => s.deleteCustomProgram);
  const coachName = useStore((s) => (s.settings.role === 'coach' ? s.settings.name : undefined));
  const today = devDate ?? toISO(new Date());
  const options = startOptions(today, 4);
  const [start, setStart] = useState(options[0]);
  const [weekNo, setWeekNo] = useState(1);
  const program = useMemo(() => (p ? programFor(p) : null), [p]);

  if (!p || !program) {
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="AI coach" title="Not found" />
        <p className="px-5 text-muted text-[14px]">This program was deleted.</p>
      </div>
    );
  }

  const bp = p.plan.blueprint;
  const active = activeId === p.id;
  const weeks: Week[] = program.blocks.flatMap((b) => b.weeks);
  const week = weeks.find((w) => w.number === weekNo) ?? weeks[0];
  const phaseOf = (n: number) => program.blocks.find((b) => b.weekNumbers.includes(n));

  const startProgram = () => {
    haptic(14);
    activate(p.id, start);
    nav('/', { replace: true });
  };

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow={p.source === 'ai' ? 'Written by Claude' : 'On-device coach'} title={bp.name.toUpperCase()} />
      <div className="px-4 space-y-3">
        <p className="px-1 -mt-2 text-[15px] text-ink/85 leading-relaxed">{bp.tagline}</p>

        {p.fallbackReason && (
          <Card className="p-4">
            <Eyebrow className="!text-caution">Claude wasn’t available</Eyebrow>
            <p className="text-[13px] text-muted mt-1.5 leading-relaxed">
              {p.fallbackReason} The on-device coach wrote this program from your answers instead. Rebuild later for one written by Claude.
            </p>
          </Card>
        )}

        {/* start */}
        <Card className="p-4">
          {active ? (
            <>
              <Eyebrow className="!text-go">Running now</Eyebrow>
              <div className="display-wide text-[14px] mt-1.5">
                Week 1 {p.startDate > today ? 'starts' : 'started'} {p.startDate === today ? 'today' : fmtShort(p.startDate)}
              </div>
              {p.startDate !== today && (
                <button
                  className="btn btn-ghost w-full mt-3"
                  onClick={() => {
                    haptic(10);
                    activate(p.id, today);
                  }}
                >
                  Start from today instead
                </button>
              )}
              <label className="block mt-3">
                <span className="eyebrow !text-[12px]">Or pick a start date</span>
                <input type="date" className="field field-left mt-1.5" value={p.startDate} onChange={(e) => e.target.value && activate(p.id, e.target.value)} />
              </label>
              <button className="btn btn-ghost w-full mt-4" onClick={() => nav('/')}>
                Today’s mission <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <>
              <Eyebrow>Start on</Eyebrow>
              <div className="grid grid-cols-4 gap-2 mt-2">
                {options.map((d) => (
                  <button
                    key={d}
                    onClick={() => setStart(d)}
                    aria-pressed={start === d}
                    className={cx('rounded-lg border py-2 text-center', start === d ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2')}
                  >
                    <div className="eyebrow !text-[12px]">{d === today ? 'Today' : 'Mon'}</div>
                    <div className="mono text-[12.5px] mt-0.5">{fmtShort(d)}</div>
                  </button>
                ))}
              </div>
              <button className="btn btn-primary w-full mt-4 !h-14" onClick={startProgram}>
                <Play size={17} /> Start this program
              </button>
              <p className="text-[13px] text-dim mt-2.5 leading-relaxed">
                {activeId
                  ? 'Switches from your current program. Logs from every program are kept.'
                  : 'Replaces the 16-week build on Today, Week and Journey. Your logs are kept and you can switch back any time.'}
              </p>
            </>
          )}
        </Card>

        <Card className="p-4">
          <Eyebrow>Why this program</Eyebrow>
          <p className="text-[14px] text-ink/90 mt-2 leading-relaxed">{bp.rationale}</p>
        </Card>

        {bp.assessment && bp.assessment.length > 0 && (
          <Card className="p-4">
            <Eyebrow>What your coach saw</Eyebrow>
            <ol className="grid gap-4 mt-3">
              {bp.assessment.map((x, i) => (
                <li key={i}>
                  <div className="mono text-[12px] text-dim truncate">
                    {i + 1}. {x.file}
                  </div>
                  <p className="text-[13.5px] text-ink/90 mt-1 leading-relaxed">{x.findings}</p>
                  {x.changes && (
                    <p className="text-[13px] text-muted mt-1.5 leading-relaxed">
                      <span className="eyebrow !text-[12px] !text-accent-hi mr-1.5">In the plan</span>
                      {x.changes}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            <p className="text-[13px] text-dim mt-3 leading-relaxed">A coach’s read, not a medical opinion. Check anything health-related with your doctor.</p>
          </Card>
        )}
        {(!bp.assessment || bp.assessment.length === 0) && p.files && p.files.length > 0 && (
          <Card className="p-4">
            <Eyebrow>Your files</Eyebrow>
            <p className="text-[13px] text-muted mt-2 leading-relaxed">
              {p.files.length} file{p.files.length > 1 ? 's were' : ' was'} attached but not assessed{p.source === 'ai' ? '' : ': the on-device coach wrote this program'}. Rebuild with the AI coach to
              have them read.
            </p>
          </Card>
        )}

        {/* split */}
        <Card className="p-4">
          <Eyebrow>Your week</Eyebrow>
          <div className="grid grid-cols-7 gap-1 mt-3">
            {bp.split.map((d) => (
              <div key={d.day} className={cx('rounded-lg border px-1 py-2 text-center min-h-[64px]', d.focus === 'OFF' ? 'border-line text-dim' : 'border-line-2 bg-surface-2')}>
                <div className="eyebrow !text-[12px]">{d.day.charAt(0) + d.day.charAt(1).toLowerCase()}</div>
                <div className={cx('text-[12px] leading-tight mt-1 break-words', d.focus === 'OFF' ? 'text-dim' : 'text-ink')}>{d.focus === 'OFF' ? 'Rest' : d.title}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* phases */}
        <Card className="p-4">
          <Eyebrow>Phases</Eyebrow>
          <div className="mt-2 divide-y divide-line">
            {bp.phases.map((ph, i) => {
              const b = program.blocks[i];
              return (
                <div key={i} className="py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="display-wide text-[13px]">{ph.name.toUpperCase()}</span>
                    <span className="mono text-[13px] text-muted">
                      W{b?.weekNumbers[0]}–{b?.weekNumbers[b.weekNumbers.length - 1]}
                    </span>
                  </div>
                  <p className="text-[13px] text-muted mt-1 leading-relaxed">{ph.goal}</p>
                </div>
              );
            })}
          </div>
        </Card>

        {/* week browser */}
        <Eyebrow className="px-1 pt-3">Every session</Eyebrow>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-1 pb-1">
          {weeks.map((w) => (
            <button
              key={w.number}
              onClick={() => setWeekNo(w.number)}
              aria-pressed={w.number === week.number}
              className={cx(
                'shrink-0 h-9 px-3 rounded-lg border mono text-[12.5px]',
                w.number === week.number ? 'border-accent bg-accent-soft text-ink' : 'border-line text-muted',
                w.deload && 'italic',
              )}
            >
              W{w.number}
            </button>
          ))}
        </div>
        <motion.div key={week.number} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <div className="px-1">
            <div className="display-wide text-[14px]">
              {week.name.toUpperCase()} <span className="text-muted">· {phaseOf(week.number)?.name}</span>
            </div>
            {week.intro && <p className="text-[13px] text-muted mt-1 leading-relaxed">{week.intro}</p>}
          </div>
          {week.days
            .filter((d) => d.sessions.length > 0)
            .map((d) => (
              <SessionCard key={d.id} code={d.code} session={d.sessions[0]} />
            ))}
        </motion.div>

        <Card className="p-4">
          <Eyebrow>How to train it</Eyebrow>
          <div className="mt-2 space-y-3">
            {bp.principles.map((r) => (
              <div key={r.title}>
                <div className="display-wide text-[12.5px]">{r.title.toUpperCase()}</div>
                <p className="text-[13px] text-ink/85 mt-0.5 leading-relaxed">{r.body}</p>
              </div>
            ))}
          </div>
          {bp.weeklyCheck && (
            <div className="mt-4 border-t border-line pt-3">
              <Eyebrow>Every Sunday</Eyebrow>
              <p className="text-[13px] text-ink/85 mt-1 leading-relaxed">{bp.weeklyCheck}</p>
            </div>
          )}
        </Card>

        <button className="btn btn-ghost w-full mt-2" onClick={() => void shareProgram(p, coachName)}>
          <Share2 size={16} /> Share program file
        </button>
        <p className="text-[12.5px] text-dim px-1 -mt-1">Send it to a client or another phone. They open it in Programs → Upload; nothing personal from your intake is in the file.</p>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            className="btn btn-ghost !text-[12px]"
            onClick={() => {
              seedDraft(p.answers);
              nav('/coach?step=5');
            }}
          >
            <Pencil size={14} /> Edit & rebuild
          </button>
          <button
            className="btn btn-ghost !text-[12px] !text-stop"
            onClick={() => {
              if (!window.confirm(`Delete ${bp.name} and its session logs?`)) return;
              remove(p.id);
              nav('/coach/programs', { replace: true });
            }}
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

async function shareProgram(p: Parameters<typeof exportProgramFile>[0], by?: string) {
  const text = exportProgramFile(p, { by });
  const name = programFileName(p.plan.blueprint.name);
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: p.plan.blueprint.name });
      return;
    }
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') return;
  }
  downloadText(name, text, 'application/json');
}

function line(e: Exercise) {
  const dose = [e.sets && e.reps ? `${e.sets} × ${e.reps}` : e.reps, e.rpe && `RPE ${e.rpe}`, e.tempo && `tempo ${e.tempo}`].filter(Boolean).join(' · ');
  return dose;
}

function SessionCard({ code, session }: { code: string; session: Session }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-4" onClick={() => setOpen((o) => !o)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Eyebrow className="!text-[12px]">
            {code} · {session.durationMin} min{session.deload ? ' · Deload' : ''}
          </Eyebrow>
          <div className="display-wide text-[14.5px] mt-1">{session.header.replace(/\s*·\s*\d+\s*MIN$/i, '')}</div>
        </div>
        <span className="eyebrow !text-[12px] shrink-0 mt-1">{open ? 'Less' : 'More'}</span>
      </div>
      <div className="mt-3 space-y-2.5">
        {session.sections.map((sec) => (
          <div key={sec.id}>
            <div className="eyebrow !text-[12px] !text-accent-hi">
              {sec.title}
              {sec.superset ? ' · Superset' : ''}
            </div>
            {sec.exercises.map((e) => (
              <div key={e.id} className="flex justify-between gap-3 mt-1">
                <span className="text-[13.5px]">{e.name}</span>
                <span className="mono text-[13px] text-muted text-right shrink-0">{line(e)}</span>
              </div>
            ))}
            {open &&
              sec.exercises
                .filter((e) => e.load || e.notes)
                .map((e) => (
                  <p key={`${e.id}-n`} className="text-[12px] text-dim mt-0.5">
                    {e.name}: {[e.load, e.notes].filter(Boolean).join(' — ')}
                  </p>
                ))}
          </div>
        ))}
        {session.workout && (
          <div>
            <div className="eyebrow !text-[12px] !text-accent-hi">Piece · {session.workout.name}</div>
            <div className="text-[13px] mt-1">{session.workout.format}</div>
            {session.workout.lines.map((l, i) => (
              <div key={i} className="text-[12.5px] text-muted">
                {l}
              </div>
            ))}
          </div>
        )}
        {open && session.warmup.extras.length > 0 && (
          <div>
            <div className="eyebrow !text-[12px]">Warm-up</div>
            <div className="text-[12.5px] text-muted mt-1">{session.warmup.extras.map((w) => `${w.name} (${w.dose})`).join(' · ')}</div>
          </div>
        )}
        {open && session.coachNote && <p className="text-[12.5px] text-ink/80 italic leading-relaxed">{session.coachNote}</p>}
      </div>
    </Card>
  );
}
