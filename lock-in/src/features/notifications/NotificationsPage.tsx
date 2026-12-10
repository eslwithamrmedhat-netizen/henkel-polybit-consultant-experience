import { Bell, BellOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, cx, Divider, Eyebrow, ScreenHeader, Toggle } from '@/components/ui';
import { fmtShort, toISO } from '@/domain/dates';
import { planNotifications, settingsOf } from '@/domain/notifications';
import { todayISO } from '@/domain/schedule';
import { isNative } from '@/native/platform';
import { notificationPermission, requestNotificationPermission, rescheduleNow } from '@/native/notifications';
import { useAppState } from '@/store/hooks';
import { DEFAULT_NOTIFICATIONS, useStore, type NotificationSettings } from '@/store/store';
import { CalendarExportCard } from '../web/CalendarExport';

const TYPES: { k: keyof NotificationSettings['types']; label: string; sub: string; time?: keyof NotificationSettings }[] = [
  { k: 'mission', label: 'Morning mission', sub: 'Today’s sessions + check-in nudge', time: 'morning' },
  { k: 'session', label: 'Session time', sub: 'Lift / Saturday event, with the first move', time: 'session' },
  { k: 'night', label: 'Night session', sub: 'Mon & Wed engine', time: 'night' },
  { k: 'evening', label: 'Evening check', sub: 'Only if today isn’t logged yet', time: 'evening' },
  { k: 'followups', label: 'Program follow-ups', sub: 'Re-test scores, shoulder & calf checks the PDF asks for' },
  { k: 'weekly', label: 'Sunday progress', sub: 'Sessions, consistency, PRs, next week', time: 'weekly' },
  { k: 'rest', label: 'Rest-day note', sub: 'Off by default — rest days don’t need a ping' },
  {
    k: 'recovery',
    label: 'Sleep & recovery',
    sub: 'From WHOOP or Apple Health (Garmin): go-steady days, a wind-down 30 min before lights out after short sleep, and a nudge when your watch hasn’t synced. Updates each time you open the app.',
    time: 'bedtime',
  },
];

export default function NotificationsPage() {
  const state = useAppState();
  const setSettings = useStore((s) => s.setSettings);
  const cfg = settingsOf(state);
  const [perm, setPerm] = useState<string>('…');
  const native = isNative();
  const update = (p: Partial<NotificationSettings>) => setSettings({ notifications: { ...DEFAULT_NOTIFICATIONS, ...state.settings.notifications, ...p } });

  useEffect(() => {
    notificationPermission().then(setPerm);
  }, []);

  // Preview uses the (possibly time-travelled) "today" so the planner can be checked anywhere.
  const today = todayISO(state);
  const now = today === toISO(new Date()) ? new Date() : new Date(`${today}T05:00:00`);
  const preview = planNotifications({ ...state, settings: { ...state.settings, notifications: { ...cfg, enabled: true } } }, now, 7);

  const enable = async (on: boolean) => {
    if (on && native) {
      const ok = await requestNotificationPermission();
      setPerm(ok ? 'granted' : 'denied');
      if (!ok) return;
    }
    update({ enabled: on });
    rescheduleNow().catch(() => undefined);
  };

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="REMINDERS · CHECK-INS · PROGRESS" title="NOTIFICATIONS" />
      <div className="px-4 space-y-3">
        {!native && (
          <Card className="p-4">
            <p className="text-[13.5px] leading-relaxed">
              On iPhone, a home-screen web app can’t schedule its own notifications — so LOCK IN puts them in your <b>Calendar</b>, which alerts you natively. Set times and types below, then add them. The same nudges also appear as cards on the Today screen.
            </p>
          </Card>
        )}
        {native && (
        <Card className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {cfg.enabled ? <Bell size={18} className="text-accent-hi" /> : <BellOff size={18} className="text-muted" />}
                <span className="display-wide text-[14px]">REMINDERS</span>
              </div>
              <span className={cx('chip', cfg.enabled && '!text-go !border-go/50')}>{cfg.enabled ? 'ON' : 'OFF'}</span>
            </div>
            {native && perm === 'denied' && <p className="text-[12.5px] text-stop mt-2">Notifications are blocked. iPhone Settings → LOCK IN → Notifications → Allow.</p>}
            <button className={cx('btn w-full mt-4', cfg.enabled ? 'btn-ghost' : 'btn-primary')} onClick={() => enable(!cfg.enabled)}>
              {cfg.enabled ? 'TURN OFF' : 'TURN ON REMINDERS'}
            </button>
          </Card>
        )}

        <Card className="px-4">
          {TYPES.map((t, i) => (
            <div key={t.k}>
              {i > 0 && <Divider />}
              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 min-w-0">
                  <Toggle on={cfg.types[t.k] !== false} onChange={(v) => update({ types: { ...cfg.types, [t.k]: v } })} label={<span className="block text-[14px]">{t.label}</span>} />
                  <div className="text-[11.5px] text-muted -mt-2 pb-2">{t.sub}</div>
                </div>
                {t.time && (
                  <input
                    type="time"
                    aria-label={`${t.label} time`}
                    className="field !w-[96px] !h-10 !text-[13px] shrink-0"
                    value={(cfg[t.time] as string | undefined) ?? (DEFAULT_NOTIFICATIONS[t.time] as string)}
                    onChange={(e) => e.target.value && update({ [t.time!]: e.target.value } as Partial<NotificationSettings>)}
                  />
                )}
              </div>
            </div>
          ))}
        </Card>

        <Card className="px-4">
          <Toggle on={state.settings.affirmations !== false} onChange={(v) => setSettings({ affirmations: v })} label={<span className="text-[14px]">Affirmations</span>} />
          <div className="text-[11.5px] text-muted -mt-2 pb-3">One short line in the app and in reminders. In the program’s voice — no quotes, no hype.</div>
        </Card>

        {!native && <CalendarExportCard />}

        <Eyebrow className="px-1 pt-3">NEXT 7 DAYS · {preview.length} REMINDERS</Eyebrow>
        <Card className="divide-y divide-line">
          {preview.length === 0 && <p className="px-4 py-4 text-[13px] text-muted">Nothing to remind you about in the next 7 days.</p>}
          {preview.slice(0, 30).map((n) => (
            <div key={n.key} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="display-wide text-[11.5px] truncate">{n.title}</span>
                <span className="mono text-[10.5px] text-muted shrink-0">
                  {fmtShort(toISO(n.at)).split(' ').slice(0, 2).join(' ')} {String(n.at.getHours()).padStart(2, '0')}:{String(n.at.getMinutes()).padStart(2, '0')}
                </span>
              </div>
              <div className="text-[12.5px] text-ink/80 mt-1 leading-snug">{n.body}</div>
            </div>
          ))}
        </Card>
        <p className="text-[11.5px] text-dim px-1">Reminders re-plan every time you log something, so a reminder disappears as soon as its job is done.</p>
      </div>
    </div>
  );
}
