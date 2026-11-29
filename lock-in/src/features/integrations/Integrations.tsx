import { Apple, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { addDays, fmtShort } from '@/domain/dates';
import { todayISO } from '@/domain/schedule';
import { healthAvailable, requestHealthAccess, WORKOUT_TYPES } from '@/native/health';
import { isNative } from '@/native/platform';
import { syncDevices } from '@/native/sync';
import { disconnectWhoop, getWhoopCreds, setWhoopCreds, startWhoopLogin, WHOOP_REDIRECT, whoopConnected } from '@/native/whoop';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { DeviceCard } from './DeviceCard';

export default function Integrations() {
  const state = useAppState();
  const setIntegration = useStore((s) => s.setIntegration);
  const native = isNative();
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [whoopOn, setWhoopOn] = useState(false);
  const [creds, setCreds] = useState({ clientId: '', clientSecret: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const today = todayISO(state);

  useEffect(() => {
    healthAvailable().then(setHealthOk);
    whoopConnected().then(setWhoopOn);
    getWhoopCreds().then((c) => c && setCreds(c));
  }, [state.integrations.whoop?.lastSync]);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="READINESS INPUTS" title="DEVICES" />
      <div className="px-4 space-y-3">
        {!native && (
          <Card className="p-4 !border-caution/40">
            <p className="text-[13.5px] leading-relaxed">
              WHOOP and Apple Health connect in the <b>LOCK IN iOS app</b>. The web version can’t read Apple Health, and WHOOP sign-in returns to the app.
            </p>
          </Card>
        )}

        <DeviceCard date={today} />

        {/* Apple Health */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Apple size={16} />
              <span className="display-wide text-[14px]">APPLE HEALTH</span>
            </div>
            <Status on={!!state.integrations.health?.enabled} />
          </div>
          <p className="text-[13px] text-muted mt-2 leading-relaxed">
            Your <b className="text-ink">Garmin Instinct</b> reaches LOCK IN through Apple Health: in Garmin Connect → Settings → Connected Apps → Apple Health, switch it on. LOCK IN reads resting HR, HRV, sleep, workouts and body mass — read-only.
          </p>
          {state.integrations.health?.error && <p className="mono text-[11.5px] text-stop mt-2">{state.integrations.health.error}</p>}
          <button
            className={cx('btn w-full mt-4', state.integrations.health?.enabled ? 'btn-ghost' : 'btn-primary', (!native || healthOk === false) && 'opacity-40 pointer-events-none')}
            onClick={() =>
              run('health', async () => {
                await requestHealthAccess();
                setIntegration('health', { enabled: true });
                await syncDevices(30);
              })
            }
          >
            {busy === 'health' ? 'CONNECTING…' : state.integrations.health?.enabled ? 'RE-CHECK PERMISSIONS' : 'CONNECT APPLE HEALTH'}
          </button>
          {state.integrations.health?.enabled && (
            <button className="btn btn-quiet w-full mt-2" onClick={() => setIntegration('health', { enabled: false })}>
              DISCONNECT
            </button>
          )}
          <p className="text-[11.5px] text-dim mt-3">If nothing shows up: iPhone Settings → Health → Data Access & Devices → LOCK IN → turn categories on.</p>
        </Card>

        {/* WHOOP */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="display-wide text-[14px]">WHOOP</span>
            <Status on={whoopOn && !!state.integrations.whoop?.enabled} />
          </div>
          <p className="text-[13px] text-muted mt-2 leading-relaxed">
            Recovery %, HRV and sleep performance come from WHOOP’s official API (they aren’t in Apple Health). One-time setup: create a free app at developer.whoop.com, set its redirect URL to <span className="mono text-ink">{WHOOP_REDIRECT}</span>, then paste its Client ID and Secret here. They stay on this phone and are never included in exports.
          </p>
          <a href="https://developer.whoop.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 eyebrow !text-accent-hi">
            DEVELOPER.WHOOP.COM <ExternalLink size={11} />
          </a>
          {!whoopOn && (
            <div className="grid gap-2 mt-4">
              <input className="field field-left !text-[13px]" placeholder="Client ID" autoCapitalize="off" autoCorrect="off" value={creds.clientId} onChange={(e) => setCreds((c) => ({ ...c, clientId: e.target.value.trim() }))} />
              <input className="field field-left !text-[13px]" placeholder="Client Secret" type="password" autoCapitalize="off" value={creds.clientSecret} onChange={(e) => setCreds((c) => ({ ...c, clientSecret: e.target.value.trim() }))} />
            </div>
          )}
          {state.integrations.whoop?.error && <p className="mono text-[11.5px] text-stop mt-2">{state.integrations.whoop.error}</p>}
          {whoopOn ? (
            <button
              className="btn btn-quiet w-full mt-4"
              onClick={() =>
                run('whoop', async () => {
                  await disconnectWhoop();
                  setIntegration('whoop', { enabled: false });
                  setWhoopOn(false);
                })
              }
            >
              DISCONNECT WHOOP
            </button>
          ) : (
            <button
              className={cx('btn btn-primary w-full mt-4', (!native || !creds.clientId || !creds.clientSecret) && 'opacity-40 pointer-events-none')}
              onClick={() =>
                run('whoop', async () => {
                  await setWhoopCreds(creds);
                  await startWhoopLogin();
                })
              }
            >
              {busy === 'whoop' ? 'OPENING WHOOP…' : 'SIGN IN WITH WHOOP'}
            </button>
          )}
        </Card>

        {msg && <p className="mono text-[12px] text-stop px-1">{msg}</p>}

        {(state.integrations.health?.enabled || state.integrations.whoop?.enabled) && (
          <>
            <div className="flex items-center justify-between px-1 pt-3">
              <Eyebrow>LAST 7 DAYS</Eyebrow>
              <button className="eyebrow flex items-center gap-1 !text-accent-hi" onClick={() => run('sync', () => syncDevices(14))}>
                <RefreshCw size={11} className={busy === 'sync' ? 'animate-spin' : ''} /> SYNC
              </button>
            </div>
            <Card className="overflow-x-auto">
              <table className="w-full text-[12px] mono">
                <thead>
                  <tr className="text-left">
                    {['DAY', 'REC', 'HRV', 'RHR', 'SLEEP', 'WORKOUTS'].map((h) => (
                      <th key={h} className="eyebrow !text-[8.5px] px-3 py-2 border-b border-line">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => {
                    const x = state.devices[d];
                    const w = x?.whoop;
                    const h = x?.health;
                    return (
                      <tr key={d} className="border-b border-line last:border-0">
                        <td className="px-3 py-2 text-muted whitespace-nowrap">{fmtShort(d).split(' ').slice(0, 2).join(' ')}</td>
                        <td className="px-3 py-2">{w?.recovery !== undefined ? `${Math.round(w.recovery)}%` : '—'}</td>
                        <td className="px-3 py-2">{w?.hrvRmssd !== undefined ? Math.round(w.hrvRmssd) : h?.hrvSDNN !== undefined ? `${Math.round(h.hrvSDNN)}*` : '—'}</td>
                        <td className="px-3 py-2">{(h?.restingHR ?? w?.restingHR)?.toFixed(0) ?? '—'}</td>
                        <td className="px-3 py-2">{(w?.sleepHours ?? h?.sleepHours)?.toFixed(1) ?? '—'}</td>
                        <td className="px-3 py-2 text-muted whitespace-nowrap">{h?.workouts?.map((wo) => `${WORKOUT_TYPES[wo.activityType] ?? 'Workout'} ${Math.round(wo.minutes)}′`).join(', ') || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            <p className="text-[11px] text-dim px-1">
              HRV: WHOOP reports RMSSD; Apple Health stores SDNN (marked *). They are different measures and aren’t compared. Last sync{' '}
              {[state.integrations.whoop?.lastSync && `WHOOP ${new Date(state.integrations.whoop.lastSync).toLocaleTimeString()}`, state.integrations.health?.lastSync && `Health ${new Date(state.integrations.health.lastSync).toLocaleTimeString()}`].filter(Boolean).join(' · ') || '—'}.
            </p>
          </>
        )}
        <p className="text-[11.5px] text-muted px-1 leading-relaxed">
          How devices affect readiness: they can lower GREEN to YELLOW (“execute, don’t chase numbers”) when WHOOP recovery isn’t green, resting HR is 7+ above your 7-day baseline, or sleep is under 6 hours. They never set RED — recovery priority stays your call in the check-in.
        </p>
      </div>
    </div>
  );
}

function Status({ on }: { on: boolean }) {
  return <span className={cx('chip', on && '!text-go !border-go/50')}>{on ? 'CONNECTED' : 'OFF'}</span>;
}
