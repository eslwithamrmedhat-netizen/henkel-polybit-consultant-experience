import { motion } from 'framer-motion';

export function XpBurst({ amount, label, delay = 0.3 }: { amount: number; label?: string; delay?: number }) {
  return (
    <motion.div
      className="mt-8 inline-flex items-center gap-3"
      initial={{ opacity: 0, y: 12, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: 'spring', damping: 16 }}
    >
      <motion.span
        className="mono text-[28px] font-semibold text-accent-hi"
        initial={{ filter: 'blur(6px)' }}
        animate={{ filter: 'blur(0px)' }}
        transition={{ delay: delay + 0.1, duration: 0.5 }}
      >
        +{amount} XP
      </motion.span>
      {label && <span className="eyebrow">{label}</span>}
    </motion.div>
  );
}
