import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cx, Eyebrow, Sheet } from '@/components/ui';
import { addDays, fmtShort, type ISODate } from '@/domain/dates';
import { defaultDate, moveWarnings, plannedDate, startDate, weekDates } from '@/domain/schedule';
import { findSession } from '@/program/program';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { sessionTitle } from '../home/mission';

/** Tap-to-reschedule with recovery-structure warnings and explicit override. */
export function MoveSheet({ sessionId, onClose, initialTarget }: { sessionId: string | null; onClose: () => void; initialTarget?: ISODate }) {
  const state = useAppState();
  const move = useStore((s) => s.moveSession);
  const [target, setTarget] = useState<ISODate | null>(initialTarget ?? null);
  useEffect(() => {
    setTarget(initialTarget ?? null);
  }, [sessionId, initialTarget]);
  const ref = sessionId ? findSession(sessionId) : undefined;
  if (!ref) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  const current = plannedDate(state, ref);
  const original = defaultDate(startDate(state), ref.week.number, ref.day.index);
  const days = Array.from(new Set([...weekDates(state, ref.week.number), ...Array.from({ length: 7 }, (_, i) => addDays(weekDates(state, ref.week.number)[6], i + 1))]));
  const warnings = target ? moveWarnings(state, ref.session.id, target) : [];

  const confirm = () => {
    if (!target) return;
    move(ref.session.id, target === original ? null : target);
    onClose();
  };

  return (
    <Sheet open={!!sessionId} onClose={onClose} title="Reschedule" tall>
      <div className="display text-[30px]">{sessionTitle(ref)}</div>
      <div className="mono text-[12px] text-muted mt-1">
        Week {ref.week.number} · Now {fmtShort(current)}
        {current !== original && ` · Planned ${fmtShort(original)}`}
      </div>
      <div className="grid grid-cols-4 gap-2 mt-5">
        {days.map((d) => (
          <button
            key={d}
            onClick={() => setTarget(d)}
            className={cx(
              'rounded-xl border px-2 py-2.5 text-left transition-colors',
              d === target ? 'border-accent bg-accent-soft' : d === current ? 'border-line-2 bg-surface-3' : 'border-line',
            )}
          >
            <div className="eyebrow !text-[12px]">{fmtShort(d).split(' ')[0]}</div>
            <div className="mono text-[13px] mt-0.5">{fmtShort(d).split(' ').slice(1).join(' ')}</div>
          </button>
        ))}
      </div>
      {target && target !== current && (
        <div className="mt-5">
          {warnings.length ? (
            <div className="rounded-xl border border-caution/40 bg-caution/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-caution">
                <AlertTriangle size={14} />
                <Eyebrow className="!text-caution">Recovery structure changes</Eyebrow>
              </div>
              {warnings.map((w) => (
                <p key={w} className="text-[13.5px] leading-relaxed">
                  {w}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted">No conflict with the programmed recovery spacing.</p>
          )}
          <button className={cx('btn w-full mt-4', warnings.length ? 'btn-ghost !text-caution' : 'btn-primary')} onClick={confirm}>
            {warnings.length ? 'Move anyway' : `Move to ${fmtShort(target)}`}
          </button>
        </div>
      )}
      {current !== original && (
        <button
          className="btn btn-quiet w-full mt-3"
          onClick={() => {
            move(ref.session.id, null);
            onClose();
          }}
        >
          Reset to planned day
        </button>
      )}
    </Sheet>
  );
}
