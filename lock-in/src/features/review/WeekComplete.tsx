import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Counter, Eyebrow, TrendMark } from '@/components/ui';
import { weekSummary } from '@/domain/metrics';
import { getWeek, lastLoadedWeek } from '@/program/program';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';

export default function WeekComplete() {
  const { w = '1' } = useParams();
  const week = Number(w);
  const state = useAppState();
  const ack = useStore((s) => s.acknowledgeWeek);
  const nav = useNavigate();
  const s = weekSummary(state, week);
  const isLast = week >= lastLoadedWeek();
  const deload = getWeek(week)?.deload;

  const next = () => {
    ack(week);
    if (isLast) nav('/block-complete', { replace: true });
    else nav('/', { replace: true });
  };

  const rows: [string, { done: number; total: number }][] = [
    ['LIFTS', s.lifts],
    ['ENGINE', s.engine],
    ['LONG DAY', s.long],
  ];

  return (
    <div className="min-h-screen flex flex-col px-6 pt-safe pb-safe">
      <div className="flex-1 pt-10">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Eyebrow className="!text-accent-hi">{deload ? 'Deload + re-tests' : getWeek(week)?.name}</Eyebrow>
          <h1 className="display text-[68px] mt-3 leading-[0.85]">
            Week {week}
            <br />
            Complete
          </h1>
        </motion.div>

        <div className="mt-10 space-y-3">
          {rows.map(([l, v], i) => (
            <motion.div key={l} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.1 }} className="flex items-baseline justify-between border-b border-line pb-3">
              <span className="mono text-[30px]">
                {v.done} <span className="text-dim">/ {v.total}</span>
              </span>
              <span className="display-wide text-[13px]">{l}</span>
            </motion.div>
          ))}
        </div>

        <motion.div className="mt-8 grid grid-cols-2 gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
          <div>
            <Eyebrow>Consistency</Eyebrow>
            <div className="mono text-[44px] leading-none mt-2">
              <Counter value={s.consistency} />%
            </div>
          </div>
          <div>
            <Eyebrow>PRs</Eyebrow>
            <div className="mono text-[44px] leading-none mt-2">
              <Counter value={s.prs} />
            </div>
          </div>
        </motion.div>

        <motion.div className="mt-10" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}>
          <Eyebrow>What changed?</Eyebrow>
          <div className="mt-3 space-y-2.5">
            {[
              ['STRENGTH', s.strength],
              ['ENGINE', s.engineTrend],
              ['READINESS', s.readiness],
            ].map(([l, t]) => (
              <div key={l as string} className="flex items-center justify-between">
                <span className="display-wide text-[15px]">{l as string}</span>
                <TrendMark trend={t as never} className="text-[22px]" />
              </div>
            ))}
          </div>
          {deload && <p className="text-[12.5px] text-muted mt-4">Deload week — lower numbers are the plan.</p>}
        </motion.div>
      </div>

      <motion.button className="btn btn-primary w-full mt-8" onClick={next} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
        {isLast ? 'Block 1 summary' : `Enter week ${week + 1}`} <ArrowRight size={18} />
      </motion.button>
    </div>
  );
}
