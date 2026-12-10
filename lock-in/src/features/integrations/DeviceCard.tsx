import { HeartPulse } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow, Ring } from '@/components/ui';
import { deviceSnapshot, whoopZone } from '@/domain/devices';
import type { ISODate } from '@/domain/dates';
import { useAppState } from '@/store/hooks';

const zoneColor = (z?: string) => (z === 'GREEN' ? 'var(--go)' : z === 'YELLOW' ? 'var(--caution)' : z === 'RED' ? 'var(--stop)' : 'var(--dim)');

/** Today's numbers from WHOOP and Apple Health (Garmin Instinct). */
export function DeviceCard({ date, compact }: { date: ISODate; compact?: boolean }) {
  const state = useAppState();
  const nav = useNavigate();
  const d = state.devices[date];
  const snap = deviceSnapshot(state, date);
  const anyEnabled = state.integrations.whoop?.enabled || state.integrations.health?.enabled;
  if (!anyEnabled) return null;
  if (!d || !snap)
    return (
      <Card className="p-4" onClick={() => nav('/more/devices')}>
        <Eyebrow>From your devices</Eyebrow>
        <p className="text-[13px] text-muted mt-2">No data for today yet. Open WHOOP / Garmin Connect so they sync, then pull to refresh here.</p>
      </Card>
    );
  const w = d.whoop;
  const h = d.health;
  const stats: [string, string, string?][] = [];
  if (w?.hrvRmssd !== undefined) stats.push(['HRV', `${Math.round(w.hrvRmssd)}`, 'ms · WHOOP']);
  else if (h?.hrvSDNN !== undefined) stats.push(['HRV', `${Math.round(h.hrvSDNN)}`, 'ms SDNN']);
  if (snap.restingHR !== undefined) stats.push(['RHR', `${Math.round(snap.restingHR)}`, h?.restingHR !== undefined ? (h.restingHRSources?.[0] ?? 'HEALTH') : 'WHOOP']);
  if (snap.sleepHours !== undefined) stats.push(['SLEEP', `${snap.sleepHours.toFixed(1)}h`, w?.sleepHours !== undefined ? 'WHOOP' : (h?.sleepSource ?? 'HEALTH')]);
  if (w?.strain !== undefined) stats.push(['STRAIN', w.strain.toFixed(1), 'WHOOP']);
  return (
    <Card className="p-4" onClick={compact ? () => nav('/more/devices') : undefined}>
      <div className="flex items-center justify-between">
        <Eyebrow className="flex items-center gap-1.5">
          <HeartPulse size={12} /> From your devices
        </Eyebrow>
        {snap.zone && <span className="chip" style={{ color: zoneColor(snap.zone), borderColor: zoneColor(snap.zone) }}>{snap.zone === 'GREEN' ? 'No flags' : 'Caution'}</span>}
      </div>
      <div className="flex items-center gap-4 mt-3">
        {w?.recovery !== undefined && (
          <Ring value={w.recovery / 100} size={68} stroke={5} color={zoneColor(whoopZone(w.recovery))}>
            <div className="text-center">
              <div className="mono text-[16px] leading-none">{Math.round(w.recovery)}%</div>
              <div className="eyebrow !text-[7.5px] mt-0.5">Recovery</div>
            </div>
          </Ring>
        )}
        <div className={cx('grid gap-x-4 gap-y-2 flex-1', stats.length > 2 ? 'grid-cols-2' : 'grid-cols-1')}>
          {stats.map(([l, v, s]) => (
            <div key={l}>
              <div className="eyebrow !text-[12px]">{l}</div>
              <div className="mono text-[17px] leading-tight">{v}</div>
              <div className="eyebrow !text-[12px] !text-dim truncate">{s}</div>
            </div>
          ))}
        </div>
      </div>
      {!compact && snap.reasons.length > 0 && snap.zone !== 'GREEN' && (
        <div className="mt-3 border-t border-line pt-3 space-y-1">
          {snap.reasons.map((r) => (
            <div key={r} className="text-[12.5px] text-caution">
              • {r}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
