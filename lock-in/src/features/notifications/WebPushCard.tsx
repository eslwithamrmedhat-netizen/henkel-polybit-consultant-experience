import { Bell, BellOff, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, cx } from '@/components/ui';
import { settingsOf } from '@/domain/notifications';
import { currentSubscription, disableWebPush, enableWebPush, pushPermission, pushSupport, testWebPush } from '@/push/client';
import { useAppState } from '@/store/hooks';

/** Web push on/off for the website and the home-screen web app. */
export function WebPushCard() {
  const state = useAppState();
  const support = pushSupport();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const on = settingsOf(state).enabled && subscribed === true;

  useEffect(() => {
    currentSubscription()
      .then((s) => setSubscribed(!!s))
      .catch(() => setSubscribed(false));
  }, []);

  const run = async (kind: 'on' | 'off' | 'test') => {
    setBusy(kind);
    setMsg(null);
    try {
      if (kind === 'on') {
        const n = await enableWebPush();
        setSubscribed(true);
        setMsg({ ok: true, text: n ? `On. ${n} reminders for the next 7 days are queued.` : 'On. Nothing to remind you about in the next 7 days yet.' });
      } else if (kind === 'off') {
        await disableWebPush();
        setSubscribed(false);
        setMsg({ ok: true, text: 'Off. Your reminders were deleted from the server.' });
      } else {
        await testWebPush();
        setMsg({ ok: true, text: 'Test sent. It should arrive in a few seconds.' });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  if (support !== 'ok') {
    return (
      <Card className="p-4">
        <p className="text-[13.5px] leading-relaxed">
          {support === 'ios-install' ? (
            <>
              To get notifications on iPhone, add LOCK IN to your Home Screen first: <b>Share → Add to Home Screen</b>, then open it from there and come back to this page (iOS 16.4 or later). Or use your <b>Calendar</b> for alerts below.
            </>
          ) : (
            <>
              This browser can’t receive notifications, so LOCK IN can put them in your <b>Calendar</b> instead, which alerts you natively. The same nudges also appear as cards on the Today screen.
            </>
          )}
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {on ? <Bell size={18} className="text-accent-hi" /> : <BellOff size={18} className="text-muted" />}
          <span className="display-wide text-[14px]">NOTIFICATIONS</span>
        </div>
        <span className={cx('chip', on && '!text-go !border-go/50')}>{subscribed === null ? '…' : on ? 'ON' : 'OFF'}</span>
      </div>
      <p className="text-[12.5px] text-muted mt-2 leading-relaxed">Reminders arrive on this device even when LOCK IN is closed. They follow the types and times below and re-plan every time you log something.</p>
      {!on && pushPermission() === 'denied' && <p className="text-[12.5px] text-stop mt-2">Notifications are blocked for this site. Allow them in your browser’s site settings.</p>}
      <button className={cx('btn w-full mt-4', on ? 'btn-ghost' : 'btn-primary')} disabled={!!busy || subscribed === null} onClick={() => run(on ? 'off' : 'on')}>
        {busy === 'on' ? 'TURNING ON…' : busy === 'off' ? 'TURNING OFF…' : on ? 'TURN OFF' : 'TURN ON NOTIFICATIONS'}
      </button>
      {on && (
        <button className="btn btn-quiet w-full mt-2" disabled={!!busy} onClick={() => run('test')}>
          <Send size={14} /> {busy === 'test' ? 'SENDING…' : 'SEND A TEST'}
        </button>
      )}
      {msg && <p className={cx('text-[12.5px] mt-3', msg.ok ? 'text-go' : 'text-stop')}>{msg.text}</p>}
      <p className="text-[11.5px] text-dim mt-3 leading-relaxed">
        To reach you while the app is closed, the LOCK IN server keeps this browser’s push address and the next 7 days of reminders (time and text: session names, and your sleep or recovery numbers on days your watch flags). Each reminder is deleted within an hour of being sent. No name, account or other data is stored. Turning this off deletes it all.
      </p>
    </Card>
  );
}
