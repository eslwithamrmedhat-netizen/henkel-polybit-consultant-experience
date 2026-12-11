import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Counter, Eyebrow } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import { consistency, kpiSummary, KPI_DEFS } from '@/domain/metrics';
import { engineResult } from '@/domain/review';
import { ALL_SESSIONS, isPersonalProgram, PROGRAM } from '@/program/program';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';

export default function BlockComplete() {
  const state = useAppState();
  const ack = useStore((s) => s.acknowledgeBlock);
  const nav = useNavigate();
  const sessions = ALL_SESSIONS.filter((r) => r.block.number === 1 && state.sessions[r.session.id]?.status === 'complete');
  const hours = sessions.reduce((a, r) => a + (state.sessions[r.session.id]?.elapsedSec ?? r.session.durationMin * 60), 0) / 3600;
  const dl = kpiSummary(state, KPI_DEFS.find((d) => d.id === 'deadlift')!);
  const pu = kpiSummary(state, KPI_DEFS.find((d) => d.id === 'pullup')!);
  const eng = engineResult(state);
  const c = consistency(state, undefined, 10_000);

  const line = (label: string, a?: string, b?: string) => (
    <div className="flex items-baseline justify-between border-b border-line py-3.5">
      <span className="display-wide text-[13px]">{label}</span>
      <span className="mono text-[15px]">
        {a ?? '—'} <span className="text-accent">→</span> {b ?? '—'}
      </span>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col px-6 pt-safe pb-safe relative overflow-hidden">
      <div className="relative flex-1 pt-12">
        <motion.div initial={{ opacity: 0, letterSpacing: '0.5em' }} animate={{ opacity: 1, letterSpacing: '0.16em' }} transition={{ duration: 1.2 }}>
          <Eyebrow className="!text-accent-hi">{PROGRAM.name}</Eyebrow>
        </motion.div>
        <motion.h1 className="display text-[78px] mt-3 leading-[0.84]" initial={{ opacity: 0, y: 20, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.2, duration: 0.8 }}>
          {isPersonalProgram() ? 'Block 1' : 'Program'}
          <br />
          Complete
        </motion.h1>

        <motion.div className="grid grid-cols-3 gap-4 mt-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          <div>
            <div className="mono text-[36px] leading-none">4</div>
            <Eyebrow className="mt-2">Weeks</Eyebrow>
          </div>
          <div>
            <div className="mono text-[36px] leading-none">
              <Counter value={sessions.length} />
            </div>
            <Eyebrow className="mt-2">Sessions</Eyebrow>
          </div>
          <div>
            <div className="mono text-[36px] leading-none">
              <Counter value={hours} decimals={1} />
            </div>
            <Eyebrow className="mt-2">Hours</Eyebrow>
          </div>
        </motion.div>

        <motion.div className="mt-8" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>
          {line('DEADLIFT', dl.start?.display, dl.current?.display)}
          {line('PULL-UP', pu.start?.display, pu.current?.display)}
          <div className="flex items-baseline justify-between border-b border-line py-3.5">
            <span className="display-wide text-[13px]">2K row</span>
            <span className="mono text-[15px]">{eng.time !== undefined ? fmtTime(eng.time) : '—'}</span>
          </div>
          <div className="flex items-baseline justify-between py-3.5">
            <span className="display-wide text-[13px]">Consistency</span>
            <span className="mono text-[15px]">{c.score}%</span>
          </div>
        </motion.div>

        <motion.div className="mt-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 1 }}>
          <div className="display text-[34px]">The base is built.</div>
          <div className="display text-[34px] text-muted">Block 2 awaits.</div>
        </motion.div>
      </div>
      <motion.button
        className="relative btn btn-primary w-full mt-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8 }}
        onClick={() => {
          ack(1);
          nav(isPersonalProgram() ? '/review' : '/coach', { replace: true });
        }}
      >
        {isPersonalProgram() ? 'Block review' : 'Build the next program'} <ArrowRight size={18} />
      </motion.button>
    </div>
  );
}
