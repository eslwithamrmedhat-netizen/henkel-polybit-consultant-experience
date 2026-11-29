import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Eyebrow } from '@/components/ui';
import { addDays, diffDays, fmtShort, nextMonday, toISO } from '@/domain/dates';
import { useStore } from '@/store/store';

/** Optional vacation → build transition. */
export default function Onboarding() {
  const set = useStore((s) => s.setSettings);
  const devDate = useStore((s) => s.settings.devDate);
  const today = devDate ?? toISO(new Date());
  const [ret, setRet] = useState(today);
  const start = nextMonday(ret);
  const days = diffDays(start, today);

  return (
    <div className="min-h-screen flex flex-col px-6 pt-safe pb-safe relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-[65vh] bg-[radial-gradient(70%_60%_at_80%_0%,var(--accent-soft),transparent_70%)]" />
      <div className="relative flex-1 flex flex-col justify-center">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
          <Eyebrow className="!text-accent-hi">16-WEEK HYBRID BUILD</Eyebrow>
        </motion.div>
        <motion.h1 className="display text-[96px] mt-3 leading-[0.82]" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
          LOCK
          <br />
          IN
        </motion.h1>
        <motion.p className="text-[16px] text-ink/85 mt-6 max-w-sm leading-relaxed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
          You don’t need motivation. You need today’s mission.
        </motion.p>

        <motion.div className="mt-10 card p-5" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
          <Eyebrow>RETURN DATE</Eyebrow>
          <p className="text-[13px] text-muted mt-1.5">When are you back from vacation? Block 1 starts the Monday on or after.</p>
          <input type="date" className="field field-left mt-3" value={ret} min={addDays(today, -60)} onChange={(e) => e.target.value && setRet(e.target.value)} />
          <div className="grid grid-cols-2 gap-3 mt-4">
            <div>
              <Eyebrow className="!text-[9px]">BLOCK 1 · DAY 1</Eyebrow>
              <div className="mono text-[15px] mt-1">{fmtShort(start)}</div>
            </div>
            <div>
              <Eyebrow className="!text-[9px]">DAYS UNTIL LOCK IN</Eyebrow>
              <div className="mono text-[15px] mt-1">{Math.max(0, days)}</div>
            </div>
          </div>
          <p className="text-[12px] text-dim mt-4">No compensatory dieting before or after the trip. The build runs on maintenance.</p>
        </motion.div>
      </div>
      <motion.div className="relative grid gap-2.5 mt-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
        <button className="btn btn-primary w-full" onClick={() => set({ onboarded: true, returnDate: ret, startDate: start })}>
          SET THE DATE <ArrowRight size={18} />
        </button>
        <button className="btn btn-quiet w-full" onClick={() => set({ onboarded: true, startDate: nextMonday(today) })}>
          SKIP · START NEXT MONDAY ({fmtShort(nextMonday(today))})
        </button>
      </motion.div>
    </div>
  );
}
