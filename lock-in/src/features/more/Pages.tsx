import { Award, Lock, Moon, Sun, SunMoon } from 'lucide-react';
import { Card, Counter, cx, Divider, Eyebrow, ScreenHeader, Toggle } from '@/components/ui';
import { fmtShort, nextMonday, type ISODate } from '@/domain/dates';
import { achievements, levelFor, LEVELS, planStreak, totalXp, XP, xpEvents } from '@/domain/metrics';
import { startDate, todayISO } from '@/domain/schedule';
import { PROGRAM, isPersonalProgram, programReady, setPersonalActive } from '@/program/program';
import { WARMUP_NOTE } from '@/program/personalNotes';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { sentence } from '@/components/case';
import { FuelCard } from '../fuel/FuelCard';
import { ActivitiesSettings } from '../extra/ActivityPicker';

/* ───────────── achievements ───────────── */

export function AchievementsPage() {
  const state = useAppState();
  const xp = totalXp(state);
  const lvl = levelFor(xp);
  const list = achievements(state);
  const streak = planStreak(state);
  const recent = [...xpEvents(state)].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 10);
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Adherence, rewarded" title="XP & level" />
      <div className="px-4 space-y-3">
        <Card className="p-5">
          <div className="flex items-end justify-between">
            <div>
              <Eyebrow>Level {lvl.index + 1}</Eyebrow>
              <div className="display text-[40px] mt-1">{lvl.name}</div>
            </div>
            <div className="text-right">
              <div className="mono text-[28px] leading-none">
                <Counter value={xp} />
              </div>
              <Eyebrow className="mt-1">XP</Eyebrow>
            </div>
          </div>
          <div className="mt-4 h-1.5 rounded-lg bg-surface-3 overflow-hidden">
            <div className="h-full bg-accent" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <div className="flex justify-between mt-2 eyebrow !text-[12px]">
            <span>{lvl.name}</span>
            <span>{lvl.next ? `${lvl.toNext} XP to ${sentence(lvl.next)}` : 'Max level'}</span>
          </div>
          <div className="flex gap-1 mt-4">
            {LEVELS.map((l, i) => (
              <div key={l.name} className={cx('flex-1 h-1 rounded-lg', i <= lvl.index ? 'bg-accent' : 'bg-surface-3')} title={l.name} />
            ))}
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <Eyebrow>On plan</Eyebrow>
            <div className="mono text-[30px] mt-1">{streak.current}</div>
            <div className="eyebrow !text-[12px]">Days · Best {streak.best}</div>
          </Card>
          <Card className="p-4">
            <Eyebrow>How XP works</Eyebrow>
            <div className="mono text-[12px] text-muted mt-2 space-y-0.5">
              <div>+{XP.lift} planned lift</div>
              <div>+{XP.night} night session</div>
              <div>+{XP.long} Saturday long day</div>
              <div>+{XP.readiness} readiness check</div>
              <div>+{XP.mobility} mobility / rehab</div>
              <div>+{XP.retest} week 4 re-test</div>
            </div>
          </Card>
        </div>
        <p className="text-[12px] text-muted px-1 leading-relaxed">No XP for unscheduled extra work. Scheduled rest never costs you. Choosing recovery for pain or illness never costs you.</p>

        <Eyebrow className="px-1 pt-3">
          Achievements · {list.filter((a) => a.earned).length}/{list.length}
        </Eyebrow>
        <div className="grid grid-cols-2 gap-3">
          {list.map((a) => (
            <Card key={a.id} className="p-4">
              <div className={cx('h-9 w-9 rounded-xl grid place-items-center border', a.earned ? 'border-accent/60 bg-accent-soft text-accent-hi' : 'border-line text-dim')}>
                {a.earned ? <Award size={16} /> : <Lock size={14} />}
              </div>
              <div className={cx('display-wide text-[13px] mt-3 leading-tight', !a.earned && 'text-muted')}>{a.title}</div>
              <div className="text-[13px] text-muted mt-1 leading-snug">{a.detail}</div>
            </Card>
          ))}
        </div>

        {recent.length > 0 && (
          <>
            <Eyebrow className="px-1 pt-3">Recent XP</Eyebrow>
            <Card className="divide-y divide-line">
              {recent.map((e) => (
                <div key={e.id} className="flex items-center justify-between px-4 py-2.5">
                  <span className="display-wide text-[13px]">{e.label}</span>
                  <span className="mono text-[12px] text-muted">
                    {e.date ? fmtShort(e.date) : ''} · <span className="text-accent-hi">+{e.xp}</span>
                  </span>
                </div>
              ))}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

/* ───────────── fuel ───────────── */

export function FuelPage() {
  const state = useAppState();
  const today = todayISO(state);
  const setN = useStore((s) => s.setNutrition);
  const setDay = useStore((s) => s.setNutritionDay);
  const d = state.nutrition.days[today] ?? {};
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Secondary to training" title="Fuel" />
      <div className="px-4 space-y-3">
        <FuelCard />
        <Card className="p-4">
          <Eyebrow>Targets · Only if you set them</Eyebrow>
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <label>
              <span className="eyebrow !text-[12px]">Protein target (G)</span>
              <input className="field mt-1.5" inputMode="numeric" placeholder="—" value={state.nutrition.proteinTarget ?? ''} onChange={(e) => setN({ proteinTarget: e.target.value })} />
            </label>
            <label>
              <span className="eyebrow !text-[12px]">Calories (manual)</span>
              <input className="field mt-1.5" inputMode="numeric" placeholder="—" value={state.nutrition.calorieTarget ?? ''} onChange={(e) => setN({ calorieTarget: e.target.value })} />
            </label>
          </div>
          <p className="text-[13px] text-dim mt-2">Lock In never prescribes calories. Leave blank to skip.</p>
        </Card>
        <Card className="p-4">
          <Eyebrow>Today · {fmtShort(today)}</Eyebrow>
          <Toggle on={!!d.protein} onChange={(v) => setDay(today, { protein: v })} label={`Protein target hit${state.nutrition.proteinTarget ? ` (${state.nutrition.proteinTarget} g)` : ''}`} />
          <Divider />
          <Stepper label="Water (L)" value={d.water ?? 0} step={0.5} onChange={(v) => setDay(today, { water: v })} />
          <Divider />
          <Stepper label="Meals" value={d.meals ?? 0} step={1} onChange={(v) => setDay(today, { meals: v })} />
          <Divider />
          <div className="py-3">
            <div className="text-[14px]">Carbohydrate quality</div>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {(['good', 'ok', 'poor'] as const).map((q) => (
                <button
                  key={q}
                  onClick={() => setDay(today, { carbQuality: q })}
                  className={cx('h-10 rounded-xl border text-[13px] font-semibold ', d.carbQuality === q ? 'bg-ink text-bg border-ink' : 'border-line-2 text-muted')}
                >
                  {q === 'ok' ? 'OK' : q.charAt(0).toUpperCase() + q.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Stepper({ label, value, step, onChange }: { label: string; value: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between py-3">
      <span className="text-[14px]">{label}</span>
      <div className="flex items-center gap-2">
        <button aria-label={`Decrease ${label}`} onClick={() => onChange(Math.max(0, +(value - step).toFixed(1)))} className="h-9 w-9 rounded-lg mono bg-surface-2">
          −
        </button>
        <span className="mono w-10 text-center">{value}</span>
        <button aria-label={`Increase ${label}`} onClick={() => onChange(+(value + step).toFixed(1))} className="h-9 w-9 rounded-lg mono bg-surface-2">
          +
        </button>
      </div>
    </div>
  );
}

/* ───────────── rules ───────────── */

export function RulesPage() {
  const b = PROGRAM.blocks[0];
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow={b.subtitle} title="How this block works" />
      <div className="px-4 space-y-3">
        <Card className="p-4 space-y-4">
          {b.principles.map((p) => (
            <div key={p.id}>
              <div className="display-wide text-[12.5px]">{p.title}</div>
              <p className="text-[13.5px] text-ink/85 mt-1 leading-relaxed">{p.body}</p>
            </div>
          ))}
        </Card>
        <Eyebrow className="px-1 pt-3">Warm-up tracks · Referenced in every session</Eyebrow>
        {b.warmupTracks
          .filter((t) => t.id !== 'glute-short')
          .map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="display-wide text-[13px]">{t.name.toUpperCase()}</div>
                <span className="chip">{t.days}</span>
              </div>
              <div className="mt-2 divide-y divide-line">
                {t.items.map((i) => (
                  <div key={i.id} className="flex justify-between py-2 text-[13.5px]">
                    <span>{i.name}</span>
                    <span className="mono text-muted text-[12px]">{i.dose}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        {isPersonalProgram() && <p className="text-[12px] italic text-muted px-1">{WARMUP_NOTE}</p>}
        <Eyebrow className="px-1 pt-3">Stop rules</Eyebrow>
        {b.stopRules.map((r) => (
          <Card key={r.id} className="p-4 !border-stop/30">
            <div className="display-wide text-[12.5px] text-stop">{r.title}</div>
            <p className="text-[13.5px] mt-1 leading-relaxed">{r.source}</p>
          </Card>
        ))}
        <Eyebrow className="px-1 pt-3">At a glance</Eyebrow>
        <Card className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left">
                {['DAY', 'A-LIFT', 'POWER', 'ENGINE'].map((h) => (
                  <th key={h} className="eyebrow !text-[12px] px-3 py-2.5 border-b border-line">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.atAGlance.map((r) => (
                <tr key={r.day} className="border-b border-line last:border-0 align-top">
                  <td className="px-3 py-2.5 mono">{r.day}</td>
                  <td className="px-3 py-2.5">{r.aLift}</td>
                  <td className="px-3 py-2.5 text-muted">{r.power}</td>
                  <td className="px-3 py-2.5 text-muted">{r.engine}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

/* ───────────── settings ───────────── */

export function SettingsPage() {
  const state = useAppState();
  const set = useStore((s) => s.setSettings);
  const setMax = useStore((s) => s.setMax);
  const s = state.settings;
  const start = startDate(state);
  const today = todayISO(state);
  const activate = useStore((x) => x.activateProgram);
  const custom = state.activeProgramId ? state.customPrograms[state.activeProgramId] : undefined;
  const setStart = (d: ISODate) => (custom ? activate(custom.id, d) : set({ startDate: d }));
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Lock In" title="Settings" />
      <div className="px-4 space-y-3">
        <Card className="p-4">
          <Eyebrow>Appearance</Eyebrow>
          <div className="grid grid-cols-3 gap-1 mt-3 p-1 rounded-[14px] bg-[var(--fill)]" role="radiogroup" aria-label="Appearance">
            {(
              [
                ['auto', 'Auto', SunMoon],
                ['day', 'Day', Sun],
                ['night', 'Night', Moon],
              ] as const
            ).map(([v, l, Icon]) => {
              const on = (s.theme ?? 'auto') === v;
              return (
                <button
                  key={v}
                  role="radio"
                  aria-checked={on}
                  onClick={() => set({ theme: v })}
                  className={cx('h-11 rounded-[11px] flex items-center justify-center gap-2 text-[15px] font-semibold transition-colors', on ? 'bg-[var(--tile)] text-ink shadow-sm' : 'text-muted')}
                >
                  <Icon size={16} /> {l}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] text-muted mt-2">Auto follows your phone, so it can switch to night at sunset.</p>
        </Card>
        <Card className="p-4">
          <Eyebrow>You</Eyebrow>
          <label className="block mt-3">
            <span className="text-[13px] text-muted">Name on the welcome page</span>
            <input className="field field-left mt-1.5" placeholder="Your first name" value={s.name ?? ''} onChange={(e) => set({ name: e.target.value.slice(0, 40) || undefined })} data-raw />
          </label>
          <div className="mt-2 -mx-1">
            <Toggle on={s.welcome !== false} onChange={(v) => set({ welcome: v })} label="Open on the welcome page" />
          </div>
        </Card>
        {(isPersonalProgram() || custom) && (
          <Card className="p-4">
            <Eyebrow>Schedule</Eyebrow>
            {isPersonalProgram() && (
              <label className="block mt-3">
                <span className="eyebrow !text-[12px]">Return date</span>
                <input
                  type="date"
                  className="field field-left mt-1.5"
                  value={s.returnDate ?? ''}
                  onChange={(e) => set({ returnDate: e.target.value || undefined, startDate: e.target.value ? nextMonday(e.target.value) : s.startDate })}
                />
              </label>
            )}
            <label className="block mt-3">
              <span className="eyebrow !text-[12px]">{custom ? `${custom.plan.blueprint.name} · Week 1, Day 1` : 'Block 1 · Day 1'}</span>
              <input type="date" className="field field-left mt-1.5" value={start} onChange={(e) => e.target.value && setStart(e.target.value as ISODate)} />
            </label>
            {start !== today && (
              <button className="btn btn-ghost w-full mt-3" onClick={() => setStart(today)}>
                Start from today
              </button>
            )}
            <p className="text-[13px] text-dim mt-2">Day 1 is the date you pick, and each program week runs seven days from there. Your logs are kept.</p>
          </Card>
        )}
        {isPersonalProgram() && (
          <Card className="p-4">
            <Eyebrow>Reference maxes · Optional</Eyebrow>
            <p className="text-[12px] text-muted mt-2">Used only to show kg next to prescribed percentages. The percentages themselves never change.</p>
            <div className="grid grid-cols-3 gap-2 mt-3">
              {(
                [
                  ['deadlift', 'DEADLIFT'],
                  ['clean', 'CLEAN'],
                  ['frontSquat', 'FRONT SQ'],
                ] as const
              ).map(([k, l]) => (
                <label key={k}>
                  <span className="eyebrow !text-[12px]">{l} 1rm</span>
                  <input className="field mt-1.5" inputMode="decimal" placeholder="kg" value={s.maxes[k] ?? ''} onChange={(e) => setMax(k, e.target.value)} />
                </label>
              ))}
            </div>
          </Card>
        )}
        <Card className="p-4">
          <Eyebrow>Your activities</Eyebrow>
          <p className="text-[12px] text-muted mt-2">
            Anything you do besides the program. The check-in asks about these, usual days get a reminder, and workouts from your Garmin (through Apple Health), your WHOOP and apps like Strava are
            matched to them. They never earn XP.
          </p>
          <ActivitiesSettings />
        </Card>
        <Card className="px-4">
          <Toggle on={s.sound} onChange={(v) => set({ sound: v })} label="Timer sounds" />
          <Divider />
          <Toggle on={s.showDev} onChange={(v) => set({ showDev: v })} label="Developer tools (time travel)" />
        </Card>
        {s.showDev && (
          <Card className="p-4">
            <Eyebrow>Time travel · Preview any day</Eyebrow>
            <input type="date" className="field field-left mt-3" value={s.devDate ?? ''} onChange={(e) => set({ devDate: e.target.value || undefined })} />
            <div className="grid grid-cols-4 gap-2 mt-3">
              {[1, 2, 3, 4].map((w) => (
                <button key={w} className="btn btn-quiet" onClick={() => set({ devDate: addWeeks(start, w - 1) })}>
                  W{w}
                </button>
              ))}
            </div>
            {s.devDate && (
              <button className="btn btn-quiet w-full mt-2" onClick={() => set({ devDate: undefined })}>
                Back to real today
              </button>
            )}
          </Card>
        )}
        {s.showDev && (
          <Card className="px-4">
            <Toggle
              on={!!s.personal}
              onChange={async (v) => {
                setPersonalActive(v);
                await programReady();
                set({ personal: v, startDate: v ? (s.startDate ?? nextMonday(todayISO(state))) : s.startDate });
              }}
              label="Personal 16-week build (owner testing)"
            />
            <p className="text-[12.5px] text-dim pb-3 -mt-1">Not part of the product. A coach or uploaded program you’re running stays first.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function addWeeks(d: ISODate, n: number) {
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(y, m - 1, day + n * 7, 12);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
