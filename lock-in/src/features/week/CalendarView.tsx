import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx, Sheet } from '@/components/ui';
import { addDays, fmtShort, fromISO, monthLabel, toISO, type ISODate } from '@/domain/dates';
import { sessionState } from '@/domain/metrics';
import { sessionsOn, startDate, weekOf } from '@/domain/schedule';
import { PROGRAM } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import { sessionTitle } from '../home/mission';
import { MoveSheet } from './MoveSheet';

export function CalendarView() {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const base = fromISO(ctx.beforeStart ? ctx.start : ctx.today);
  const [ym, setYm] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const [day, setDay] = useState<ISODate | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  const first = new Date(ym.y, ym.m, 1, 12);
  const offset = (first.getDay() + 6) % 7; // Monday-first
  const gridStart = addDays(toISO(first), -offset);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const start = startDate(ctx.state);
  const end = addDays(start, PROGRAM.totalWeeks * 7 - 1);

  const shift = (d: number) => setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));

  return (
    <div className="px-4 pt-6">
      <div className="flex items-center justify-between px-1">
        <h2 className="display text-[40px]">{monthLabel(ym.y, ym.m)}</h2>
        <div className="flex gap-1.5">
          <button aria-label="Previous month" onClick={() => shift(-1)} className="h-10 w-10 rounded-xl border border-line-2 grid place-items-center">
            <ChevronLeft size={18} />
          </button>
          <button aria-label="Next month" onClick={() => shift(1)} className="h-10 w-10 rounded-xl border border-line-2 grid place-items-center">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 mt-4">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i} className="eyebrow text-center !text-[9.5px] pb-1">
            {d}
          </div>
        ))}
        {cells.map((d) => {
          const inMonth = fromISO(d).getMonth() === ym.m;
          const inProgram = d >= start && d <= end;
          const refs = sessionsOn(ctx.state, d);
          const states = refs.map((r) => sessionState(ctx.state, r));
          const w = weekOf(ctx.state, d);
          const isToday = d === ctx.today;
          return (
            <button
              key={d}
              onClick={() => setDay(d)}
              className={cx(
                'aspect-square rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors',
                !inMonth && 'opacity-30',
                isToday ? 'border-accent bg-accent-soft' : inProgram ? 'border-line bg-surface' : 'border-transparent',
                w === 4 && inProgram && !isToday && 'bg-accent-soft/30',
              )}
            >
              <span className={cx('mono text-[13px]', isToday && 'text-accent-hi font-semibold')}>{fromISO(d).getDate()}</span>
              <span className="flex gap-0.5 h-1.5">
                {states.map((s, i) => (
                  <span
                    key={i}
                    className={cx(
                      'h-1.5 w-1.5 rounded-full',
                      s === 'complete' ? 'bg-go' : s === 'recovery' ? 'bg-muted' : s === 'missed' ? 'bg-caution' : 'bg-ink/50',
                    )}
                  />
                ))}
                {inProgram && w > 4 && refs.length === 0 && <span className="h-1 w-1 rounded-full bg-dim/50" />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3 mt-4 px-1">
        {[
          ['bg-go', 'COMPLETE'],
          ['bg-ink/50', 'PLANNED'],
          ['bg-caution', 'NOT DONE'],
          ['bg-muted', 'RECOVERY'],
        ].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1.5 eyebrow !text-[9px]">
            <span className={cx('h-1.5 w-1.5 rounded-full', c)} />
            {l}
          </span>
        ))}
      </div>

      <Sheet open={!!day} onClose={() => setDay(null)} title={day ? `${fmtShort(day)} · WEEK ${weekOf(ctx.state, day)}` : ''}>
        {day && (
          <div className="space-y-2">
            {sessionsOn(ctx.state, day).length === 0 ? (
              <div className="py-4">
                <div className="display text-[28px] text-muted">{day >= start && day <= end && weekOf(ctx.state, day) > 4 ? 'LOCKED' : 'RECOVERY'}</div>
                <div className="eyebrow mt-1">{day >= start && day <= end && weekOf(ctx.state, day) > 4 ? 'PROGRAM NOT YET LOADED' : 'PART OF THE PROGRAM'}</div>
              </div>
            ) : (
              sessionsOn(ctx.state, day).map((r) => (
                <div key={r.session.id} className="card p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="eyebrow !text-[9.5px]">{r.session.slot}</div>
                    <div className="display-wide text-[14px] truncate">{sessionTitle(r)}</div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button className="btn btn-quiet" onClick={() => setMoving(r.session.id)}>
                      MOVE
                    </button>
                    <button className="btn btn-quiet !text-ink" onClick={() => nav(`/session/${r.session.id}`)}>
                      OPEN
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Sheet>
      <MoveSheet sessionId={moving} onClose={() => setMoving(null)} />
    </div>
  );
}
