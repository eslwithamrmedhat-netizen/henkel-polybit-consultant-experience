import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx, Eyebrow, haptic, Scale, ScreenHeader } from '@/components/ui';
import { fmtShort } from '@/domain/dates';
import { XP } from '@/domain/metrics';
import { CONCERN_DISCLAIMER, READINESS_COPY, readinessState, type ReadinessInput } from '@/domain/readiness';
import { useTodayContext } from '@/store/hooks';
import { useStore } from '@/store/store';
import { XpBurst } from '../session/XpBurst';
import { DeviceCard } from '../integrations/DeviceCard';
import { combineReadiness, deviceSnapshot } from '@/domain/devices';
import { loadSignal } from '@/domain/extra';
import { ExtraToday } from '../extra/ExtraActivity';
import { HealthPaste, WhoopQuickEntry } from '../web/HealthPaste';
import { isNative } from '@/native/platform';
import { sessionsOn } from '@/domain/schedule';
import { addDays } from '@/domain/dates';

const QUESTIONS: { key: keyof Omit<ReadinessInput, 'concern'>; label: string; low: string; high: string }[] = [
  { key: 'sleep', label: 'SLEEP', low: 'POOR', high: 'GREAT' },
  { key: 'energy', label: 'ENERGY', low: 'FLAT', high: 'CHARGED' },
  { key: 'stress', label: 'STRESS', low: 'CALM', high: 'MAXED' },
  { key: 'soreness', label: 'MUSCLE SORENESS', low: 'FRESH', high: 'WRECKED' },
  { key: 'motivation', label: 'MOTIVATION', low: 'LOW', high: 'LOCKED IN' },
];

const CONCERNS = ['FEELING ILL', 'GI ISSUE', 'INJURY CONCERN'];

export default function CheckIn() {
  const { state, today } = useTodayContext();
  const save = useStore((s) => s.saveReadiness);
  const nav = useNavigate();
  const existing = state.readiness[today];
  const [v, setV] = useState<Partial<ReadinessInput>>(existing ?? {});
  const healthKg = state.devices[today]?.health?.bodyMassKg;
  const [bw, setBw] = useState(existing?.bodyweight ?? (healthKg ? healthKg.toFixed(1) : ''));
  const deviceOnly = deviceSnapshot(state, today);
  const load = loadSignal(state, today);
  // Device data and yesterday's extra-sport load can each lower GREEN → YELLOW (never RED).
  const device =
    deviceOnly || load
      ? { ...(deviceOnly ?? { reasons: [] }), zone: (load ? 'YELLOW' : deviceOnly?.zone) as 'GREEN' | 'YELLOW' | undefined, reasons: [...(deviceOnly?.reasons ?? []), ...(load?.reasons ?? [])] }
      : undefined;
  const setHsw = useStore((s) => s.setHswRestricted);
  // Program rule: next-morning shoulder soreness after HSW → wall-facing holds only until the week-4 re-test.
  const hswYesterday = sessionsOn(state, addDays(today, -1)).some(
    (r) => r.session.stopRules.includes('hsw') && r.week.number < 4 && state.sessions[r.session.id]?.status === 'complete',
  );
  const [shoulderSore, setShoulderSore] = useState<boolean | undefined>(undefined);
  const [concerns, setConcerns] = useState<string[]>(existing?.concernTypes ?? []);
  const [concernOn, setConcernOn] = useState(!!existing?.concern);
  const [saved, setSaved] = useState(false);

  const complete = QUESTIONS.every((q) => v[q.key] !== undefined);
  const subjective = complete ? readinessState({ ...(v as ReadinessInput), concern: concernOn }) : undefined;
  const result = subjective ? combineReadiness(subjective, device) : undefined;
  const lowered = !!subjective && result !== subjective;

  const submit = () => {
    if (!complete) return;
    if (shoulderSore && !state.hswRestricted) setHsw({ since: today, reason: 'next-morning shoulder soreness after HSW' });
    haptic(14);
    save({
      date: today,
      sleep: v.sleep!,
      energy: v.energy!,
      stress: v.stress!,
      soreness: v.soreness!,
      motivation: v.motivation!,
      bodyweight: bw || undefined,
      concern: concernOn,
      concernTypes: concernOn ? concerns : [],
      state: result!,
      subjective,
      device,
    });
    setSaved(true);
  };

  if (saved && result) {
    const color = result === 'GREEN' ? 'var(--go)' : result === 'YELLOW' ? 'var(--caution)' : 'var(--stop)';
    return (
      <div className="min-h-screen flex flex-col px-5 pt-safe pb-safe">
        <div className="flex-1 flex flex-col justify-center">
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }} className="h-20 w-20 rounded-full grid place-items-center" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, boxShadow: `0 0 60px -10px ${color}` }}>
            <div className="h-6 w-6 rounded-full" style={{ background: color }} />
          </motion.div>
          <Eyebrow className="mt-8">READINESS · {fmtShort(today)}</Eyebrow>
          <motion.h1 initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="display text-[72px] mt-2">
            {result}
          </motion.h1>
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.18 }} className="display-wide text-[16px] mt-2">
            {READINESS_COPY[result].title}
          </motion.div>
          <p className="text-[14.5px] text-muted mt-4 leading-relaxed max-w-sm">{READINESS_COPY[result].line}</p>
          {lowered && device && (
            <p className="text-[13px] text-caution mt-3 leading-relaxed max-w-sm">
              Your answers said {subjective}. Lowered by: {device.reasons.join(' · ')}.
            </p>
          )}
          {concernOn && (
            <div className="mt-6 card p-4 !border-stop/40">
              <Eyebrow className="!text-stop">{concerns.join(' · ') || 'CONCERN FLAGGED'}</Eyebrow>
              <p className="text-[14px] mt-2 leading-relaxed">{CONCERN_DISCLAIMER}</p>
              <p className="text-[13px] text-muted mt-2">Don’t train through significant illness. Recovery today is on plan.</p>
            </div>
          )}
          {!existing && <XpBurst amount={XP.readiness} label="READINESS CHECK" />}
        </div>
        <button className="btn btn-primary w-full" onClick={() => nav('/')}>
          BACK TO TODAY <ArrowRight size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="pb-safe">
      <ScreenHeader back eyebrow={`DAILY CHECK-IN · ${fmtShort(today)}`} title="CHECK IN" />
      <div className="px-5 space-y-6">
        {!isNative() && (
          <>
            <HealthPaste date={today} />
            <WhoopQuickEntry date={today} />
          </>
        )}
        <DeviceCard date={today} />
        {load && (
          <div className="card p-4 !border-caution/40">
            <Eyebrow className="!text-caution">YESTERDAY’S LOAD</Eyebrow>
            {load.reasons.map((r) => (
              <p key={r} className="text-[13px] mt-1.5">{r}</p>
            ))}
          </div>
        )}
        {QUESTIONS.map((q) => (
          <div key={q.key}>
            <div className="flex items-baseline justify-between mb-2.5">
              <span className="display-wide text-[13px]">{q.label}</span>
              <span className="mono text-[12px] text-muted">{v[q.key] ?? '–'}/5</span>
            </div>
            <Scale value={v[q.key]} onChange={(n) => setV((p) => ({ ...p, [q.key]: n }))} low={q.low} high={q.high} />
          </div>
        ))}

        <div>
          <div className="display-wide text-[13px] mb-2.5">
            BODYWEIGHT <span className="eyebrow !text-[9.5px] ml-1">OPTIONAL</span>
          </div>
          <div className="relative">
            <input className="field field-left pr-12" inputMode="decimal" placeholder="—" value={bw} onChange={(e) => setBw(e.target.value)} />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 eyebrow">KG</span>
          </div>
        </div>

        {hswYesterday && !state.hswRestricted && (
          <div className="card p-4">
            <div className="display-wide text-[13px]">SHOULDER SORE AFTER YESTERDAY’S HANDSTAND WALKS?</div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              {[
                [false, 'NO'],
                [true, 'YES'],
              ].map(([v, l]) => (
                <button key={String(v)} onClick={() => setShoulderSore(v as boolean)} className={cx('h-11 rounded-xl border text-[12px] font-semibold tracking-[0.1em]', shoulderSore === v ? (v ? 'bg-caution/15 border-caution text-caution' : 'bg-go/15 border-go text-go') : 'border-line-2 text-muted')}>
                  {l as string}
                </button>
              ))}
            </div>
            {shoulderSore && <p className="text-[12.5px] text-caution mt-3">Program rule: wall-facing holds only until the week-4 re-test.</p>}
          </div>
        )}

        <ExtraToday date={today} title="KICKBOXING OR FOOTBALL TODAY?" />

        <div className="card p-4">
          <button className="flex w-full items-center justify-between" onClick={() => setConcernOn((x) => !x)}>
            <span className="text-left">
              <span className="display-wide text-[13px] block">ILLNESS / GI / INJURY CONCERN</span>
              <span className="text-[12px] text-muted">Flags today as recovery priority.</span>
            </span>
            <span className={cx('relative h-7 w-12 rounded-full transition-colors shrink-0', concernOn ? 'bg-stop' : 'bg-surface-3 border border-line-2')}>
              <motion.span layout className={cx('absolute top-1 h-5 w-5 rounded-full bg-white', concernOn ? 'right-1' : 'left-1')} />
            </span>
          </button>
          <AnimatePresence>
            {concernOn && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-wrap gap-2 pt-4">
                  {CONCERNS.map((c) => (
                    <button key={c} onClick={() => setConcerns((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))} className={cx('chip !h-8', concerns.includes(c) && '!border-stop !text-ink bg-stop/15')}>
                      {c}
                    </button>
                  ))}
                </div>
                <p className="text-[12.5px] text-muted mt-3 leading-relaxed">{CONCERN_DISCLAIMER}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-4 bg-bg/95 backdrop-blur border-t border-line">
          {result && (
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="eyebrow">STATE{lowered ? ` · ${subjective} → DEVICES` : ''}</span>
              <span className={cx('display text-[20px]', result === 'GREEN' ? 'text-go' : result === 'YELLOW' ? 'text-caution' : 'text-stop')}>{result}</span>
            </div>
          )}
          <button className={cx('btn btn-primary w-full', !complete && 'opacity-40 pointer-events-none')} onClick={submit}>
            {existing ? 'UPDATE CHECK-IN' : 'LOG READINESS'}
          </button>
        </div>
      </div>
    </div>
  );
}
