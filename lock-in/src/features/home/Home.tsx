import { motion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, Flame, Moon, Sparkles, Sun, Timer as TimerIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Counter, cx, Ring } from '@/components/ui';
import { addDays, fmtShort } from '@/domain/dates';
import { consistency, kpiSummary, KPI_DEFS, levelFor, pendingWeekReview, planStreak, sessionState, totalXp, type KpiSummary, type SessionState } from '@/domain/metrics';
import { READINESS_COPY } from '@/domain/readiness';
import { plannedDate, sessionsOn, weekSessions } from '@/domain/schedule';
import { isPersonalProgram, LOCKED_LABEL, PROGRAM } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import { useStore } from '@/store/store';
import { useTheme } from '@/components/theme';
import type { SessionRef } from '@/domain/schedule';
import { FuelCard } from '../fuel/FuelCard';
import { DeviceCard } from '../integrations/DeviceCard';
import { FollowUps, ReminderPrompt } from './Nudges';
import { ExtraToday } from '../extra/ExtraActivity';
import { affirmation, type AffirmationContext } from '@/domain/affirmations';
import { missionLine, planRows, sessionTitle } from './mission';
import { MissedSessions } from './MissedSessions';
import { RecoveryChoice } from './RecoveryChoice';
import { QuickTools } from './QuickTools';

/*
 * Today. Filled, rounded tiles on the dark page; one hero tile holds what you do today.
 * Red is the action and data colour (the Start button, rings, progress), never a full-bleed field.
 */

const fade = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.04 * i, duration: 0.45, ease: [0.16, 1, 0.3, 1] as const },
});

const TILE = 'tile';

export default function Home() {
  const ctx = useTodayContext();
  const { state, today, week, beforeStart, sessions, template, deload } = ctx;
  const nav = useNavigate();
  const pendingReview = pendingWeekReview(state);

  const isRest = !beforeStart && !ctx.afterLoaded && sessions.length === 0;
  const isSaturday = sessions.some((s) => s.session.kind === 'long');
  const training = !beforeStart && !ctx.afterLoaded;
  const dayLine = affirmation(affirmationContext(beforeStart, deload, isRest, isSaturday, week), today);

  return (
    <div className="today pb-nav">
      <header className="pt-safe px-5">
        <div className="flex items-center justify-between h-12 mt-1">
          <span className="text-[15px] text-muted">{weekday(today)}</span>
          <div className="flex gap-2 -mr-1">
            <ThemeButton />
            <button aria-label="Timer" onClick={() => nav('/timer')} className="h-10 w-10 rounded-full bg-[var(--tile)] grid place-items-center">
              <TimerIcon size={18} />
            </button>
          </div>
        </div>
        <h1 className="text-[34px] font-bold tracking-[-0.03em] leading-none">Today</h1>
      </header>

      <div className="px-4 mt-5 space-y-3">
        <motion.div {...fade(0)}>
          {beforeStart ? (
            <Countdown days={ctx.daysUntilStart} start={ctx.start} />
          ) : ctx.afterLoaded ? (
            <LockedWeek />
          ) : isRest ? (
            <RestDay />
          ) : isSaturday ? (
            <SaturdayEvent refs={sessions} />
          ) : (
            <Mission refs={sessions} title={template?.title ?? ''} deload={deload} />
          )}
        </motion.div>

        <motion.div {...fade(1)}>
          <QuickTools />
        </motion.div>

        {!beforeStart && <FollowUps />}
        {training && <MissedSessions />}

        {!beforeStart && (
          <motion.div {...fade(1)}>
            <Stats />
          </motion.div>
        )}

        {training && (
          <motion.div {...fade(2)}>
            <WeekCard />
          </motion.div>
        )}

        {pendingReview && (
          <button className={cx(TILE, 'w-full flex items-center justify-between text-left')} onClick={() => nav(`/week-complete/${pendingReview}`)}>
            <div>
              <div className="text-[13px] text-accent-hi font-semibold">Week {pendingReview} complete</div>
              <div className="text-[19px] font-semibold mt-0.5">See your week</div>
            </div>
            <ArrowRight className="text-accent-hi" />
          </button>
        )}

        {!beforeStart && <ExtraToday date={today} title="Extra today" compact />}
        <ReminderPrompt />

        {!beforeStart && (
          <motion.div {...fade(3)}>
            <DeviceCard date={today} compact />
          </motion.div>
        )}

        {!beforeStart && (
          <motion.div {...fade(4)}>
            <Progressing />
          </motion.div>
        )}

        {training && <Focus refs={sessions} />}

        <motion.div {...fade(5)}>
          <FuelCard compact />
        </motion.div>

        <motion.div {...fade(6)}>
          <CoachCard />
        </motion.div>

        {state.settings.affirmations !== false && dayLine && <p className="px-1 pt-2 text-[15px] text-muted leading-snug">{dayLine}</p>}
      </div>
    </div>
  );
}

/** One tap between the day and night versions. Settings has Auto as well. */
function ThemeButton() {
  const theme = useTheme();
  const set = useStore((s) => s.setSettings);
  const day = theme === 'day';
  return (
    <button aria-label={day ? 'Switch to night' : 'Switch to day'} onClick={() => set({ theme: day ? 'night' : 'day' })} className="h-10 w-10 rounded-full bg-[var(--tile)] grid place-items-center">
      {day ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
}

function weekday(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

function affirmationContext(before: boolean, deload: boolean, rest: boolean, saturday: boolean, week: number): AffirmationContext {
  if (before) return 'prestart';
  if (deload) return 'deload';
  if (rest) return 'rest';
  if (saturday) return 'saturday';
  return week === 3 ? 'heavy' : 'train';
}

/* ───────────────── hero ───────────────── */

function weekLabel(week: number, deload: boolean) {
  const n = Math.min(week, PROGRAM.totalWeeks);
  return `Week ${n} of ${PROGRAM.totalWeeks}${deload ? ' · Deload' : ''}`;
}

/** Sessions handled this week / planned this week: the ring on the hero. */
function useWeekRing() {
  const { state, week } = useTodayContext();
  const refs = weekSessions(week);
  const done = refs.filter((r) => ['complete', 'recovery'].includes(sessionState(state, r))).length;
  return { done, total: refs.length };
}

function Hero({ kicker, title, sub, ring, children }: { kicker: ReactNode; title: ReactNode; sub?: ReactNode; ring?: ReactNode; children?: ReactNode }) {
  return (
    <section className={cx(TILE, '!p-5')}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-accent-hi">{kicker}</div>
          <h2 className="text-[28px] font-bold tracking-[-0.025em] leading-[1.08] mt-1.5">{title}</h2>
          {sub && <div className="text-[15px] text-muted mt-1.5 leading-snug">{sub}</div>}
        </div>
        {ring}
      </div>
      {children}
    </section>
  );
}

function WeekRing() {
  const { done, total } = useWeekRing();
  if (!total) return null;
  return (
    <div className="shrink-0 flex flex-col items-center">
      <Ring value={done / total} size={68} stroke={7}>
        <span className="mono text-[17px] font-bold leading-none">
          {done}
          <span className="text-[12px] text-muted font-medium">/{total}</span>
        </span>
      </Ring>
      <span className="text-[12px] text-muted mt-1.5">This week</span>
    </div>
  );
}

const START_BTN = 'btn btn-primary w-full !h-[54px] !rounded-[16px] !text-[17px] !font-semibold mt-5';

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

function CheckInLink() {
  const nav = useNavigate();
  return (
    <button className="w-full mt-2 h-10 text-[15px] font-medium text-muted" onClick={() => nav('/checkin')}>
      Check in first <span className="text-muted">· 15 sec</span>
    </button>
  );
}

function Mission({ refs, title, deload }: { refs: SessionRef[]; title: string; deload: boolean }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const states = refs.map((r) => sessionState(ctx.state, r));
  const nextIdx = states.findIndex((s) => s !== 'complete' && s !== 'recovery');
  const next = nextIdx >= 0 ? refs[nextIdx] : undefined;
  const readiness = ctx.state.readiness[ctx.today];
  const parts = missionLine(refs);
  const rows = planRows(refs.filter((r) => r.session.kind === 'lift'));

  return (
    <Hero kicker={weekLabel(ctx.week, deload)} title={title.split(' · ').join(' — ')} sub={parts.join(' · ')} ring={<WeekRing />}>
      {readiness?.state === 'RED' && <RecoveryChoice refs={refs} />}

      {rows.length > 0 && (
        <div className="mt-4 rounded-[16px] bg-[var(--tile-2)] divide-y divide-[var(--line)]">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-3 px-3.5 py-3">
              <span className={cx('h-7 w-7 rounded-full grid place-items-center text-[13px] font-bold shrink-0', r.tag === 'P' ? 'bg-accent text-on-accent' : 'bg-[var(--tile-3)] text-ink')}>
                {r.tag || '•'}
              </span>
              <span className="flex-1 min-w-0 text-[15px] leading-snug">{r.label}</span>
              <span className="text-[13px] text-muted whitespace-nowrap">{r.dose}</span>
            </div>
          ))}
        </div>
      )}

      {refs.length > 1 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {refs.map((r, i) => (
            <button key={r.session.id} onClick={() => nav(`/session/${r.session.id}`)} className="rounded-[14px] bg-[var(--tile-2)] px-3 py-2.5 text-left min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] text-muted">
                {r.session.slot === 'AM' ? <Sun size={13} /> : <Moon size={13} />}
                {r.session.slot === 'PM' ? 'Tonight' : 'Morning'}
                {states[i] === 'complete' && <Check size={13} className="text-go ml-auto" />}
              </div>
              <div className="text-[14px] font-semibold mt-1 truncate">{sessionTitle(r)}</div>
              <div className={cx('text-[12px] mt-0.5', states[i] === 'complete' ? 'text-go' : states[i] === 'in_progress' ? 'text-accent-hi' : 'text-muted')}>
                {statusLabel(states[i]) || `${r.session.kind === 'night' ? 30 : r.session.durationMin} min`}
              </div>
            </button>
          ))}
        </div>
      )}

      {next ? (
        <button className={START_BTN} onClick={() => nav(`/session/${next.session.id}`)}>
          {states[nextIdx] === 'in_progress' ? 'Continue session' : next.session.slot === 'PM' ? 'Start night session' : 'Start session'}
          <ArrowRight size={18} />
        </button>
      ) : (
        <div className="mt-5 h-[54px] rounded-[16px] bg-[var(--tile-2)] flex items-center justify-center gap-2 text-[16px] font-semibold text-go">
          <Check size={18} /> Day complete
        </div>
      )}
      {next && !readiness && <CheckInLink />}
    </Hero>
  );
}

function SaturdayEvent({ refs }: { refs: SessionRef[] }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const r = refs.find((x) => x.session.kind === 'long')!;
  const w = r.session.workout!;
  const st = sessionState(ctx.state, r);
  const facts = [
    ['Time cap', w.capMin ? `${w.capMin} min` : '—'],
    ['Score', w.scoreLabel.replace(/^score: /i, '')],
    ['Target', w.target ? w.target.replace('Should land ', '').replace('.', '') : '—'],
  ];
  return (
    <Hero kicker={r.session.retest ? 'Saturday re-test' : 'Saturday event'} title={w.name} sub={w.format} ring={<WeekRing />}>
      <div className="mt-4 rounded-[16px] bg-[var(--tile-2)] divide-y divide-[var(--line)]">
        {w.lines.map((l) => (
          <div key={l} className="px-3.5 py-3 text-[15px] leading-snug">
            {l}
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-[14px] bg-[var(--tile-2)] px-3 py-2.5 min-w-0">
            <div className="text-[12px] text-muted">{k}</div>
            <div className="text-[14px] font-semibold mt-0.5 truncate">{v}</div>
          </div>
        ))}
      </div>
      <button className={START_BTN} onClick={() => nav(`/session/${r.session.id}`)}>
        {st === 'complete' ? (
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
      {st !== 'complete' && !ctx.state.readiness[ctx.today] && <CheckInLink />}
    </Hero>
  );
}

function RestDay() {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const tomorrow = sessionsOn(ctx.state, addDays(ctx.today, 1));
  return (
    <Hero kicker={weekLabel(ctx.week, ctx.deload)} title="Recovery day" sub="No session today. Rest days keep your streak alive." ring={<WeekRing />}>
      {tomorrow.length > 0 && (
        <div className="mt-4 rounded-[16px] bg-[var(--tile-2)] px-3.5 py-3">
          <div className="text-[12px] text-muted">Tomorrow</div>
          <div className="text-[15px] font-semibold mt-0.5">{tomorrow.map(sessionTitle).join(' + ')}</div>
        </div>
      )}
      {!ctx.state.readiness[ctx.today] && (
        <button className={START_BTN} onClick={() => nav('/checkin')}>
          Check in
        </button>
      )}
    </Hero>
  );
}

function Countdown({ days, start }: { days: number; start: string }) {
  const nav = useNavigate();
  return (
    <Hero kicker={isPersonalProgram() ? 'Block 1' : PROGRAM.name} title={`${days} ${days === 1 ? 'day' : 'days'} to go`} sub={`Day 1 is ${fmtShort(start)}.`}>
      <p className="text-[15px] text-muted mt-3 leading-relaxed">
        {isPersonalProgram() ? 'Enjoy the time away. No compensating before or after. The build runs on maintenance eating.' : 'Your program is set. Sleep well, eat well and show up on day 1 fresh.'}
      </p>
      <button className={START_BTN} onClick={() => nav('/week')}>
        Preview week 1 <ArrowRight size={18} />
      </button>
      <button className="w-full mt-2 h-10 text-[15px] font-medium text-muted" onClick={() => nav('/more/settings')}>
        Change start date
      </button>
    </Hero>
  );
}

function LockedWeek() {
  const nav = useNavigate();
  const def = isPersonalProgram();
  return (
    <Hero
      kicker={PROGRAM.name}
      title={def ? 'Block 1 done' : 'Program done'}
      sub={def ? `${LOCKED_LABEL}. Results are ready for block 2.` : `You finished ${PROGRAM.name}. Have the coach build what comes next.`}
    >
      <button className={START_BTN} onClick={() => nav(def ? '/review' : '/coach')}>
        {def ? 'Block review' : 'Build the next program'} <ArrowRight size={18} />
      </button>
    </Hero>
  );
}

/* ───────────────── stats ───────────────── */

function Stats() {
  const { state, today } = useTodayContext();
  const nav = useNavigate();
  const streak = planStreak(state);
  const cons = consistency(state);
  const lvl = levelFor(totalXp(state));
  const readiness = state.readiness[today];
  const dot = readiness?.state === 'GREEN' ? 'bg-go' : readiness?.state === 'YELLOW' ? 'bg-caution' : 'bg-stop';
  return (
    <div className="grid grid-cols-3 gap-3">
      <button className={cx(TILE, 'text-left')} onClick={() => nav('/more/achievements')}>
        <Flame size={18} className="text-accent-hi" />
        <div className="mono text-[26px] font-bold leading-none mt-3">{streak.current}</div>
        <div className="text-[12px] text-muted mt-1.5">{streak.current === 1 ? 'Day' : 'Days'} on plan</div>
      </button>
      <button className={cx(TILE, 'text-left')} onClick={() => nav('/progress')}>
        <Ring value={cons.score / 100} size={20} stroke={3.5} />
        <div className="mono text-[26px] font-bold leading-none mt-3">
          <Counter value={cons.score} />
          <span className="text-[15px] text-muted">%</span>
        </div>
        <div className="text-[12px] text-muted mt-1.5">Consistency</div>
      </button>
      {readiness ? (
        <button className={cx(TILE, 'text-left')} onClick={() => nav('/checkin')}>
          <span className={cx('block h-[18px] w-[18px] rounded-full', dot)} />
          <div className="text-[19px] font-bold leading-none mt-[15px]">{readiness.state === 'GREEN' ? 'Green' : readiness.state === 'YELLOW' ? 'Yellow' : 'Red'}</div>
          <div className="text-[12px] text-muted mt-1.5 leading-tight line-clamp-1">{READINESS_COPY[readiness.state].title}</div>
        </button>
      ) : (
        <button className={cx(TILE, 'text-left')} onClick={() => nav('/more/achievements')}>
          <div className="h-[18px] flex items-center">
            <div className="h-1.5 w-full rounded-full bg-[var(--tile-3)] overflow-hidden">
              <div className="h-full bg-accent rounded-full" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
            </div>
          </div>
          <div className="mono text-[26px] font-bold leading-none mt-3">L{lvl.index + 1}</div>
          <div className="text-[12px] text-muted mt-1.5 truncate">{lvl.name}</div>
        </button>
      )}
    </div>
  );
}

/* ───────────────── the week ───────────────── */

const DAY_LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function WeekCard() {
  const { state, week, start, today } = useTodayContext();
  const nav = useNavigate();
  const refs = weekSessions(week);
  if (!refs.length) return null;
  const monday = addDays(start, (week - 1) * 7);
  const days = DAY_LETTER.map((letter, i) => {
    const date = addDays(monday, i);
    const st = refs.filter((r) => plannedDate(state, r) === date).map((r) => sessionState(state, r));
    const done = st.length > 0 && st.every((s) => s === 'complete' || s === 'recovery');
    return { letter, date, count: st.length, done, missed: st.includes('missed'), isToday: date === today };
  });
  const handled = refs.filter((r) => ['complete', 'recovery'].includes(sessionState(state, r))).length;
  return (
    <button className={cx(TILE, 'w-full text-left')} onClick={() => nav('/week')}>
      <div className="flex items-baseline justify-between">
        <span className="text-[17px] font-semibold">This week</span>
        <span className="text-[13px] text-muted">
          {handled} of {refs.length} sessions
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1 mt-4">
        {days.map((d) => (
          <div key={d.date} className="flex flex-col items-center gap-2">
            <span className={cx('text-[12px]', d.isToday ? 'text-ink font-semibold' : 'text-muted')}>{d.letter}</span>
            <span
              className={cx(
                'h-9 w-9 rounded-full grid place-items-center text-[13px] font-semibold',
                d.done ? 'bg-go text-bg' : d.missed ? 'bg-caution/20 text-caution' : d.isToday ? 'bg-accent text-on-accent' : d.count ? 'bg-[var(--tile-3)] text-ink' : 'text-muted',
              )}
            >
              {d.done ? <Check size={16} strokeWidth={3} /> : d.count ? Number(d.date.slice(8)) : '–'}
            </span>
          </div>
        ))}
      </div>
    </button>
  );
}

/* ───────────────── progress ───────────────── */

function Spark({ s }: { s: KpiSummary }) {
  const v = s.points.map((p) => p.value);
  if (v.length < 2) return <span className="block h-6 w-16 shrink-0" />;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const xy = v.map((x, i) => [(i / (v.length - 1)) * 60 + 2, 22 - ((x - min) / span) * 18]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width="64" height="24" className="shrink-0" aria-hidden>
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent-hi)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.75" fill="var(--accent-hi)" />
    </svg>
  );
}

function Progressing() {
  const { state } = useTodayContext();
  const nav = useNavigate();
  const rows = KPI_DEFS.filter((d) => ['deadlift', 'pullup', 'bench', 'row2k'].includes(d.id)).map((d) => kpiSummary(state, d));
  const any = rows.some((r) => r.points.length);
  return (
    <button className={cx(TILE, 'w-full text-left')} onClick={() => nav('/progress')}>
      <div className="flex items-center justify-between">
        <span className="text-[17px] font-semibold">Strength</span>
        <ChevronRight size={18} className="text-muted" />
      </div>
      {!any ? (
        <p className="text-[14px] text-muted mt-2">Your first logged sets become the baseline.</p>
      ) : (
        <div className="mt-1 divide-y divide-[var(--line)]">
          {rows.map((r) => {
            const better = r.change === undefined || r.points.length < 2 || r.change === 0 ? undefined : r.change > 0 !== !!r.def.lowerBetter;
            return (
              <div key={r.def.id} className="flex items-center gap-3 py-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] truncate">{r.def.name.replace(/(\d)M\b/i, '$1 m')}</div>
                  <div className="text-[12px] text-muted mt-0.5">{r.points.length ? `Since week ${r.points[0].week}` : 'Not logged yet'}</div>
                </div>
                <Spark s={r} />
                <div className="w-[76px] text-right">
                  <div className="mono text-[15px] font-semibold">{r.current?.display ?? '—'}</div>
                  {better !== undefined && <div className={cx('text-[12px] mt-0.5', better ? 'text-go' : 'text-caution')}>{better ? 'Up' : 'Down'}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </button>
  );
}

function Focus({ refs }: { refs: SessionRef[] }) {
  const notes = refs.map((r) => r.session.coachNote ?? r.session.workout?.note).filter(Boolean) as string[];
  if (!notes.length) return null;
  return (
    <section className={TILE}>
      <div className="text-[17px] font-semibold">Focus today</div>
      <div className="mt-2 space-y-2.5">
        {notes.map((n) => (
          <p key={n} className="text-[15px] leading-relaxed text-ink/85">
            {n}
          </p>
        ))}
      </div>
    </section>
  );
}

function CoachCard() {
  const nav = useNavigate();
  const custom = !isPersonalProgram();
  return (
    <button className={cx(TILE, 'w-full flex items-center gap-3.5 text-left')} onClick={() => nav(custom ? '/coach/programs' : '/coach')}>
      <span className="h-11 w-11 rounded-full bg-accent/15 text-accent-hi grid place-items-center shrink-0">
        <Sparkles size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-semibold">AI coach</div>
        <div className="text-[13px] text-muted mt-0.5 truncate">{custom ? 'Your programs, or build a new one' : 'Hypertrophy, calisthenics, CrossFit, any sport'}</div>
      </div>
      <ChevronRight size={18} className="text-muted shrink-0" />
    </button>
  );
}
