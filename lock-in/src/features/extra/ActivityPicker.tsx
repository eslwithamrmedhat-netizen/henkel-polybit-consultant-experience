import { Check, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { cx, Eyebrow, Switch } from '@/components/ui';
import { ACTIVITY_CATALOG, ACTIVITY_IDS, activityDef, sportsBase, type CustomIntensity } from '@/domain/extra';
import { useStore, type CustomActivity } from '@/store/store';

const INTENSITY: { value: CustomIntensity; label: string; hint: string }[] = [
  { value: 'light', label: 'Light', hint: 'Easy chat pace' },
  { value: 'moderate', label: 'Moderate', hint: 'Breathing hard' },
  { value: 'vigorous', label: 'Vigorous', hint: 'Hard to talk' },
];

/** Other names people search for. */
const ALIASES: Record<string, string[]> = {
  football: ['soccer', 'futsal', '5-a-side'],
  running: ['jogging', 'run', 'track', 'marathon'],
  cycling: ['bike', 'spin', 'spinning', 'peloton'],
  hiit: ['bootcamp', 'circuit', 'f45', 'crossfit', 'hyrox', 'class'],
  bjj: ['jiu jitsu', 'jiu-jitsu', 'grappling', 'wrestling', 'judo'],
  martial_arts: ['karate', 'taekwondo', 'judo', 'mma', 'kung fu'],
  muay_thai: ['thai boxing'],
  swimming: ['swim', 'pool'],
  climbing: ['bouldering'],
  hiking: ['trekking', 'mountain'],
  dance: ['zumba', 'salsa'],
  skiing: ['snowboard', 'ski'],
  yoga: ['stretching', 'mobility'],
  rowing: ['erg', 'kayak'],
};

/** Every activity there is to pick: the catalogue plus the user's own. */
export function useAllActivities() {
  const customs = useStore((s) => s.settings.customActivities) ?? [];
  return [...ACTIVITY_IDS.map((id) => ACTIVITY_CATALOG[id]), ...customs.map((c) => activityDef(c.id, customs))];
}

/** Adds an activity of the user's own and switches it on. Returns its id. */
export function useAddCustom() {
  const setSettings = useStore((s) => s.setSettings);
  return (c: Omit<CustomActivity, 'id'>) => {
    const st = useStore.getState();
    const s = st.settings;
    const base = sportsBase(st);
    const existing = (s.customActivities ?? []).find((x) => x.label.toLowerCase() === c.label.toLowerCase());
    const id = existing?.id ?? `c-${Date.now().toString(36)}`;
    setSettings({
      customActivities: existing ? s.customActivities : [...(s.customActivities ?? []), { ...c, id }],
      sports: { ...base, [id]: { enabled: true, days: base[id]?.days ?? [] } },
    });
    return id;
  };
}

/**
 * Search the catalogue, pick one, or add your own.
 * `selected` marks chips; `onPick` gets the activity id.
 */
export function ActivityPicker({ selected, onPick, suggestName }: { selected: string[]; onPick: (id: string) => void; suggestName?: string }) {
  const all = useAllActivities();
  const addCustom = useAddCustom();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(!!suggestName);
  const [name, setName] = useState(suggestName ?? '');
  const [intensity, setIntensity] = useState<CustomIntensity>('moderate');
  const [legs, setLegs] = useState(false);
  const [shoulders, setShoulders] = useState(false);

  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((d) => d.label.toLowerCase().includes(needle) || (ALIASES[d.id] ?? []).some((x) => x.startsWith(needle))) : all;

  return (
    <div>
      <label className="flex items-center gap-2 h-11 px-3 rounded-lg bg-surface-2 border border-line">
        <Search size={15} className="text-dim shrink-0" />
        <input
          className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-dim"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Padel, running, yoga…"
          aria-label="Search activities"
        />
      </label>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {shown.map((d) => {
          const on = selected.includes(d.id);
          return (
            <button
              key={d.id}
              onClick={() => onPick(d.id)}
              aria-pressed={on}
              className={cx('h-9 px-3 rounded-full border text-[13.5px] inline-flex items-center gap-1.5', on ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}
            >
              {on && <Check size={13} className="text-accent-hi" />}
              {d.label}
            </button>
          );
        })}
        {!adding && (
          <button
            onClick={() => {
              setAdding(true);
              setName(q.trim());
            }}
            className="h-9 px-3 rounded-full border border-dashed border-line-2 text-[13.5px] text-muted inline-flex items-center gap-1.5"
          >
            <Plus size={13} /> {needle && !shown.length ? `Add “${q.trim()}”` : 'Something else'}
          </button>
        )}
      </div>

      {adding && (
        <div className="mt-4 rounded-xl bg-surface-2 p-3.5 space-y-3">
          <Eyebrow>Add your own</Eyebrow>
          <input className="field field-left !font-sans !text-[15px] w-full" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spinning, Hyrox, Archery" aria-label="Activity name" />
          <div>
            <div className="text-[12.5px] text-muted mb-1.5">Usually how hard?</div>
            <div className="grid grid-cols-3 gap-1.5">
              {INTENSITY.map((o) => (
                <button key={o.value} onClick={() => setIntensity(o.value)} aria-pressed={intensity === o.value} className={cx('rounded-lg border px-2 py-2 text-left', intensity === o.value ? 'border-accent bg-accent-soft' : 'border-line-2')}>
                  <span className="block text-[13.5px]">{o.label}</span>
                  <span className="block text-[11.5px] text-dim">{o.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-1.5">
            <Toggle on={legs} onClick={() => setLegs(!legs)} label="Works the legs" />
            <Toggle on={shoulders} onClick={() => setShoulders(!shoulders)} label="Works the shoulders" />
          </div>
          <div className="flex gap-2">
            <button className="btn btn-quiet flex-1 !h-11" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary flex-1 !h-11"
              disabled={!name.trim()}
              onClick={() => {
                const id = addCustom({ label: name.trim(), intensity, legs, shoulders });
                setAdding(false);
                setQ('');
                onPick(id);
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx('flex-1 h-10 rounded-lg border text-[13px] inline-flex items-center justify-center gap-1.5', on ? 'border-accent bg-accent-soft text-ink' : 'border-line-2 text-muted')}>
      {on && <Check size={13} className="text-accent-hi" />}
      {label}
    </button>
  );
}

/** Settings: the activities you do, their usual days, and adding more. */
export function ActivitiesSettings() {
  const state = useStore();
  const setSettings = useStore((s) => s.setSettings);
  const [adding, setAdding] = useState(false);
  const base = sportsBase(state);
  const ids = Object.keys(base);
  const customs = state.settings.customActivities;
  const put = (id: string, p: Partial<{ enabled: boolean; days: number[] }>) => setSettings({ sports: { ...base, [id]: { ...(base[id] ?? { enabled: true, days: [] }), ...p } } });
  const toggle = (id: string) => put(id, { enabled: !(base[id]?.enabled ?? false) });

  return (
    <div>
      {!ids.length && <p className="text-[13.5px] text-muted mt-3">None yet. Add what you do besides the program: padel, football, Muay Thai, running, yoga, anything.</p>}
      {ids.map((id) => {
        const cur = base[id];
        const d = activityDef(id, customs);
        return (
          <div key={id} className="mt-3">
            <Toggle2 on={cur.enabled} onClick={() => put(id, { enabled: !cur.enabled })} label={d.label} />
            {cur.enabled && (
              <div className="grid grid-cols-7 gap-1 mt-1">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => {
                  const on = cur.days.includes(i + 1);
                  return (
                    <button
                      key={i}
                      aria-label={`${d.label} usual day ${i + 1}`}
                      aria-pressed={on}
                      onClick={() => put(id, { days: on ? cur.days.filter((x) => x !== i + 1) : [...cur.days, i + 1].sort() })}
                      className={cx('h-9 rounded-lg mono text-[12px] border', on ? 'bg-ink text-bg border-ink' : 'border-line-2 text-muted')}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {adding ? (
        <div className="mt-4">
          <ActivityPicker selected={ids.filter((id) => base[id].enabled)} onPick={toggle} />
          <button className="btn btn-quiet w-full mt-3 !h-11" onClick={() => setAdding(false)}>
            Done
          </button>
        </div>
      ) : (
        <button className="btn btn-ghost w-full mt-4 !h-11" onClick={() => setAdding(true)}>
          <Plus size={14} /> Add an activity
        </button>
      )}
    </div>
  );
}

function Toggle2({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      <span className="text-[15px] text-ink">{label}</span>
      <Switch on={on} />
    </button>
  );
}
