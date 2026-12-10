import { Camera, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, cx, Eyebrow, Segmented, Sparkline } from '@/components/ui';
import { fmtShort } from '@/domain/dates';
import { num } from '@/domain/metrics';
import { weekOf } from '@/domain/schedule';
import { PROGRAM } from '@/program/program';
import { useTodayContext } from '@/store/hooks';
import { deletePhoto, loadPhoto, photoKey, savePhoto } from '@/store/photos';
import { useStore } from '@/store/store';

type Angle = 'front' | 'side' | 'back';

export default function Physique() {
  const { state, today } = useTodayContext();
  const add = useStore((s) => s.addPhysique);
  const remove = useStore((s) => s.removePhysique);
  const existing = state.physique.find((p) => p.date === today);
  const [bw, setBw] = useState(existing?.bodyweight ?? '');
  const [waist, setWaist] = useState(existing?.waist ?? '');

  const bwSeries = [
    ...state.physique.filter((p) => p.bodyweight).map((p) => ({ date: p.date, v: num(p.bodyweight)! })),
    ...Object.values(state.readiness)
      .filter((r) => r.bodyweight && !state.physique.some((p) => p.date === r.date && p.bodyweight))
      .map((r) => ({ date: r.date, v: num(r.bodyweight)! })),
  ]
    .filter((x) => x.v !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <Eyebrow>PHASE</Eyebrow>
          <span className="chip !text-ink">BUILD / MAINTENANCE</span>
        </div>
        <div className="display text-[30px] mt-2">PERFORMANCE FIRST</div>
        <p className="text-[13px] text-muted mt-2 leading-relaxed">
          Physique is tracked, not chased. The block runs on maintenance eating — the A-lifts climbing is the signal that matters.
        </p>
      </Card>

      <Card className="p-4">
        <Eyebrow>LOG · {fmtShort(today)} · OPTIONAL</Eyebrow>
        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <label>
            <span className="eyebrow !text-[9px]">BODYWEIGHT (KG)</span>
            <input className="field mt-1.5" inputMode="decimal" value={bw} placeholder="—" onChange={(e) => setBw(e.target.value)} />
          </label>
          <label>
            <span className="eyebrow !text-[9px]">WAIST (CM)</span>
            <input className="field mt-1.5" inputMode="decimal" value={waist} placeholder="—" onChange={(e) => setWaist(e.target.value)} />
          </label>
        </div>
        <button
          className={cx('btn btn-ghost w-full mt-3 !h-11 !text-[12px]', !bw && !waist && 'opacity-40 pointer-events-none')}
          onClick={() => add({ date: today, bodyweight: bw || undefined, waist: waist || undefined })}
        >
          SAVE
        </button>
        {bwSeries.length > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <Eyebrow className="!text-[9px]">BODYWEIGHT TREND</Eyebrow>
            <Sparkline values={bwSeries.map((x) => x.v)} height={60} />
            <div className="flex justify-between mono text-[11px] text-muted">
              <span>
                {bwSeries[0].v} kg · {fmtShort(bwSeries[0].date)}
              </span>
              <span>
                {bwSeries[bwSeries.length - 1].v} kg · {fmtShort(bwSeries[bwSeries.length - 1].date)}
              </span>
            </div>
          </div>
        )}
        {state.physique.length > 0 && (
          <div className="mt-4 divide-y divide-line">
            {[...state.physique].reverse().slice(0, 6).map((p) => (
              <div key={p.date} className="flex items-center justify-between py-2 mono text-[12px]">
                <span className="text-muted">{fmtShort(p.date)}</span>
                <span>
                  {p.bodyweight ? `${p.bodyweight} kg` : ''} {p.waist ? `· ${p.waist} cm` : ''}
                </span>
                <button aria-label="Delete entry" onClick={() => remove(p.date)} className="text-dim">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <WeeklyPhotos currentWeek={Math.max(1, Math.min(PROGRAM.totalWeeks, weekOf(state, today)))} />
    </div>
  );
}

function WeeklyPhotos({ currentWeek }: { currentWeek: number }) {
  const { state, today } = useTodayContext();
  const setKey = useStore((s) => s.setPhotoKey);
  const [angle, setAngle] = useState<Angle>('front');
  const [compare, setCompare] = useState<[number, number] | null>(null);
  const weeks = Array.from({ length: PROGRAM.totalWeeks }, (_, i) => i + 1).filter((w) => w <= currentWeek);
  const taken = (w: number, a: Angle) => !!state.photoKeys[photoKey(w, a)];

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>WEEKLY PHOTOS · OPTIONAL</Eyebrow>
        <span className="eyebrow !text-[9px] !text-dim">STAYS ON THIS DEVICE</span>
      </div>
      <Segmented
        className="mt-3"
        value={angle}
        onChange={setAngle}
        options={[
          { value: 'front', label: 'FRONT' },
          { value: 'side', label: 'SIDE' },
          { value: 'back', label: 'BACK' },
        ]}
      />
      <div className="grid grid-cols-4 gap-2 mt-3">
        {weeks.map((w) => (
          <PhotoSlot
            key={w}
            week={w}
            angle={angle}
            has={taken(w, angle)}
            onSaved={(has) => setKey(photoKey(w, angle), has ? today : null)}
          />
        ))}
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <Eyebrow className="!text-[9px]">COMPARE — ONLY WHEN YOU CHOOSE</Eyebrow>
        <div className="flex gap-2 mt-2 items-center">
          <select className="field !h-10 !text-[13px]" value={compare?.[0] ?? ''} onChange={(e) => setCompare([Number(e.target.value), compare?.[1] ?? currentWeek])}>
            <option value="">FROM</option>
            {weeks.filter((w) => taken(w, angle)).map((w) => (
              <option key={w} value={w}>
                W{w}
              </option>
            ))}
          </select>
          <span className="text-dim">→</span>
          <select className="field !h-10 !text-[13px]" value={compare?.[1] ?? ''} onChange={(e) => setCompare([compare?.[0] ?? 1, Number(e.target.value)])}>
            <option value="">TO</option>
            {weeks.filter((w) => taken(w, angle)).map((w) => (
              <option key={w} value={w}>
                W{w}
              </option>
            ))}
          </select>
        </div>
        {compare && compare[0] && compare[1] && <Comparison a={compare[0]} b={compare[1]} angle={angle} />}
      </div>
    </Card>
  );
}

function PhotoSlot({ week, angle, has, onSaved }: { week: number; angle: Angle; has: boolean; onSaved: (has: boolean) => void }) {
  const key = photoKey(week, angle);
  const [busy, setBusy] = useState(false);
  return (
    <label className={cx('aspect-[3/4] rounded-xl border grid place-items-center relative overflow-hidden cursor-pointer', has ? 'border-go/40 bg-go/5' : 'border-dashed border-line-2')}>
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          await savePhoto(key, f);
          setBusy(false);
          onSaved(true);
        }}
      />
      <div className="text-center">
        <Camera size={15} className={cx('mx-auto', has ? 'text-go' : 'text-dim')} />
        <div className="mono text-[10.5px] mt-1">{busy ? '…' : `W${week}`}</div>
      </div>
      {has && (
        <button
          aria-label="Delete photo"
          onClick={async (e) => {
            e.preventDefault();
            await deletePhoto(key);
            onSaved(false);
          }}
          className="absolute top-1 right-1 h-6 w-6 grid place-items-center rounded-md bg-black/50 text-muted"
        >
          <Trash2 size={11} />
        </button>
      )}
    </label>
  );
}

function Comparison({ a, b, angle }: { a: number; b: number; angle: Angle }) {
  const [imgs, setImgs] = useState<[string?, string?]>([]);
  useEffect(() => {
    Promise.all([loadPhoto(photoKey(a, angle)), loadPhoto(photoKey(b, angle))]).then(([x, y]) => setImgs([x, y]));
  }, [a, b, angle]);
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {[a, b].map((w, i) => (
        <div key={i} className="rounded-xl overflow-hidden border border-line bg-surface-3">
          {imgs[i] ? <img src={imgs[i]} alt={`Week ${w} ${angle}`} className="w-full aspect-[3/4] object-cover" /> : <div className="aspect-[3/4]" />}
          <div className="mono text-[11px] text-center py-1.5">W{w}</div>
        </div>
      ))}
    </div>
  );
}
