/**
 * Notification planner — pure: (state, now) → the reminders for the next days.
 * Re-run whenever the state changes, so a reminder disappears as soon as its job is done
 * (check-in logged, session completed, re-test scored).
 */
import { ALL_SESSIONS, getWeek, lastLoadedWeek } from '@/program/program';
import { DEFAULT_NOTIFICATIONS, type LockInState, type NotificationSettings } from '@/store/store';
import { affirmation, type AffirmationContext } from './affirmations';
import { usualSportsOn } from './extra';
import { addDays, diffDays, toISO, type ISODate } from './dates';
import { consistency, isHandled, planStreak, prEvents, weekSummary } from './metrics';
import { dayIndexOf, plannedDate, programDay, sessionsOn, startDate, weekOf, type SessionRef } from './schedule';

export type NotificationKind = 'mission' | 'session' | 'night' | 'evening' | 'followup' | 'weekly' | 'rest' | 'countdown';

export interface PlannedNotification {
  id: number;
  key: string;
  kind: NotificationKind;
  at: Date;
  title: string;
  body: string;
  route?: string;
}

const MAX = 60; // iOS keeps at most 64 pending local notifications

export function notificationId(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (Math.abs(h) % 2_000_000_000) + 1;
}

export function settingsOf(state: Pick<LockInState, 'settings'>): NotificationSettings {
  const n = state.settings.notifications;
  return { ...DEFAULT_NOTIFICATIONS, ...n, types: { ...DEFAULT_NOTIFICATIONS.types, ...n?.types } };
}

function at(date: ISODate, hhmm: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, min || 0, 0);
}

const title = (r: SessionRef) => {
  const s = r.session;
  if (s.kind === 'lift') return s.shortName.replace(' · ', ' — ');
  if (s.kind === 'night') return s.deload ? `${s.shortName} — EASY` : `${s.shortName} — ${s.workout?.name ?? ''}`;
  return s.workout?.name ?? 'LONG DAY';
};

function firstMove(r: SessionRef): string {
  const s = r.session;
  const a1 = s.sections.find((x) => x.type === 'A')?.exercises[0];
  const tracks = s.warmup.tracks.map((t) => (t === 'overhead' ? 'overhead track' : t === 'quad' ? 'quad & hip-flexor length' : 'glute activation'));
  const warm = tracks.length ? `Warm-up: ${tracks.join(' + ')}.` : '';
  if (a1) return `${warm} ${a1.label === '★' ? 'RE-TEST' : (a1.label ?? 'A1')}: ${a1.name}${a1.sets && a1.reps ? ` ${a1.sets} × ${a1.reps}` : ''}${a1.percentage ? ` @ ${a1.percentage}` : ''}.`.trim();
  if (s.workout) return `${warm} ${s.workout.name}: ${s.workout.format}.`.trim();
  return warm;
}

function contextFor(state: LockInState, date: ISODate, refs: SessionRef[]): AffirmationContext {
  const w = getWeek(weekOf(state, date));
  if (!refs.length) return 'rest';
  if (refs.some((r) => r.session.retest)) return 'retest';
  if (w?.deload) return 'deload';
  if (refs.some((r) => r.session.kind === 'long')) return 'saturday';
  if (w?.name === 'HEAVIEST') return 'heavy';
  return 'train';
}

export function planNotifications(state: LockInState, now: Date = new Date(), days = 7): PlannedNotification[] {
  const cfg = settingsOf(state);
  if (!cfg.enabled) return [];
  const affirm = state.settings.affirmations !== false;
  const out: PlannedNotification[] = [];
  const add = (n: Omit<PlannedNotification, 'id'>) => {
    if (n.at.getTime() <= now.getTime()) return;
    out.push({ ...n, id: notificationId(n.key) });
  };
  const today = toISO(now);
  const start = startDate(state);
  const lastDay = addDays(start, lastLoadedWeek() * 7 - 1);

  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const refs = sessionsOn(state, date);
    const open = refs.filter((r) => !isHandled(state.sessions[r.session.id]));
    const ctx = contextFor(state, date, refs);
    const line = affirm ? ` ${affirmation(ctx, date)}` : '';

    // ── before the block: countdown on the last 3 days
    if (date < start) {
      const left = diffDays(start, date);
      if (left <= 3 && cfg.types.mission)
        add({ key: `countdown:${date}`, kind: 'countdown', at: at(date, cfg.morning), title: `${left} ${left === 1 ? 'DAY' : 'DAYS'} UNTIL LOCK IN`, body: `Block 1 · Day 1 is ${left === 1 ? 'tomorrow' : 'coming'}.${affirm ? ` ${affirmation('prestart', date)}` : ''}`, route: '/' });
      continue;
    }
    if (date > lastDay) continue; // locked weeks: nothing planned

    const week = weekOf(state, date);
    const dayIdx = dayIndexOf(state, date);
    const checkedIn = !!state.readiness[date];
    const usualToday = usualSportsOn(state, date)
      .filter((s) => !(state.extras?.[date] ?? []).some((a) => a.sport === s))
      .map((s) => (s === 'kickboxing' ? 'Kickboxing' : 'Football'));

    // ── morning mission / rest day
    if (refs.length && cfg.types.mission && open.length) {
      const mission = refs.map((r) => (r.session.kind === 'lift' ? `${r.session.durationMin} min lift` : r.session.kind === 'night' ? '30 min night engine' : '45–60 min long day')).join(' + ');
      add({
        key: `mission:${date}`,
        kind: 'mission',
        at: at(date, cfg.morning),
        title: `WEEK ${week} · DAY ${dayIdx} — ${refs.map(title)[0]}`,
        body: `Today’s mission: ${mission}.${checkedIn ? '' : ' Check in first — 15 seconds.'}${usualToday.length ? ` ${usualToday.join(' / ')} today too? Add it in the check-in so load and fuel count it.` : ''}${line}`,
        route: checkedIn ? '/' : '/checkin',
      });
    } else if (!refs.length && cfg.types.rest) {
      const tmpl = programDay(state, date);
      if (!tmpl || tmpl.focus === 'OFF')
        add({ key: `rest:${date}`, kind: 'rest', at: at(date, cfg.morning), title: 'RECOVERY DAY', body: `Part of the program. Your streak holds.${affirm ? ` ${affirmation('rest', date)}` : ''}`, route: '/' });
    }

    // ── session start
    for (const r of open) {
      const isNight = r.session.kind === 'night';
      if (isNight ? !cfg.types.night : !cfg.types.session) continue;
      add({
        key: `session:${r.session.id}:${date}`,
        kind: isNight ? 'night' : 'session',
        at: at(date, isNight ? cfg.night : cfg.session),
        title: isNight ? `NIGHT SESSION · ${title(r)}` : r.session.kind === 'long' ? `SATURDAY EVENT · ${title(r)}` : `TIME TO LOCK IN · ${title(r)}`,
        body: `${firstMove(r)}${isNight && affirm ? ` ${affirmation(r.session.deload ? 'deload' : 'night', date)}` : ''}`,
        route: `/session/${r.session.id}`,
      });
    }

    // ── evening: log usual extra sport
    if (cfg.types.evening && usualToday.length && !open.length)
      add({ key: `extra:${date}`, kind: 'evening', at: at(date, cfg.evening), title: `${usualToday.join(' / ').toUpperCase()} TODAY?`, body: 'Log it — minutes and how hard — so fuel and tomorrow’s readiness count it. No XP, just honest load.', route: '/' });

    // ── evening check on the workout
    if (cfg.types.evening && open.length) {
      const streak = i === 0 ? planStreak(state).current : 0;
      add({
        key: `evening:${date}`,
        kind: 'evening',
        at: at(date, cfg.evening),
        title: 'HOW DID TODAY GO?',
        body: `${open.map(title).join(' + ')} not logged yet. Log it, move it, or choose recovery if you’re not well.${usualToday.length ? ` Log ${usualToday.join(' / ').toLowerCase()} too.` : ''}${streak > 1 ? ` ${streak} days on plan — keep the chain honest.` : ''}`,
        route: open.length === 1 ? `/session/${open[0].session.id}` : '/',
      });
    }

    // ── program follow-ups (the PDF asks for these readings)
    if (cfg.types.followups) {
      const yesterday = addDays(date, -1);
      for (const r of sessionsOn(state, yesterday)) {
        const log = state.sessions[r.session.id];
        if (log?.status !== 'complete') continue;
        if (r.session.retest === 'overhead' && state.retests.overhead.painMorning === undefined)
          add({ key: `fu:overhead-morning:${date}`, kind: 'followup', at: at(date, cfg.morning), title: 'OVERHEAD RE-TEST · MORNING SCORE', body: 'Score yesterday’s press 0–10 now. Pass = 2/10 or less both times.', route: '/review' });
        if (r.session.stopRules.includes('hsw') && r.week.number < 4 && !state.hswRestricted)
          add({ key: `fu:hsw:${date}`, kind: 'followup', at: at(date, cfg.morning), title: 'SHOULDER CHECK', body: 'Any next-morning soreness from yesterday’s handstand walks? Answer in the check-in.', route: '/checkin' });
        if (r.session.workout?.secondaryScore && state.retests.running.calvesOk === undefined)
          add({ key: `fu:running:${date}`, kind: 'followup', at: at(date, cfg.morning), title: 'CALVES & ACHILLES?', body: 'Did yesterday’s run leave them quiet? This decides Block 2’s run volume.', route: '/review' });
      }
      const quad = ALL_SESSIONS.find((r) => r.session.retest === 'quad');
      if (quad && state.sessions[quad.session.id]?.status === 'complete') {
        const qd = plannedDate(state, quad);
        const q = state.retests.quad;
        const steps: [string, ISODate, 'tightTonight' | 'tight24' | 'tight48'][] = [
          ['TONIGHT', qd, 'tightTonight'],
          ['24 HOURS', addDays(qd, 1), 'tight24'],
          ['48 HOURS', addDays(qd, 2), 'tight48'],
        ];
        for (const [label, d, k] of steps)
          if (d === date && q[k] === undefined)
            add({ key: `fu:quad:${k}`, kind: 'followup', at: at(date, cfg.evening), title: `QUAD RE-TEST · ${label}`, body: 'Rate quad tightness 0–10 against how week 1 felt.', route: '/review' });
      }
    }

    // ── weekly progress (Sunday)
    if (cfg.types.weekly && dayIdx === 7 && week >= 1) {
      const s = weekSummary(state, week);
      const done = s.lifts.done + s.engine.done + s.long.done;
      const total = s.lifts.total + s.engine.total + s.long.total;
      const prs = prEvents(state).filter((p) => p.week === week).length;
      const next = getWeek(week + 1);
      add({
        key: `weekly:${week}`,
        kind: 'weekly',
        at: at(date, cfg.weekly),
        title: `WEEK ${week} · ${done}/${total} SESSIONS`,
        body: `Consistency ${consistency(state).score}% · ${prs} PR${prs === 1 ? '' : 's'} this week.${next ? ` Week ${week + 1} — ${next.name} starts tomorrow.` : ' Block review is ready.'}`,
        route: `/week-complete/${week}`,
      });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX);
}
