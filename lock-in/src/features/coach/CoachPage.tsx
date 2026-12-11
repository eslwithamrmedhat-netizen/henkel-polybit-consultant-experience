import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Library, Sparkles, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, cx, Eyebrow, haptic } from '@/components/ui';
import { EQUIPMENT_LABEL, LEVEL_LABEL, LIMIT_LABEL, STYLE_LABEL } from '@/coach/prompt';
import type { CoachAnswers, CoachFile, Equipment, Level, Limit, Style } from '@/coach/types';
import { loadDraftFiles, saveDraftFiles } from '@/coach/files';
import { Attachments } from './Attachments';
import { DAY_CODES } from '@/coach/expand';
import type { DayCode } from '@/program/types';
import { useStore } from '@/store/store';
import { cancelRun, coachMode, MODE_LABEL, resetRun, startRun, useCoachRun } from './runner';

/* ───────────── options ───────────── */

const STYLES: { value: Style; title: string; sub: string }[] = [
  { value: 'hypertrophy', title: 'HYPERTROPHY', sub: 'Build muscle. Splits, volume, hard sets.' },
  { value: 'strength', title: 'STRENGTH', sub: 'Squat, bench, deadlift. Get strong.' },
  { value: 'calisthenics', title: 'CALISTHENICS', sub: 'Pull-ups, muscle-ups, handstands.' },
  { value: 'crossfit', title: 'CROSSFIT', sub: 'Lifting, gymnastics and metcons.' },
  { value: 'hybrid', title: 'HYBRID', sub: 'Lift heavy and run well, same week.' },
  { value: 'running', title: 'RUNNING', sub: '5k to marathon. Intervals, tempo, long runs.' },
  { value: 'combat', title: 'COMBAT S&C', sub: 'Muay Thai, boxing, BJJ, MMA.' },
  { value: 'sport', title: 'SPORT', sub: 'Football, padel, tennis. Speed and power.' },
  { value: 'fatloss', title: 'FAT LOSS', sub: 'Lose fat, keep muscle, get fitter.' },
  { value: 'mobility', title: 'MOBILITY', sub: 'Move better. Joints that last.' },
];

const GOALS: Record<Style, string[]> = {
  hypertrophy: ['Build overall muscle', 'Bigger arms and shoulders', 'Bigger chest and back', 'Better legs and glutes'],
  strength: ['Bigger squat, bench and deadlift', 'First 2× bodyweight deadlift', 'Get strong for life', 'Peak for a meet'],
  calisthenics: ['First muscle-up', 'First strict pull-ups', 'Handstand hold', 'Front lever / planche progress'],
  crossfit: ['Get fitter across the board', 'Better engine', 'Gymnastics skills', 'Prepare for the Open'],
  hybrid: ['Strong and fit at the same time', 'Hyrox race', 'Run a faster 5k while lifting', 'Half marathon + keep my strength'],
  running: ['First 5k', 'Faster 10k', 'Half marathon', 'Marathon'],
  combat: ['Better conditioning for fights', 'Stronger in the clinch', 'Fewer injuries', 'Power in my strikes'],
  sport: ['Faster and more explosive', 'Last the full match', 'Fewer injuries', 'Jump higher'],
  fatloss: ['Lose fat and keep muscle', 'Get fit again after a break', 'Feel stronger and lighter', 'Build a habit that sticks'],
  mobility: ['Fix stiff hips and back', 'Overhead mobility', 'Move without pain', 'Feel good at 60'],
};

const LEVELS: { value: Level; sub: string }[] = [
  { value: 'beginner', sub: 'Less than a year of steady training' },
  { value: 'intermediate', sub: '1–3 years, I know the main lifts' },
  { value: 'advanced', sub: '3+ years, I know my numbers' },
];

const EQUIPMENT: Equipment[] = ['full_gym', 'home_gym', 'dumbbells', 'box', 'park', 'bodyweight'];
const LIMITS: Limit[] = ['shoulder', 'lower_back', 'knee', 'wrist', 'hip', 'elbow', 'ankle'];
const MINUTES = [30, 45, 60, 75, 90];
const WEEKS = [4, 6, 8, 12];

const EXAMPLES = [
  'I want bigger arms and shoulders. I don’t love leg day but I’ll do it twice a week.',
  'First muscle-up in 8 weeks. I can do 10 pull-ups and 15 dips.',
  'Padel 3× a week. I want to be quicker on court and stop my lower back getting sore.',
  'Hyrox in October. 5k in 25 min, deadlift 140 kg.',
  'I train at 5am before work, 45 minutes max. Keep it simple.',
];

/* ───────────── draft ───────────── */

const DRAFT_KEY = 'lockin.coach.draft';

export const defaultAnswers = (): CoachAnswers => ({
  style: 'hypertrophy',
  goal: GOALS.hypertrophy[0],
  level: 'intermediate',
  days: 4,
  minutes: 60,
  preferredDays: [],
  equipment: 'full_gym',
  weeks: 8,
  limits: [],
  limitNote: '',
  otherSports: '',
  prompt: '',
});

function loadDraft(): CoachAnswers {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw) return { ...defaultAnswers(), ...JSON.parse(raw) };
  } catch {
    /* private mode */
  }
  return defaultAnswers();
}

function saveDraft(a: CoachAnswers) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(a));
  } catch {
    /* private mode */
  }
}

/** Start the intake from a saved program's answers ("edit & rebuild"). */
export function seedDraft(a: CoachAnswers) {
  saveDraft(a);
}

/* ───────────── page ───────────── */

const STEPS = ['STYLE', 'GOAL', 'SCHEDULE', 'EQUIPMENT', 'BODY', 'YOUR COACH'] as const;

export default function CoachPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const run = useCoachRun();
  const coach = useStore((s) => s.coach);
  const [a, setA] = useState<CoachAnswers>(loadDraft);
  const [step, setStep] = useState(() => Math.min(Number(params.get('step') ?? 0), STEPS.length - 1));
  const [dir, setDir] = useState(1);

  const [files, setFiles] = useState<CoachFile[]>([]);
  const [filesReady, setFilesReady] = useState(false);

  useEffect(() => saveDraft(a), [a]);
  useEffect(() => {
    void loadDraftFiles().then((f) => {
      setFiles(f);
      setFilesReady(true);
    });
  }, []);
  useEffect(() => {
    if (filesReady) void saveDraftFiles(files);
  }, [files, filesReady]);
  useEffect(() => {
    if (run.status === 'done' && run.resultId) {
      const id = run.resultId;
      resetRun();
      nav(`/coach/p/${id}`, { replace: true });
    }
  }, [run.status, run.resultId, nav]);

  const set = (p: Partial<CoachAnswers>) => setA((x) => ({ ...x, ...p }));
  const go = (d: number) => {
    haptic();
    setDir(d);
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + d)));
    window.scrollTo(0, 0);
  };

  if (run.status === 'running') return <Generating />;

  const canNext = step !== 1 || a.goal.trim().length > 0;
  const last = step === STEPS.length - 1;
  const mode = coachMode(coach);

  return (
    <div className="min-h-screen flex flex-col pb-safe">
      <header className="pt-safe px-5">
        <div className="flex items-center justify-between h-12">
          <button onClick={() => (step === 0 ? nav(-1) : go(-1))} className="-ml-2 h-10 w-10 grid place-items-center text-muted" aria-label="Back">
            <ArrowLeft size={20} />
          </button>
          <button onClick={() => nav('/coach/programs')} className="chip !text-[13px] !text-muted" aria-label="Your programs">
            <Library size={13} /> Your programs
          </button>
        </div>
        <div className="flex gap-1.5 mt-1" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <div key={s} className={cx('h-1 flex-1 rounded-lg transition-colors', i <= step ? 'bg-accent' : 'bg-surface-3')} />
          ))}
        </div>
        <Eyebrow className="mt-5 !text-accent-hi">
          AI coach · {step + 1}/{STEPS.length} · {STEPS[step]}
        </Eyebrow>
      </header>

      {run.status === 'error' && (
        <div className="mx-5 mt-4 card p-4 border-accent/40">
          <div className="display-wide text-[12.5px] text-accent-hi">That didn’t work</div>
          <p className="text-[13px] text-muted mt-1">{run.error} Try again.</p>
        </div>
      )}

      <div className="flex-1 px-5 pt-3 overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: 24 * dir }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 * dir }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {step === 0 && <StepStyle a={a} set={set} onPick={() => go(1)} />}
            {step === 1 && <StepGoal a={a} set={set} />}
            {step === 2 && <StepSchedule a={a} set={set} />}
            {step === 3 && <StepEquipment a={a} set={set} />}
            {step === 4 && <StepBody a={a} set={set} />}
            {step === 5 && <StepPrompt a={a} set={set} modeLabel={MODE_LABEL[mode.kind]} files={files} setFiles={setFiles} canRead={mode.kind !== 'engine'} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="sticky bottom-0 px-5 pt-4 pb-5 bg-bg border-t border-line">
        {last ? (
          <button
            className="btn btn-primary w-full !h-14"
            onClick={() => {
              haptic(14);
              void startRun(
                { ...a, goal: a.goal.trim(), prompt: a.prompt.trim(), limitNote: a.limitNote.trim(), otherSports: a.otherSports.trim() },
                mode.kind === 'engine' ? [] : files.map((f) => ({ ...f, note: f.note.trim() })),
              );
            }}
          >
            <Sparkles size={18} /> Build my program
          </button>
        ) : (
          <button className="btn btn-primary w-full !h-14" disabled={!canNext} onClick={() => go(1)}>
            Next <ArrowRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────── steps ───────────── */

type StepProps = { a: CoachAnswers; set: (p: Partial<CoachAnswers>) => void };

function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-5">
      <h1 className="display text-[40px] leading-[0.9]">{children}</h1>
      {sub && <p className="text-[14px] text-muted mt-2.5 leading-relaxed">{sub}</p>}
    </div>
  );
}

function Option({ on, onClick, title, sub, className }: { on: boolean; onClick: () => void; title: string; sub?: string; className?: string }) {
  return (
    <button
      onClick={() => {
        haptic();
        onClick();
      }}
      aria-pressed={on}
      className={cx('text-left rounded-lg border px-3.5 py-3 transition-colors', on ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="display-wide text-[12.5px]">{title}</span>
        {on && <Check size={15} className="text-accent-hi shrink-0" />}
      </div>
      {sub && <div className="text-[12.5px] text-muted mt-1 leading-snug">{sub}</div>}
    </button>
  );
}

function Pill({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      aria-pressed={on}
      aria-label={label}
      onClick={() => {
        haptic();
        onClick();
      }}
      className={cx('h-11 min-w-11 px-3 rounded-lg border mono text-[14px] transition-colors', on ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface-2 text-muted')}
    >
      {children}
    </button>
  );
}

function StepStyle({ a, set, onPick }: StepProps & { onPick: () => void }) {
  return (
    <>
      <Title sub="Pick the closest one. You’ll tell the coach the details later.">What are you training for?</Title>
      <div className="grid grid-cols-2 gap-2.5">
        {STYLES.map((s) => (
          <Option
            key={s.value}
            on={a.style === s.value}
            title={s.title}
            sub={s.sub}
            onClick={() => {
              set({ style: s.value, goal: a.style === s.value ? a.goal : GOALS[s.value][0] });
              onPick();
            }}
          />
        ))}
      </div>
    </>
  );
}

function StepGoal({ a, set }: StepProps) {
  return (
    <>
      <Title sub={STYLE_LABEL[a.style]}>What’s the goal?</Title>
      <div className="flex flex-wrap gap-2">
        {GOALS[a.style].map((g) => (
          <button
            key={g}
            onClick={() => set({ goal: g })}
            className={cx('rounded-lg border px-3.5 py-2 text-[13px] transition-colors', a.goal === g ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}
          >
            {g}
          </button>
        ))}
      </div>
      <label className="block mt-4">
        <Eyebrow>Or in your words</Eyebrow>
        <input
          className="field field-left mt-2 !font-sans !text-[15px]"
          maxLength={120}
          value={a.goal}
          onChange={(e) => set({ goal: e.target.value })}
          placeholder="e.g. 10 strict pull-ups by summer"
        />
      </label>

      <Eyebrow className="mt-8">Your level</Eyebrow>
      <div className="grid gap-2 mt-2">
        {LEVELS.map((l) => (
          <Option key={l.value} on={a.level === l.value} title={LEVEL_LABEL[l.value].split(' (')[0].toUpperCase()} sub={l.sub} onClick={() => set({ level: l.value })} />
        ))}
      </div>
    </>
  );
}

function StepSchedule({ a, set }: StepProps) {
  const toggleDay = (d: DayCode) => {
    const has = a.preferredDays.includes(d);
    const next = has ? a.preferredDays.filter((x) => x !== d) : [...a.preferredDays, d];
    set({ preferredDays: DAY_CODES.filter((x) => next.includes(x)) });
  };
  return (
    <>
      <Title sub="Be honest. A plan you can keep beats a perfect plan you skip.">How much time do you have?</Title>
      <Eyebrow>Days per week</Eyebrow>
      <div className="flex gap-2 mt-2">
        {[2, 3, 4, 5, 6].map((d) => (
          <Pill key={d} on={a.days === d} onClick={() => set({ days: d })}>
            {d}
          </Pill>
        ))}
      </div>
      <Eyebrow className="mt-6">Minutes per session</Eyebrow>
      <div className="flex flex-wrap gap-2 mt-2">
        {MINUTES.map((m) => (
          <Pill key={m} on={a.minutes === m} onClick={() => set({ minutes: m })}>
            {m}
          </Pill>
        ))}
      </div>
      <Eyebrow className="mt-6">Preferred days · Optional</Eyebrow>
      <div className="flex gap-1.5 mt-2">
        {DAY_CODES.map((d) => (
          <Pill key={d} label={d} on={a.preferredDays.includes(d)} onClick={() => toggleDay(d)}>
            {d.charAt(0) + d.charAt(1).toLowerCase()}
          </Pill>
        ))}
      </div>
      {a.preferredDays.length > 0 && a.preferredDays.length !== a.days && (
        <p className="text-[12px] text-dim mt-2">
          {a.preferredDays.length} days picked for {a.days} sessions — the coach will use them where it can.
        </p>
      )}
      <Eyebrow className="mt-6">Program length</Eyebrow>
      <div className="flex gap-2 mt-2">
        {WEEKS.map((w) => (
          <Pill key={w} on={a.weeks === w} onClick={() => set({ weeks: w })}>
            {w} wk
          </Pill>
        ))}
      </div>
    </>
  );
}

function StepEquipment({ a, set }: StepProps) {
  return (
    <>
      <Title sub="The coach only programs what you can actually use.">Where do you train?</Title>
      <div className="grid gap-2">
        {EQUIPMENT.map((e) => (
          <Option
            key={e}
            on={a.equipment === e}
            title={EQUIPMENT_LABEL[e].split(' (')[0].toUpperCase()}
            sub={EQUIPMENT_LABEL[e].includes('(') ? EQUIPMENT_LABEL[e].split(' (')[1].replace(/\)$/, '') : undefined}
            onClick={() => set({ equipment: e })}
          />
        ))}
      </div>
    </>
  );
}

function StepBody({ a, set }: StepProps) {
  const toggle = (l: Limit) => set({ limits: a.limits.includes(l) ? a.limits.filter((x) => x !== l) : [...a.limits, l] });
  return (
    <>
      <Title sub="Anything that hurts or limits you. The coach works around it.">Anything to work around?</Title>
      <div className="flex flex-wrap gap-2">
        {LIMITS.map((l) => (
          <button
            key={l}
            aria-pressed={a.limits.includes(l)}
            onClick={() => toggle(l)}
            className={cx('rounded-lg border px-3.5 py-2 text-[13px] capitalize transition-colors', a.limits.includes(l) ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}
          >
            {LIMIT_LABEL[l]}
          </button>
        ))}
      </div>
      {a.limits.length > 0 && (
        <label className="block mt-4">
          <Eyebrow>What happens?</Eyebrow>
          <input
            className="field field-left mt-2 !font-sans !text-[15px]"
            maxLength={300}
            value={a.limitNote}
            onChange={(e) => set({ limitNote: e.target.value })}
            placeholder="e.g. right shoulder pinches overhead"
          />
        </label>
      )}
      <p className="text-[12px] text-dim mt-3 leading-relaxed">For sharp, new or worsening pain, see a physio first. The coach adapts training; it doesn’t diagnose.</p>

      <label className="block mt-8">
        <Eyebrow>Other sport during the week · Optional</Eyebrow>
        <input
          className="field field-left mt-2 !font-sans !text-[15px]"
          maxLength={120}
          value={a.otherSports}
          onChange={(e) => set({ otherSports: e.target.value })}
          placeholder="e.g. padel Wed + Sat, football Friday"
        />
      </label>
    </>
  );
}

function StepPrompt({ a, set, modeLabel, files, setFiles, canRead }: StepProps & { modeLabel: string; files: CoachFile[]; setFiles: (f: CoachFile[]) => void; canRead: boolean }) {
  return (
    <>
      <Title sub="Talk to it like a coach. Your numbers, what you like, what you hate, what’s coming up.">Tell your coach</Title>
      <textarea
        className="field field-left !h-44 !py-3 !font-sans !text-[15px] leading-relaxed resize-none"
        maxLength={1500}
        value={a.prompt}
        onChange={(e) => set({ prompt: e.target.value })}
        placeholder="e.g. I can bench 80 kg for 5. I want a wider back. I play football on Thursdays."
      />
      <div className="flex justify-between mt-1.5">
        <Eyebrow className="!text-[12px] !text-dim">Optional · More detail = better program</Eyebrow>
        <span className="mono text-[12px] text-dim">{a.prompt.length}/1500</span>
      </div>
      <Attachments files={files} onChange={setFiles} canRead={canRead} />
      <Eyebrow className="mt-6">Ideas</Eyebrow>
      <div className="grid gap-2 mt-2">
        {EXAMPLES.map((ex) => (
          <button key={ex} onClick={() => set({ prompt: a.prompt ? `${a.prompt} ${ex}` : ex })} className="text-left text-[13px] text-muted rounded-lg px-3.5 py-2.5 bg-surface-2">
            “{ex}”
          </button>
        ))}
      </div>
      <Card className="p-4 mt-6">
        <Eyebrow>Summary</Eyebrow>
        <div className="text-[13.5px] mt-2 leading-relaxed">
          {STYLE_LABEL[a.style]} · {a.goal || '—'} · {LEVEL_LABEL[a.level].split(' (')[0]} · {a.days}×/week · {a.minutes} min · {a.weeks} weeks · {EQUIPMENT_LABEL[a.equipment].split(' (')[0]}
          {a.limits.length > 0 && ` · around: ${a.limits.map((l) => LIMIT_LABEL[l]).join(', ')}`}
          {canRead && files.length > 0 && ` · ${files.length} file${files.length > 1 ? 's' : ''} to assess`}
        </div>
        <div className="eyebrow !text-[12px] mt-3 !text-accent-hi">Written by {modeLabel}</div>
      </Card>
    </>
  );
}

/* ───────────── generating ───────────── */

export function Generating() {
  const run = useCoachRun();
  const up = !!run.upload;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const p = run.progress;
  const secs = Math.max(0, Math.round((now - (run.startedAt ?? now)) / 1000));
  const ai = run.mode !== 'engine';
  const words = Math.round((p?.chars ?? 0) / 6);

  const steps: { label: string; state: 'done' | 'now' | 'next' }[] = ai
    ? [
        { label: up ? 'Opening your file' : 'Reading your answers', state: 'done' },
        { label: up ? 'Reading the split and phases' : 'Designing the split and phases', state: !p || p.stage === 'blueprint' ? 'now' : 'done' },
        {
          label:
            p?.stage === 'phases' && p.total ? `${up ? 'Copying' : 'Writing'} every session · phase ${Math.min(p.done + 1, p.total)} of ${p.total}` : `${up ? 'Copying' : 'Writing'} every session`,
          state: p?.stage === 'phases' ? 'now' : p?.stage === 'building' ? 'done' : 'next',
        },
        { label: 'Building your weeks', state: p?.stage === 'building' ? 'now' : 'next' },
      ]
    : [
        { label: 'Reading your answers', state: 'done' },
        { label: 'Building your weeks', state: 'now' },
      ];

  return (
    <div className="min-h-screen flex flex-col px-6 pt-safe pb-safe relative overflow-hidden">
      <div className="relative flex-1 pt-16">
        <Eyebrow className="!text-accent-hi">{MODE_LABEL[run.mode ?? 'engine']}</Eyebrow>
        <h1 className="display text-[64px] mt-3 leading-[0.86]">
          {up ? 'Reading' : 'Writing'}
          <br />
          Your
          <br />
          Program
        </h1>
        <div className="mt-10 space-y-3.5">
          {steps.map((s) => (
            <div key={s.label} className="flex items-center gap-3">
              <span
                className={cx('h-5 w-5 rounded-lg grid place-items-center border shrink-0', s.state === 'done' ? 'bg-accent border-accent' : s.state === 'now' ? 'border-accent' : 'border-line-2')}
              >
                {s.state === 'done' ? (
                  <Check size={12} />
                ) : s.state === 'now' ? (
                  <motion.span className="h-2 w-2 rounded-full bg-accent" animate={{ opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 1.1 }} />
                ) : null}
              </span>
              <span className={cx('text-[14.5px]', s.state === 'next' ? 'text-dim' : 'text-ink')}>{s.label}</span>
            </div>
          ))}
        </div>
        {ai && (
          <div className="mt-10 grid grid-cols-2 gap-3">
            <Card className="p-3.5">
              <Eyebrow className="!text-[12px]">Elapsed</Eyebrow>
              <div className="mono text-[22px] mt-1">
                {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
              </div>
            </Card>
            <Card className="p-3.5">
              <Eyebrow className="!text-[12px]">Words written</Eyebrow>
              <div className="mono text-[22px] mt-1">{words.toLocaleString()}</div>
            </Card>
          </div>
        )}
        {ai && (
          <p className="text-[13px] text-muted mt-5 leading-relaxed">
            {up ? 'Reading a program takes one to three minutes.' : 'A full program takes one to three minutes.'} You can move to other screens and it keeps going, then saves to Your programs. Keep
            the app open until it’s done: a phone may stop it if you switch apps or lock the screen.
          </p>
        )}
      </div>
      <button className="relative btn btn-quiet w-full" onClick={cancelRun}>
        <X size={14} /> Cancel
      </button>
    </div>
  );
}
