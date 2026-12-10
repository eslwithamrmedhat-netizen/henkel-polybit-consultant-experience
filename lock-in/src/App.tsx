import { AnimatePresence, motion } from 'framer-motion';
import { Activity, CalendarDays, Crosshair, LayoutGrid, Route as RouteIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HashRouter, MemoryRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { isArtifact } from '@/native/artifactEnv';
import { cx } from '@/components/ui';
import { findSession } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import { useStore } from '@/store/store';
import { initCloudSync } from '@/store/cloudSync';
import CheckIn from './features/checkin/CheckIn';
import CoachLibrary from './features/coach/CoachLibrary';
import CoachPage from './features/coach/CoachPage';
import ProgramPreview from './features/coach/ProgramPreview';
import Validation from './features/dev/Validation';
import FormCheck from './features/form/FormCheck';
import FormReport from './features/form/FormReport';
import ImportProgram from './features/import/ImportProgram';
import Integrations from './features/integrations/Integrations';
import NotificationsPage from './features/notifications/NotificationsPage';
import CalendarPage from './features/web/CalendarExport';
import TimerPage from './features/timer/TimerPage';
import Home from './features/home/Home';
import Journey from './features/journey/Journey';
import DataPage from './features/more/DataPage';
import More from './features/more/More';
import { AchievementsPage, FuelPage, RulesPage, SettingsPage } from './features/more/Pages';
import Onboarding from './features/onboarding/Onboarding';
import Progress from './features/progress/Progress';
import BlockComplete from './features/review/BlockComplete';
import BlockReview from './features/review/BlockReview';
import PrintReport from './features/review/PrintReport';
import WeekComplete from './features/review/WeekComplete';
import SessionPlayer from './features/session/SessionPlayer';
import WeekView from './features/week/WeekView';

const TABS = [
  { to: '/', label: 'TODAY', icon: Crosshair },
  { to: '/week', label: 'WEEK', icon: CalendarDays },
  { to: '/progress', label: 'PROGRESS', icon: Activity },
  { to: '/journey', label: 'JOURNEY', icon: RouteIcon },
  { to: '/more', label: 'MORE', icon: LayoutGrid },
];

const FOCUS_ROUTES = ['/coach', '/session/', '/checkin', '/week-complete', '/block-complete', '/print', '/calendar'];

function BottomNav() {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-safe glass !border-x-0 !border-b-0 no-print">
      <div className="max-w-lg mx-auto grid grid-cols-5 divide-x divide-line">
        {TABS.map(({ to, label, icon: Icon }, i) => (
          <NavLink key={to} to={to} end={to === '/'} className="relative flex flex-col items-center gap-1 pt-3 pb-1.5">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-bar" className="absolute -top-px left-3 right-3 h-[2px] bg-accent" />}
                <span className={cx('absolute top-1 left-1.5 mono text-[8px] tracking-normal', isActive ? 'text-accent-hi' : 'text-dim/70')}>0{i + 1}</span>
                <Icon size={19} strokeWidth={isActive ? 2 : 1.6} className={isActive ? 'text-ink' : 'text-dim'} />
                <span className={cx('text-[9px] tracking-[0.08em] min-[380px]:text-[9.5px] min-[380px]:tracking-[0.14em] mt-0.5', isActive ? 'text-ink' : 'text-dim')} style={{ fontStretch: '110%', fontWeight: 650 }}>
                  {label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** Week 4 visually shifts: calmer accent, deload copy. */
function usePhase() {
  const loc = useLocation();
  const { deload } = useTodayContext();
  useEffect(() => {
    const m = loc.pathname.match(/^\/session\/(.+)$/);
    const sessionDeload = m ? !!findSession(m[1])?.session.deload : undefined;
    const phase = sessionDeload ?? deload ? 'deload' : 'build';
    document.documentElement.dataset.phase = phase;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#08080a');
  }, [loc.pathname, deload]);
}

function Shell() {
  const loc = useLocation();
  usePhase();
  const focus = FOCUS_ROUTES.some((r) => loc.pathname.startsWith(r));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <div className="mx-auto w-full max-w-lg md:max-w-2xl min-h-screen">
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <Routes location={loc}>
            <Route path="/" element={<Home />} />
            <Route path="/week" element={<WeekView />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/journey" element={<Journey />} />
            <Route path="/more" element={<More />} />
            <Route path="/more/achievements" element={<AchievementsPage />} />
            <Route path="/more/fuel" element={<FuelPage />} />
            <Route path="/more/rules" element={<RulesPage />} />
            <Route path="/more/settings" element={<SettingsPage />} />
            <Route path="/more/data" element={<DataPage />} />
            <Route path="/more/validation" element={<Validation />} />
            <Route path="/more/import" element={<ImportProgram />} />
            <Route path="/more/devices" element={<Integrations />} />
            <Route path="/more/notifications" element={<NotificationsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/timer" element={<TimerPage />} />
            <Route path="/form" element={<FormCheck />} />
            <Route path="/form/r/:id" element={<FormReport />} />
            <Route path="/coach" element={<CoachPage />} />
            <Route path="/coach/programs" element={<CoachLibrary />} />
            <Route path="/coach/p/:id" element={<ProgramPreview />} />
            <Route path="/session/:id" element={<SessionPlayer />} />
            <Route path="/checkin" element={<CheckIn />} />
            <Route path="/review" element={<BlockReview />} />
            <Route path="/week-complete/:w" element={<WeekComplete />} />
            <Route path="/block-complete" element={<BlockComplete />} />
            <Route path="/print" element={<PrintReport />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </motion.main>
      </AnimatePresence>
      {!focus && <BottomNav />}
    </div>
  );
}

const cloudReady = initCloudSync();

function useHydrated() {
  const [h, setH] = useState(useStore.persist.hasHydrated());
  const [cloud, setCloud] = useState(false);
  useEffect(() => {
    cloudReady.then(() => setCloud(true));
    if (h) return;
    return useStore.persist.onFinishHydration(() => setH(true));
  }, [h]);
  return h && cloud;
}

export default function App() {
  const onboarded = useStore((s) => s.settings.onboarded);
  const hydrated = useHydrated();
  if (!hydrated) return <div className="min-h-screen bg-bg" />;
  const calendarHandoff = window.location.hash.startsWith('#/calendar?');
  const content = onboarded || calendarHandoff ? <Shell /> : <Onboarding />;
  return isArtifact() ? <MemoryRouter>{content}</MemoryRouter> : <HashRouter>{content}</HashRouter>;
}
