import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, SkipForward } from 'lucide-react';
import { Ring } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import { useRestCountdown, type RestTimer } from './useRestTimer';

export function RestTimerBar({ t }: { t: RestTimer }) {
  return <AnimatePresence>{t.active && <Bar t={t} />}</AnimatePresence>;
}

/** The ticking lives here, so only this bar redraws during a rest. */
function Bar({ t }: { t: RestTimer }) {
  const remaining = useRestCountdown(t);
  return (
    <motion.div
      initial={{ y: 120, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 120, opacity: 0 }}
      transition={{ type: 'spring', damping: 26, stiffness: 300 }}
      className="fixed left-0 right-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-40 px-4 flex justify-center"
    >
      <div className="glass rounded-lg w-full max-w-lg p-3 pr-3.5 flex items-center gap-3.5 shadow-[var(--pop-shadow)]">
        <Ring value={t.total ? remaining / t.total : 0} size={56} stroke={4} color={remaining === 0 ? 'var(--go)' : 'var(--accent)'}>
          <span className="mono text-[13px]">{remaining === 0 ? 'Go' : fmtTime(remaining)}</span>
        </Ring>
        <div className="flex-1 min-w-0">
          <div className="eyebrow">{t.paused ? 'Paused' : remaining === 0 ? 'Rest complete' : 'Rest'}</div>
          <div className="display-wide text-[12px] truncate mt-0.5">{t.label}</div>
        </div>
        <button onClick={() => t.add(15)} className="h-11 px-3 rounded-xl bg-[var(--fill)] mono text-[12px]">
          +15
        </button>
        <button onClick={t.togglePause} aria-label={t.paused ? 'Resume' : 'Pause'} className="h-11 w-11 grid place-items-center rounded-xl bg-[var(--fill)]">
          {t.paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button onClick={t.skip} aria-label="Skip rest" className="h-11 w-11 grid place-items-center rounded-xl bg-[var(--fill)]">
          <SkipForward size={16} />
        </button>
      </div>
    </motion.div>
  );
}
