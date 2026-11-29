import { CheckCircle2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader, Segmented } from '@/components/ui';
import { PROGRAM } from '@/program/program';
import { blockExercises, checkExercise, checkSources } from '@/program/validation';
import type { Block, Exercise, Session } from '@/program/types';
import { useAppState } from '@/store/hooks';
import block1Text from '../../../source/block1-pdf.txt?raw';

/** Developer-visible validation for every loaded block: PDF prescription vs app data. */
export default function Validation() {
  const state = useAppState();
  const [params, setParams] = useSearchParams();
  const loaded = PROGRAM.blocks.filter((b) => b.status === 'loaded');
  const bn = Number(params.get('b')) || 1;
  const block = loaded.find((b) => b.number === bn) ?? loaded[0];
  const rawText = block.number === 1 ? block1Text : (state.importedBlocks[block.number]?.rawText ?? '');
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="DEVELOPER" title="VALIDATION" />
      <div className="px-4 space-y-3">
        {loaded.length > 1 && (
          <Segmented value={String(block.number)} onChange={(v) => setParams({ b: v })} options={loaded.map((b) => ({ value: String(b.number), label: `BLOCK ${b.number}` }))} />
        )}
        <BlockValidation key={block.number} block={block} rawText={rawText} />
      </div>
    </div>
  );
}

export function BlockValidation({ block, rawText }: { block: Block; rawText: string }) {
  const sources = useMemo(() => checkSources(rawText, [block]), [block, rawText]);
  const failedSources = sources.filter((s) => !s.ok);
  const [week, setWeek] = useState(String(block.weeks[0]?.number ?? ''));
  const [onlyFails, setOnlyFails] = useState(false);
  const fieldChecks = blockExercises(block).flatMap((e) => checkExercise(e));
  const failedFields = fieldChecks.filter((c) => !c.ok);
  const w = block.weeks.find((x) => String(x.number) === week) ?? block.weeks[0];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <Eyebrow>SOURCE LINES IN PDF</Eyebrow>
          <div className={cx('mono text-[26px] mt-2', failedSources.length ? 'text-stop' : 'text-go')}>
            {sources.length - failedSources.length}/{sources.length}
          </div>
        </Card>
        <Card className="p-4">
          <Eyebrow>FIELDS TRACEABLE</Eyebrow>
          <div className={cx('mono text-[26px] mt-2', failedFields.length ? 'text-stop' : 'text-go')}>
            {fieldChecks.length - failedFields.length}/{fieldChecks.length}
          </div>
        </Card>
      </div>
      <p className="text-[12.5px] text-muted px-1 leading-relaxed">
        Each record keeps the verbatim PDF line it was built from. Every structured field (sets × reps, tempo, %, RPE, rest, load, notes) must appear inside that line, and every line must exist in the PDF text.
      </p>
      {failedSources.length > 0 && (
        <Card className="p-4 !border-stop/50">
          <Eyebrow className="!text-stop">NOT FOUND IN PDF</Eyebrow>
          {failedSources.map((f) => (
            <div key={f.where + f.text} className="mt-2 text-[12px]">
              <span className="mono text-muted">{f.where}: </span>
              {f.text}
            </div>
          ))}
        </Card>
      )}
      {block.weeks.length > 0 && (
        <>
          <Segmented value={week} onChange={setWeek} options={block.weeks.map((x) => ({ value: String(x.number), label: `W${x.number}` }))} />
          <button onClick={() => setOnlyFails((x) => !x)} className="chip">
            {onlyFails ? 'SHOWING FAILURES ONLY' : 'SHOWING ALL'}
          </button>
          {w.intro && <SourceRow label="WEEK INTRO" pdf={w.intro} app={<span>deload: {String(!!w.deload)}</span>} ok />}
          {w.days.map((d) => d.sessions.map((s) => <SessionBlock key={s.id} title={`${d.code} · ${s.slot} · ${d.title}`} session={s} onlyFails={onlyFails} />))}
        </>
      )}
    </div>
  );
}

function SessionBlock({ title, session: s, onlyFails }: { title: string; session: Session; onlyFails: boolean }) {
  return (
    <Card className="p-4">
      <div className="display-wide text-[13px]">{title}</div>
      <div className="mono text-[10.5px] text-muted mt-1">{s.header}</div>
      {!onlyFails && <SourceRow label="WARM-UP" pdf={s.warmup.source} app={<span>tracks: {s.warmup.tracks.join(', ') || '—'} · extras: {s.warmup.extras.map((e) => `${e.name} ${e.dose}`).join(', ') || '—'}</span>} ok />}
      {s.sections.map((sec) => (
        <div key={sec.id} className="mt-3">
          <div className="eyebrow !text-[9.5px]">{sec.title}</div>
          {sec.text && !onlyFails && <SourceRow label="TEXT" pdf={sec.text} app={<span>no exercises</span>} ok />}
          {sec.exercises.map((e) => (
            <ExerciseRow key={e.id} e={e} onlyFails={onlyFails} />
          ))}
        </div>
      ))}
      {s.skill && !onlyFails && <SourceRow label="SKILL" pdf={s.skill.source} app={<span>{s.skill.name} · {s.skill.minutes ?? '—'} min · log: {s.skill.logFields?.map((f) => f.label).join(', ') ?? '—'}</span>} ok />}
      {s.workout && !onlyFails && (
        <SourceRow
          label="PIECE"
          pdf={[s.workout.source, ...s.workout.lines].join('\n')}
          app={
            <span>
              {s.workout.name} · {s.workout.format} · scoreType <b>{s.workout.scoreType}</b>
              {s.workout.capMin ? ` · cap ${s.workout.capMin}` : ''} · clock {s.workout.clock.type}
              {s.workout.secondaryScore ? ` · + ${s.workout.secondaryScore.label}` : ''}
            </span>
          }
          ok
        />
      )}
      {s.coachNote && !onlyFails && <SourceRow label="NOTE" pdf={s.coachNote} app={<span>stop rules: {s.stopRules.join(', ') || '—'}{s.retest ? ` · re-test: ${s.retest}` : ''}</span>} ok />}
    </Card>
  );
}

function ExerciseRow({ e, onlyFails }: { e: Exercise; onlyFails: boolean }) {
  const checks = checkExercise(e);
  const ok = checks.every((c) => c.ok) && e.sets !== undefined;
  if (onlyFails && ok) return null;
  return (
    <SourceRow
      label={e.label ?? '·'}
      pdf={e.source}
      ok={ok}
      app={
        <div className="flex flex-wrap gap-1">
          <span className="mono text-[10.5px] px-1.5 py-0.5 rounded border border-line text-ink">{e.name}</span>
          {checks
            .filter((c) => c.field !== 'name')
            .map((c) => (
              <span key={c.field} className={cx('mono text-[10.5px] px-1.5 py-0.5 rounded border', c.ok ? 'border-go/30 text-ink' : 'border-stop text-stop')}>
                {c.field}: {c.value}
              </span>
            ))}
          {e.sets === undefined && <span className="mono text-[10.5px] px-1.5 py-0.5 rounded border border-caution text-caution">no sets × reps — shown as written</span>}
          <span className="mono text-[10.5px] px-1.5 py-0.5 rounded border border-line text-muted">log: {e.log}</span>
          {e.kpi && <span className="mono text-[10.5px] px-1.5 py-0.5 rounded border border-line text-muted">kpi: {e.kpi}</span>}
        </div>
      }
    />
  );
}

function SourceRow({ label, pdf, app, ok }: { label: string; pdf: string; app: React.ReactNode; ok: boolean }) {
  return (
    <div className="mt-2 grid md:grid-cols-2 gap-2 rounded-xl border border-line p-2.5">
      <div>
        <div className="flex items-center gap-1.5 eyebrow !text-[9px]">
          {ok ? <CheckCircle2 size={11} className="text-go" /> : <XCircle size={11} className="text-stop" />} PDF · {label}
        </div>
        <div className="text-[12px] mt-1 whitespace-pre-line text-ink/90">{pdf}</div>
      </div>
      <div>
        <div className="eyebrow !text-[9px]">APP DATA</div>
        <div className="text-[12px] mt-1 text-muted">{app}</div>
      </div>
    </div>
  );
}
