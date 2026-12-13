import { Apple, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { addDays, fmtShort } from '@/domain/dates';
import { todayISO } from '@/domain/schedule';
import { healthAvailable, requestHealthAccess, WORKOUT_TYPES } from '@/native/health';
import { isNative, platform } from '@/native/platform';
import { disconnectWhoopWeb, whoopWebLoginUrl, whoopWebStatus, type WhoopWebStatus } from '@/native/whoopWeb';
import { syncDevices } from '@/native/sync';
import { disconnectWhoop, getWhoopCreds, setWhoopCreds, startWhoopLogin, WHOOP_REDIRECT, whoopConnected } from '@/native/whoop';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { DeviceCard } from './DeviceCard';
import { HealthPaste, SHORTCUT_NAME, WhoopQuickEntry } from '../web/HealthPaste';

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
      <ScreenHeader back eyebrow="Readiness inputs" title="Devices" />
      <div className="px-4 space-y-3">
        {!native && <WebDevices />}

        <DeviceCard date={today} />

        {native && (
          <>
            {/* Apple Health (iPhone only; Android has no Apple Health) */}
            {platform() === 'ios' && (
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Apple size={16} />
                    <span className="display-wide text-[14px]">Apple Health</span>
                  </div>
                  <Status on={!!state.integrations.health?.enabled} />
                </div>
                <p className="text-[13px] text-muted mt-2 leading-relaxed">
                  Your <b className="text-ink">Garmin Instinct</b> reaches Lock In through Apple Health: in Garmin Connect → Settings → Connected Apps → Apple Health, switch it on. Lock In reads
                  resting HR, HRV, sleep, workouts and body mass — read-only. Every sport you record on the watch is offered on Today, so you don’t log it twice.
                </p>
                {state.integrations.health?.error && <p className="mono text-[13px] text-stop mt-2">{state.integrations.health.error}</p>}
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
                  {busy === 'health' ? 'Connecting…' : state.integrations.health?.enabled ? 'Re-check permissions' : 'Connect Apple Health'}
                </button>
                {state.integrations.health?.enabled && (
                  <button className="btn btn-quiet w-full mt-2" onClick={() => setIntegration('health', { enabled: false })}>
                    Disconnect
                  </button>
                )}
                <p className="text-[13px] text-dim mt-3">If nothing shows up: iPhone Settings → Health → Data Access & Devices → Lock In → turn categories on.</p>
              </Card>
            )}

            {/* WHOOP */}
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="display-wide text-[14px]">WHOOP</span>
                <Status on={whoopOn && !!state.integrations.whoop?.enabled} />
              </div>
              <p className="text-[13px] text-muted mt-2 leading-relaxed">
                Recovery %, HRV, sleep performance and every workout you record on the strap (any sport, with its strain and heart rate) come from WHOOP’s official API. A session your Garmin also
                recorded is shown once. One-time setup: create a free app at developer.whoop.com, set its redirect URL to <span className="mono text-ink">{WHOOP_REDIRECT}</span>, then paste its Client
                ID and Secret here. They stay on this phone and are never included in exports.
              </p>
              <a href="https://developer.whoop.com/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 eyebrow !text-accent-hi">
                Developer.WHOOP.Com <ExternalLink size={11} />
              </a>
              {!whoopOn && (
                <div className="grid gap-2 mt-4">
                  <input
                    className="field field-left !text-[13px]"
                    placeholder="Client ID"
                    autoCapitalize="off"
                    autoCorrect="off"
                    value={creds.clientId}
                    onChange={(e) => setCreds((c) => ({ ...c, clientId: e.target.value.trim() }))}
                  />
                  <input
                    className="field field-left !text-[13px]"
                    placeholder="Client Secret"
                    type="password"
                    autoCapitalize="off"
                    value={creds.clientSecret}
                    onChange={(e) => setCreds((c) => ({ ...c, clientSecret: e.target.value.trim() }))}
                  />
                </div>
              )}
              {state.integrations.whoop?.error && <p className="mono text-[13px] text-stop mt-2">{state.integrations.whoop.error}</p>}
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
                  Disconnect WHOOP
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
                  {busy === 'whoop' ? 'Opening WHOOP…' : 'Sign in with WHOOP'}
                </button>
              )}
            </Card>
          </>
        )}

        {msg && <p className="mono text-[12px] text-stop px-1">{msg}</p>}

        {(state.integrations.health?.enabled || state.integrations.whoop?.enabled) && (
          <>
            <div className="flex items-center justify-between px-1 pt-3">
              <Eyebrow>Last 7 days</Eyebrow>
              <button className="eyebrow flex items-center gap-1 !text-accent-hi" onClick={() => run('sync', () => syncDevices(14))}>
                <RefreshCw size={11} className={busy === 'sync' ? 'animate-spin' : ''} /> Sync
              </button>
            </div>
            <Card className="overflow-x-auto">
              <table className="w-full text-[12px] mono">
                <thead>
                  <tr className="text-left">
                    {['DAY', 'REC', 'HRV', 'RHR', 'SLEEP', 'WORKOUTS'].map((h) => (
                      <th key={h} className="eyebrow !text-[12px] px-3 py-2 border-b border-line">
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
                        <td className="px-3 py-2 text-muted whitespace-nowrap">
                          {[
                            ...(h?.workouts ?? []).map((wo) => `${WORKOUT_TYPES[wo.activityType] ?? 'Workout'} ${Math.round(wo.minutes)}′`),
                            ...(w?.workouts ?? []).map((wo) => `${wo.sport.replace(/-/g, ' ')} ${Math.round(wo.minutes)}′`),
                          ].join(', ') || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            <p className="text-[13px] text-dim px-1">
              HRV: WHOOP reports RMSSD; Apple Health stores SDNN (marked *). They are different measures and aren’t compared. Last sync{' '}
              {[
                state.integrations.whoop?.lastSync && `WHOOP ${new Date(state.integrations.whoop.lastSync).toLocaleTimeString()}`,
                state.integrations.health?.lastSync && `Health ${new Date(state.integrations.health.lastSync).toLocaleTimeString()}`,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
              .
            </p>
          </>
        )}
        <p className="text-[13px] text-muted px-1 leading-relaxed">
          How devices affect readiness: they can lower green to yellow (“execute, don’t chase numbers”) when WHOOP recovery isn’t green, resting HR is 7+ above your 7-day baseline, or sleep is under 6
          hours. They never set red — recovery priority stays your call in the check-in.
        </p>
      </div>
    </div>
  );
}

function Status({ on }: { on: boolean }) {
  return <span className={cx('chip', on && '!text-go !border-go/50')}>{on ? 'Connected' : 'Off'}</span>;
}

/** Home-screen web app: Apple Health via a Shortcut, WHOOP by hand. No developer account needed. */
function WebDevices() {
  const today = todayISO(useAppState());
  return (
    <>
      <WhoopWebCard />
      <HealthPaste date={today} />
      <WhoopQuickEntry date={today} />
      <Card className="p-5">
        <Eyebrow className="!text-accent-hi">One-time setup · Apple shortcut</Eyebrow>
        <p className="text-[13px] text-muted mt-2 leading-relaxed">
          Your Garmin Instinct writes to Apple Health (Garmin Connect → Settings → Connected Apps → Apple Health → on). This free Shortcut reads Health and copies the numbers for Lock In.
        </p>
        <ol className="mt-3 space-y-2.5 text-[13px] leading-relaxed list-decimal pl-5">
          <li>
            Open <b>Shortcuts</b> → <b>+</b> → name it exactly <span className="mono text-ink">{SHORTCUT_NAME}</span>.
          </li>
          <li>
            Add <b>Find Health Samples</b>: Type <b>Resting Heart Rate</b>, Sort by <b>Start Date</b>, Order <b>Latest First</b>, Limit <b>1</b>. Then <b>Get Details of Health Samples → Value</b>.
          </li>
          <li>
            Repeat step 2 for <b>Heart Rate Variability</b> and <b>Weight</b> (skip any you don’t track).
          </li>
          <li>
            Sleep (optional): <b>Find Health Samples</b> Type <b>Sleep</b>, Start Date <b>is in the last 1 day</b>, Value <b>is Asleep</b> (or Core / Deep / rem) → <b>Get Details → Duration</b> →{' '}
            <b>Calculate Statistics → Sum</b>.
          </li>
          <li>
            Add <b>Text</b>: <span className="mono text-ink text-[12px]">Lockin rhr=[Value] hrv=[Value] kg=[Value] sleep=[Sum]</span> — insert each value with the variable picker.
          </li>
          <li>
            Add <b>Copy to Clipboard</b>. Done.
          </li>
        </ol>
        <p className="text-[12px] text-muted mt-3 leading-relaxed">
          Each morning: tap <b>Run shortcut</b>, come back, tap <b>Paste</b> (iOS asks once to allow pasting). It also works from the check-in.
        </p>
        <p className="text-[13px] text-dim mt-2">WHOOP doesn’t share recovery or HRV with Apple Health, so type those two numbers from the WHOOP app — it takes seconds.</p>
      </Card>
    </>
  );
}

/** WHOOP sign-in on the web, when this site runs the LOCK IN server with WHOOP keys (the Cloudflare version). */
function WhoopWebCard() {
  const state = useAppState();
  const setIntegration = useStore((s) => s.setIntegration);
  const [st, setSt] = useState<WhoopWebStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const w = state.integrations.whoop;

  useEffect(() => {
    let live = true;
    const check = () => whoopWebStatus().then((x) => live && setSt(x));
    check();
    const onShow = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [w?.lastSync, w?.enabled]);

  if (!st?.configured) return null;
  const on = st.connected;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="display-wide text-[14px]">WHOOP</span>
        <Status on={on} />
      </div>
      <p className="text-[13px] text-muted mt-2 leading-relaxed">
        Recovery, HRV, resting heart rate, sleep and every workout on your strap, from WHOOP’s official API. Sign in once; LOCK IN syncs each time you open it.
      </p>
      {w?.error && <p className="mono text-[13px] text-stop mt-2">{w.error}</p>}
      {on ? (
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await syncDevices(30);
              setBusy(false);
            }}
          >
            <RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> Sync now
          </button>
          <button
            className="btn btn-quiet"
            onClick={async () => {
              await disconnectWhoopWeb();
              setIntegration('whoop', { enabled: false, error: undefined });
              setSt(await whoopWebStatus());
            }}
          >
            Disconnect
          </button>
        </div>
      ) : (
        <>
          <button
            className="btn btn-primary w-full mt-4"
            onClick={async () => {
              window.location.href = await whoopWebLoginUrl();
            }}
          >
            Connect WHOOP
          </button>
          <p className="text-[12px] text-dim mt-2 leading-relaxed">WHOOP opens to sign in. When it says “WHOOP is connected”, come back to LOCK IN; it switches on within a minute.</p>
        </>
      )}
    </Card>
  );
}
