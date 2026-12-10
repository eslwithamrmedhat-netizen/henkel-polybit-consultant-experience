import { motion } from 'framer-motion';
import { BookOpen, Check, ChevronRight, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow } from '@/components/ui';
import { weekHandled, weekSummary } from '@/domain/metrics';
import { isDefaultProgram, LOCKED_LABEL, PROGRAM } from '@/program/program';
import { useTodayContext } from '@/store/hooks';

export default function Journey() {
  const ctx = useTodayContext();
  const nav = useNavigate();
  const current = ctx.beforeStart ? 0 : ctx.week;
  const total = PROGRAM.totalWeeks;
  const progress = Math.max(0, Math.min(total, current - (ctx.beforeStart ? 0 : 0.5))) / total;
  const preview = PROGRAM.blocks[0]?.decisionRules.find((d) => d.id === 'preview');

  return (
    <div className="pb-nav">
      <header className="pt-safe px-5 pt-6">
        <Eyebrow>THE JOURNEY</Eyebrow>
        <h1 className="display text-[52px] mt-2">{total} WEEKS</h1>
        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden">
            <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: `${progress * 100}%` }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          <span className="mono text-[12px] text-muted">{ctx.beforeStart ? 'W0' : `W${Math.min(total, current)}`}/{total}</span>
        </div>
      </header>

      <div className="relative px-4 mt-8">
        {/* path */}
        <div className="absolute left-[39px] top-4 bottom-4 w-px bg-line-2" />
        <motion.div
          className="absolute left-[39px] top-4 w-px bg-gradient-to-b from-accent to-accent/60 origin-top"
          style={{ height: `${Math.min(100, progress * 100)}%` }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 1.6, ease: 'easeOut' }}
        />
        <div className="space-y-4">
          {PROGRAM.blocks.map((b, bi) => {
            const loaded = b.status === 'loaded';
            const active = b.weekNumbers.includes(current);
            return (
              <motion.div key={b.number} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + bi * 0.08 }}>
                <div className="flex items-start gap-4">
                  <div
                    className={cx(
                      'relative z-10 mt-4 h-12 w-12 shrink-0 rounded-2xl grid place-items-center border mono text-[13px] font-semibold',
                      loaded ? (active ? 'bg-accent border-accent text-white shadow-[0_0_30px_-6px_var(--accent-glow)]' : 'bg-surface-3 border-line-2') : 'bg-bg border-line text-dim',
                    )}
                  >
                    {loaded ? `B${b.number}` : <Lock size={15} />}
                  </div>
                  <Card className={cx('flex-1 p-4', !loaded && 'opacity-60')}>
                    <div className="flex items-center justify-between">
                      <Eyebrow>
                        BLOCK {b.number} · WEEKS {b.weekNumbers[0]}–{b.weekNumbers[3]}
                      </Eyebrow>
                      {loaded ? <span className="chip !text-accent-hi !border-accent/50">{active ? 'ACTIVE' : current > b.weekNumbers[3] ? 'COMPLETE' : 'LOADED'}</span> : <span className="chip">LOCKED</span>}
                    </div>
                    <div className="display text-[30px] mt-2">{loaded ? b.name : 'LOCKED'}</div>
                    {!loaded && <div className="eyebrow !text-[9.5px] mt-1">{LOCKED_LABEL}</div>}
                    {!loaded && (
                      <button className="btn btn-quiet mt-3 !h-9 !text-[11px]" onClick={() => nav('/more/import')}>
                        IMPORT BLOCK {b.number} PDF
                      </button>
                    )}
                    {loaded && (
                      <div className="mt-4 grid grid-cols-4 gap-2">
                        {b.weekNumbers.map((w) => {
                          const done = weekHandled(ctx.state, w);
                          const isCur = w === current;
                          const s = weekSummary(ctx.state, w);
                          const ratio = (s.lifts.done + s.engine.done + s.long.done) / Math.max(1, s.lifts.total + s.engine.total + s.long.total);
                          return (
                            <button
                              key={w}
                              onClick={() => nav(`/week?w=${w}`)}
                              className={cx(
                                'rounded-xl border p-2.5 text-left relative overflow-hidden',
                                isCur ? 'border-accent bg-accent-soft' : done ? 'border-go/40' : 'border-line',
                              )}
                            >
                              <div className="absolute left-0 bottom-0 h-0.5 bg-accent" style={{ width: `${ratio * 100}%` }} />
                              <div className="flex items-center justify-between">
                                <span className="mono text-[12px] font-semibold">W{w}</span>
                                {done && <Check size={12} className="text-go" />}
                              </div>
                              <div className="text-[8.5px] font-semibold tracking-[0.04em] uppercase mt-1.5 leading-tight text-muted break-words">{b.weekNames?.[w]}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {!loaded && (
                      <div className="mt-3 grid grid-cols-4 gap-2">
                        {b.weekNumbers.map((w) => (
                          <div key={w} className="rounded-xl border border-line border-dashed p-2.5">
                            <span className="mono text-[12px] text-dim">W{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {b.number === 2 && !loaded && preview && (
                      <p className="text-[12px] text-muted mt-3 leading-relaxed">
                        <span className="eyebrow !text-[9px] block mb-1">FROM THE BLOCK 1 PROGRAM · PREVIEW ONLY</span>
                        {preview.body}
                      </p>
                    )}
                  </Card>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className="px-4 mt-6 space-y-3">
        <Card className="p-4 flex items-center justify-between" onClick={() => nav('/more/rules')}>
          <div className="flex items-center gap-3">
            <BookOpen size={18} className="text-muted" />
            <div>
              <div className="display-wide text-[13px]">HOW THIS BLOCK WORKS</div>
              <div className="eyebrow !text-[9.5px] mt-0.5">RULES · WARM-UP TRACKS · STOP RULES</div>
            </div>
          </div>
          <ChevronRight size={16} className="text-dim" />
        </Card>
        {isDefaultProgram() && (
          <Card className="p-4 flex items-center justify-between" onClick={() => nav('/review')}>
            <div>
              <div className="display-wide text-[13px]">BLOCK 1 REVIEW</div>
              <div className="eyebrow !text-[9.5px] mt-0.5">RE-TESTS · DECISION RULES · EXPORT</div>
            </div>
            <ChevronRight size={16} className="text-dim" />
          </Card>
        )}
      </div>
    </div>
  );
}
