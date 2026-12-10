import { motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, GripVertical, Lock, Moon, Move, Sun } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { cx, Eyebrow, Segmented } from '@/components/ui';
import { fmtDayMonth, dowLabel, type ISODate } from '@/domain/dates';
import { sessionState, weekSummary, type SessionState } from '@/domain/metrics';
import { programDay, sessionsOn, weekDates, type SessionRef } from '@/domain/schedule';
import { getWeek, LOCKED_LABEL, PROGRAM, blockForWeek } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import { sessionTitle } from '../home/mission';
import { SPORTS, usualSportsOn } from '@/domain/extra';
import { CalendarView } from './CalendarView';
import { MoveSheet } from './MoveSheet';

const STATE_STYLE: Record<SessionState, { label: string; cls: string }> = {
  complete: { label: '✓ COMPLETE', cls: 'text-go' },
  recovery: { label: 'RECOVERY', cls: 'text-muted' },
  in_progress: { label: 'IN PROGRESS', cls: 'text-accent-hi' },
  missed: { label: 'NOT DONE', cls: 'text-caution' },
  today: { label: 'TODAY', cls: 'text-ink' },
  upcoming: { label: '', cls: 'text-dim' },
};

export default function WeekView() {
  const ctx = useTodayContext();
  const [params, setParams] = useSearchParams();
  const view = (params.get('v') as 'week' | 'month') ?? 'week';
  const initialWeek = Math.min(PROGRAM.totalWeeks, Math.max(1, ctx.week));
  const [week, setWeek] = useState(Number(params.get('w')) || initialWeek);
  const data = getWeek(week);

  return (
    <div className="pb-nav">
      <header className="pt-safe px-5">
        <Segmented
          className="mt-3"
          value={view}
          onChange={(v) => setParams({ v })}
          options={[
            { value: 'week', label: 'WEEK' },
            { value: 'month', label: 'CALENDAR' },
          ]}
        />
      </header>
      {view === 'month' ? (
        <CalendarView />
      ) : (
        <>
          <div className="px-5 pt-6 flex items-end justify-between">
            <div>
              <Eyebrow>
                BLOCK {blockForWeek(week).number} · {data ? blockForWeek(week).name : 'LOCKED'}
              </Eyebrow>
              <h1 className="display text-[52px] mt-2">WEEK {week}</h1>
              <div className={cx('display-wide text-[13px] mt-1', data?.deload ? 'text-accent-hi' : 'text-muted')}>
                {data ? (data.deload ? 'DELOAD + RE-TEST · ABSORB THE WORK.' : data.name) : LOCKED_LABEL}
              </div>
            </div>
            <div className="flex gap-1.5 pb-1">
              <button aria-label="Previous week" disabled={week <= 1} onClick={() => setWeek((w) => w - 1)} className="h-10 w-10 rounded-xl border border-line-2 grid place-items-center disabled:opacity-30">
                <ChevronLeft size={18} />
              </button>
              <button aria-label="Next week" disabled={week >= PROGRAM.totalWeeks} onClick={() => setWeek((w) => w + 1)} className="h-10 w-10 rounded-xl border border-line-2 grid place-items-center disabled:opacity-30">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          {data ? <WeekDays week={week} /> : <LockedWeekPanel week={week} />}
        </>
      )}
    </div>
  );
}

function LockedWeekPanel({ week }: { week: number }) {
  return (
    <div className="px-4 mt-6">
      <div className="card p-6 text-center">
        <Lock className="mx-auto text-dim" size={22} />
        <div className="display text-[26px] mt-4">{LOCKED_LABEL}</div>
        <p className="text-[13px] text-muted mt-3">
          Block {blockForWeek(week).number} programming loads from the next PDF. Block 1 results feed it.
        </p>
      </div>
    </div>
  );
}

function WeekDays({ week }: { week: number }) {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const [moving, setMoving] = useState<{ id: string; target?: ISODate } | null>(null);
  const [dragOver, setDragOver] = useState<ISODate | null>(null);
  const dates = weekDates(ctx.state, week);
  const sum = weekSummary(ctx.state, week);
  const data = getWeek(week)!;

  return (
    <div className="px-4 mt-5 space-y-2">
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[
          ['LIFTS', sum.lifts],
          ['ENGINE', sum.engine],
          ['LONG DAY', sum.long],
        ].map(([l, v]) => (
          <div key={l as string} className="card px-3 py-2.5">
            <Eyebrow className="!text-[9px]">{l as string}</Eyebrow>
            <div className="mono text-[18px] mt-0.5">
              {(v as { done: number }).done}
              <span className="text-dim"> / {(v as { total: number }).total}</span>
            </div>
          </div>
        ))}
      </div>
      {data.intro && <p className="text-[13px] text-muted leading-relaxed px-1 pb-2">{data.intro}</p>}

      {dates.map((date, i) => {
        const refs = sessionsOn(ctx.state, date);
        const tmpl = programDay(ctx.state, date);
        const isToday = date === ctx.today;
        const rest = refs.length === 0;
        return (
          <motion.div
            key={date}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(date);
            }}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(null);
              const id = e.dataTransfer.getData('text/session');
              if (id) setMoving({ id, target: date });
            }}
            className={cx(
              'rounded-[18px] border transition-colors',
              isToday ? 'border-accent/60 bg-accent-soft/40' : rest ? 'border-line border-dashed bg-transparent' : 'card',
              dragOver === date && '!border-accent !bg-accent-soft',
            )}
          >
            <div className="flex items-stretch">
              <div className="w-[64px] shrink-0 py-3.5 pl-4">
                <div className={cx('display text-[22px]', isToday ? 'text-accent-hi' : rest ? 'text-dim' : 'text-ink')}>{dowLabel(date)}</div>
                <div className="mono text-[10.5px] text-muted mt-0.5">{fmtDayMonth(date)}</div>
              </div>
              <div className="flex-1 min-w-0 py-2 pr-2">
                {rest ? (
                  <div className="py-1.5">
                    <div className="display-wide text-[12.5px] text-muted">RECOVERY</div>
                    <div className="eyebrow !text-[9px] mt-0.5 !text-dim">PART OF THE PROGRAM</div>
                    {tmpl && tmpl.focus !== 'OFF' && <div className="eyebrow !text-[9px] mt-1 !text-caution">{tmpl.title.toUpperCase()} MOVED</div>}
                  </div>
                ) : (
                  refs.map((r) => <SessionRow key={r.session.id} r={r} onOpen={() => nav(`/session/${r.session.id}`)} onMove={() => setMoving({ id: r.session.id })} />)
                )}
                <ExtraChips date={date} />
              </div>
            </div>
          </motion.div>
        );
      })}
      <p className="eyebrow !text-[9.5px] !text-dim text-center pt-3">TAP ⇄ TO RESCHEDULE · DRAG ON DESKTOP</p>
      <MoveSheet sessionId={moving?.id ?? null} initialTarget={moving?.target} onClose={() => setMoving(null)} />
    </div>
  );
}

function ExtraChips({ date }: { date: ISODate }) {
  const { state } = useTodayContext();
  const logged = state.extras?.[date] ?? [];
  const usual = usualSportsOn(state, date).filter((s) => !logged.some((a) => a.sport === s));
  if (!logged.length && !usual.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 px-2 pb-1.5 pt-0.5">
      {logged.map((a) => (
        <span key={a.id} className="chip !h-5 !text-[9px] !text-ink !border-white/25">
          + {SPORTS[a.sport].label} · {a.minutes}′ · RPE {a.rpe}
        </span>
      ))}
      {usual.map((s) => (
        <span key={s} className="chip !h-5 !text-[9px] border-dashed">
          {SPORTS[s].label} · USUAL
        </span>
      ))}
    </div>
  );
}

function SessionRow({ r, onOpen, onMove }: { r: SessionRef; onOpen: () => void; onMove: () => void }) {
  const { state } = useTodayContext();
  const st = sessionState(state, r);
  const style = STATE_STYLE[st];
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/session', r.session.id)}
      className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/[0.03] cursor-pointer group"
    >
      <GripVertical size={14} className="text-dim hidden md:block opacity-0 group-hover:opacity-100" />
      <button onClick={onOpen} className="flex-1 min-w-0 text-left flex items-center gap-2.5">
        <span className={cx('h-7 w-7 shrink-0 rounded-lg grid place-items-center', st === 'complete' ? 'bg-go/15 text-go' : 'bg-surface-3 text-muted')}>
          {st === 'complete' ? <Check size={14} /> : r.session.slot === 'PM' ? <Moon size={13} /> : r.session.kind === 'long' ? <span className="mono text-[10px]">SAT</span> : <Sun size={13} />}
        </span>
        <span className="min-w-0">
          <span className="block display-wide text-[12.5px] truncate">
            {r.session.slot === 'PM' && <span className="text-muted">PM · </span>}
            {sessionTitle(r)}
            {r.session.retest && <span className="text-accent-hi"> ★</span>}
          </span>
          <span className={cx('block eyebrow !text-[9px] mt-0.5', style.cls)}>
            {style.label || `${r.session.kind === 'long' ? '45–60' : r.session.durationMin} MIN`}
          </span>
        </span>
      </button>
      <button aria-label="Reschedule" onClick={onMove} className="h-9 w-9 grid place-items-center rounded-lg text-dim hover:text-ink">
        <Move size={14} />
      </button>
    </div>
  );
}
