import { ArrowRight, FileUp, Sparkles, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eyebrow, haptic } from '@/components/ui';

export type ProgramPath = 'upload' | 'ai' | 'coach';

export const PATH_ROUTE: Record<ProgramPath, string> = { upload: '/program/upload', ai: '/coach', coach: '/clients' };

const PATHS: { id: ProgramPath; icon: ReactNode; title: string; sub: string }[] = [
  { id: 'upload', icon: <FileUp size={20} />, title: 'I have a program', sub: 'Upload a PDF, a photo, a file or a link. The app turns it into daily sessions you can log.' },
  { id: 'ai', icon: <Sparkles size={20} />, title: 'Build me one', sub: 'Answer a few questions and the AI coach writes a full program around your goal, time and equipment.' },
  { id: 'coach', icon: <Users size={20} />, title: 'I’m a coach', sub: 'Write or upload programs for your clients and send each one a program file.' },
];

/** The three ways to get a program. Used in onboarding and wherever the app needs one. */
export function ProgramPaths({ onPick }: { onPick: (p: ProgramPath) => void }) {
  return (
    <div className="grid gap-2.5">
      {PATHS.map((p) => (
        <button
          key={p.id}
          onClick={() => {
            haptic(8);
            onPick(p.id);
          }}
          className="card w-full text-left p-4 flex items-start gap-3.5 active:scale-[0.99] transition-transform"
        >
          <span className="h-10 w-10 rounded-2xl grid place-items-center bg-accent/12 text-accent shrink-0">{p.icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink">{p.title}</span>
            <span className="block text-[13.5px] text-muted mt-1 leading-snug">{p.sub}</span>
          </span>
          <ArrowRight size={18} className="text-dim mt-2.5 shrink-0" />
        </button>
      ))}
    </div>
  );
}

/** Shown in place of program screens (Today, Week, Journey…) until there is a program. */
export default function ProgramSetup() {
  const nav = useNavigate();
  return (
    <div className="pb-nav px-4 pt-safe">
      <div className="pt-10 pb-6 px-1">
        <Eyebrow className="!text-accent-hi">Your training</Eyebrow>
        <h1 className="display text-[44px] leading-[0.92] mt-2">Pick a program</h1>
        <p className="text-[14.5px] text-muted mt-3 leading-relaxed">Everything here runs on a program: today’s session, the week, your progress. Choose how you want to get one.</p>
      </div>
      <ProgramPaths onPick={(p) => nav(PATH_ROUTE[p])} />
    </div>
  );
}
