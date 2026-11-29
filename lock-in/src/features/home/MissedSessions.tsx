import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Card, Eyebrow } from '@/components/ui';
import { fmtShort } from '@/domain/dates';
import { sessionState } from '@/domain/metrics';
import { plannedDate, weekSessions } from '@/domain/schedule';
import { useTodayContext } from '@/store/hooks';
import { MoveSheet } from '../week/MoveSheet';
import { sessionTitle } from './mission';

/** Sessions earlier this week that were neither completed nor recovered. */
export function MissedSessions() {
  const { state, week } = useTodayContext();
  const [moving, setMoving] = useState<string | null>(null);
  const nav = useNavigate();
  const missed = weekSessions(week).filter((r) => sessionState(state, r) === 'missed');
  if (!missed.length) return null;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-caution">
        <AlertTriangle size={14} />
        <Eyebrow className="!text-caution">NOT YET DONE THIS WEEK</Eyebrow>
      </div>
      <div className="mt-2 divide-y divide-line">
        {missed.map((r) => (
          <div key={r.session.id} className="flex items-center justify-between py-2.5">
            <div>
              <div className="display-wide text-[12.5px]">{sessionTitle(r)}</div>
              <div className="eyebrow !text-[9.5px] mt-0.5">PLANNED {fmtShort(plannedDate(state, r))}</div>
            </div>
            <div className="flex gap-1.5">
              <button className="btn-quiet btn !h-9 !px-3 !text-[11px] !text-ink whitespace-nowrap" onClick={() => nav(`/session/${r.session.id}`)}>
                LOG IT
              </button>
              <button className="btn-quiet btn !h-9 !px-3 !text-[11px] whitespace-nowrap" onClick={() => setMoving(r.session.id)}>
                MOVE
              </button>
            </div>
          </div>
        ))}
      </div>
      <MoveSheet sessionId={moving} onClose={() => setMoving(null)} />
    </Card>
  );
}
