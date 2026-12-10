import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { haptic, Sheet } from '@/components/ui';
import { beep } from './useRestTimer';
import { useWakeLock } from '../timer/Timers';
import { parseTempo } from '@/domain/tempo';

/** Explains a tempo prescription. Visualizes one rep; never alters the tempo. */
export function TempoCoach({ tempo, exercise, onClose }: { tempo: string | null; exercise?: string; onClose: () => void }) {
  const phases = tempo ? parseTempo(tempo) : null;
  const [active, setActive] = useState(0);
  const [cues, setCues] = useState(false);
  const [reps, setReps] = useState(0);
  useWakeLock(cues);

  useEffect(() => {
    if (!phases) return;
    let i = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // one tone per phase: down (low), pause (mid), drive (high, double), top (soft)
    const TONE = [440, 587, 988, 523];
    const step = () => {
      setActive(i);
      const p = phases[i];
      const dur = Math.max(p.seconds, p.seconds === 0 ? 0.35 : 0.6) * 1000;
      if (cues && p.seconds > 0) {
        beep(TONE[i], i === 2 ? 120 : 150, i === 2 ? 2 : 1);
        haptic(i === 2 ? 20 : 8);
        for (let k = 1; k < Math.floor(p.seconds); k++) timers.push(setTimeout(() => beep(TONE[i], 50), k * 1000));
      } else if (cues && p.digit === 'X') {
        beep(TONE[2], 120, 2);
        haptic(20);
      }
      timers.push(
        setTimeout(() => {
          i = (i + 1) % 4;
          if (i === 0 && cues) setReps((r) => r + 1);
          step();
        }, dur),
      );
    };
    step();
    return () => timers.forEach(clearTimeout);
  }, [tempo, cues]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <div className="mt-5 h-1.5 rounded-[1px] bg-surface-3 overflow-hidden">
            <motion.div key={active} className="h-full bg-accent" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: Math.max(phases[active].seconds, 0.35), ease: 'linear' }} />
          </div>
          <button
            onClick={() => {
              setReps(0);
              setCues((c) => !c);
            }}
            className={`btn w-full mt-5 ${cues ? 'btn-ghost !text-accent-hi' : 'btn-primary'}`}
          >
            {cues ? `STOP REP CUES · ${reps} REPS` : 'PLAY REP CUES'}
          </button>
          <p className="text-[11.5px] text-dim mt-2">Low tone = lower · mid = pause · double high = drive · soft = top. Turn the sound up; timer sounds must be on in Settings.</p>
          <p className="text-[12.5px] text-muted mt-4 leading-relaxed">
            Read as ECCENTRIC · PAUSE · CONCENTRIC · TOP. “X” = explode. Prescribed tempo: <span className="mono text-ink">{tempo}</span>.
          </p>
        </div>
      )}
    </Sheet>
  );
}
