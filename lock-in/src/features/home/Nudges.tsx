import { Bell, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow } from '@/components/ui';
import { planNotifications } from '@/domain/notifications';
import { sessionState } from '@/domain/metrics';
import { weekSessions } from '@/domain/schedule';
import { isNative } from '@/native/platform';
import { requestNotificationPermission, rescheduleNow } from '@/native/notifications';
import { useTodayContext } from '@/store/hooks';
import { DEFAULT_NOTIFICATIONS, useStore } from '@/store/store';

/** Program follow-ups due today — the same checks the notifications send, shown in-app. */
export function FollowUps() {
  const { state, today } = useTodayContext();
  const nav = useNavigate();
  const startOfDay = new Date(`${today}T00:00:00`);
  const due = planNotifications({ ...state, settings: { ...state.settings, notifications: { ...DEFAULT_NOTIFICATIONS, enabled: true } } }, startOfDay, 1).filter((n) => n.kind === 'followup');
  if (!due.length) return null;
  return (
    <Card className="divide-y divide-line !border-accent/40">
      {due.map((n) => (
        <button key={n.key} onClick={() => nav(n.route ?? '/')} className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left">
          <div>
            <Eyebrow className="!text-accent-hi">{n.title}</Eyebrow>
            <div className="text-[13px] mt-1 leading-snug">{n.body}</div>
          </div>
          <ChevronRight size={16} className="text-dim shrink-0" />
        </button>
      ))}
    </Card>
  );
}

const DOT: Record<string, string> = {
  complete: 'bg-go',
  recovery: 'bg-muted',
  in_progress: 'bg-accent',
  missed: 'bg-caution',
  today: 'bg-ink',
  upcoming: 'bg-surface-3 border border-line-2',
};

/** This week at a glance: one segment per planned session. */
export function WeekStrip() {
  const { state, week } = useTodayContext();
  const nav = useNavigate();
  const refs = weekSessions(week);
  if (!refs.length) return null;
  const states = refs.map((r) => sessionState(state, r));
  const done = states.filter((s) => s === 'complete' || s === 'recovery').length;
  return (
    <section className="rule-top !mt-6 cursor-pointer" onClick={() => nav('/week')}>
      <div className="flex items-center justify-between">
        <Eyebrow>This week</Eyebrow>
        <span className="mono text-[12px]">
          {done}
          <span className="text-dim"> / {refs.length} sessions</span>
        </span>
      </div>
      <div className="flex gap-[3px] mt-3">
        {refs.map((r, i) => (
          <div key={r.session.id} className="flex-1">
            <div className={cx('h-2.5 rounded-lg', DOT[states[i]])} />
            <div className="mono text-[12px] text-dim mt-1.5 text-center">
              {r.day.code.charAt(0) + r.day.code.charAt(1).toLowerCase()}
              {r.session.slot === 'PM' ? '·PM' : ''}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** iOS app: one-time offer to turn on reminders. */
export function ReminderPrompt() {
  const configured = useStore((s) => s.settings.notifications);
  const setSettings = useStore((s) => s.setSettings);
  const nav = useNavigate();
  if (!isNative() || configured) return null;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <Bell size={15} className="text-accent-hi" />
        <Eyebrow className="!text-ink">Reminders</Eyebrow>
      </div>
      <p className="text-[13px] text-muted mt-2 leading-relaxed">Morning mission, session time, an evening check if today isn’t logged, and a Sunday progress summary.</p>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button
          className="btn btn-primary !h-11 !text-[12px]"
          onClick={async () => {
            const ok = await requestNotificationPermission();
            setSettings({ notifications: { ...DEFAULT_NOTIFICATIONS, enabled: ok } });
            rescheduleNow().catch(() => undefined);
          }}
        >
          Turn on
        </button>
        <button className="btn btn-ghost !h-11 !text-[12px]" onClick={() => nav('/more/notifications')}>
          Customise
        </button>
      </div>
    </Card>
  );
}
