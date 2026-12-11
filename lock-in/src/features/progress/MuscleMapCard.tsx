import { useMemo, useState } from 'react';
import { BodyPair, ShadeKey, type Shade } from '@/body/BodyMap';
import { MUSCLE_LABEL, MUSCLES, type MuscleKey } from '@/body/muscles';
import { recentlyHit, volumeLevel, weekVolume } from '@/body/volume';
import { Card, Eyebrow, Segmented } from '@/components/ui';
import { fromISO } from '@/domain/dates';
import { todayISO } from '@/domain/schedule';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';

type Mode = 'week' | 'recent';

const fmtSets = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
const weekday = (d: string) => fromISO(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

/** Which muscles your logged gym sets reached in the last seven days. */
export default function MuscleMapCard() {
  const state = useAppState();
  const setSettings = useStore((s) => s.setSettings);
  const shape = state.settings.bodyShape ?? 'male';
  const today = todayISO(state);
  const v = useMemo(() => weekVolume(state, today), [state, today]);
  const recent = useMemo(() => new Set(recentlyHit(v, today)), [v, today]);
  const [mode, setMode] = useState<Mode>('week');
  const [pick, setPick] = useState<MuscleKey>();

  const shade = (m: MuscleKey): Shade => (mode === 'week' ? volumeLevel(v.sets[m]) : recent.has(m) ? 3 : 0);
  const untrained = MUSCLES.filter((m) => m !== 'neck' && v.sets[m] === 0);

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>Muscles · last 7 days</Eyebrow>
        <button
          className="text-[12px] text-muted underline underline-offset-2"
          onClick={() => setSettings({ bodyShape: shape === 'male' ? 'female' : 'male' })}
          aria-label={`Figure: ${shape}. Switch figure`}
        >
          Figure: {shape}
        </button>
      </div>

      <Segmented
        className="mt-2"
        value={mode}
        onChange={(m) => setMode(m)}
        options={[
          { value: 'week', label: 'Sets, last 7 days' },
          { value: 'recent', label: 'Today and yesterday' },
        ]}
      />

      <div className="mt-4 px-4">
        <BodyPair shape={shape} shade={shade} selected={pick} onPick={(m) => setPick(pick === m ? undefined : m)} />
      </div>

      <div className="mt-3">
        {mode === 'week' ? (
          <ShadeKey items={[[0, 'None'], [1, 'Under 6 sets'], [2, '6–11 sets'], [3, '12+ sets']]} />
        ) : (
          <ShadeKey items={[[0, 'Not trained'], [3, 'Main muscle today or yesterday']]} />
        )}
      </div>

      <div className="mt-3 text-[14px] min-h-[42px]" aria-live="polite">
        {pick ? (
          <>
            <span className="font-semibold">{MUSCLE_LABEL[pick]}</span>
            <span className="text-muted">
              {' '}
              · {fmtSets(v.sets[pick])} {v.sets[pick] === 1 ? 'set' : 'sets'} in the last 7 days
              {v.lastHit[pick] ? ` · last main work ${weekday(v.lastHit[pick]!)}` : ''}
            </span>
          </>
        ) : v.sessions === 0 ? (
          <span className="text-muted">No gym sets ticked off in the last 7 days.</span>
        ) : untrained.length ? (
          <span className="text-muted">
            Not trained in the last 7 days: {untrained.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(', ')}.
          </span>
        ) : (
          <span className="text-muted">Every muscle group got some work in the last 7 days.</span>
        )}
      </div>

      <p className="mt-3 text-[12px] text-dim leading-snug">
        Counts gym sets you ticked off: a full set for the main muscles, half a set for helpers. Other activities aren't
        counted.
        {v.unmapped.length > 0 && ` Not placed on the map: ${v.unmapped.join(', ')}.`}
      </p>
    </Card>
  );
}
