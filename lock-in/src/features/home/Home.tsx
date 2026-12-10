import { motion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, Moon, Sparkles, Sun, Timer as TimerIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Card, Counter, cx, Eyebrow, posterSize, Ring, TrendMark } from '@/components/ui';
import { addDays, fmtShort } from '@/domain/dates';
import {
  consistency,
  kpiSummary,
  KPI_DEFS,
  levelFor,
  pendingWeekReview,
  planStreak,
  sessionState,
  totalXp,
  type SessionState,
} from '@/domain/metrics';
import { READINESS_COPY } from '@/domain/readiness';
import { sessionsOn } from '@/domain/schedule';
import { isDefaultProgram, LOCKED_LABEL, PROGRAM } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import type { SessionRef } from '@/domain/schedule';
import { FuelCard } from '../fuel/FuelCard';
import { DeviceCard } from '../integrations/DeviceCard';
import { FollowUps, ReminderPrompt, WeekStrip } from './Nudges';
import { ExtraToday } from '../extra/ExtraActivity';
import { affirmation, type AffirmationContext } from '@/domain/affirmations';
import { missionLine, planRows, sessionTitle } from './mission';
import { MissedSessions } from './MissedSessions';
import { RecoveryChoice } from './RecoveryChoice';

const fade = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.04 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
});

export default function Home() {
  const ctx = useTodayContext();
  const { state, today, week, beforeStart, sessions, template, deload } = ctx;
  const nav = useNavigate();
  const readiness = state.readiness[today];
  const streak = planStreak(state);
  const cons = consistency(state);
  const xp = totalXp(state);
  const lvl = levelFor(xp);
  const pendingReview = pendingWeekReview(state);

  const isRest = !beforeStart && !ctx.afterLoaded && sessions.length === 0;
  const isSaturday = sessions.some((s) => s.session.kind === 'long');
  const weekLine = `${fmtShort(today)} · Week ${Math.min(week, PROGRAM.totalWeeks)} of ${PROGRAM.totalWeeks}`;

  return (
    <div className="pb-nav">
      <motion.div {...fade(0)}>
        {beforeStart ? (
          <Countdown days={ctx.daysUntilStart} start={ctx.start} />
        ) : ctx.afterLoaded ? (
          <LockedWeek week={week} />
        ) : isRest ? (
          <RestDay meta={weekLine} />
        ) : isSaturday ? (
          <SaturdayEvent refs={sessions} meta={weekLine} />
        ) : (
          <Mission refs={sessions} title={template?.title ?? ''} meta={deload ? `${weekLine} · Deload` : weekLine} />
        )}
      </motion.div>

      {state.settings.affirmations !== false && (
        <motion.p {...fade(1)} className="px-5 mt-5 text-[15px] text-muted leading-snug">
          {affirmation(affirmationContext(beforeStart, deload, isRest, isSaturday, week), today)}
        </motion.p>
      )}

      <div className="px-5 mt-6 space-y-4">
        {!beforeStart && !ctx.afterLoaded && !isRest && <Plan refs={sessions} />}
        {!beforeStart && <FollowUps />}
        {pendingReview && (
          <motion.div {...fade(1)}>
            <Card className="pt-4 flex items-center justify-between" onClick={() => nav(`/week-complete/${pendingReview}`)}>
              <div>
                <div className="text-[14px] text-accent-hi font-medium">Week {pendingReview} complete</div>
                <div className="display text-[22px] mt-0.5">See the week</div>
              </div>
              <ArrowRight className="text-accent-hi" />
            </Card>
          </motion.div>
        )}

        {!beforeStart && !ctx.afterLoaded && <MissedSessions />}
        {!beforeStart && !ctx.afterLoaded && <WeekStrip />}
        {!beforeStart && <ExtraToday date={today} title="Extra today" compact />}
        <ReminderPrompt />

        {/* readiness */}
        {!beforeStart && readiness && (
          <motion.div {...fade(3)}>
            <Card className="pt-4" onClick={() => nav('/checkin')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Eyebrow>Readiness</Eyebrow>
                  <div className="flex items-center gap-2.5 mt-1">
                    <span className={cx('h-2.5 w-2.5 rounded-full', readiness.state === 'GREEN' ? 'bg-go' : readiness.state === 'YELLOW' ? 'bg-caution' : 'bg-stop')} />
                    <span className="display text-[24px]">{readiness.state}</span>
                  </div>
                  <div className="text-[14px] mt-1 text-ink/85">{READINESS_COPY[readiness.state].title}</div>
                </div>
                <span className="text-[14px] text-muted">Edit</span>
              </div>
              {readiness.state === 'RED' && sessions.length > 0 && <RecoveryChoice refs={sessions} />}
            </Card>
          </motion.div>
        )}

        {!beforeStart && (
          <motion.div {...fade(3)}>
            <DeviceCard date={today} compact />
          </motion.div>
        )}

        {/* the block so far: three gauges on one row */}
        <motion.div {...fade(4)} className="rule-top !mt-6 grid grid-cols-3">
          <button className="flex flex-col items-center text-center pt-2 pb-1" onClick={() => nav('/journey')}>
            <Ring value={Math.max(0, Math.min(PROGRAM.totalWeeks, week - (beforeStart ? 1 : 0))) / PROGRAM.totalWeeks} size={64}>
              <span className="mono text-[16px] font-semibold">{beforeStart ? 0 : Math.min(week, PROGRAM.totalWeeks)}</span>
            </Ring>
            <span className="mt-2 text-[13px] text-muted">of {PROGRAM.totalWeeks} weeks</span>
          </button>
          <button className="flex flex-col items-center text-center pt-2 pb-1" onClick={() => nav('/progress')}>
            <Ring value={cons.score / 100} size={64} color="var(--text)">
              <span className="mono text-[16px] font-semibold">
                <Counter value={cons.score} />
              </span>
            </Ring>
            <span className="mt-2 text-[13px] text-muted">Consistency</span>
          </button>
          <button className="flex flex-col items-center text-center pt-2 pb-1 min-w-0" onClick={() => nav('/more/achievements')}>
            <Ring value={lvl.progress} size={64} color="var(--accent)">
              <span className="mono text-[14px] font-semibold">L{lvl.index + 1}</span>
            </Ring>
            <span className="mt-2 text-[13px] text-muted truncate max-w-full px-1">{lvl.name}</span>
          </button>
        </motion.div>
        {!beforeStart && (
          <button onClick={() => nav('/more/achievements')} className="w-full flex justify-between text-[15px] pt-1">
            <span className="text-muted">On plan</span>
            <span>
              <b className="font-semibold">{streak.current}</b> <span className="text-muted">{streak.current === 1 ? 'day' : 'days'} in a row</span>
            </span>
          </button>
        )}

        {!beforeStart && <Progressing />}
        {!beforeStart && !ctx.afterLoaded && <Focus refs={sessions} />}

        <motion.div {...fade(6)}>
          <FuelCard compact />
        </motion.div>

        <motion.div {...fade(7)}>
          <CoachCard />
        </motion.div>
      </div>
    </div>
  );
}

function affirmationContext(before: boolean, deload: boolean, rest: boolean, saturday: boolean, week: number): AffirmationContext {
  if (before) return 'prestart';
  if (deload) return 'deload';
  if (rest) return 'rest';
  if (saturday) return 'saturday';
  return week === 3 ? 'heavy' : 'train';
}

function CoachCard() {
  const nav = useNavigate();
  const custom = !isDefaultProgram();
  return (
    <button className="w-full rule-top !mt-6 pb-1 flex items-center justify-between gap-3 text-left" onClick={() => nav(custom ? '/coach/programs' : '/coach')}>
      <div className="min-w-0">
        <div className="text-[17px] font-semibold flex items-center gap-2">
          <Sparkles size={16} className="text-accent-hi" /> AI coach
        </div>
        <div className="text-[14px] text-muted mt-0.5 truncate">{custom ? 'Your programs, or build a new one' : 'Hypertrophy, calisthenics, CrossFit, any sport'}</div>
      </div>
      <ChevronRight size={18} className="text-dim shrink-0" />
    </button>
  );
}

/* ───────────────── the poster ───────────────── */


function Poster({
  meta,
  lines,
  summary,
  calm,
  children,
}: {
  meta: string;
  lines: string[];
  summary?: ReactNode;
  /** Rest days and the countdown: a quiet surface instead of red. */
  calm?: boolean;
  children?: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <section className={cx('pt-safe px-5 pb-6', calm ? 'bg-surface-2 text-ink' : 'bg-accent text-[#0b0b0c]')}>
      <div className="flex items-center justify-between h-10 mt-1">
        <span className={cx('text-[15px] font-medium', calm ? 'text-muted' : 'text-[var(--on-accent-2)]')}>{meta}</span>
        <button aria-label="Timer" onClick={() => nav('/timer')} className="-mr-2 h-10 w-10 grid place-items-center">
          <TimerIcon size={19} />
        </button>
      </div>
      <h1 className="poster mt-6" style={{ fontSize: posterSize(lines) }}>
        {lines.map((l, i) => (
          <span key={i} className="block">
            {l}
          </span>
        ))}
      </h1>
      {summary && <div className={cx('text-[17px] font-medium mt-4 leading-snug', !calm && 'text-[var(--on-accent-2)]')}>{summary}</div>}
      {children}
    </section>
  );
}

const POSTER_BTN = 'btn w-full mt-6 !bg-[#0b0b0c] !text-[#f2efe8] !h-[56px] !text-[17px]';

function statusLabel(s: SessionState) {
  switch (s) {
    case 'complete':
      return 'Done';
    case 'recovery':
      return 'Recovery chosen';
    case 'in_progress':
      return 'In progress';
    default:
      return '';
  }
}

function Mission({ refs, title, meta }: { refs: SessionRef[]; title: string; meta: string }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const states = refs.map((r) => sessionState(ctx.state, r));
  const next = refs.find((_, i) => states[i] !== 'complete' && states[i] !== 'recovery');
  const readiness = ctx.state.readiness[ctx.today];
  const lines = title.split(' · ').map((l) => l.toUpperCase());
  const parts = missionLine(refs);

  return (
    <Poster
      meta={meta}
      lines={lines}
      summary={parts.map((l, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {states[i] === 'complete' && <Check size={16} className="inline -mt-1 mr-1" />}
          <span>{l}</span>
          {statusLabel(states[i]) && states[i] !== 'complete' && <span> ({statusLabel(states[i])})</span>}
        </span>
      ))}
    >
      {next ? (
        <button className={POSTER_BTN} onClick={() => nav(`/session/${next.session.id}`)}>
          {states[refs.indexOf(next)] === 'in_progress' ? 'Continue session' : next.session.slot === 'PM' ? 'Start night session' : 'Start session'}
          <ArrowRight size={18} />
        </button>
      ) : (
        <div className="mt-6 text-[17px] font-semibold flex items-center gap-2">
          <Check size={18} /> Mission complete
        </div>
      )}
      {!readiness && (
        <button className="mt-3 h-10 text-[15px] font-medium underline underline-offset-4 decoration-1 text-[var(--on-accent-2)]" onClick={() => nav('/checkin')}>
          Check in first · 15 sec
        </button>
      )}
    </Poster>
  );
}

/** Today's plan: one plain row per block of work. */
function Plan({ refs }: { refs: SessionRef[] }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const rows = planRows(refs.filter((r) => r.session.kind !== 'long'));
  if (!rows.length && refs.length < 2) return null;
  return (
    <section>
      {refs.length > 1 &&
        refs.map((r) => {
          const st = sessionState(ctx.state, r);
          return (
            <button key={r.session.id} onClick={() => nav(`/session/${r.session.id}`)} className="w-full flex items-center justify-between gap-4 py-3 border-b border-line text-left">
              <span className="flex items-center gap-2.5 text-[16px] font-semibold min-w-0">
                {r.session.slot === 'AM' ? <Sun size={15} className="text-muted shrink-0" /> : <Moon size={15} className="text-muted shrink-0" />}
                <span className="truncate">{sessionTitle(r)}</span>
              </span>
              <span className={cx('text-[14px] whitespace-nowrap', st === 'complete' ? 'text-go' : st === 'in_progress' ? 'text-accent-hi' : 'text-muted')}>
                {statusLabel(st) || (r.session.slot === 'PM' ? 'Tonight' : 'Morning')}
              </span>
            </button>
          );
        })}
      {rows.map((r, i) =>
        r.dose.length > 12 ? (
          <div key={i} className="py-3 border-b border-line">
            <div className="text-[16px] leading-snug">{r.label}</div>
            <div className="text-[14px] text-muted mt-0.5">{r.dose}</div>
          </div>
        ) : (
          <div key={i} className="flex items-baseline justify-between gap-4 py-3 border-b border-line">
            <span className="text-[16px] leading-snug">{r.label}</span>
            <span className="text-[14px] text-muted whitespace-nowrap">{r.dose}</span>
          </div>
        ),
      )}
    </section>
  );
}

function SaturdayEvent({ refs, meta }: { refs: SessionRef[]; meta: string }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const r = refs.find((x) => x.session.kind === 'long')!;
  const w = r.session.workout!;
  const st = sessionState(ctx.state, r);
  const done = st === 'complete';
  return (
    <>
      <Poster meta={r.session.retest ? `Saturday re-test · ${meta}` : `Saturday · ${meta}`} lines={w.name.toUpperCase().split(' ')} summary={w.format}>
        <button className={POSTER_BTN} onClick={() => nav(`/session/${r.session.id}`)}>
          {done ? (
            <>
              <Check size={18} /> Done · View
            </>
          ) : st === 'in_progress' ? (
            'Continue event'
          ) : (
            <>
              Start event <ArrowRight size={18} />
            </>
          )}
        </button>
        {!ctx.state.readiness[ctx.today] && (
          <button className="mt-3 h-10 text-[15px] font-medium underline underline-offset-4 decoration-1 text-[var(--on-accent-2)]" onClick={() => nav('/checkin')}>
            Check in first · 15 sec
          </button>
        )}
      </Poster>
      <div className="px-5 mt-5">
        <div className="text-[14px] text-muted">{r.session.flavor}</div>
        <div className="mt-2">
          {w.lines.map((l) => (
            <div key={l} className="text-[16px] py-2.5 border-b border-line">
              {l}
            </div>
          ))}
        </div>
        <div className="mt-1">
          {[
            ['Time cap', w.capMin ? `${w.capMin}:00` : '—'],
            ['Score', w.scoreLabel.replace(/^score: /i, '')],
            ['Target', w.target ? w.target.replace('Should land ', '').replace('.', '') : 'Baseline'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 border-b border-line text-[15px]">
              <span className="text-muted">{k}</span>
              <span className="text-right">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function RestDay({ meta }: { meta: string }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const tomorrow = sessionsOn(ctx.state, addDays(ctx.today, 1));
  return (
    <Poster calm meta={meta} lines={['RECOVERY']} summary="No session today. Rest days keep your streak alive. This is where the work gets absorbed.">
      {tomorrow.length > 0 && (
        <div className="mt-5 text-[15px]">
          <span className="text-muted">Tomorrow: </span>
          {tomorrow.map(sessionTitle).join(' + ')}
        </div>
      )}
      {!ctx.state.readiness[ctx.today] && (
        <button className="btn btn-primary w-full mt-6" onClick={() => nav('/checkin')}>
          Check in
        </button>
      )}
    </Poster>
  );
}

function Countdown({ days, start }: { days: number; start: string }) {
  const nav = useNavigate();
  const { today } = useTodayContext();
  return (
    <Poster
      calm
      meta={`${fmtShort(today)} · ${isDefaultProgram() ? 'Block 1' : PROGRAM.name}`}
      lines={[`${days} ${days === 1 ? 'DAY' : 'DAYS'}`]}
      summary={`until day 1 · ${fmtShort(start)}`}
    >
      <p className="text-[15px] text-muted mt-3 leading-relaxed">
        {isDefaultProgram()
          ? 'Enjoy the time away. No compensating before or after. The build runs on maintenance eating.'
          : 'Your program is set. Sleep well, eat well and show up on day 1 fresh.'}
      </p>
      <div className="flex gap-6 mt-5">
        <button className="h-10 text-[15px] font-medium text-accent-hi" onClick={() => nav('/week')}>
          Preview week 1
        </button>
        <button className="h-10 text-[15px] font-medium text-muted" onClick={() => nav('/more/settings')}>
          Change date
        </button>
      </div>
    </Poster>
  );
}

function LockedWeek({ week }: { week: number }) {
  const nav = useNavigate();
  const def = isDefaultProgram();
  return (
    <Poster
      calm
      meta={`Week ${Math.min(week, PROGRAM.totalWeeks)} · ${PROGRAM.name}`}
      lines={def ? ['BLOCK 1', 'DONE'] : ['PROGRAM', 'DONE']}
      summary={def ? `${LOCKED_LABEL}. Results are ready for block 2.` : `You finished ${PROGRAM.name}. Have the coach build what comes next.`}
    >
      <button className="btn btn-primary w-full mt-6" onClick={() => nav(def ? '/review' : '/coach')}>
        {def ? 'Block review' : 'Build the next program'} <ArrowRight size={18} />
      </button>
    </Poster>
  );
}

/* ───────────────── progressing / focus ───────────────── */

function Progressing() {
  const { state } = useTodayContext();
  const nav = useNavigate();
  const rows = KPI_DEFS.filter((d) => ['deadlift', 'pullup', 'bench', 'row2k'].includes(d.id)).map((d) => kpiSummary(state, d));
  const any = rows.some((r) => r.points.length);
  return (
    <section className="rule-top !mt-6 cursor-pointer" onClick={() => nav('/progress')}>
      <div className="flex items-center justify-between">
        <Eyebrow>Am I progressing?</Eyebrow>
        <ChevronRight size={16} className="text-dim" />
      </div>
      {!any ? (
        <p className="text-[13px] text-muted mt-3">Your first logged sets become the baseline.</p>
      ) : (
        <div className="mt-3 divide-y divide-line">
          {rows.map((r) => (
            <div key={r.def.id} className="flex items-center justify-between py-2.5">
              <span className="text-[15px]">{r.def.name}</span>
              <span className="flex items-center gap-2 mono text-[15px]">
                {r.current?.display ?? '—'}
                <TrendMark
                  trend={
                    r.points.length < 2
                      ? 'none'
                      : r.change === 0
                        ? 'same'
                        : (r.change! > 0) !== !!r.def.lowerBetter
                          ? 'up'
                          : 'down'
                  }
                />
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Focus({ refs }: { refs: SessionRef[] }) {
  const notes = refs.map((r) => r.session.coachNote ?? r.session.workout?.note).filter(Boolean) as string[];
  if (!notes.length) return null;
  return (
    <section className="rule-top !mt-6">
      <Eyebrow>Focus</Eyebrow>
      <div className="mt-3 space-y-3">
        {notes.map((n) => (
          <p key={n} className="text-[15px] leading-relaxed text-ink/90">
            {n}
          </p>
        ))}
      </div>
      <div className="text-[13px] mt-3 text-dim">From the program</div>
    </section>
  );
}
