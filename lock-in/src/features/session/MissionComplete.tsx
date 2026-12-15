import { motion } from 'framer-motion';
import { ArrowRight, Trophy } from 'lucide-react';
import { Counter, Eyebrow } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import type { levelFor, PrEvent, ScoreValue } from '@/domain/metrics';
import { sentence } from '@/components/case';
import type { Session } from '@/program/types';

export interface CompleteInfo {
  xp: number;
  level: ReturnType<typeof levelFor>;
  leveledUp: boolean;
  elapsed: number;
  score?: ScoreValue;
  newPrs: PrEvent[];
  weekDone: boolean;
  week: number;
}

export function MissionComplete({ info, session, onDone }: { info: CompleteInfo; session: Session; onDone: () => void }) {
  const isEvent = session.kind === 'long';
  return (
    <div className="min-h-screen relative overflow-hidden flex flex-col px-6 pt-safe pb-safe">
      {/* pulse rings */}
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/40"
          initial={{ width: 40, height: 40, opacity: 0.8 }}
          animate={{ width: 900, height: 900, opacity: 0 }}
          transition={{ duration: 2.4, delay: i * 0.45, ease: 'easeOut' }}
        />
      ))}
      {/* streaks */}
      {Array.from({ length: 14 }).map((_, i) => (
        <motion.div
          key={`s${i}`}
          className="absolute left-1/2 top-[34%] h-px w-24 origin-left bg-gradient-to-r from-accent/80 to-transparent"
          style={{ rotate: (360 / 14) * i }}
          initial={{ scaleX: 0, opacity: 1, x: 10 }}
          animate={{ scaleX: 1, opacity: 0, x: 120 }}
          transition={{ duration: 1.1, delay: 0.15, ease: 'easeOut' }}
        />
      ))}

      <div className="relative flex-1 flex flex-col justify-center">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Eyebrow className="!text-accent-hi">{isEvent ? `Saturday event · ${session.workout?.name}` : `Week ${info.week} · ${session.shortName}`}</Eyebrow>
        </motion.div>
        <motion.h1
          className="display text-[76px] mt-3 leading-[0.84]"
          initial={{ opacity: 0, scale: 0.92, filter: 'blur(8px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ delay: 0.2, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          Mission
          <br />
          Complete
        </motion.h1>

        <motion.div className="mt-8 grid grid-cols-2 gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
          <div>
            <Eyebrow>{info.score && isEvent ? 'Time' : 'Session time'}</Eyebrow>
            <div className="mono text-[34px] mt-1">{info.score && isEvent ? info.score.display : fmtTime(info.elapsed)}</div>
          </div>
          {info.score && !isEvent && (
            <div>
              <Eyebrow>Score</Eyebrow>
              <div className="mono text-[34px] mt-1">{info.score.display}</div>
            </div>
          )}
          {isEvent && (
            <div>
              <Eyebrow>Result</Eyebrow>
              <div className="mono text-[15px] mt-3 text-muted">{info.score ? 'Score logged' : '—'}</div>
            </div>
          )}
        </motion.div>

        {info.newPrs.length > 0 && (
          <motion.div className="mt-6 space-y-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
            {info.newPrs.map((p) => (
              <div key={p.kpi + p.display} className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3">
                <Trophy size={16} className="text-accent-hi" />
                <div className="flex-1">
                  <div className="eyebrow !text-ink">New PR · {p.name}</div>
                  <div className="mono text-[15px]">
                    {p.display}
                    {p.previous && <span className="text-muted text-[12px]"> · was {p.previous}</span>}
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        )}

        <motion.div className="mt-8" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }}>
          <div className="flex items-baseline gap-3">
            <span className="mono text-[30px] text-accent-hi font-semibold">
              +<Counter value={info.xp} duration={1.2} /> XP
            </span>
            <span className="eyebrow">{info.leveledUp ? `Level up · ${info.level.name}` : info.level.name}</span>
          </div>
          <div className="mt-3 h-1.5 rounded-lg bg-surface-3 overflow-hidden">
            <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: `${info.level.progress * 100}%` }} transition={{ delay: 1, duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          {info.level.next && (
            <div className="eyebrow !text-[12px] mt-2">
              {info.level.toNext} XP to {sentence(info.level.next)}
            </div>
          )}
        </motion.div>
      </div>

      <motion.button className="relative btn btn-primary w-full" onClick={onDone} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
        {info.weekDone ? `Week ${info.week} complete` : 'Done'} <ArrowRight size={18} />
      </motion.button>
    </div>
  );
}
