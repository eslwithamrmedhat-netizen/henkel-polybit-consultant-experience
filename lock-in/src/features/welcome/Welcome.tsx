import { ArrowRight, BookOpen, Bot, CloudSun, Dumbbell, Flame, HeartPulse, Loader2, LocateFixed, Moon, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow, haptic } from '@/components/ui';
import { addDays, diffDays, fromISO } from '@/domain/dates';
import { planStreak, prEvents, sessionState } from '@/domain/metrics';
import { READINESS_COPY } from '@/domain/readiness';
import { sessionsOn, startDate, todayISO } from '@/domain/schedule';
import { cachedWeather, fetchWeather, findCity, greeting, locate, trainingNote, weatherLabel, type Place, type Weather } from '@/domain/weather';
import { useMind } from '@/mind/store';
import { hasProgram, PROGRAM } from '@/program/program';
import { useStore } from '@/store/store';
import { agentsConnected } from '@/agents/client';
import { isArtifact } from '@/native/artifactEnv';

/** The page the app opens on: who you are, what day it is, the weather, and today at a glance. */
export default function Welcome() {
  const nav = useNavigate();
  const state = useStore();
  const name = state.settings.name;
  const today = todayISO(state);
  const now = new Date();
  const dateLine = fromISO(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="pb-nav px-4 pt-safe">
      <header className="pt-10 pb-6 px-1">
        <Eyebrow className="!text-accent-hi">{dateLine}</Eyebrow>
        <h1 className="display text-[46px] leading-[0.92] mt-2">
          {greeting(now.getHours())}
          {name ? (
            <>
              ,<br />
              <span data-raw>{name}</span>
            </>
          ) : null}
        </h1>
      </header>

      <div className="space-y-3">
        <WeatherCard place={state.settings.place} onPlace={(place) => state.setSettings({ place })} />
        <Highlights today={today} />
        <button
          className="btn btn-primary w-full !h-14"
          onClick={() => {
            haptic(8);
            nav(hasProgram() ? '/' : '/program');
          }}
        >
          {hasProgram() ? 'Go to today' : 'Pick a program'} <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

function WeatherCard({ place, onPlace }: { place?: Place; onPlace: (p: Place) => void }) {
  const [w, setW] = useState<Weather | undefined>(() => (place ? cachedWeather(place) : undefined));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [city, setCity] = useState('');
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (!place) return;
    const hit = cachedWeather(place);
    if (hit) return setW(hit);
    let live = true;
    setBusy(true);
    fetchWeather(place)
      .then((x) => live && (setW(x), setErr('')))
      .catch(() => live && setErr('Weather isn’t available right now.'))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [place?.lat, place?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  const useLocation = async () => {
    setErr('');
    setBusy(true);
    try {
      onPlace(await locate());
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t find your location.');
      setTyping(true);
    } finally {
      setBusy(false);
    }
  };
  const searchCity = async () => {
    if (!city.trim()) return;
    setErr('');
    setBusy(true);
    try {
      const p = await findCity(city);
      if (!p) setErr('No city by that name.');
      else {
        onPlace(p);
        setTyping(false);
      }
    } catch {
      setErr('City search isn’t available right now.');
    } finally {
      setBusy(false);
    }
  };

  if (isArtifact()) {
    // claude.ai lets this page reach only Claude, so the weather service and city search can't load here.
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2">
          <CloudSun size={18} className="text-accent" />
          <Eyebrow>Weather</Eyebrow>
        </div>
        <p className="text-[13.5px] text-muted mt-2 leading-relaxed">
          Weather and city search don’t work inside claude.ai, because it blocks outside services on this page. They work in the installed app from the web link or the Android download.
        </p>
      </Card>
    );
  }

  if (!place || typing) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2">
          <CloudSun size={18} className="text-accent" />
          <Eyebrow>Weather</Eyebrow>
        </div>
        <p className="text-[13.5px] text-muted mt-2">See today’s weather and the best time to train outside.</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <button className="btn btn-ghost" disabled={busy} onClick={useLocation}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />} Use my location
          </button>
          <button className="btn btn-ghost" onClick={() => setTyping((t) => !t)}>
            Type a city
          </button>
        </div>
        {typing && (
          <div className="flex gap-2 mt-3">
            <input className="field field-left flex-1" placeholder="e.g. Dubai" value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchCity()} data-raw />
            <button className="btn btn-primary shrink-0" disabled={busy || !city.trim()} onClick={searchCity}>
              Set
            </button>
          </div>
        )}
        {err && <p className="text-[13px] text-stop mt-2">{err}</p>}
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Eyebrow>
            <span data-raw>{place.label}</span>
          </Eyebrow>
          {w ? (
            <div className="flex items-baseline gap-3 mt-1">
              <span className="display text-[44px] leading-none">{w.tempC}°</span>
              <span className="text-[14px] text-muted">{weatherLabel(w.code)}</span>
            </div>
          ) : (
            <div className="text-[14px] text-muted mt-2">{busy ? 'Loading the weather…' : err || '—'}</div>
          )}
        </div>
        <button className="text-[12.5px] text-dim underline underline-offset-2" onClick={() => setTyping(true)}>
          Change
        </button>
      </div>
      {w && (
        <>
          <div className="grid grid-cols-4 gap-2 mt-3 text-center">
            <Mini label="Feels" value={`${w.feelsC}°`} />
            <Mini label="High / low" value={`${w.highC}° / ${w.lowC}°`} />
            <Mini label="Humidity" value={`${w.humidity}%`} />
            <Mini label="UV max" value={String(w.uvMax)} />
          </div>
          <p className="text-[13.5px] text-ink/85 mt-3 leading-snug">{trainingNote(w)}</p>
          <p className="text-[11.5px] text-dim mt-2">Weather data by Open-Meteo.com</p>
        </>
      )}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2 py-2">
      <div className="mono text-[14px]">{value}</div>
      <div className="text-[11px] text-dim mt-0.5">{label}</div>
    </div>
  );
}

interface Item {
  key: string;
  icon: ReactNode;
  title: string;
  sub: string;
  to?: string;
  done?: boolean;
}

function Highlights({ today }: { today: string }) {
  const state = useStore();
  const nav = useNavigate();
  const mind = useMind();
  const program = hasProgram();

  const items = useMemo(() => {
    const out: Item[] = [];
    if (!program) {
      out.push({ key: 'program', icon: <Dumbbell size={18} />, title: 'No program yet', sub: 'Upload yours, let the AI coach write one, or set up coach mode.', to: '/program' });
    } else {
      const start = startDate(state);
      if (today < start) {
        const n = diffDays(start, today);
        out.push({
          key: 'start',
          icon: <Dumbbell size={18} />,
          title: `${PROGRAM.name ? PROGRAM.name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : 'Your program'} starts in ${n} ${n === 1 ? 'day' : 'days'}`,
          sub: 'Day 1 is a Monday. Use the days before to settle in.',
          to: '/',
        });
      } else {
        const refs = sessionsOn(state, today);
        if (!refs.length) out.push({ key: 'rest', icon: <Moon size={18} />, title: 'Rest day', sub: 'No session today. Walk, stretch, sleep well.', to: '/' });
        for (const r of refs) {
          const st = sessionState(state, r, today);
          const done = st === 'complete' || st === 'recovery';
          out.push({
            key: r.session.id,
            icon: <Dumbbell size={18} />,
            title: r.session.shortName.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
            sub: done ? 'Done today' : st === 'in_progress' ? 'In progress · pick it back up' : `${r.session.durationMin} min · week ${r.week.number}`,
            to: `/session/${r.session.id}`,
            done,
          });
        }
      }
    }
    const extras = state.extras[today] ?? [];
    for (const x of extras) out.push({ key: `x-${x.id}`, icon: <Flame size={18} />, title: x.label ?? x.kind, sub: `${x.minutes} min logged today`, done: true });

    const r = state.readiness[today];
    out.push(
      r?.subjective
        ? { key: 'ready', icon: <HeartPulse size={18} />, title: `Readiness: ${READINESS_COPY[r.subjective].title.toLowerCase()}`, sub: READINESS_COPY[r.subjective].line, done: true }
        : { key: 'ready', icon: <HeartPulse size={18} />, title: 'Morning check-in', sub: 'Five quick questions so today’s session fits how you feel.', to: '/checkin' },
    );

    const dev = state.devices[today];
    const recovery = dev?.whoop?.recovery;
    const sleep = dev?.whoop?.sleepHours ?? dev?.health?.sleepHours;
    if (recovery !== undefined || sleep !== undefined)
      out.push({
        key: 'device',
        icon: <Moon size={18} />,
        title: [recovery !== undefined ? `Recovery ${Math.round(recovery)}%` : '', sleep !== undefined ? `Sleep ${sleep.toFixed(1)} h` : ''].filter(Boolean).join(' · '),
        sub: 'From your connected devices',
        to: '/more/devices',
      });

    const wrote = mind.entries.some((e) => e.date === today);
    out.push(
      wrote
        ? { key: 'mind', icon: <BookOpen size={18} />, title: 'Journal written', sub: 'Today’s entry is saved.', to: '/mind', done: true }
        : { key: 'mind', icon: <BookOpen size={18} />, title: 'Write today’s entry', sub: 'Two minutes: how you feel and what’s on your mind.', to: '/mind/write' },
    );

    if (program) {
      const streak = planStreak(state, today);
      if (streak.current > 1) out.push({ key: 'streak', icon: <Flame size={18} />, title: `${streak.current}-session streak`, sub: `Best so far: ${streak.best}`, to: '/progress' });
      const weekAgo = addDays(today, -7);
      const pr = prEvents(state).find((e) => e.date && e.date >= weekAgo);
      if (pr) out.push({ key: 'pr', icon: <Trophy size={18} />, title: `New best: ${pr.name.toLowerCase()}`, sub: pr.previous ? `${pr.display} (was ${pr.previous})` : pr.display, to: '/progress' });
    }
    if (agentsConnected(state.agents)) out.push({ key: 'agents', icon: <Bot size={18} />, title: 'Your agents are connected', sub: 'They can read today’s plan and progress.', to: '/more/agents' });
    return out;
  }, [state, today, program, mind.entries]);

  return (
    <Card className="p-1.5">
      <div className="flex items-center gap-2 px-3 pt-3 pb-1">
        <Sparkles size={16} className="text-accent" />
        <Eyebrow>Today’s highlights</Eyebrow>
      </div>
      <div className="divide-y divide-line">
        {items.map((it) => (
          <button key={it.key} disabled={!it.to} onClick={() => it.to && nav(it.to)} className="w-full text-left flex items-center gap-3 px-3 py-3 disabled:opacity-100">
            <span className={`h-9 w-9 rounded-xl grid place-items-center shrink-0 ${it.done ? 'bg-go/15 text-go' : 'bg-accent/12 text-accent'}`}>{it.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink truncate">{it.title}</span>
              <span className="block text-[13px] text-muted mt-0.5 leading-snug">{it.sub}</span>
            </span>
            {it.to && <ArrowRight size={16} className="text-dim shrink-0" />}
          </button>
        ))}
      </div>
    </Card>
  );
}
