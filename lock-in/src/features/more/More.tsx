import { agentsConnected } from '@/agents/client';
import {
  Activity,
  Aperture,
  Award,
  Bell,
  Bot,
  Sun,
  Users,
  NotebookPen,
  ScanLine,
  BookOpen,
  Timer,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileUp,
  FlaskConical,
  HeartPulse,
  Scale,
  Settings,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { hasProgram, isPersonalProgram, PROGRAM } from '@/program/program';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow } from '@/components/ui';
import { achievements, levelFor, totalXp } from '@/domain/metrics';
import { useAppState } from '@/store/hooks';

export default function More() {
  const state = useAppState();
  const nav = useNavigate();
  const xp = totalXp(state);
  const lvl = levelFor(xp);
  const earned = achievements(state).filter((a) => a.earned).length;
  const agentsOn = agentsConnected(state.agents);
  const Row = ({ icon, title, sub, to }: { icon: ReactNode; title: string; sub: string; to: string }) => (
    <button onClick={() => nav(to)} className="w-full flex items-center gap-4 px-4 py-4 text-left">
      <span className="h-10 w-10 rounded-xl bg-surface-3 grid place-items-center text-muted">{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block display-wide text-[13px]">{title}</span>
        <span className="block eyebrow !text-[12px] mt-0.5 truncate">{sub}</span>
      </span>
      <ChevronRight size={16} className="text-dim" />
    </button>
  );
  return (
    <div className="pb-nav">
      <header className="pt-safe px-5 pt-6">
        <Eyebrow>Lock In</Eyebrow>
        <h1 className="display text-[52px] mt-2">More</h1>
      </header>
      <div className="px-4 mt-4 space-y-3">
        <Card className="divide-y divide-line">
          {Row({ icon: <Award size={18} />, title: 'XP & ACHIEVEMENTS', sub: `${lvl.name} · ${xp} XP · ${earned}/7 EARNED`, to: '/more/achievements' })}
          {Row({
            icon: <Sparkles size={18} />,
            title: 'PROGRAMS',
            sub: hasProgram() ? `RUNNING ${PROGRAM.name} · AI COACH · UPLOAD` : 'AI COACH · UPLOAD YOURS',
            to: '/coach/programs',
          })}
          {Row({ icon: <Users size={18} />, title: 'COACH MODE', sub: 'PROGRAMS FOR CLIENTS · SHARE AS A FILE', to: '/clients' })}
          {Row({ icon: <Bot size={18} />, title: 'AI AGENTS', sub: agentsOn ? 'CONNECTED · READ-ONLY' : 'CLAUDE · ANY MCP AGENT', to: '/more/agents' })}
          {isPersonalProgram() && Row({ icon: <ClipboardCheck size={18} />, title: 'BLOCK REVIEW', sub: 'RE-TESTS · DECISION RULES · EXPORT', to: '/review' })}
          {Row({ icon: <ScanLine size={18} />, title: 'FORM CHECK', sub: 'FILM A SET · EVERY REP GRADED · BAR SPEED', to: '/form' })}
          {Row({ icon: <Activity size={18} />, title: 'MOVEMENT LAB', sub: 'LEFT VS RIGHT · KNEES · HIPS · JUMPS · 3D', to: '/lab' })}
          {Row({ icon: <NotebookPen size={18} />, title: 'JOURNAL', sub: 'MOOD · REFLECT · TWO-WEEK CHECK · PRIVATE', to: '/mind' })}
          {Row({ icon: <Aperture size={18} />, title: 'STUDIO', sub: 'LOOKS · COLOUR · INSTAGRAM EXPORT', to: '/studio' })}
          {isPersonalProgram()
            ? Row({ icon: <Utensils size={18} />, title: 'FUEL THE BUILD', sub: 'MAINTENANCE PHASE', to: '/more/fuel' })
            : Row({ icon: <Utensils size={18} />, title: 'FUEL', sub: 'PROTEIN · WATER · MEALS', to: '/more/fuel' })}
          {hasProgram() &&
            Row({ icon: <BookOpen size={18} />, title: isPersonalProgram() ? 'HOW THIS BLOCK WORKS' : 'HOW THIS PROGRAM WORKS', sub: 'RULES · WARM-UPS · AT A GLANCE', to: '/more/rules' })}
          {Row({ icon: <Sun size={18} />, title: 'WELCOME', sub: 'NAME · DATE · WEATHER · TODAY’S HIGHLIGHTS', to: '/welcome' })}
        </Card>
        <Card className="divide-y divide-line">
          {Row({ icon: <Timer size={18} />, title: 'TIMER', sub: 'COUNTDOWN · STOPWATCH · INTERVALS · EMOM · PROGRAM PIECES', to: '/timer' })}
          {Row({ icon: <Bell size={18} />, title: 'NOTIFICATIONS', sub: 'REMINDERS · CHECK-INS · AFFIRMATIONS · PROGRESS', to: '/more/notifications' })}
          {Row({ icon: <HeartPulse size={18} />, title: 'WHOOP & APPLE HEALTH', sub: 'RECOVERY · HRV · SLEEP · GARMIN INSTINCT', to: '/more/devices' })}
          {isPersonalProgram() && Row({ icon: <FileUp size={18} />, title: 'IMPORT PROGRAM PDF', sub: 'LOAD BLOCKS 2–4 · REVIEW BEFORE ACTIVATING', to: '/more/import' })}
          {Row({ icon: <Download size={18} />, title: 'EXPORT & BACKUP', sub: 'JSON · CSV · PRINTABLE · IMPORT · RESET', to: '/more/data' })}
          {Row({ icon: <Settings size={18} />, title: 'SETTINGS', sub: 'DATES · REFERENCE MAXES · SOUND', to: '/more/settings' })}
          {isPersonalProgram() && Row({ icon: <FlaskConical size={18} />, title: 'PROGRAM VALIDATION', sub: 'PDF PRESCRIPTION VS APP DATA', to: '/more/validation' })}
          {Row({ icon: <Scale size={18} />, title: 'CREDITS & LICENCES', sub: 'OPEN-SOURCE BODY OUTLINES AND EXERCISE TEXT', to: '/more/credits' })}
        </Card>
        <p className="text-center eyebrow !text-[12px] !text-dim pt-4">All data stays on this device · Works offline</p>
      </div>
    </div>
  );
}
