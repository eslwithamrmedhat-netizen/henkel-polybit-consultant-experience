import { PersonStanding, Trophy } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { movementFor, movementsIn } from '@/demo/videoMatch';
import { LABELS } from '@/demo/videos';
import { cx, Eyebrow, haptic, Toggle } from '@/components/ui';
import { fmtTime, parseTime } from '@/domain/dates';
import { num, scoreValue, slowestRound, sumParts } from '@/domain/metrics';
import { ALL_SESSIONS } from '@/program/program';
import type { Session } from '@/program/types';
import { useAppState } from '@/store/hooks';
import { useStore, type ScoreLog } from '@/store/store';
import { WorkoutClock } from './WorkoutClock';
import { BlockTimer } from '../timer/Timers';
import { RoundCounter } from '../timer/Counter';

const MovementDemo = lazy(() => import('./MovementDemo').then((m) => ({ default: m.MovementDemo })));

/** "How it's done" links for the movements a line names, each opening its video. */
function HowTo({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!ids.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
      {ids.map((id) => (
        <button key={id} onClick={() => setOpen(id)} className="inline-flex items-center gap-1 text-[13px] text-ink/75" aria-label={`How to do ${LABELS[id] ?? id}`}>
          <PersonStanding size={12} /> {LABELS[id] ?? id}
        </button>
      ))}
      {open && (
        <Suspense fallback={null}>
          <MovementDemo name={LABELS[open] ?? open} movement={open} open onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </div>
  );
}

/* ───────────── skill ───────────── */

export function SkillStep({ session, sessionId }: { session: Session; sessionId: string }) {
  const state = useAppState();
  const update = useStore((s) => s.updateSession);
  const sk = session.skill!;
  const vals = state.sessions[sessionId]?.skill ?? {};
  const restricted = sk.hsw && state.hswRestricted;
  return (
    <div className="space-y-3">
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <Eyebrow className="!text-accent-hi">Skill</Eyebrow>
          {sk.minutes && <span className="chip">{sk.minutes} min</span>}
        </div>
        {sk.minutes && (
          <div className="mt-3">
            <BlockTimer minutes={sk.minutes} label="Skill" />
          </div>
        )}
        <h3 className="display text-[34px] mt-2">{sk.name}</h3>
        <p className="text-[14.5px] leading-relaxed mt-3 text-ink/90">{sk.description}</p>
        <HowTo ids={[movementFor(sk.name)].filter((x): x is string => !!x)} />
        {restricted && (
          <div className="mt-4 rounded-xl bg-stop/10 border border-stop/40 p-3 text-[13px] leading-relaxed">
            <span className="display-wide text-[12px] text-stop">Hsw rule active · </span>
            Wall-facing holds only until the week-4 re-test ({state.hswRestricted!.reason}).
          </div>
        )}
      </div>
      {sk.logFields && sk.logFields.length > 0 && (
        <div className="card p-4">
          {sk.logPrompt && <Eyebrow>{sk.logPrompt.toUpperCase()}</Eyebrow>}
          <div className={cx('grid gap-2.5 mt-3', sk.logFields.length === 3 ? 'grid-cols-3' : 'grid-cols-1')}>
            {sk.logFields.map((f) => (
              <label key={f.id} className="block">
                <span className="eyebrow !text-[12px]">{f.label}</span>
                <div className="relative mt-1.5">
                  <input
                    className="field"
                    inputMode={f.kind === 'split' ? 'text' : 'decimal'}
                    placeholder={f.kind === 'split' ? '1:55.0' : '—'}
                    value={vals[f.id] ?? ''}
                    onChange={(e) => update(sessionId, (s) => ({ ...s, skill: { ...(s.skill ?? {}), [f.id]: e.target.value } }))}
                  />
                  {f.unit && sk.logFields!.length === 1 && <span className="absolute right-3 top-1/2 -translate-y-1/2 eyebrow">{f.unit}</span>}
                </div>
              </label>
            ))}
          </div>
          {sk.logFields.length === 3 &&
            (() => {
              const t = sk.logFields.map((f) => parseTime(vals[f.id])).filter((x): x is number => x !== undefined);
              if (t.length < 2) return null;
              const spread = Math.max(...t) - Math.min(...t);
              return (
                <div className="mono text-[12px] mt-3 text-muted">
                  Spread {spread.toFixed(1)}s {spread <= 1 ? '· Identical — Goal met' : ''}
                </div>
              );
            })()}
        </div>
      )}
    </div>
  );
}

/* ───────────── piece / event ───────────── */

function previousAttempts(session: Session, state: ReturnType<typeof useAppState>) {
  return ALL_SESSIONS.filter((r) => r.session.id !== session.id && r.session.workout?.id === session.workout?.id)
    .map((r) => scoreValue(r.session, state.sessions[r.session.id]))
    .filter((x): x is NonNullable<typeof x> => !!x?.value);
}

export function PieceStep({ session, sessionId }: { session: Session; sessionId: string }) {
  const state = useAppState();
  const update = useStore((s) => s.updateSession);
  const w = session.workout!;
  const score = state.sessions[sessionId]?.score ?? {};
  const set = (p: Partial<ScoreLog>) => update(sessionId, (s) => ({ ...s, score: { ...(s.score ?? {}), ...p } }));
  const setPart = (i: number, v: string) => {
    const parts = [...(score.parts ?? [])];
    parts[i] = v;
    set({ parts });
  };
  const prev = previousAttempts(session, state);
  const best = prev.length ? prev.reduce((a, b) => ((a.lowerBetter ? b.value! < a.value! : b.value! > a.value!) ? b : a)) : undefined;
  const current = scoreValue(session, state.sessions[sessionId]);
  const hswSub = state.hswRestricted && w.substitution;

  return (
    <div className="space-y-3">
      <div className="card p-5 relative overflow-hidden">
        <Eyebrow className="!text-accent-hi">{w.benchmark ? 'The piece' : 'Easy · Unscored'}</Eyebrow>
        <h3 className="display text-[46px] mt-2 leading-[0.88]">{w.name}</h3>
        <div className="mono text-[12.5px] text-muted mt-2">{w.format}</div>
        <div className="mt-4 space-y-2">
          {w.lines.map((l) => (
            <div key={l} className="text-[15px] leading-snug border-l border-line-2 pl-3">
              {l}
              <HowTo ids={movementsIn(l)} />
            </div>
          ))}
        </div>
        {hswSub && (
          <div className="mt-4 rounded-xl bg-stop/10 border border-stop/40 p-3 text-[13px]">
            <span className="display-wide text-[12px] text-stop">Hsw rule · </span>take the sub: {w.substitution}
          </div>
        )}
        {w.note && <p className="text-[12.5px] italic text-muted mt-4 leading-relaxed">{w.note}</p>}
        {w.scoreType !== 'none' && (
          <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
            <span className="eyebrow">{w.scoreLabel}</span>
            <span className="mono text-[12px] text-muted">{best ? `PB ${best.display}` : 'First attempt'}</span>
          </div>
        )}
      </div>

      <WorkoutClock
        spec={w.clock}
        onLap={(sec, i) => {
          if (w.scoreType === 'slowest_round' && i < (w.scoreParts ?? 5)) setPart(i, fmtTime(sec));
        }}
        onFinish={(sec) => {
          if ((w.scoreType === 'time' || w.scoreType === 'time_split') && !score.time) set({ time: fmtTime(sec) });
        }}
      />

      {w.scoreType === 'rounds_reps' && (
        <RoundCounter rounds={Number(score.rounds) || 0} reps={Number(score.reps) || 0} onChange={(r, p) => set({ rounds: String(r), reps: String(p) })} title="Round counter · Fills your score" />
      )}
      {w.scoreType === 'total_reps' && <WindowCounter n={w.scoreParts ?? 5} parts={score.parts ?? []} setPart={setPart} />}

      {w.scoreType !== 'none' && (
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <Eyebrow>Log score</Eyebrow>
            {current && (
              <span className="mono text-[15px] flex items-center gap-1.5">
                {best && current.value !== undefined && (current.lowerBetter ? current.value < best.value! : current.value > best.value!) && <Trophy size={14} className="text-accent-hi" />}
                {current.display}
              </span>
            )}
          </div>
          <div className="mt-3">
            <ScoreFields session={session} score={score} set={set} setPart={setPart} />
          </div>
        </div>
      )}
    </div>
  );
}

function ScoreFields({ session, score, set, setPart }: { session: Session; score: ScoreLog; set: (p: Partial<ScoreLog>) => void; setPart: (i: number, v: string) => void }) {
  const w = session.workout!;
  const F = ({ label, k, ph, mode = 'numeric' }: { label: string; k: keyof ScoreLog; ph?: string; mode?: 'numeric' | 'text' | 'decimal' }) => (
    <label className="block">
      <span className="eyebrow !text-[12px]">{label}</span>
      <input className="field mt-1.5" inputMode={mode} placeholder={ph ?? '—'} value={(score[k] as string) ?? ''} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  switch (w.scoreType) {
    case 'rounds_reps':
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {F({ label: 'ROUNDS', k: 'rounds' })}
          {F({ label: '+ REPS', k: 'reps' })}
        </div>
      );
    case 'slowest_round': {
      const n = w.scoreParts ?? 5;
      const slow = slowestRound(score.parts);
      return (
        <div>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: n }, (_, i) => (
              <label key={i} className="block">
                <span className="eyebrow !text-[12px]">R{i + 1}</span>
                <input className="field mt-1.5 !text-[13px] !px-1" placeholder="0:00" value={score.parts?.[i] ?? ''} onChange={(e) => setPart(i, e.target.value)} />
              </label>
            ))}
          </div>
          <div className="mono text-[12px] text-muted mt-3">Slowest round = score {slow !== undefined ? `· ${fmtTime(slow)}` : ''} · Round splits fill from the clock</div>
        </div>
      );
    }
    case 'total_reps': {
      const n = w.scoreParts ?? 5;
      const sum = sumParts(score.parts);
      return (
        <div>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: n }, (_, i) => (
              <label key={i} className="block">
                <span className="eyebrow !text-[12px]">W{i + 1}</span>
                <input
                  className="field mt-1.5 !text-[13px] !px-1"
                  inputMode="numeric"
                  placeholder="DU"
                  value={score.parts?.[i] ?? ''}
                  onChange={(e) => {
                    setPart(i, e.target.value);
                  }}
                />
              </label>
            ))}
          </div>
          <div className="mono text-[12px] text-muted mt-3">
            Total DU across all {n} windows: <span className="text-ink">{sum ?? '—'}</span>
          </div>
          {sum !== undefined && String(sum) !== score.total && (
            <button className="eyebrow !text-accent-hi mt-2" onClick={() => set({ total: String(sum) })}>
              Use {sum} as score
            </button>
          )}
        </div>
      );
    }
    case 'total_calories': {
      const m1 = num(score.min1);
      const m14 = num(score.min14);
      const hot = m1 !== undefined && m14 !== undefined && m14 < m1 * 0.8;
      return (
        <div>
          {F({ label: 'TOTAL CALORIES', k: 'total' })}
          <div className="grid grid-cols-2 gap-2.5 mt-2.5">
            {F({ label: 'MINUTE 1 CAL (OPT.)', k: 'min1' })}
            {F({ label: 'MINUTE 14 CAL (OPT.)', k: 'min14' })}
          </div>
          {m1 !== undefined && m14 !== undefined && (
            <div className={cx('mono text-[12px] mt-3', hot ? 'text-caution' : 'text-go')}>
              {hot ? 'Minute 14 is 20%+ below minute 1 — You went out too hot.' : 'Paced — Minute 14 within 20% of minute 1.'}
            </div>
          )}
        </div>
      );
    }
    case 'time':
      return (
        <div>
          {F({ label: 'TIME', k: 'time', ph: '0:00', mode: 'text' })}
          {w.secondaryScore && <div className="mt-2.5">{F({ label: w.secondaryScore.label, k: 'secondary', ph: '0:00', mode: 'text' })}</div>}
          {w.capMin && <Toggle on={!!score.capped} onChange={(v) => set({ capped: v })} label={<span className="text-[13px] text-muted">Hit the {w.capMin}-min cap</span>} />}
        </div>
      );
    case 'time_split': {
      const t = parseTime(score.time);
      return (
        <div className="grid grid-cols-2 gap-2.5">
          {F({ label: '2000M TIME', k: 'time', ph: '7:30', mode: 'text' })}
          {F({ label: 'AVG SPLIT /500M', k: 'split', ph: t ? fmtTime(t / 4) : '1:52', mode: 'text' })}
        </div>
      );
    }
    default:
      return null;
  }
}

/** Per-window tally (e.g. double-unders in each 4:00 window). */
function WindowCounter({ n, parts, setPart }: { n: number; parts: string[]; setPart: (i: number, v: string) => void }) {
  const [w, setW] = useState(0);
  const cur = Number(parts[w]) || 0;
  const add = (d: number) => {
    haptic(d > 1 ? 20 : 8);
    setPart(w, String(Math.max(0, cur + d)));
  };
  return (
    <div className="card p-4">
      <Eyebrow>Window counter · Fills your score</Eyebrow>
      <div className="flex gap-1.5 mt-3">
        {Array.from({ length: n }, (_, i) => (
          <button key={i} onClick={() => setW(i)} className={cx('flex-1 h-10 rounded-lg border mono text-[12px]', i === w ? 'bg-ink text-bg border-ink' : 'border-line-2 text-muted')}>
            W{i + 1}
            <span className="block text-[12px] opacity-70">{parts[i] || 0}</span>
          </button>
        ))}
      </div>
      <div className="mono text-[64px] text-center leading-none mt-4">{cur}</div>
      <div className="grid grid-cols-4 gap-2 mt-4">
        <button aria-label="Minus one" className="btn btn-ghost !px-0" onClick={() => add(-1)}>
          −1
        </button>
        <button className="btn btn-primary !px-0" onClick={() => add(1)}>
          +1
        </button>
        <button className="btn btn-ghost !px-0" onClick={() => add(5)}>
          +5
        </button>
        <button className="btn btn-ghost !px-0" onClick={() => add(10)}>
          +10
        </button>
      </div>
    </div>
  );
}
