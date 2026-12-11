import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eyebrow } from '@/components/ui';
import { Mark } from '@/components/Mark';
import { useStore } from '@/store/store';
import { PATH_ROUTE, ProgramPaths, type ProgramPath } from '../program/ProgramSetup';

const ease = [0.16, 1, 0.3, 1] as const;

/** First run: your name, then the three ways to get a program (upload, AI coach, coach mode). */
export default function Onboarding() {
  const set = useStore((s) => s.setSettings);
  const saved = useStore((s) => s.settings.name);
  const nav = useNavigate();
  const [step, setStep] = useState<0 | 1>(0);
  const [name, setName] = useState(saved ?? '');

  const finish = (path: ProgramPath | null) => {
    // Move first: the app swaps onboarding for the shell as soon as onboarded is set.
    nav(path ? PATH_ROUTE[path] : '/welcome', { replace: true });
    set({ onboarded: true, name: name.trim().slice(0, 40) || undefined, role: path === 'coach' ? 'coach' : 'athlete' });
  };

  return (
    <div className="min-h-screen flex flex-col px-6 pt-safe pb-safe relative overflow-hidden">
      {step === 0 ? (
        <>
          <div className="relative flex-1 flex flex-col justify-center">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
              <Mark size={48} className="text-ink mb-6" />
              <Eyebrow className="!text-accent-hi">Welcome</Eyebrow>
            </motion.div>
            <motion.h1 className="poster text-[124px] mt-4" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.7, ease }}>
              Lock
              <br />
              In
            </motion.h1>
            <motion.p className="text-[16px] text-ink/85 mt-6 max-w-sm leading-relaxed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
              You don’t need motivation. You need today’s mission.
            </motion.p>
            <motion.div className="mt-10" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
              <label htmlFor="ob-name" className="text-[13px] text-muted">
                What should we call you?
              </label>
              <input
                id="ob-name"
                className="field field-left mt-2"
                autoComplete="given-name"
                placeholder="Your first name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && name.trim() && setStep(1)}
                data-raw
              />
            </motion.div>
          </div>
          <motion.div className="relative grid gap-2.5 mt-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            <button className="btn btn-primary w-full" disabled={!name.trim()} onClick={() => setStep(1)}>
              Continue <ArrowRight size={18} />
            </button>
            <button className="btn btn-quiet w-full" onClick={() => setStep(1)}>
              Skip
            </button>
          </motion.div>
        </>
      ) : (
        <motion.div className="relative flex-1 flex flex-col" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease }}>
          <div className="pt-16 pb-8">
            <Eyebrow className="!text-accent-hi">{name.trim() ? `Hi ${name.trim()}` : 'Step 2 of 2'}</Eyebrow>
            <h1 className="display text-[48px] leading-[0.92] mt-3">How do you train?</h1>
            <p className="text-[14.5px] text-muted mt-3 leading-relaxed">LOCK IN runs on your program. Pick one way to start; you can add the others later in Programs.</p>
          </div>
          <ProgramPaths onPick={finish} />
          <div className="flex-1" />
          <button className="btn btn-quiet w-full mt-6" onClick={() => finish(null)}>
            Look around first
          </button>
        </motion.div>
      )}
    </div>
  );
}
