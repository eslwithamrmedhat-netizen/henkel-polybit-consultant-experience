import { ChevronRight, FileUp, Share2, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader } from '@/components/ui';
import { useStore } from '@/store/store';

/**
 * Coach mode, the thin first version: write programs with the AI coach or upload the ones you
 * already sell, then send each client a program file they open in their own LOCK IN.
 */
export default function CoachHub() {
  const nav = useNavigate();
  const programs = useStore((s) => s.customPrograms);
  const list = Object.values(programs).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const steps = [
    { icon: <Sparkles size={18} />, title: 'Write a program with AI', sub: 'Fill in the intake with your client’s goal, schedule and injuries.', to: '/coach' },
    { icon: <FileUp size={18} />, title: 'Upload one you already use', sub: 'PDF, photo, link or text. The AI copies it in as written.', to: '/program/upload' },
  ];

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Coach mode" title="Programs for clients" />
      <div className="px-4 space-y-4">
        <p className="text-[14px] text-muted leading-relaxed px-1">
          Build or upload a program, then tap <span className="text-ink">Share program file</span> on it. Your client opens the file in their LOCK IN under Programs → Upload and trains from it,
          logging every set.
        </p>

        <Card className="divide-y divide-line">
          {steps.map((s) => (
            <button key={s.to} onClick={() => nav(s.to)} className="w-full text-left flex items-center gap-3 p-4">
              <span className="h-9 w-9 rounded-xl grid place-items-center bg-accent/12 text-accent shrink-0">{s.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{s.title}</span>
                <span className="block text-[13px] text-muted mt-0.5">{s.sub}</span>
              </span>
              <ChevronRight size={16} className="text-dim shrink-0" />
            </button>
          ))}
        </Card>

        <Eyebrow className="px-1 pt-2">Your programs</Eyebrow>
        {list.length ? (
          <Card className="divide-y divide-line">
            {list.map((p) => (
              <button key={p.id} onClick={() => nav(`/coach/p/${p.id}`)} className="w-full text-left flex items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block display-wide text-[13.5px] truncate">{p.plan.blueprint.name.toUpperCase()}</span>
                  <span className="block eyebrow !text-[12px] mt-1">
                    {p.answers.weeks} wk · {p.answers.days}×/wk
                  </span>
                </span>
                <Share2 size={16} className="text-dim shrink-0" />
              </button>
            ))}
          </Card>
        ) : (
          <p className="text-[13px] text-muted px-1">No programs yet. Write or upload your first one above.</p>
        )}

        <p className="text-[12.5px] text-dim px-1 leading-relaxed">
          Not in coach mode yet: client accounts, seeing your clients’ logs, and messaging. Each client keeps their own data on their own phone.
        </p>
      </div>
    </div>
  );
}
