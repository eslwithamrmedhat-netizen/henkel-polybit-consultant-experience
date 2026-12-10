import { motion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, Lock, Moon, Sparkles, Sun, Timer as TimerIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, Counter, cx, Eyebrow, Ring, TrendMark } from '@/components/ui';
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
import { missionLine, objectives, sessionTitle } from './mission';
import { MissedSessions } from './MissedSessions';
import { RecoveryChoice } from './RecoveryChoice';

const fade = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.04 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
});

export default function Home() {
  const ctx = useTodayContext();
  const { state, today, week, dayIdx, beforeStart, sessions, template, deload } = ctx;
  const nav = useNavigate();
  const readiness = state.readiness[today];
  const streak = planStreak(state);
  const cons = consistency(state);
  const xp = totalXp(state);
  const lvl = levelFor(xp);
  const pendingReview = pendingWeekReview(state);

  const dayTitle = template?.title.replace(' · ', ' — ').toUpperCase() ?? '';
  const isRest = !beforeStart && !ctx.afterLoaded && sessions.length === 0;
  const isSaturday = sessions.some((s) => s.session.kind === 'long');

  return (
    <div className="pb-nav">
      {/* top bar */}
      <div className="pt-safe px-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)]" />
          <span className="mono text-[11px] tracking-[0.3em] text-ink">LOCK IN</span>
        </div>
        <div className="flex items-center gap-2">
        <button aria-label="Timer" onClick={() => nav('/timer')} className="h-8 w-8 grid place-items-center rounded-full border border-line-2 text-muted">
          <TimerIcon size={14} />
        </button>
        {!beforeStart && (
          <button onClick={() => nav('/more/achievements')} className="chip !text-ink">
            <span className="text-accent">●</span> {streak.current} {streak.current === 1 ? 'DAY' : 'DAYS'} ON PLAN
          </button>
        )}
        </div>
      </div>

      {/* hero */}
      <motion.section {...fade(0)} className="px-5 pt-7">
        {beforeStart ? (
          <>
            <Eyebrow>{fmtShort(today)} · {isDefaultProgram() ? 'RETURN → BUILD' : 'NEXT PROGRAM'}</Eyebrow>
            <h1 className="display text-[64px] mt-3">LOCK IN</h1>
            <div className="display-wide text-[13px] text-muted mt-2">{PROGRAM.name}</div>
          </>
        ) : ctx.afterLoaded ? (
          <>
            <Eyebrow>
              WEEK {Math.min(week, PROGRAM.totalWeeks)} · {fmtShort(today)}
            </Eyebrow>
            <h1 className="display text-[58px] mt-3">LOCK IN</h1>
            <div className="display-wide text-[13px] text-muted mt-2">{PROGRAM.name}</div>
          </>
        ) : deload ? (
          <>
            <Eyebrow>
              WEEK {week} · DAY {dayIdx} · {fmtShort(today)}
            </Eyebrow>
            <h1 className="display text-[58px] mt-3">DELOAD WEEK</h1>
            <div className="display-wide text-[13px] text-accent-hi mt-2">ABSORB THE WORK.</div>
            {dayTitle && <div className="display text-[26px] text-muted mt-4">{dayTitle}</div>}
          </>
        ) : (
          <>
            <Eyebrow>LOCK IN · {fmtShort(today)}</Eyebrow>
            <div className="display text-[22px] text-muted mt-3">
              WEEK {week} · DAY {dayIdx}
            </div>
            <h1 className="display text-[62px] mt-1">{isRest ? 'RECOVERY' : dayTitle}</h1>
          </>
        )}
      </motion.section>

      {state.settings.affirmations !== false && (
        <motion.p {...fade(1)} className="px-5 mt-4 text-[13.5px] text-muted leading-snug">
          <span className="text-accent">— </span>
          {affirmation(affirmationContext(beforeStart, deload, isRest, isSaturday, week), today)}
        </motion.p>
      )}

      <div className="px-4 mt-6 space-y-3">
        {!beforeStart && <FollowUps />}
        {pendingReview && (
          <motion.div {...fade(1)}>
            <Card className="p-4 flex items-center justify-between !border-accent/40" onClick={() => nav(`/week-complete/${pendingReview}`)}>
              <div>
                <Eyebrow className="!text-accent-hi">WEEK {pendingReview} COMPLETE</Eyebrow>
                <div className="display text-[22px] mt-1">SEE THE WEEK</div>
              </div>
              <ArrowRight className="text-accent-hi" />
            </Card>
          </motion.div>
        )}

        <motion.div {...fade(2)}>
          {beforeStart ? (
            <Countdown days={ctx.daysUntilStart} start={ctx.start} />
          ) : ctx.afterLoaded ? (
            <LockedWeek week={week} />
          ) : isRest ? (
            <RestDay />
          ) : isSaturday ? (
            <SaturdayEvent refs={sessions} />
          ) : (
            <Mission refs={sessions} />
          )}
        </motion.div>

        {!beforeStart && !ctx.afterLoaded && <MissedSessions />}
        {!beforeStart && !ctx.afterLoaded && <WeekStrip />}
        {!beforeStart && <ExtraToday date={today} title="EXTRA TODAY" compact />}
        <ReminderPrompt />

        {/* readiness */}
        {!beforeStart && (
          <motion.div {...fade(3)}>
            {readiness ? (
              <Card className="p-4" onClick={() => nav('/checkin')}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Eyebrow>READINESS</Eyebrow>
                    <div className="flex items-center gap-2.5 mt-2">
                      <span className={cx('h-2.5 w-2.5 rounded-full', readiness.state === 'GREEN' ? 'bg-go' : readiness.state === 'YELLOW' ? 'bg-caution' : 'bg-stop')} />
                      <span className="display text-[24px]">{readiness.state}</span>
                    </div>
                    <div className="display-wide text-[11.5px] mt-1.5 text-ink/90">{READINESS_COPY[readiness.state].title}</div>
                  </div>
                  <span className="eyebrow">EDIT</span>
                </div>
                {readiness.state === 'RED' && sessions.length > 0 && <RecoveryChoice refs={sessions} />}
              </Card>
            ) : null}
          </motion.div>
        )}

        {!beforeStart && (
          <motion.div {...fade(3)}>
            <DeviceCard date={today} compact />
          </motion.div>
        )}

        {/* stats strip */}
        <motion.div {...fade(4)} className="grid grid-cols-3 gap-3">
          <Card className="p-3.5 flex flex-col items-center text-center" onClick={() => nav('/journey')}>
            <Ring value={Math.max(0, Math.min(PROGRAM.totalWeeks, week - (beforeStart ? 1 : 0))) / PROGRAM.totalWeeks} size={58}>
              <span className="mono text-[13px]">{beforeStart ? 0 : Math.min(week, PROGRAM.totalWeeks)}</span>
            </Ring>
            <Eyebrow className="mt-2 !text-[9.5px]">WEEK / {PROGRAM.totalWeeks}</Eyebrow>
          </Card>
          <Card className="p-3.5 flex flex-col items-center text-center" onClick={() => nav('/progress')}>
            <Ring value={cons.score / 100} size={58} color="var(--text)">
              <span className="mono text-[13px]">
                <Counter value={cons.score} />
              </span>
            </Ring>
            <Eyebrow className="mt-2 !text-[9.5px]">CONSISTENCY</Eyebrow>
          </Card>
          <Card className="p-3.5 flex flex-col items-center text-center" onClick={() => nav('/more/achievements')}>
            <Ring value={lvl.progress} size={58} color="var(--accent)">
              <span className="mono text-[11px]">{lvl.index + 1}</span>
            </Ring>
            <Eyebrow className="mt-2 !text-[9.5px] truncate max-w-full">{lvl.name}</Eyebrow>
          </Card>
        </motion.div>

        {/* progressing? */}
        {!beforeStart && <Progressing />}

        {/* focus */}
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
    <Card className="p-4 flex items-center justify-between gap-3" onClick={() => nav(custom ? '/coach/programs' : '/coach')}>
      <div className="flex items-center gap-3 min-w-0">
        <span className="h-10 w-10 rounded-[12px] bg-accent-soft grid place-items-center shrink-0">
          <Sparkles size={18} className="text-accent-hi" />
        </span>
        <div className="min-w-0">
          <div className="display-wide text-[13px]">AI COACH</div>
          <div className="eyebrow !text-[9.5px] mt-0.5 truncate">{custom ? 'YOUR PROGRAMS · BUILD A NEW ONE' : 'HYPERTROPHY · CALISTHENICS · CROSSFIT · ANY SPORT'}</div>
        </div>
      </div>
      <ArrowRight size={16} className="text-dim shrink-0" />
    </Card>
  );
}

/* ───────────────── mission ───────────────── */

function statusLabel(s: SessionState) {
  switch (s) {
    case 'complete':
      return { text: 'COMPLETE', cls: 'text-go' };
    case 'recovery':
      return { text: 'RECOVERY CHOSEN', cls: 'text-muted' };
    case 'in_progress':
      return { text: 'IN PROGRESS', cls: 'text-accent-hi' };
    default:
      return { text: 'NOT STARTED', cls: 'text-dim' };
  }
}

function Mission({ refs }: { refs: SessionRef[] }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const states = refs.map((r) => sessionState(ctx.state, r));
  const next = refs.find((_, i) => states[i] !== 'complete' && states[i] !== 'recovery');
  const allDone = !next;
  const readiness = ctx.state.readiness[ctx.today];
  const obj = objectives(refs);

  return (
    <Card className="p-5 overflow-hidden relative">
      <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/10 blur-3xl pointer-events-none" />
      <Eyebrow className="!text-accent-hi">TODAY’S MISSION</Eyebrow>
      <div className="display text-[30px] mt-2 leading-[0.95]">
        {missionLine(refs).map((l, i) => (
          <div key={i}>
            {i > 0 && <span className="text-accent">+ </span>}
            {l}
          </div>
        ))}
      </div>

      {obj.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5">
          {obj.map((o) => (
            <div key={o} className="display-wide text-[10.5px] text-muted flex items-center gap-2 min-w-0">
              <span className="h-px w-3 bg-accent shrink-0" />
              <span className="truncate">{o}</span>
            </div>
          ))}
        </div>
      )}

      {refs.length > 1 && (
        <div className="mt-5 divide-y divide-line border-y border-line">
          {refs.map((r, i) => {
            const st = statusLabel(states[i]);
            return (
              <button key={r.session.id} onClick={() => nav(`/session/${r.session.id}`)} className="w-full flex items-center justify-between py-3 text-left">
                <div className="flex items-center gap-3">
                  {r.session.slot === 'AM' ? <Sun size={15} className="text-muted" /> : <Moon size={15} className="text-muted" />}
                  <div>
                    <div className="eyebrow !text-[9.5px]">{r.session.slot}</div>
                    <div className="display-wide text-[13px]">{sessionTitle(r)}</div>
                  </div>
                </div>
                <div className={cx('eyebrow flex items-center gap-1.5', st.cls)}>
                  {states[i] === 'complete' && <Check size={12} />}
                  {st.text}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-5 grid gap-2.5">
        {allDone ? (
          <div className="btn btn-ghost w-full !text-go">
            <Check size={18} /> MISSION COMPLETE
          </div>
        ) : (
          <button className="btn btn-primary w-full" onClick={() => nav(`/session/${next!.session.id}`)}>
            {states[refs.indexOf(next!)] === 'in_progress' ? 'CONTINUE SESSION' : next!.session.slot === 'PM' ? 'START NIGHT SESSION' : 'START SESSION'}
            <ArrowRight size={18} />
          </button>
        )}
        {!readiness && (
          <button className="btn btn-ghost w-full" onClick={() => nav('/checkin')}>
            CHECK IN <span className="mono text-[11px] text-muted">15 SEC</span>
          </button>
        )}
      </div>
    </Card>
  );
}

function SaturdayEvent({ refs }: { refs: SessionRef[] }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const r = refs.find((x) => x.session.kind === 'long')!;
  const w = r.session.workout!;
  const st = sessionState(ctx.state, r);
  const done = st === 'complete';
  return (
    <div className="relative overflow-hidden rounded-[22px] border border-line-2 bg-[radial-gradient(120%_80%_at_100%_0%,var(--accent-soft),transparent_60%),linear-gradient(180deg,#141416,#0b0b0d)] p-5">
      <div className="absolute inset-0 opacity-[0.07] bg-[repeating-linear-gradient(135deg,#fff_0_1px,transparent_1px_14px)] pointer-events-none" />
      <div className="relative">
        <Eyebrow className="!text-accent-hi">{r.session.retest ? 'SATURDAY · RE-TEST' : 'SATURDAY EVENT'}</Eyebrow>
        <div className="mono text-[10.5px] tracking-[0.08em] uppercase text-muted mt-1.5">{r.session.flavor}</div>
        <h2 className="display text-[64px] mt-4 leading-[0.85]">{w.name}</h2>
        <div className="mono text-[12px] text-muted mt-3">{w.format}</div>
        <div className="mt-5 space-y-1.5">
          {w.lines.map((l) => (
            <div key={l} className="text-[14px] text-ink/90">
              {l}
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <div>
            <Eyebrow className="!text-[9.5px]">TIME CAP</Eyebrow>
            <div className="mono text-[15px] mt-1">{w.capMin ? `${w.capMin}:00` : '—'}</div>
          </div>
          <div>
            <Eyebrow className="!text-[9.5px]">SCORE</Eyebrow>
            <div className="mono text-[12px] mt-1 uppercase">{w.scoreLabel.replace('SCORE: ', '')}</div>
          </div>
          <div>
            <Eyebrow className="!text-[9.5px]">TARGET</Eyebrow>
            <div className="mono text-[12px] mt-1">{w.target ? w.target.replace('Should land ', '').replace('.', '') : 'BASELINE'}</div>
          </div>
        </div>
        <button className={cx('btn w-full mt-5', done ? 'btn-ghost' : 'btn-primary')} onClick={() => nav(`/session/${r.session.id}`)}>
          {done ? (
            <>
              <Check size={18} /> MISSION COMPLETE — VIEW
            </>
          ) : st === 'in_progress' ? (
            'CONTINUE EVENT'
          ) : (
            <>
              START EVENT <ArrowRight size={18} />
            </>
          )}
        </button>
        {!ctx.state.readiness[ctx.today] && (
          <button className="btn btn-ghost w-full mt-2.5" onClick={() => nav('/checkin')}>
            CHECK IN
          </button>
        )}
      </div>
    </div>
  );
}

function RestDay() {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const tomorrow = sessionsOn(ctx.state, addDays(ctx.today, 1));
  return (
    <Card className="p-5">
      <Eyebrow>SCHEDULED</Eyebrow>
      <div className="display text-[40px] mt-2">RECOVERY</div>
      <div className="display-wide text-[12px] text-accent-hi mt-1">PART OF THE PROGRAM</div>
      <p className="text-[14px] text-muted mt-4 leading-relaxed">
        No session today. Rest days keep your streak alive — this is where the work gets absorbed.
      </p>
      {tomorrow.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <Eyebrow>TOMORROW</Eyebrow>
          <div className="display-wide text-[14px] mt-1.5">{tomorrow.map(sessionTitle).join(' + ')}</div>
        </div>
      )}
      {!ctx.state.readiness[ctx.today] && (
        <button className="btn btn-ghost w-full mt-5" onClick={() => nav('/checkin')}>
          CHECK IN
        </button>
      )}
    </Card>
  );
}

function Countdown({ days, start }: { days: number; start: string }) {
  const nav = useNavigate();
  return (
    <Card className="p-5 relative overflow-hidden">
      <div className="absolute -right-10 -bottom-10 h-44 w-44 rounded-full bg-accent/10 blur-3xl" />
      <Eyebrow className="!text-accent-hi">DAYS UNTIL LOCK IN</Eyebrow>
      <div className="flex items-end gap-3 mt-2">
        <Counter value={days} className="text-[96px] leading-none font-semibold tracking-tight" />
        <div className="pb-4 eyebrow">{days === 1 ? 'DAY' : 'DAYS'}</div>
      </div>
      <div className="mt-2 display-wide text-[13px]">{isDefaultProgram() ? 'BLOCK 1' : PROGRAM.name} · DAY 1 · {fmtShort(start)}</div>
      <p className="text-[13.5px] text-muted mt-3 leading-relaxed">
        {isDefaultProgram()
          ? 'Enjoy the time away. No compensating before or after — the build runs on maintenance eating.'
          : 'Your program is set. Sleep well, eat well and show up on day 1 fresh.'}
      </p>
      <div className="grid grid-cols-2 gap-2.5 mt-5">
        <button className="btn btn-ghost !text-[12px]" onClick={() => nav('/week')}>
          PREVIEW WEEK 1
        </button>
        <button className="btn btn-ghost !text-[12px]" onClick={() => nav('/more/settings')}>
          CHANGE DATE
        </button>
      </div>
    </Card>
  );
}

function LockedWeek({ week }: { week: number }) {
  const nav = useNavigate();
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-muted">
        <Lock size={14} />
        <Eyebrow>WEEK {Math.min(week, PROGRAM.totalWeeks)}</Eyebrow>
      </div>
      {isDefaultProgram() ? (
        <>
          <div className="display text-[34px] mt-3 leading-[0.95]">{LOCKED_LABEL}</div>
          <p className="text-[14px] text-muted mt-3">Block 1 is complete. Results are ready for Block 2.</p>
          <button className="btn btn-primary w-full mt-5" onClick={() => nav('/review')}>
            BLOCK REVIEW <ArrowRight size={18} />
          </button>
        </>
      ) : (
        <>
          <div className="display text-[34px] mt-3 leading-[0.95]">PROGRAM COMPLETE</div>
          <p className="text-[14px] text-muted mt-3">You finished {PROGRAM.name}. Have the coach build what comes next.</p>
          <button className="btn btn-primary w-full mt-5" onClick={() => nav('/coach')}>
            BUILD THE NEXT PROGRAM <ArrowRight size={18} />
          </button>
        </>
      )}
    </Card>
  );
}

/* ───────────────── progressing / focus ───────────────── */

function Progressing() {
  const { state } = useTodayContext();
  const nav = useNavigate();
  const rows = KPI_DEFS.filter((d) => ['deadlift', 'pullup', 'bench', 'row2k'].includes(d.id)).map((d) => kpiSummary(state, d));
  const any = rows.some((r) => r.points.length);
  return (
    <Card className="p-4" onClick={() => nav('/progress')}>
      <div className="flex items-center justify-between">
        <Eyebrow>AM I PROGRESSING?</Eyebrow>
        <ChevronRight size={16} className="text-dim" />
      </div>
      {!any ? (
        <p className="text-[13px] text-muted mt-3">Your first logged sets become the baseline.</p>
      ) : (
        <div className="mt-3 divide-y divide-line">
          {rows.map((r) => (
            <div key={r.def.id} className="flex items-center justify-between py-2.5">
              <span className="display-wide text-[11.5px]">{r.def.name}</span>
              <span className="flex items-center gap-2 mono text-[13px]">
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
    </Card>
  );
}

function Focus({ refs }: { refs: SessionRef[] }) {
  const notes = refs.map((r) => r.session.coachNote ?? r.session.workout?.note).filter(Boolean) as string[];
  if (!notes.length) return null;
  return (
    <Card className="p-4">
      <Eyebrow>FOCUS</Eyebrow>
      <div className="mt-3 space-y-3">
        {notes.map((n) => (
          <p key={n} className="text-[14px] leading-relaxed text-ink/90 rule-red pl-3">
            {n}
          </p>
        ))}
      </div>
      <div className="eyebrow !text-[9px] mt-3 !text-dim">FROM THE PROGRAM</div>
    </Card>
  );
}
