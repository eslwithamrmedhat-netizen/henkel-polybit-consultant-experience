import { Printer, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '@/components/ui';
import { techniqueNotes } from '@/coach/ai';
import { deleteCheck, type MovementCheck, type SavedCheck } from '@/form/history';
import { LIMBS, type MovementAction, type MovementAnalysis } from '@/form/movement';
import { CoachNotes } from './FormReport';
import { MovementReplay } from './Replay';
import { HowMeasured, RepTable, Setup, Strip, Verdict, type StripItem, type TableRow } from './reportParts';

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
        <Setup>{movementSetup(m)}</Setup>
        <Strip items={movementStrip(m)} />
        <Verdict>
          <p className="text-[15px] leading-snug">{movementVerdict(m)}</p>
          <p className="text-[13px] text-muted mt-2 leading-relaxed">These are measurements, not a grade: the AI coach notes judge them against your sport and level.</p>
        </Verdict>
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
        <RepTable
          title="What each action showed"
          columns={m.actions.map((x) => `#${x.index}`)}
          rows={actionRows(m)}
          legend={['note']}
          footnote="Angles on the acting side at the moment of peak speed. Reach: wrist distance from the shoulder as a share of arm length. Foot: height against the hip, in torso lengths (+ is above the hip). Lean: trunk from upright."
        />
        <CoachNotes
          check={check}
          onChange={onChange}
          ready={m.actions.length > 0}
          subject="clip"
          request={(mode, stills, signal) => techniqueNotes(m, check.context, stills, mode, signal)}
        />
        <HowMeasured
          level={m.confidence.level}
          lines={[
            `${check.model === 'heavy' ? 'Pose model: MediaPipe Pose Landmarker, heavy (the most accurate)' : 'Pose model: MediaPipe Pose Landmarker, full (the faster one)'}. 33 body points on each of ${m.frames} frames at ${Math.round(m.fps)} a second, worked out on this phone.`,
            `Person tracked in ${Math.round(m.confidence.tracked * 100)}% of frames · hands and feet visible ${Math.round(m.confidence.jointVisibility * 100)}% · filmed from the ${m.confidence.view}.`,
            'An action is a burst of hand or foot speed relative to the hips. Speed is taken at its fastest moment; the angles are measured at that same frame.',
            'The tracking sees your body, not the ball, racket or pads. Nothing here is scored: every row is a measurement.',
            ...m.confidence.notes,
          ]}
        />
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

const LIMB_SHORT: Record<string, string> = { 'left hand': 'L hand', 'right hand': 'R hand', 'left foot': 'L foot', 'right foot': 'R foot' };

function topLimb(m: MovementAnalysis) {
  return LIMBS.reduce((b, l) => (m.limbShare[l] > m.limbShare[b] ? l : b), LIMBS[0]);
}

export function movementSetup(m: MovementAnalysis): string {
  const n = m.actions.length;
  return `Filmed from the ${m.confidence.view}, ${n} action${n === 1 ? '' : 's'} found in ${Math.round(m.durationSec)} s, ${Math.round(m.fps)} frames a second.`;
}

export function movementStrip(m: MovementAnalysis): StripItem[] {
  const best = m.actions.reduce<MovementAction | null>((b, x) => (!b || x.peakTorsoPerSec > b.peakTorsoPerSec ? x : b), null);
  const top = topLimb(m);
  return [
    { label: 'Actions', value: `${m.actions.length}`, sub: m.actions.length ? (m.limbShare[top] === 100 ? `All ${top}` : `Mostly ${top}, ${m.limbShare[top]}%`) : undefined },
    { label: 'Fastest', value: best ? speed(best) : '–', sub: best ? `Action #${best.index}` : undefined },
    { label: 'Speed drop', value: m.speed.dropPct != null ? `${Math.max(0, m.speed.dropPct)}%` : '–', sub: 'First third to last third' },
    { label: 'Rhythm', value: m.rhythm.gapSec != null ? `${m.rhythm.gapSec.toFixed(1)} s` : '–', sub: m.rhythm.evennessPct != null ? `Between actions; ${m.rhythm.evennessPct}% even` : 'Between actions' },
    { label: 'Head over base', value: m.headOverBasePct != null ? `${m.headOverBasePct}%` : '–', sub: 'Of frames, head between the feet' },
  ];
}

export function movementVerdict(m: MovementAnalysis): string {
  const n = m.actions.length;
  if (!n) return 'No clear actions were found. Keep your whole body in frame, film at normal speed and do the movement at full effort.';
  const top = topLimb(m);
  const best = m.actions.reduce((b, x) => (x.peakTorsoPerSec > b.peakTorsoPerSec ? x : b));
  const parts = [`${n} action${n === 1 ? '' : 's'}, ${m.limbShare[top] === 100 ? `all with the ${top}` : `mostly with the ${top} (${m.limbShare[top]}%)`}; the fastest was #${best.index} at ${speed(best)}.`];
  const d = m.speed.dropPct;
  if (d != null) parts.push(d >= 10 ? `Speed fell ${d}% from the first third of the clip to the last, a sign of tiring.` : 'Speed held up from start to finish.');
  if (m.rhythm.evennessPct != null) parts.push(m.rhythm.evennessPct >= 80 ? 'The rhythm was even.' : `The rhythm was uneven (${m.rhythm.evennessPct}% even).`);
  return parts.join(' ');
}

/** Rows are the measurements, columns the actions; the conclusion is how much each one varied. */
export function actionRows(m: MovementAnalysis): TableRow[] {
  if (!m.actions.length) return [];
  const spread = (vals: (number | null)[], unit: string, step: number): TableRow['conclusion'] => {
    const v = vals.filter((x): x is number => x != null && Number.isFinite(x));
    if (v.length < 2) return { status: 'note', text: 'Measured, not scored' };
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    const f = (x: number) => (step >= 1 ? `${Math.round(x)}` : x.toFixed(1));
    const span = lo < 0 ? `${f(lo)} to ${f(hi)}${unit}` : `${f(lo)}–${f(hi)}${unit}`;
    return { status: 'note', text: hi - lo <= step * 5 ? `Consistent, ${span}` : `Varies ${span}` };
  };
  const row = (key: string, title: string, get: (x: MovementAction) => number | null, show: (v: number) => string, unit: string, step: number): TableRow | null => {
    const vals = m.actions.map(get);
    if (vals.every((v) => v == null)) return null;
    return { key, title, cells: vals.map((v) => ({ text: v == null ? '–' : show(v), status: v == null ? 'not_visible' : 'note' })), conclusion: spread(vals, unit, step) };
  };
  const top = topLimb(m);
  const sameLimb = m.actions.filter((x) => x.limb === top).length;
  const rows: (TableRow | null)[] = [
    {
      key: 'limb',
      title: 'Limb',
      cells: m.actions.map((x) => ({ text: LIMB_SHORT[x.limb], status: 'note' })),
      conclusion: { status: 'note', text: `${top.charAt(0).toUpperCase()}${top.slice(1)} on ${sameLimb} of ${m.actions.length}` },
    },
    {
      key: 'speed',
      title: 'Peak speed',
      cells: m.actions.map((x) => ({ text: speed(x).replace(' torso/s', ' t/s'), status: 'note' })),
      conclusion: { status: 'note', text: m.speed.dropPct == null ? 'Measured, not scored' : m.speed.dropPct >= 10 ? `Drops ${m.speed.dropPct}% by the end` : 'Held up to the end' },
    },
    row('knee', 'Knee', (x) => x.knee, (v) => deg(v), '°', 1),
    row('hip', 'Hip', (x) => x.hip, (v) => deg(v), '°', 1),
    row('elbow', 'Elbow', (x) => x.elbow, (v) => deg(v), '°', 1),
    row('reach', 'Reach', (x) => x.reach, (v) => `${Math.round(v)}%`, '%', 1),
    row('foot', 'Foot height', (x) => x.footHeight, (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`, '', 0.1),
    row('lean', 'Lean', (x) => x.trunkLean, (v) => deg(v), '°', 1),
  ];
  return rows.filter((r): r is TableRow => r != null);
}
