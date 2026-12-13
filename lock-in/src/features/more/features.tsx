import {
  Activity,
  Aperture,
  Award,
  Bell,
  Bot,
  BookOpen,
  ClipboardCheck,
  Download,
  FileUp,
  FlaskConical,
  HeartPulse,
  NotebookPen,
  Scale,
  Server,
  ScanLine,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { hasProgram, isPersonalProgram } from '@/program/program';
import { isArtifact } from '@/native/artifactEnv';
import { platform } from '@/native/platform';

/**
 * Every tool in the app, in one list. The More tab groups and searches it; Today shows the ones the
 * person pinned (settings.quickTools) as a row of shortcuts.
 */
export interface Feature {
  id: string;
  title: string;
  /** Short label for a small tile. */
  short: string;
  sub: string;
  to: string;
  icon: LucideIcon;
  group: FeatureGroup;
  /** Extra words people might search for. */
  keywords?: string;
  show?: () => boolean;
}

export type FeatureGroup = 'train' | 'body' | 'share' | 'app';
export const GROUPS: { id: FeatureGroup; title: string }[] = [
  { id: 'train', title: 'Training' },
  { id: 'body', title: 'Body & mind' },
  { id: 'share', title: 'Create & share' },
  { id: 'app', title: 'App' },
];

export const FEATURES: Feature[] = [
  {
    id: 'programs',
    title: 'Programs',
    short: 'Programs',
    sub: 'Your programs · AI coach · upload yours',
    to: '/coach/programs',
    icon: Sparkles,
    group: 'train',
    keywords: 'plan coach ai build upload pdf switch',
  },
  { id: 'timer', title: 'Timer', short: 'Timer', sub: 'Countdown · stopwatch · intervals · EMOM', to: '/timer', icon: Timer, group: 'train', keywords: 'rest clock tabata amrap stopwatch' },
  {
    id: 'form',
    title: 'Form check',
    short: 'Form check',
    sub: 'Film a set · every rep graded · bar speed',
    to: '/form',
    icon: ScanLine,
    group: 'train',
    keywords: 'video camera technique squat deadlift reps',
  },
  { id: 'lab', title: 'Movement lab', short: 'Lab', sub: 'Left vs right · knees · hips · jumps · 3D', to: '/lab', icon: Activity, group: 'train', keywords: 'asymmetry balance mobility jump test' },
  {
    id: 'rules',
    title: 'How this program works',
    short: 'How it works',
    sub: 'Rules · warm-ups · at a glance',
    to: '/more/rules',
    icon: BookOpen,
    group: 'train',
    keywords: 'guide warm up rules help',
    show: hasProgram,
  },
  { id: 'review', title: 'Block review', short: 'Review', sub: 'Re-tests · decision rules · export', to: '/review', icon: ClipboardCheck, group: 'train', show: isPersonalProgram },
  { id: 'import', title: 'Import program PDF', short: 'Import PDF', sub: 'Load blocks 2–4 · review before activating', to: '/more/import', icon: FileUp, group: 'train', show: isPersonalProgram },
  { id: 'validation', title: 'Program validation', short: 'Validation', sub: 'PDF prescription vs app data', to: '/more/validation', icon: FlaskConical, group: 'train', show: isPersonalProgram },
  { id: 'clients', title: 'Coach mode', short: 'Clients', sub: 'Programs for clients · share as a file', to: '/clients', icon: Users, group: 'train', keywords: 'coach clients athletes' },

  {
    id: 'journal',
    title: 'Journal',
    short: 'Journal',
    sub: 'Mood · reflect · two-week check · private',
    to: '/mind',
    icon: NotebookPen,
    group: 'body',
    keywords: 'mind mood diary stress breathe mental',
  },
  { id: 'fuel', title: 'Fuel', short: 'Fuel', sub: 'Protein · water · meals', to: '/more/fuel', icon: Utensils, group: 'body', keywords: 'food nutrition diet protein water eat' },
  {
    id: 'devices',
    title: 'WHOOP & Apple Health',
    short: 'Devices',
    sub: 'Recovery · HRV · sleep · Garmin',
    to: '/more/devices',
    icon: HeartPulse,
    group: 'body',
    keywords: 'whoop garmin watch health sleep recovery hrv wearable',
  },
  { id: 'achievements', title: 'XP & achievements', short: 'Awards', sub: 'Level · streaks · badges', to: '/more/achievements', icon: Award, group: 'body', keywords: 'xp level badges streak' },

  { id: 'studio', title: 'Studio', short: 'Studio', sub: 'Looks · colour · Instagram export', to: '/studio', icon: Aperture, group: 'share', keywords: 'photo video edit instagram reel' },
  { id: 'agents', title: 'AI agents', short: 'AI agents', sub: 'Claude · any MCP agent · read-only', to: '/more/agents', icon: Bot, group: 'share', keywords: 'claude mcp chatgpt connect' },
  {
    id: 'data',
    title: 'Export & backup',
    short: 'Backup',
    sub: 'JSON · CSV · printable · import · reset',
    to: '/more/data',
    icon: Download,
    group: 'share',
    keywords: 'export csv backup restore reset print',
  },

  {
    id: 'notifications',
    title: 'Notifications',
    short: 'Reminders',
    sub: 'Reminders · check-ins · affirmations',
    to: '/more/notifications',
    icon: Bell,
    group: 'app',
    keywords: 'reminder push alert notify',
  },
  {
    id: 'settings',
    title: 'Settings',
    short: 'Settings',
    sub: 'Start date · theme · maxes · sound',
    to: '/more/settings',
    icon: Settings,
    group: 'app',
    keywords: 'start date theme dark light name maxes sound schedule',
  },
  { id: 'welcome', title: 'Welcome page', short: 'Welcome', sub: 'Name · date · weather · highlights', to: '/welcome', icon: Sun, group: 'app', keywords: 'weather city greeting' },
  {
    id: 'site',
    title: 'Site setup',
    short: 'Site setup',
    sub: 'For whoever hosts this site: what’s on, what needs a key',
    to: '/more/site',
    icon: Server,
    group: 'app',
    keywords: 'cloudflare server hosting whoop key anthropic reminders setup admin',
    show: () => platform() === 'web' && !isArtifact(),
  },
  { id: 'credits', title: 'Credits & licences', short: 'Credits', sub: 'Open-source body outlines and exercise text', to: '/more/credits', icon: Scale, group: 'app' },
];

/** Shown on Today until the person picks their own. */
export const DEFAULT_QUICK = ['timer', 'form', 'journal', 'fuel', 'devices'];
export const MAX_QUICK = 6;

export const visibleFeatures = () => FEATURES.filter((f) => !f.show || f.show());
export const featureById = (id: string) => FEATURES.find((f) => f.id === id);

export function quickTools(ids: string[] | undefined): Feature[] {
  return (ids ?? DEFAULT_QUICK)
    .map(featureById)
    .filter((f): f is Feature => !!f && (!f.show || f.show()))
    .slice(0, MAX_QUICK);
}

export function searchFeatures(q: string): Feature[] {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return visibleFeatures().filter((f) => {
    const hay = `${f.title} ${f.sub} ${f.keywords ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
