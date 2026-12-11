import { Printer, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { techniqueNotes } from '@/coach/ai';
import { deleteCheck, type MovementCheck, type SavedCheck } from '@/form/history';
import { LIMBS, type MovementAction, type MovementAnalysis } from '@/form/movement';
import { CoachNotes } from './FormReport';
import { MovementReplay } from './Replay';

const speed = (x: MovementAction) => (x.peakMs != null ? `${x.peakMs.toFixed(1)} m/s` : `${x.peakTorsoPerSec.toFixed(1)} torso/s`);
const deg = (v: number | null) => (v == null ? '–' : `${Math.round(v)}°`);

/**
 * Report for a technique clip from any sport. Measurements only, no grade: the actions found,
 * which limb, how fast, the body position at peak speed, rhythm and balance, then the AI
 * coach's reading of them.
 */
export default function MovementReport({ check, onChange }: { check: MovementCheck; onChange: (c: SavedCheck) => void }) {
  const nav = useNavigate();
  const m = check.movement;
  const date = new Date(check.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const title = check.context.movement || check.context.sport || 'Technique';

  return (
    <div className="pb-nav form-report">
      <ScreenHeader
        back
        eyebrow={`${check.context.movement && check.context.sport ? `${check.context.sport} · ` : 'Technique · '}${date.toUpperCase()}`}
        title={title.toUpperCase()}
        right={
          <button className="no-print flex items-center gap-1.5 mono text-[13px] text-muted" onClick={() => window.print()}>
            <Printer size={15} /> PDF
          </button>
        }
      />
      <div className="px-4 space-y-3">
        <Summary m={m} />
        <MovementReplay check={check} />
        {check.stills.length > 0 && (
          <div className="grid grid-cols-2 print:grid-cols-4 gap-2 print-avoid">
            {check.stills.map((s) => (
              <figure key={s.t} className="card overflow-hidden">
                <img src={s.dataUrl} alt={`${s.label}, with the tracked skeleton`} className="w-full aspect-[3/4] object-cover bg-black" />
                <figcaption className="eyebrow !text-[12px] px-2.5 py-2">
                  {s.label} · {s.t.toFixed(1)}s
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <Actions m={m} />
        <CoachNotes
          check={check}
          onChange={onChange}
          ready={m.actions.length > 0}
          subject="clip"
          request={(mode, stills, signal) => techniqueNotes(m, check.context, stills, mode, signal)}
        />
        <Card className="p-4 print-avoid">
          <Eyebrow>How much to trust this · {m.confidence.level.toUpperCase()}</Eyebrow>
          <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted leading-snug">
            <li>
              Person tracked in {Math.round(m.confidence.tracked * 100)}% of frames · hands and feet visible {Math.round(m.confidence.jointVisibility * 100)}% · filmed from the {m.confidence.view} ·{' '}
              {Math.round(m.fps)} frames a second · {check.model === 'heavy' ? 'most accurate pose model' : 'faster pose model'}.
            </li>
            <li>The tracking sees your body, not the ball, racket or pads. There is no grade: these are measurements.</li>
            {m.confidence.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Card>
        <div className="grid grid-cols-2 gap-2 no-print">
          <button
            className="btn btn-ghost"
            onClick={() => nav(`/form?lift=sport&sport=${encodeURIComponent(check.context.sport ?? '')}&move=${encodeURIComponent(check.context.movement ?? '')}`)}
          >
            Film again
          </button>
          <button
            className="btn btn-quiet"
            onClick={async () => {
              if (!confirm('Delete this technique check?')) return;
              await deleteCheck(check.id);
              nav('/form', { replace: true });
            }}
          >
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function Summary({ m }: { m: MovementAnalysis }) {
  const best = m.actions.reduce<MovementAction | null>((b, x) => (!b || x.peakTorsoPerSec > b.peakTorsoPerSec ? x : b), null);
  return (
    <Card className="p-4 print-avoid">
      <div className="grid grid-cols-3 gap-2">
        <Num label="Actions" value={`${m.actions.length}`} />
        <Num label="Fastest" value={best ? speed(best).replace(' torso/s', '') : '–'} unit={best && best.peakMs == null ? 'torso/s' : undefined} />
        <Num label="Speed drop" value={m.speed.dropPct != null ? `${Math.max(0, m.speed.dropPct)}%` : '–'} />
        <Num label="Rhythm" value={m.rhythm.gapSec != null ? `${m.rhythm.gapSec.toFixed(1)}s` : '–'} />
        <Num label="Evenness" value={m.rhythm.evennessPct != null ? `${m.rhythm.evennessPct}%` : '–'} />
        <Num label="Head over base" value={m.headOverBasePct != null ? `${m.headOverBasePct}%` : '–'} />
      </div>
      {m.actions.length > 0 && (
        <div className="mt-4">
          <Eyebrow>Which limb</Eyebrow>
          <div className="mt-2 flex h-2.5 rounded-lg overflow-hidden bg-surface-3">
            {LIMBS.filter((l) => m.limbShare[l] > 0).map((l, k) => (
              <div key={l} className={cx('h-full', ['bg-accent', 'bg-go', 'bg-caution', 'bg-accent-hi'][k % 4])} style={{ width: `${m.limbShare[l]}%` }} />
            ))}
          </div>
          <p className="mono text-[12px] text-muted mt-2">
            {LIMBS.filter((l) => m.limbShare[l] > 0)
              .map((l) => `${l} ${m.limbShare[l]}%`)
              .join(' · ')}
          </p>
        </div>
      )}
      <p className="text-[12.5px] text-dim mt-3 leading-relaxed">
        Speed is the hand or foot relative to your hips at its fastest. Rhythm is the time between actions. Head over base is how often your head stayed between your feet.
      </p>
    </Card>
  );
}

function Num({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="py-1">
      <div className="mono text-[20px]">
        {value}
        {unit && <span className="text-[12px] text-muted ml-1">{unit}</span>}
      </div>
      <div className="eyebrow !text-[12px] mt-0.5">{label}</div>
    </div>
  );
}

function Actions({ m }: { m: MovementAnalysis }) {
  if (!m.actions.length) return null;
  const max = Math.max(...m.actions.map((x) => x.peakTorsoPerSec), 1e-3);
  const feet = m.actions.some((x) => x.limb.endsWith('foot'));
  const hands = m.actions.some((x) => x.limb.endsWith('hand'));
  return (
    <Card className="p-4">
      <Eyebrow>Every action</Eyebrow>
      <div className="mt-3 space-y-2">
        {m.actions.map((x) => (
          <div key={x.index} className="flex items-center gap-2.5">
            <span className="mono text-[13px] text-muted w-8">#{x.index}</span>
            <div className="flex-1 h-5 rounded-lg bg-surface-3 overflow-hidden">
              <div className="h-full rounded-lg bg-accent" style={{ width: `${(x.peakTorsoPerSec / max) * 100}%` }} />
            </div>
            <span className="mono text-[12px] w-[86px] text-right">{speed(x)}</span>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full mt-4 text-[13px] mono">
          <thead>
            <tr className="text-dim text-left">
              <th className="font-normal py-1">#</th>
              <th className="font-normal">Limb</th>
              <th className="font-normal">Knee</th>
              <th className="font-normal">Hip</th>
              {hands && <th className="font-normal">Reach</th>}
              {feet && <th className="font-normal">Foot</th>}
              <th className="font-normal text-right">Lean</th>
            </tr>
          </thead>
          <tbody>
            {m.actions.map((x) => (
              <tr key={x.index} className="border-t border-line">
                <td className="py-1.5">{x.index}</td>
                <td className="whitespace-nowrap">{x.limb}</td>
                <td>{deg(x.knee)}</td>
                <td>{deg(x.hip)}</td>
                {hands && <td>{x.reach != null ? `${Math.round(x.reach)}%` : '–'}</td>}
                {feet && <td>{x.footHeight != null ? `${x.footHeight >= 0 ? '+' : ''}${x.footHeight.toFixed(1)}` : '–'}</td>}
                <td className="text-right">{deg(x.trunkLean)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-dim mt-3 leading-relaxed">
        Angles on the acting side at the moment of peak speed. Reach: wrist distance from the shoulder as a share of arm length. Foot: foot height against the hip, in torso lengths (+ is above the hip). Lean: trunk from upright.
      </p>
    </Card>
  );
}
