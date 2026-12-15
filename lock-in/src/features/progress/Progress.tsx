import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Card, Counter, cx, Eyebrow, Segmented, Sparkline } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import { benchmarks, consistency, KPI_DEFS, kpiSummary, personalRecords, planStreak, type KpiDef } from '@/domain/metrics';
import { useAppState } from '@/store/hooks';
import { weekLoad } from '@/domain/extra';
import { startDate, todayISO, weekOf } from '@/domain/schedule';
import { PROGRAM } from '@/program/program';
import { addDays } from '@/domain/dates';
import Physique from './Physique';
import MuscleMapCard from './MuscleMapCard';

export default function Progress() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('t') as 'perf' | 'prs' | 'physique') ?? 'perf';
  return (
    <div className="pb-nav">
      <header className="pt-safe px-5 pt-6">
        <Eyebrow>Progress</Eyebrow>
        <h1 className="display text-[52px] mt-2">{tab === 'perf' ? 'Performance' : tab === 'prs' ? 'PR room' : 'Physique'}</h1>
        <Segmented
          className="mt-5"
          value={tab}
          onChange={(t) => setParams({ t })}
          options={[
            { value: 'perf', label: 'PERFORMANCE' },
            { value: 'prs', label: 'PRs' },
            { value: 'physique', label: 'PHYSIQUE' },
          ]}
        />
      </header>
      <div className="px-4 mt-5">{tab === 'perf' ? <Performance /> : tab === 'prs' ? <PrRoom /> : <Physique />}</div>
    </div>
  );
}

function fmtVal(def: KpiDef, v?: number) {
  if (v === undefined) return '—';
  if (def.unit === 'time' || def.unit === '/500m') return fmtTime(v);
  return `${Math.round(v * 10) / 10}`;
}

function changeText(def: KpiDef, change?: number) {
  if (change === undefined) return '—';
  if (Math.abs(change) < 1e-6) return '±0';
  const good = def.lowerBetter ? change < 0 : change > 0;
  const abs = Math.abs(change);
  const s = def.unit === 'time' || def.unit === '/500m' ? fmtTime(abs) : `${Math.round(abs * 10) / 10}`;
  return `${good ? (def.lowerBetter ? '−' : '+') : def.lowerBetter ? '+' : '−'}${s}`;
}

function Performance() {
  const state = useAppState();
  const c = consistency(state);
  const streak = planStreak(state);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <Eyebrow>Consistency · 28D</Eyebrow>
          <div className="mt-2 flex items-baseline gap-1">
            <Counter value={c.score} className="text-[44px] leading-none" />
            <span className="mono text-muted">%</span>
          </div>
          <div className="mt-3 space-y-1 mono text-[12px] text-muted">
            <div>
              Sessions {c.sessions.done}/{c.sessions.due}
            </div>
            <div>
              Warm-ups {c.warmups.done}/{c.warmups.due}
            </div>
            {c.retests.due > 0 && (
              <div>
                Re-tests {c.retests.done}/{c.retests.due}
              </div>
            )}
            {c.recovery.flagged > 0 && (
              <div>
                Recovery {c.recovery.honored}/{c.recovery.flagged}
              </div>
            )}
          </div>
        </Card>
        <Card className="p-4">
          <Eyebrow>Plan adherence</Eyebrow>
          <div className="mt-2 flex items-baseline gap-2">
            <Counter value={streak.current} className="text-[44px] leading-none" />
            <span className="eyebrow">Days on plan</span>
          </div>
          <div className="mono text-[12px] text-muted mt-3">Best {streak.best}</div>
        </Card>
      </div>

      <MuscleMapCard />

      {(['STRENGTH', 'POWER', 'ENGINE', 'GYMNASTICS'] as const).map((cat) => (
        <div key={cat}>
          <Eyebrow className="px-1 pt-4 pb-2">{cat}</Eyebrow>
          <div className="space-y-3">
            {KPI_DEFS.filter((d) => d.category === cat).map((def) => (
              <KpiCard key={def.id} def={def} />
            ))}
          </div>
        </div>
      ))}

      <WeeklyLoad />

      <Eyebrow className="px-1 pt-4 pb-2">Saturday & night benchmarks</Eyebrow>
      <Card className="divide-y divide-line">
        {benchmarks(state).map((b) => (
          <div key={b.ref.session.id} className="flex items-center justify-between px-4 py-3">
            <div className="min-w-0">
              <div className="display-wide text-[12.5px] truncate">{b.ref.session.workout!.name}</div>
              <div className="eyebrow !text-[12px] mt-0.5">
                W{b.ref.week.number} {b.ref.day.code} · {b.ref.session.workout!.scoreLabel.replace('SCORE: ', '')}
              </div>
            </div>
            <div className="text-right">
              <div className={cx('mono text-[14px]', !b.score && 'text-dim')}>{b.score?.display ?? '—'}</div>
              {b.secondary && <div className="mono text-[12px] text-muted">Jerry {b.secondary}</div>}
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Session-RPE load per week: program vs other activities. */
function WeeklyLoad() {
  const state = useAppState();
  const start = startDate(state);
  const current = Math.max(1, Math.min(PROGRAM.totalWeeks, weekOf(state, todayISO(state))));
  const weeks = Array.from({ length: Math.max(current, 4) }, (_, i) => i + 1).slice(-6);
  const data = weeks.map((w) => ({ w, ...weekLoad(state, addDays(start, (w - 1) * 7)) }));
  const max = Math.max(1, ...data.map((d) => d.total));
  if (!data.some((d) => d.total > 0)) return null;
  return (
    <Card className="p-4 mt-3">
      <div className="flex items-center justify-between">
        <Eyebrow>Weekly load · min × RPE</Eyebrow>
        <span className="flex items-center gap-3 eyebrow !text-[12px]">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-accent" /> Program
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-caution" /> Extra
          </span>
        </span>
      </div>
      <div className="flex items-end gap-3 h-28 mt-4">
        {data.map((d) => (
          <div key={d.w} className="flex-1 flex flex-col items-center gap-1.5">
            <div className="w-full flex flex-col-reverse rounded-md overflow-hidden" style={{ height: `${(d.total / max) * 96}px` }}>
              <div className="bg-accent" style={{ height: `${d.total ? (d.program / d.total) * 100 : 0}%` }} />
              <div className="bg-caution" style={{ height: `${d.total ? (d.extra / d.total) * 100 : 0}%` }} />
            </div>
            <span className="mono text-[12px] text-dim">W{d.w}</span>
          </div>
        ))}
      </div>
      <p className="text-[13px] text-dim mt-3">Program sessions use an estimated RPE (from how the session felt). Extra sport earns no XP — it shows here so the total load is honest.</p>
    </Card>
  );
}

function KpiCard({ def }: { def: KpiDef }) {
  const state = useAppState();
  const s = kpiSummary(state, def);
  const good = s.change !== undefined && s.change !== 0 && (def.lowerBetter ? s.change < 0 : s.change > 0);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="display-wide text-[13px]">{def.name}</div>
        <span className="eyebrow !text-[12px]">{def.unit === 'time' ? 'Time' : def.unit.toUpperCase()}</span>
      </div>
      <div className="mt-3">
        <Sparkline values={s.points.map((p) => p.value)} labels={s.points.map((p) => `W${p.week}`)} lowerBetter={def.lowerBetter} height={70} />
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3 border-t border-line pt-3">
        <div>
          <Eyebrow className="!text-[12px]">Start</Eyebrow>
          <div className="mono text-[13px] mt-1">{s.start?.display ?? '—'}</div>
        </div>
        <div>
          <Eyebrow className="!text-[12px]">Current</Eyebrow>
          <div className="mono text-[13px] mt-1">{s.current?.display ?? '—'}</div>
        </div>
        <div>
          <Eyebrow className="!text-[12px]">Change</Eyebrow>
          <div className={cx('mono text-[13px] mt-1', good ? 'text-go' : 'text-ink')}>
            {s.points.length > 1 ? `${changeText(def, s.change)}${def.unit === 'kg' ? ' kg' : def.unit === 'm' ? ' m' : ''}` : '—'}
          </div>
        </div>
      </div>
      {s.points.length === 1 && def.id === 'row2k' && <div className="eyebrow !text-[12px] mt-2">Block 1 engine number · Re-tested in block 4</div>}
      {def.id === 'frontsquat' && <div className="eyebrow !text-[12px] mt-2 !text-dim">Held on purpose · 55–65% · No progression until the week-4 test</div>}
      {s.best && s.points.length > 1 && (
        <div className="mono text-[12px] text-muted mt-2">
          Best {fmtVal(def, s.best.value)} · W{s.best.week}
        </div>
      )}
    </Card>
  );
}

function PrRoom() {
  const state = useAppState();
  const prs = personalRecords(state);
  const cats = ['STRENGTH', 'POWER', 'ENGINE', 'GYMNASTICS'] as const;
  const bms = benchmarks(state).filter((b) => b.score);
  if (!prs.length && !bms.length) {
    return (
      <Card className="p-8 text-center">
        <Trophy className="mx-auto text-dim" />
        <div className="display text-[28px] mt-4">No records yet</div>
        <p className="text-[13px] text-muted mt-2">Log your first sessions. Every first result becomes the baseline to beat.</p>
      </Card>
    );
  }
  return (
    <div className="space-y-6">
      {cats.map((cat) => {
        const items = prs.filter((p) => p.def.category === cat);
        if (!items.length) return null;
        return (
          <div key={cat}>
            <Eyebrow className="px-1 pb-2">{cat}</Eyebrow>
            <div className="grid grid-cols-2 gap-3">
              {items.map((p, i) => (
                <motion.div key={p.def.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card className={cx('p-4 h-full relative overflow-hidden', p.isNew && '!border-accent/50')}>
                    <div className="eyebrow !text-[12px]">{p.def.name}</div>
                    <div className="display text-[30px] mt-2 leading-none">{p.best!.display}</div>
                    <div className="flex items-center justify-between mt-3">
                      <span className="mono text-[12px] text-muted">W{p.best!.week}</span>
                      {p.isNew && <span className="chip !h-5 !text-[12px] !border-accent !text-accent-hi">New PR</span>}
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        );
      })}
      {bms.length > 0 && (
        <div>
          <Eyebrow className="px-1 pb-2">Benchmark wods</Eyebrow>
          <div className="grid grid-cols-2 gap-3">
            {bms.map((b) => (
              <Card key={b.ref.session.id} className="p-4">
                <div className="eyebrow !text-[12px]">{b.ref.session.workout!.name}</div>
                <div className="display text-[30px] mt-2 leading-none">{b.score!.display}</div>
                <div className="mono text-[12px] text-muted mt-3">
                  W{b.ref.week.number} · {b.secondary ? `Jerry ${b.secondary}` : 'baseline'}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
