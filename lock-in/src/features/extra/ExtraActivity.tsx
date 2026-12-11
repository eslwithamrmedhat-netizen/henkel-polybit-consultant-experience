import { AlertTriangle, Info, Plus, Trash2, Watch } from 'lucide-react';
import { useState } from 'react';
import { Card, cx, Eyebrow, haptic, Sheet } from '@/components/ui';
import type { ISODate } from '@/domain/dates';
import { activityDef, calcActivity, defOf, detectedWorkouts, guidanceFor, kindOf, latestBodyweight, myActivities, sportsBase, usualKind, usualSportsOn } from '@/domain/extra';
import { useAppState } from '@/store/hooks';
import { useStore, type ExtraActivity } from '@/store/store';
import { ActivityPicker } from './ActivityPicker';

const MINUTES = [30, 45, 60, 75, 90, 120];
const newId = () => Math.random().toString(36).slice(2, 10);

/** Add / edit one session of any activity. `healthName` is the watch's name for an unmatched workout. */
export function ExtraEditor({ date, open, initial, onClose, healthName, deviceName }: { date: ISODate; open: boolean; initial?: Partial<ExtraActivity>; onClose: () => void; healthName?: string; deviceName?: string }) {
  const save = useStore((s) => s.saveExtra);
  const remove = useStore((s) => s.removeExtra);
  const setSettings = useStore((s) => s.setSettings);
  const state = useAppState();
  const [a, setA] = useState<ExtraActivity>(() => fresh(initial, state));
  const [lastInitial, setLastInitial] = useState(initial);
  const [picking, setPicking] = useState(!initial?.sport);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setA(fresh(initial, state));
    setPicking(!initial?.sport);
  }
  const sport = a.sport ? defOf(a, state) : null;
  const set = (p: Partial<ExtraActivity>) => setA((x) => ({ ...x, ...p }));
  const mine = myActivities(state);
  const quick = [...new Set([...mine, ...(a.sport ? [a.sport] : [])])];

  const pick = (id: string) => {
    const d = activityDef(id, useStore.getState().settings.customActivities);
    const k = usualKind(d);
    set({ sport: id, label: d.label, kind: k.id, rpe: k.rpe });
    setPicking(false);
  };

  return (
    <Sheet open={open} onClose={onClose} title={initial?.id ? 'Edit extra session' : 'Add extra session'} tall>
      <div className="space-y-5">
        <div>
          <Eyebrow className="mb-2">Activity</Eyebrow>
          {healthName && !a.sport && <p className="text-[13px] text-muted mb-2">{deviceName ?? 'Apple Health'} calls this “{healthName}”. Which activity is it?</p>}
          {!picking ? (
            <div className="flex flex-wrap gap-1.5">
              {quick.map((id) => {
                const d = activityDef(id, state.settings.customActivities, id === a.sport ? a.label : undefined);
                return (
                  <button key={id} onClick={() => pick(id)} aria-pressed={a.sport === id} className={cx('h-9 px-3 rounded-full border text-[13.5px]', a.sport === id ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}>
                    {d.label}
                  </button>
                );
              })}
              <button onClick={() => setPicking(true)} className="h-9 px-3 rounded-full border border-dashed border-line-2 text-[13.5px] text-muted inline-flex items-center gap-1.5">
                <Plus size={13} /> Other
              </button>
            </div>
          ) : (
            <ActivityPicker selected={a.sport ? [a.sport] : []} onPick={pick} suggestName={healthName && !a.sport ? healthName : undefined} />
          )}
        </div>
        {sport && <div>
          <Eyebrow className="mb-2">What kind</Eyebrow>
          <div className="grid gap-2">
            {sport.kinds.map((k) => (
              <button
                key={k.id}
                onClick={() => set({ kind: k.id, rpe: k.rpe })}
                className={cx('h-12 rounded-xl border px-4 flex items-center justify-between text-left', a.kind === k.id ? 'border-accent bg-accent-soft' : 'border-line-2')}
              >
                <span className="text-[14px]">{k.label}</span>
                {k.hard && <span className="eyebrow !text-[12px] !text-caution">High intensity</span>}
              </button>
            ))}
          </div>
        </div>}
        <div>
          <Eyebrow className="mb-2">How long · min</Eyebrow>
          <div className="grid grid-cols-6 gap-1.5">
            {MINUTES.map((m) => (
              <button key={m} onClick={() => set({ minutes: m })} className={cx('h-11 rounded-lg mono text-[14px] border', a.minutes === m ? 'bg-ink text-bg border-ink' : 'bg-surface-3 border-line text-muted')}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="flex justify-between mb-2">
            <Eyebrow>How hard · RPE</Eyebrow>
            <span className="mono text-[12px] text-muted">{a.rpe}/10</span>
          </div>
          <div className="flex gap-1">
            {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} onClick={() => set({ rpe: n })} className={cx('flex-1 h-11 rounded-lg mono text-[14px] border', a.rpe === n ? (n >= 8 ? 'bg-caution text-black border-caution' : 'bg-ink text-bg border-ink') : 'bg-surface-3 border-line text-muted')}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Eyebrow className="mb-2">When, vs today’s lift</Eyebrow>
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
          disabled={!sport}
          onClick={() => {
            if (!sport) return;
            haptic(14);
            // Logging an activity makes it one of yours, so it's one tap next time (read before saving: history counts too).
            const base = sportsBase(useStore.getState());
            if (!useStore.getState().settings.sports || !base[a.sport]) setSettings({ sports: { ...base, [a.sport]: base[a.sport] ?? { enabled: true, days: [] } } });
            save(date, { ...a, label: sport.label });
            onClose();
          }}
        >
          Save
        </button>
        {initial?.id && (
          <button
            className="btn btn-quiet w-full"
            onClick={() => {
              remove(date, initial.id!);
              onClose();
            }}
          >
            <Trash2 size={14} /> Remove
          </button>
        )}
        <p className="text-[13px] text-dim">Extra activities earn no XP. They’re tracked for training load, fuel and tomorrow’s readiness.</p>
      </div>
    </Sheet>
  );
}

function fresh(initial: Partial<ExtraActivity> | undefined, state: Parameters<typeof myActivities>[0]): ExtraActivity {
  const sport = initial?.sport ?? (myActivities(state).length === 1 ? myActivities(state)[0] : '');
  const k = sport ? usualKind(activityDef(sport, state.settings.customActivities)) : { id: '', rpe: 6 };
  return { id: newId(), sport, kind: k.id, minutes: 60, rpe: k.rpe, timing: 'separate', source: 'manual', ...initial };
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex p-1 rounded-lg bg-surface-2">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx('flex-1 h-10 rounded-lg text-[13px] font-semibold ', value === o.value ? 'bg-surface-3 border border-line-2 text-ink' : 'text-dim')}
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
  const [editing, setEditing] = useState<{ initial: Partial<ExtraActivity>; healthName?: string; deviceName?: string } | null>(null);
  const list = state.extras?.[date] ?? [];
  const bw = latestBodyweight(state, date);
  const usual = usualSportsOn(state, date);
  const mine = myActivities(state);
  const enabledSports = [...new Set([...mine, ...usual])];
  const customs = state.settings.customActivities;

  // Sessions recorded by Apple Health (Garmin, Strava, the Workout app…) or the WHOOP strap that aren't logged yet.
  const detected = detectedWorkouts(state.devices?.[date], list, mine, customs);

  if (compact && !list.length && !detected.length && !usual.length) return null;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>{title}</Eyebrow>
        {list.length > 0 && <span className="mono text-[13px] text-muted">No XP · Load & fuel</span>}
      </div>

      {detected.map((w) => (
        <button
          key={w.start}
          className="mt-3 w-full rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-3 flex items-center gap-3 text-left"
          onClick={() => {
            const id = w.activityId;
            const k = id ? usualKind(activityDef(id, customs)) : undefined;
            setEditing({
              initial: {
                ...(id && k ? { sport: id, kind: k.id, rpe: k.rpe } : { sport: '' }),
                minutes: Math.round(w.minutes),
                deviceKcal: w.kcal,
                source: w.from,
                healthStart: w.start,
                strain: w.strain,
                avgHR: w.avgHR,
              },
              healthName: id ? undefined : w.name,
              deviceName: w.source,
            });
          }}
        >
          <Watch size={16} className="text-accent-hi shrink-0" />
          <span className="text-[13px] flex-1">
            {w.source} recorded {Math.round(w.minutes)}′ {w.name.toLowerCase()}
            {w.strain != null ? ` · strain ${w.strain.toFixed(1)}` : ''}
            {w.avgHR ? ` · ${Math.round(w.avgHR)} bpm avg` : ''}
            {w.kcal ? ` · ${Math.round(w.kcal)} kcal` : ''}. Add it?
          </span>
          <Plus size={16} className="text-accent-hi" />
        </button>
      ))}

      {list.map((a) => {
        const c = calcActivity(a, bw.kg, state);
        const guide = guidanceFor(state, date, a);
        return (
          <div key={a.id} className="mt-3 rounded-xl p-3.5 bg-surface-2">
            <button className="w-full text-left" onClick={() => setEditing({ initial: a })}>
              <div className="flex items-center justify-between">
                <span className="display-wide text-[13px]">
                  {defOf(a, state).label} · {kindOf(a, state).label}
                </span>
                <span className="mono text-[13px] text-muted">
                  {a.minutes}′ · RPE {a.rpe} · {a.timing.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <Stat label="Load" value={`${c.load}`} sub="Au · min × RPE" />
                <Stat label="Extra" value={`≈${c.kcal}`} sub={c.kcalSource === 'device' ? (a.source === 'whoop' ? 'kcal · WHOOP' : 'kcal · Watch') : `kcal · ${bw.assumed ? '80 KG ASSUMED' : `${Math.round(bw.kg)} KG`}`} />
                <Stat label="Carbs" value={`≈${c.carbsG}g`} sub="To add" />
              </div>
              {(a.strain != null || a.avgHR) && (
                <p className="mono text-[12px] text-muted mt-2">
                  {[a.strain != null ? `WHOOP strain ${a.strain.toFixed(1)}` : null, a.avgHR ? `${Math.round(a.avgHR)} bpm average` : null].filter(Boolean).join(' · ')}
                </p>
              )}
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
          Maintenance includes this work: eat ≈{list.reduce((s, a) => s + calcActivity(a, bw.kg, state).kcal, 0)} kcal more today, mostly carbs. Eat more, not less.
        </p>
      )}

      <div className="grid gap-2 mt-3 grid-cols-2">
        {enabledSports.map((s) => {
          const d = activityDef(s, customs);
          const k = usualKind(d);
          const due = usual.includes(s) && !list.some((a) => a.sport === s);
          return (
            <button key={s} className={cx('btn btn-ghost !h-11 !text-[12px] min-w-0', due && '!border-accent/60')} onClick={() => setEditing({ initial: { sport: s, label: d.label, kind: k.id, rpe: k.rpe } })}>
              <Plus size={14} className="shrink-0" /> <span className="truncate">{d.label}</span>
              {due && <span className="eyebrow !text-[12px] !text-accent-hi">Usual</span>}
            </button>
          );
        })}
        <button className={cx('btn btn-ghost !h-11 !text-[12px]', enabledSports.length % 2 === 0 && 'col-span-2')} onClick={() => setEditing({ initial: { sport: '' } })}>
          <Plus size={14} /> {enabledSports.length ? 'Something else' : 'Add an activity'}
        </button>
      </div>
      {!list.length && !compact && <p className="text-[13px] text-dim mt-2">Nothing extra? Leave it — that’s the default.</p>}

      <ExtraEditor date={date} open={!!editing} initial={editing?.initial} healthName={editing?.healthName} deviceName={editing?.deviceName} onClose={() => setEditing(null)} />
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <div className="eyebrow !text-[12px]">{label}</div>
      <div className="mono text-[17px] leading-tight mt-0.5">{value}</div>
      <div className="eyebrow !text-[7.5px] !text-dim">{sub}</div>
    </div>
  );
}
