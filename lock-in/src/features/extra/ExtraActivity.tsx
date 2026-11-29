import { AlertTriangle, Info, Plus, Trash2, Watch } from 'lucide-react';
import { useState } from 'react';
import { Card, cx, Eyebrow, haptic, Sheet } from '@/components/ui';
import type { ISODate } from '@/domain/dates';
import { calcActivity, guidanceFor, kindOf, latestBodyweight, SPORTS, usualSportsOn } from '@/domain/extra';
import { SPORT_WORKOUT_TYPES, WORKOUT_TYPES } from '@/native/health';
import { useAppState } from '@/store/hooks';
import { useStore, type ExtraActivity, type Sport } from '@/store/store';

const MINUTES = [30, 45, 60, 75, 90, 120];
const newId = () => Math.random().toString(36).slice(2, 10);

/** Add / edit one kickboxing or football session. */
export function ExtraEditor({ date, open, initial, onClose }: { date: ISODate; open: boolean; initial?: Partial<ExtraActivity>; onClose: () => void }) {
  const save = useStore((s) => s.saveExtra);
  const remove = useStore((s) => s.removeExtra);
  const [a, setA] = useState<ExtraActivity>(() => fresh(initial));
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setA(fresh(initial));
  }
  const sport = SPORTS[a.sport];
  const set = (p: Partial<ExtraActivity>) => setA((x) => ({ ...x, ...p }));

  return (
    <Sheet open={open} onClose={onClose} title={initial?.id ? 'EDIT EXTRA SESSION' : 'ADD EXTRA SESSION'} tall>
      <div className="space-y-5">
        <Seg
          value={a.sport}
          options={(Object.keys(SPORTS) as Sport[]).map((s) => ({ value: s, label: SPORTS[s].label }))}
          onChange={(s) => set({ sport: s, kind: SPORTS[s].kinds[1].id, rpe: SPORTS[s].kinds[1].rpe })}
        />
        <div>
          <Eyebrow className="mb-2">WHAT KIND</Eyebrow>
          <div className="grid gap-2">
            {sport.kinds.map((k) => (
              <button
                key={k.id}
                onClick={() => set({ kind: k.id, rpe: k.rpe })}
                className={cx('h-12 rounded-xl border px-4 flex items-center justify-between text-left', a.kind === k.id ? 'border-accent bg-accent-soft' : 'border-line-2')}
              >
                <span className="text-[14px]">{k.label}</span>
                {k.hard && <span className="eyebrow !text-[9px] !text-caution">HIGH INTENSITY</span>}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Eyebrow className="mb-2">HOW LONG · MIN</Eyebrow>
          <div className="grid grid-cols-6 gap-1.5">
            {MINUTES.map((m) => (
              <button key={m} onClick={() => set({ minutes: m })} className={cx('h-11 rounded-[10px] mono text-[14px] border', a.minutes === m ? 'bg-ink text-bg border-ink' : 'bg-surface-3 border-line text-muted')}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="flex justify-between mb-2">
            <Eyebrow>HOW HARD · RPE</Eyebrow>
            <span className="mono text-[12px] text-muted">{a.rpe}/10</span>
          </div>
          <div className="flex gap-1">
            {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} onClick={() => set({ rpe: n })} className={cx('flex-1 h-11 rounded-[10px] mono text-[14px] border', a.rpe === n ? (n >= 8 ? 'bg-caution text-black border-caution' : 'bg-ink text-bg border-ink') : 'bg-surface-3 border-line text-muted')}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Eyebrow className="mb-2">WHEN, VS TODAY’S LIFT</Eyebrow>
          <Seg
            value={a.timing}
            options={[
              { value: 'before', label: 'BEFORE' },
              { value: 'after', label: 'AFTER' },
              { value: 'separate', label: 'SEPARATE' },
            ]}
            onChange={(t) => set({ timing: t })}
          />
        </div>
        <button
          className="btn btn-primary w-full"
          onClick={() => {
            haptic(14);
            save(date, a);
            onClose();
          }}
        >
          SAVE
        </button>
        {initial?.id && (
          <button
            className="btn btn-quiet w-full"
            onClick={() => {
              remove(date, initial.id!);
              onClose();
            }}
          >
            <Trash2 size={14} /> REMOVE
          </button>
        )}
        <p className="text-[11px] text-dim">Extra sport earns no XP. It’s tracked for training load, fuel and tomorrow’s readiness.</p>
      </div>
    </Sheet>
  );
}

function fresh(initial?: Partial<ExtraActivity>): ExtraActivity {
  const sport = initial?.sport ?? 'kickboxing';
  const k = SPORTS[sport].kinds[1];
  return { id: newId(), sport, kind: k.id, minutes: 60, rpe: k.rpe, timing: 'separate', source: 'manual', ...initial };
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex p-1 rounded-[13px] bg-surface-2 border border-line">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx('flex-1 h-10 rounded-[10px] text-[11.5px] font-semibold tracking-[0.12em]', value === o.value ? 'bg-surface-3 border border-line-2 text-ink' : 'text-dim')}
          style={{ fontStretch: '110%' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** "Anything else today?" — question, logged sessions, numbers and guidance. */
export function ExtraToday({ date, title = 'ANYTHING ELSE TODAY?', compact }: { date: ISODate; title?: string; compact?: boolean }) {
  const state = useAppState();
  const [editing, setEditing] = useState<Partial<ExtraActivity> | null>(null);
  const list = state.extras?.[date] ?? [];
  const bw = latestBodyweight(state, date);
  const usual = usualSportsOn(state, date);
  const enabledSports = (Object.keys(SPORTS) as Sport[]).filter((s) => state.settings.sports?.[s]?.enabled ?? true);

  // Sessions the watch recorded (Garmin → Apple Health) that aren't logged yet
  const detected = (state.devices?.[date]?.health?.workouts ?? []).filter(
    (w) => SPORT_WORKOUT_TYPES[w.activityType] && !list.some((a) => a.healthStart === w.start),
  );

  if (compact && !list.length && !detected.length && !usual.length) return null;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>{title}</Eyebrow>
        {list.length > 0 && <span className="mono text-[11px] text-muted">NO XP · LOAD & FUEL</span>}
      </div>

      {detected.map((w) => (
        <button
          key={w.start}
          className="mt-3 w-full rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-3 flex items-center gap-3 text-left"
          onClick={() =>
            setEditing({
              sport: SPORT_WORKOUT_TYPES[w.activityType],
              kind: SPORTS[SPORT_WORKOUT_TYPES[w.activityType]].kinds[1].id,
              rpe: SPORTS[SPORT_WORKOUT_TYPES[w.activityType]].kinds[1].rpe,
              minutes: Math.round(w.minutes),
              deviceKcal: w.kcal,
              source: 'health',
              healthStart: w.start,
            })
          }
        >
          <Watch size={16} className="text-accent-hi shrink-0" />
          <span className="text-[13px] flex-1">
            {w.source} recorded {Math.round(w.minutes)}′ {WORKOUT_TYPES[w.activityType]?.toLowerCase()}
            {w.kcal ? ` · ${Math.round(w.kcal)} kcal` : ''}. Add it?
          </span>
          <Plus size={16} className="text-accent-hi" />
        </button>
      ))}

      {list.map((a) => {
        const c = calcActivity(a, bw.kg);
        const guide = guidanceFor(state, date, a);
        return (
          <div key={a.id} className="mt-3 rounded-xl border border-line-2 p-3.5">
            <button className="w-full text-left" onClick={() => setEditing(a)}>
              <div className="flex items-center justify-between">
                <span className="display-wide text-[13px]">
                  {SPORTS[a.sport].label} · {kindOf(a).label.toUpperCase()}
                </span>
                <span className="mono text-[11px] text-muted">
                  {a.minutes}′ · RPE {a.rpe} · {a.timing.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <Stat label="LOAD" value={`${c.load}`} sub="AU · MIN × RPE" />
                <Stat label="EXTRA" value={`≈${c.kcal}`} sub={c.kcalSource === 'device' ? 'KCAL · WATCH' : `KCAL · ${bw.assumed ? '80 KG ASSUMED' : `${Math.round(bw.kg)} KG`}`} />
                <Stat label="CARBS" value={`≈${c.carbsG}g`} sub="TO ADD" />
              </div>
            </button>
            {guide.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {guide.map((g) => (
                  <div key={g.text} className={cx('flex gap-2 text-[12.5px] leading-snug', g.level === 'caution' ? 'text-caution' : 'text-muted')}>
                    {g.level === 'caution' ? <AlertTriangle size={13} className="shrink-0 mt-0.5" /> : <Info size={13} className="shrink-0 mt-0.5" />}
                    <span>{g.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {list.length > 0 && (
        <p className="text-[12px] text-ink/80 mt-3">
          Maintenance includes this work: eat ≈{list.reduce((s, a) => s + calcActivity(a, bw.kg).kcal, 0)} kcal more today, mostly carbs. Eat more, not less.
        </p>
      )}

      <div className={cx('grid gap-2 mt-3', enabledSports.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {enabledSports.map((s) => (
          <button key={s} className={cx('btn btn-ghost !h-11 !text-[12px]', usual.includes(s) && !list.some((a) => a.sport === s) && '!border-accent/60')} onClick={() => setEditing({ sport: s, kind: SPORTS[s].kinds[1].id, rpe: SPORTS[s].kinds[1].rpe })}>
            <Plus size={14} /> {SPORTS[s].label}
            {usual.includes(s) && !list.some((a) => a.sport === s) && <span className="eyebrow !text-[8.5px] !text-accent-hi">USUAL</span>}
          </button>
        ))}
      </div>
      {!list.length && !compact && <p className="text-[11.5px] text-dim mt-2">Nothing extra? Leave it — that’s the default.</p>}

      <ExtraEditor date={date} open={!!editing} initial={editing ?? undefined} onClose={() => setEditing(null)} />
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <div className="eyebrow !text-[9px]">{label}</div>
      <div className="mono text-[17px] leading-tight mt-0.5">{value}</div>
      <div className="eyebrow !text-[7.5px] !text-dim">{sub}</div>
    </div>
  );
}
