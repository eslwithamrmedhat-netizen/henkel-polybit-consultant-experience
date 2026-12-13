import { AnimatePresence, motion } from 'framer-motion';
import { Activity, CalendarDays, Crosshair, LayoutGrid, Route as RouteIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useAgentSync } from './agents/client';
import { HashRouter, MemoryRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { isArtifact } from '@/native/artifactEnv';
import { cx } from '@/components/ui';
import { useTheme } from '@/components/theme';
import { findSession, hasProgram, isPersonalProgram, programReady } from '@/program/program';

// Screens that only exist for the owner's personal 16-week build load on their own, so its PDF text
// and rules never ship in the app everyone else downloads.
const Validation = lazy(() => import('./features/dev/Validation'));
const AgentsPage = lazy(() => import('./features/agents/AgentsPage'));
const ImportProgram = lazy(() => import('./features/import/ImportProgram'));
const BlockReview = lazy(() => import('./features/review/BlockReview'));
const PrintReport = lazy(() => import('./features/review/PrintReport'));
import { useTodayContext } from '@/store/hooks';
import { useStore } from '@/store/store';
import { initCloudSync } from '@/store/cloudSync';
import CheckIn from './features/checkin/CheckIn';
import CoachLibrary from './features/coach/CoachLibrary';
import CoachPage from './features/coach/CoachPage';
import ProgramPreview from './features/coach/ProgramPreview';
import FormCheck from './features/form/FormCheck';
import FormReport from './features/form/FormReport';
import LabHome from './features/lab/LabHome';
import LabRun from './features/lab/LabRun';
import LabReport from './features/lab/LabReport';
import Integrations from './features/integrations/Integrations';
import NotificationsPage from './features/notifications/NotificationsPage';
import CalendarPage from './features/web/CalendarExport';
import TimerPage from './features/timer/TimerPage';
import Home from './features/home/Home';
import Journey from './features/journey/Journey';
import DataPage from './features/more/DataPage';
import More from './features/more/More';
import { AchievementsPage, FuelPage, RulesPage, SettingsPage } from './features/more/Pages';
import Credits from './features/more/Credits';
import SiteSetup from './features/more/SiteSetup';
import Mind from './features/mind/Mind';
import Studio from './features/studio/Studio';
import WriteEntry from './features/mind/WriteEntry';
import MindCheck from './features/mind/MindCheck';
import Breathe from './features/mind/Breathe';
import MindHelp from './features/mind/MindHelp';
import Onboarding from './features/onboarding/Onboarding';
import Welcome from './features/welcome/Welcome';
import ProgramSetup from './features/program/ProgramSetup';
import UploadProgram from './features/program/UploadProgram';
import CoachHub from './features/program/CoachHub';
import Progress from './features/progress/Progress';
import BlockComplete from './features/review/BlockComplete';
import WeekComplete from './features/review/WeekComplete';
import SessionPlayer from './features/session/SessionPlayer';
import WeekView from './features/week/WeekView';

const TABS = [
  { to: '/', label: 'Today', icon: Crosshair },
  { to: '/week', label: 'Week', icon: CalendarDays },
  { to: '/progress', label: 'Progress', icon: Activity },
  { to: '/journey', label: 'Journey', icon: RouteIcon },
  { to: '/more', label: 'More', icon: LayoutGrid },
];

const FOCUS_ROUTES = ['/studio', '/mind/write', '/mind/e/', '/mind/check', '/coach', '/session/', '/checkin', '/week-complete', '/block-complete', '/print', '/calendar'];

function BottomNav() {
  return (
    // A floating frosted bar (CSS). Not WebGL glass: on the dark pages it barely showed, and it
    // repainted the page behind it after every scroll on every screen.
    <nav aria-label="Main" className="fixed bottom-0 inset-x-0 z-40 px-3 pb-safe no-print pointer-events-none">
      <div className="pointer-events-auto relative max-w-lg mx-auto grid grid-cols-5 h-[64px] rounded-[32px] border border-line-2 bg-bg/80 backdrop-blur-xl">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className="relative z-10 flex flex-col items-center justify-center gap-1 rounded-[28px] focus-ring">
            {({ isActive }) => (
              <>
                <Icon size={21} strokeWidth={isActive ? 2.1 : 1.6} className={isActive ? 'text-ink' : 'text-dim'} />
                <span className={cx('text-[13px] font-medium', isActive ? 'text-ink' : 'text-dim')}>{label}</span>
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
    const phase = (sessionDeload ?? deload) ? 'deload' : 'build';
    document.documentElement.dataset.phase = phase;
  }, [loc.pathname, deload]);
}

/** Screens that are a view of the program. Until there is one they show the three ways to get it. */
const PROGRAM_ROUTES = ['/week', '/journey', '/session/', '/checkin', '/review', '/calendar', '/print', '/week-complete', '/block-complete', '/more/validation', '/more/import', '/more/rules'];
const needsProgram = (path: string) => path === '/' || PROGRAM_ROUTES.some((r) => path.startsWith(r));
/** Block review, its print-out, PDF validation and block import belong to the personal build only. */
const PERSONAL_ROUTES = ['/review', '/print', '/more/validation', '/more/import'];

/** Opens the app on the welcome page once per launch (unless turned off in Settings). */
let welcomed = false;
function useWelcomeOnLaunch() {
  const nav = useNavigate();
  const loc = useLocation();
  const on = useStore((s) => s.settings.welcome !== false);
  useEffect(() => {
    if (welcomed) return;
    welcomed = true;
    if (on && loc.pathname === '/') nav('/welcome', { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

function Shell() {
  const loc = useLocation();
  usePhase();
  useTheme();
  useWelcomeOnLaunch();
  useAgentSync();
  // Re-render when the program changes (the registry itself isn't reactive).
  useStore((s) => `${s.activeProgramId ?? ''}|${s.settings.personal ? 1 : 0}`);
  const focus = FOCUS_ROUTES.some((r) => loc.pathname.startsWith(r));
  const empty = !hasProgram() && needsProgram(loc.pathname);
  const notPersonal = hasProgram() && !isPersonalProgram() && PERSONAL_ROUTES.some((r) => loc.pathname.startsWith(r));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <div className="mx-auto w-full max-w-lg md:max-w-2xl min-h-screen">
      <AnimatePresence mode="wait">
        <motion.main key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
          {empty ? (
            <ProgramSetup />
          ) : notPersonal ? (
            <Navigate to="/" replace />
          ) : (
            <Suspense fallback={<div className="min-h-screen" />}>
              <Routes location={loc}>
                <Route path="/" element={<Home />} />
                <Route path="/welcome" element={<Welcome />} />
                <Route path="/program" element={<ProgramSetup />} />
                <Route path="/program/upload" element={<UploadProgram />} />
                <Route path="/clients" element={<CoachHub />} />
                <Route path="/week" element={<WeekView />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/journey" element={<Journey />} />
                <Route path="/more" element={<More />} />
                <Route path="/more/achievements" element={<AchievementsPage />} />
                <Route path="/more/fuel" element={<FuelPage />} />
                <Route path="/more/rules" element={<RulesPage />} />
                <Route path="/more/settings" element={<SettingsPage />} />
                <Route path="/more/data" element={<DataPage />} />
                <Route path="/more/credits" element={<Credits />} />
                <Route path="/more/site" element={<SiteSetup />} />
                <Route path="/more/validation" element={<Validation />} />
                <Route path="/more/import" element={<ImportProgram />} />
                <Route path="/more/devices" element={<Integrations />} />
                <Route path="/more/notifications" element={<NotificationsPage />} />
                <Route path="/more/agents" element={<AgentsPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/timer" element={<TimerPage />} />
                <Route path="/form" element={<FormCheck />} />
                <Route path="/form/r/:id" element={<FormReport />} />
                <Route path="/lab" element={<LabHome />} />
                <Route path="/lab/new/:test" element={<LabRun />} />
                <Route path="/lab/r/:id" element={<LabReport />} />
                <Route path="/mind" element={<Mind />} />
                <Route path="/studio" element={<Studio />} />
                <Route path="/mind/write" element={<WriteEntry />} />
                <Route path="/mind/e/:id" element={<WriteEntry />} />
                <Route path="/mind/check" element={<MindCheck />} />
                <Route path="/mind/breathe" element={<Breathe />} />
                <Route path="/mind/help" element={<MindHelp />} />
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
            </Suspense>
          )}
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
    // The personal build is its own chunk: wait for it before the first screen reads the program.
    cloudReady.then(programReady).then(() => setCloud(true));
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
  // Both live inside the router: onboarding moves to the chosen path before it hands over.
  return isArtifact() ? <MemoryRouter>{content}</MemoryRouter> : <HashRouter>{content}</HashRouter>;
}
