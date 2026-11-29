import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui';
import { parseTempo } from '@/domain/tempo';

/** Explains a tempo prescription. Visualizes one rep; never alters the tempo. */
export function TempoCoach({ tempo, exercise, onClose }: { tempo: string | null; exercise?: string; onClose: () => void }) {
  const phases = tempo ? parseTempo(tempo) : null;
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!phases) return;
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      setActive(i);
      const dur = Math.max(phases[i].seconds, phases[i].seconds === 0 ? 0.35 : 0.6) * 1000;
      t = setTimeout(() => {
        i = (i + 1) % 4;
        step();
      }, dur);
    };
    step();
    return () => clearTimeout(t);
  }, [tempo]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet open={!!tempo} onClose={onClose} title={`TEMPO COACH${exercise ? ` · ${exercise.toUpperCase()}` : ''}`}>
      {phases && (
        <div>
          <div className="flex justify-center gap-2 mt-2">
            {phases.map((p, i) => (
              <motion.div
                key={i}
                animate={{ scale: active === i ? 1.06 : 1, opacity: active === i ? 1 : 0.45 }}
                className={`w-[64px] h-[84px] rounded-2xl grid place-items-center border ${active === i ? 'border-accent bg-accent-soft' : 'border-line-2 bg-surface-3'}`}
              >
                <span className="mono text-[40px] font-semibold">{p.digit}</span>
              </motion.div>
            ))}
          </div>
          <div className="mt-6 divide-y divide-line">
            {phases.map((p, i) => (
              <div key={i} className={`flex items-center justify-between py-3 transition-colors ${active === i ? 'text-ink' : 'text-muted'}`}>
                <span className="eyebrow !text-inherit">{p.label}</span>
                <span className="display-wide text-[14px]">{p.text}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 h-1.5 rounded-full bg-surface-3 overflow-hidden">
            <motion.div key={active} className="h-full bg-accent" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: Math.max(phases[active].seconds, 0.35), ease: 'linear' }} />
          </div>
          <p className="text-[12.5px] text-muted mt-4 leading-relaxed">
            Read as ECCENTRIC · PAUSE · CONCENTRIC · TOP. “X” = explode. Prescribed tempo: <span className="mono text-ink">{tempo}</span>.
          </p>
        </div>
      )}
    </Sheet>
  );
}
