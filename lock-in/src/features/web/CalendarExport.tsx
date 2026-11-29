import { CalendarPlus, Download, ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isArtifact, saveFile } from '@/native/artifactEnv';
import { useSearchParams } from 'react-router-dom';
import { Card, Eyebrow } from '@/components/ui';
import { buildIcs, calendarEvents } from '@/domain/calendar';
import { settingsOf } from '@/domain/notifications';
import { useAppState } from '@/store/hooks';
import { DEFAULT_NOTIFICATIONS, initialState, type LockInState, type NotificationSettings } from '@/store/store';

const TYPE_KEYS: (keyof NotificationSettings['types'])[] = ['mission', 'session', 'night', 'evening', 'followups', 'weekly', 'rest'];
const appUrl = () => `${window.location.origin}${window.location.pathname}`;
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Everything the calendar needs, packed into a link (Safari and the home-screen app don't share storage). */
function calendarLink(state: LockInState) {
  const cfg = settingsOf(state);
  const p = new URLSearchParams({
    start: state.settings.startDate ?? '',
    t: [cfg.morning, cfg.session, cfg.night, cfg.evening, cfg.weekly].join(','),
    ty: TYPE_KEYS.map((k) => (cfg.types[k] ? '1' : '0')).join(''),
    a: state.settings.affirmations === false ? '0' : '1',
  });
  if (Object.keys(state.reschedule).length) p.set('r', btoa(JSON.stringify(state.reschedule)));
  return `${appUrl()}#/calendar?${p}`;
}

function stateFromParams(params: URLSearchParams): LockInState | undefined {
  const start = params.get('start');
  if (!start) return undefined;
  const [morning, session, night, evening, weekly] = (params.get('t') ?? '').split(',');
  const bits = params.get('ty') ?? '';
  const types = Object.fromEntries(TYPE_KEYS.map((k, i) => [k, bits[i] ? bits[i] === '1' : DEFAULT_NOTIFICATIONS.types[k]])) as NotificationSettings['types'];
  let reschedule = {};
  try {
    reschedule = params.get('r') ? JSON.parse(atob(params.get('r')!)) : {};
  } catch {
    reschedule = {};
  }
  return {
    ...initialState,
    reschedule,
    settings: {
      ...initialState.settings,
      onboarded: true,
      startDate: start,
      affirmations: params.get('a') !== '0',
      notifications: { ...DEFAULT_NOTIFICATIONS, morning: morning || '07:00', session: session || '17:30', night: night || '19:30', evening: evening || '21:00', weekly: weekly || '19:00', types },
    },
  };
}

async function saveAsText(ics: string) {
  return saveFile('lock-in-calendar.ics.txt', ics, 'text/plain');
}

function open(ics: string, download: boolean) {
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  if (download) a.download = 'lock-in.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function Buttons({ state }: { state: LockInState }) {
  const ics = useMemo(() => buildIcs(state, appUrl()), [state]);
  const count = useMemo(() => calendarEvents(state, appUrl()).length, [state]);
  const [msg, setMsg] = useState<string | null>(null);
  if (isArtifact())
    return (
      <div className="mt-4">
        <button className="btn btn-primary w-full" onClick={async () => setMsg((await saveAsText(ics)) ? 'Saved. Now: Files → find lock-in-calendar.ics.txt → long-press → Rename → delete “.txt” → tap it → Add All.' : 'Saving isn’t available here.')}>
          <Download size={17} /> SAVE {count} CALENDAR EVENTS
        </button>
        <p className="text-[12px] text-muted mt-2.5 leading-relaxed">
          {msg ?? 'Claude can only save it as a .txt file. In Files, rename it to end in .ics, tap it, and choose Add All — each event comes with an alert.'}
        </p>
      </div>
    );
  return (
    <div className="grid gap-2 mt-4">
      <button className="btn btn-primary" onClick={() => open(ics, false)}>
        <CalendarPlus size={17} /> ADD {count} EVENTS TO CALENDAR
      </button>
      <button className="btn btn-ghost !text-[12px]" onClick={() => open(ics, true)}>
        <Download size={15} /> SAVE .ICS FILE INSTEAD
      </button>
    </div>
  );
}

/** Card on the Notifications screen. */
export function CalendarExportCard() {
  const state = useAppState();
  return (
    <Card className="p-5">
      <Eyebrow className="!text-accent-hi">PHONE ALERTS VIA CALENDAR</Eyebrow>
      <p className="text-[13.5px] mt-2 leading-relaxed">
        Adds every planned session, the morning mission, the evening check, the program’s follow-up readings and the Sunday review to your iPhone Calendar — each with an alert. Uses the times and types set above.
      </p>
      <Buttons state={state} />
      {isStandalone() && !isArtifact() && (
        <a className="btn btn-quiet w-full mt-2" href={calendarLink(state)} target="_blank" rel="noreferrer">
          <ExternalLink size={14} /> NOTHING HAPPENED? OPEN IN SAFARI
        </a>
      )}
      <p className="text-[11.5px] text-dim mt-3 leading-relaxed">
        Tip: in Calendar, add them to a new calendar called “LOCK IN”. After rescheduling or changing times, delete that calendar and add again. If you saved the file: Files → Downloads → tap lock-in.ics → Add All.
      </p>
    </Card>
  );
}

/** /calendar?start=… — opened in Safari from the home-screen app. */
export default function CalendarPage() {
  const [params] = useSearchParams();
  const own = useAppState();
  const state = stateFromParams(params) ?? own;
  return (
    <div className="min-h-screen px-5 pt-safe pb-safe flex flex-col justify-center">
      <Eyebrow className="!text-accent-hi">LOCK IN</Eyebrow>
      <h1 className="display text-[52px] mt-2">ADD TO CALENDAR</h1>
      <p className="text-[14px] text-muted mt-3 leading-relaxed">Your sessions and reminders as Calendar events with alerts. Tap below, then “Add All”.</p>
      <Buttons state={state} />
    </div>
  );
}
