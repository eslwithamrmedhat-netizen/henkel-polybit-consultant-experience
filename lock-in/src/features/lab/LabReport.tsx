import { ArrowLeftRight, Info, Pause, Play, Printer, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader, Segmented } from '@/components/ui';
import { GlassButton } from '@/components/glass';
import { analyzeLab, swapSides } from '@/lab/analyze';
import { deleteLab, listLab, loadLab, loadLabVideo, updateLab } from '@/lab/history';
import { buildScene } from '@/lab/scene';
import { labTest } from '@/lab/tests';
import type { LabAnalysis, LabResult, LabTestId } from '@/lab/types';
import { headline, LabChart, LrTable, RepTable, VideoOverlay, Viewer3D, type ChartLine } from './labParts';

const METHOD: Record<LabTestId, string[]> = {
  single_leg_squat: [
    'Knee inward is the angle between thigh and shin as the camera sees them (the frontal plane projection angle used with video in clinics). It is read from the deeper half of each rep and averaged per leg.',
    'Hip drop is how far the hip on the lifted side sinks, and trunk tilt how far the shoulders lean over the standing leg, both measured from how you stood at the start, so a phone that isn’t perfectly level doesn’t count.',
  ],
  squat: [
    'Knee inward is the angle between thigh and shin as the camera sees them, read from the deeper half of each rep, each knee separately.',
    'Depth is how far the hips lower, as a share of leg length. Hip shift is how far the hips move sideways at the bottom, as a share of stance width.',
  ],
  jump: [
    'Jump height comes from time in the air (take-off to landing), the same physics jump mats use. It needs the feet seen clearly at both moments, and a clip at normal speed.',
    'Landing knee inward is the largest thigh-shin angle in the 0.4 s after you land.',
  ],
};

/** What the clip's real frame rate allows: tested on simulated clips at 60 and 30 frames a second. */
function jumpPrecision(a: LabAnalysis): string {
  const f = a.sourceFps;
  if (!f) return 'At 60 frames a second each jump height is within about 2 cm; at 30, about 3 cm.';
  return f >= 50
    ? `This clip has about ${Math.round(f)} frames a second: each jump height is within about 2 cm.`
    : `This clip has about ${Math.round(f)} frames a second: each jump height is within about 3 cm. Film at 60 for about 2 cm.`;
}

const LIMITS = [
  'Numbers are measured in the camera’s view, not in true 3D. Filming from 3 to 4 m, angles can read a few degrees different from what a lab system would show, so compare results filmed the same way: same distance, same height, square on.',
  'The 3D view uses the pose model’s depth estimate. It’s good for seeing the movement from any side; nothing is measured from it.',
  'This shows how you move and how your two sides compare. It isn’t a diagnosis. If something hurts or worries you, see a physiotherapist or doctor.',
];

export default function LabReport() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [r, setR] = useState<LabResult | null | undefined>(undefined);
  const [others, setOthers] = useState<LabResult[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [tab, setTab] = useState<'3d' | 'video'>('3d');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    loadLab(id)
      .then(async (res) => {
        setR(res ?? null);
        if (!res) return;
        const all = await listLab();
        setOthers(all.filter((o) => o.test === res.test && o.id !== res.id));
        const clip = await loadLabVideo(id);
        if (clip) {
          url = URL.createObjectURL(clip);
          setVideoUrl(url);
        }
      })
      .catch(() => setR(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  const a = r?.analysis;
  const viewTrack = useMemo(() => (r ? (r.analysis.swapped ? swapSides(r.track) : r.track) : null), [r]);
  const scene = useMemo(() => (viewTrack && a ? buildScene(viewTrack, a) : null), [viewTrack, a]);
  const end = a?.series.t[a.series.t.length - 1] ?? 0;
  const driver = tab === 'video' && videoUrl ? 'video' : 'clock';

  useEffect(() => {
    if (!playing || driver !== 'clock') return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((t) => (t + dt > end ? 0 : t + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, driver, end]);

  const seek = useCallback((t: number) => {
    setPlaying(false);
    setTime(t);
  }, []);
  const onVideoTime = useCallback((t: number) => setTime(t), []);

  if (r === undefined) return <div className="pb-nav" />;
  if (!r || !a || !viewTrack || !scene) {
    return (
      <div className="pb-nav">
        <ScreenHeader back title="Movement lab" />
        <Card className="mx-4 p-4 text-[14px] text-muted">This result isn’t on this phone any more.</Card>
      </div>
    );
  }
  const def = labTest(r.test);
  const s = a.series;

  const swap = async () => {
    const next: LabAnalysis = analyzeLab(r.test, r.track, { heightCm: r.heightCm, swapped: !a.swapped });
    const updated = { ...r, analysis: next };
    await updateLab(updated);
    setR(updated);
  };

  const charts: { title: string; unit: string; lines: ChartLine[] }[] =
    r.test === 'jump'
      ? [
          { title: 'Feet off the ground', unit: '', lines: [{ label: 'cm', values: s.footCm, tone: 'mid' }] },
          {
            title: 'Knee inward',
            unit: '°',
            lines: [
              { label: 'Left', values: s.kneeInLeft, tone: 'left' },
              { label: 'Right', values: s.kneeInRight, tone: 'right' },
            ],
          },
        ]
      : [
          {
            title: 'Knee inward',
            unit: '°',
            lines: [
              { label: 'Left', values: s.kneeInLeft, tone: 'left' },
              { label: 'Right', values: s.kneeInRight, tone: 'right' },
            ],
          },
          { title: 'Depth', unit: '%', lines: [{ label: 'Hips lowered', values: s.depthPct, tone: 'mid' }] },
          { title: 'Pelvis tilt', unit: '°', lines: [{ label: '+ left hip lower', values: s.pelvis, tone: 'mid' }] },
          ...(r.test === 'single_leg_squat' ? [{ title: 'Trunk tilt', unit: '°', lines: [{ label: '+ toward the left', values: s.trunk, tone: 'mid' as const }] }] : []),
        ];

  return (
    <div className="pb-nav">
      <ScreenHeader
        back
        eyebrow={`Movement lab · ${new Date(r.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}
        title={def.name}
        right={
          <button className="h-10 w-10 grid place-items-center text-muted print:hidden" aria-label="Print or save as PDF" onClick={() => window.print()}>
            <Printer size={19} />
          </button>
        }
      />
      <div className="px-4 space-y-3">
        {a.confidence.level !== 'high' && (
          <Card className="p-4 flex gap-3">
            <Info size={18} className={a.confidence.level === 'low' ? 'text-stop shrink-0 mt-0.5' : 'text-caution shrink-0 mt-0.5'} />
            <div>
              <Eyebrow>{a.confidence.level === 'low' ? 'Read with care' : 'Mostly clear'}</Eyebrow>
              <ul className="mt-1.5 space-y-1 text-[13px] text-muted leading-relaxed">
                {a.confidence.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          </Card>
        )}

        <Card className="p-4">
          <Eyebrow>What it shows</Eyebrow>
          <p className="display-wide text-[13px] mt-2">{headline(a)}</p>
          {a.findings.length > 0 ? (
            <ul className="mt-3 space-y-2 text-[14px] leading-relaxed">
              {a.findings.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="text-accent-hi">·</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[13.5px] text-muted">{a.reps.length ? 'No clear left-right difference.' : 'Nothing to compare yet. Check the filming tips and try again.'}</p>
          )}
          {r.note && <p className="mt-3 text-[13px] text-dim">Note: {r.note}</p>}
        </Card>

        <Card className="p-3 space-y-3 print:hidden">
          {videoUrl && (
            <Segmented
              value={tab}
              onChange={(v) => setTab(v)}
              options={[
                { value: '3d', label: '3D' },
                { value: 'video', label: 'Video' },
              ]}
            />
          )}
          <div className="relative">
            {tab === 'video' && videoUrl ? (
              <VideoOverlay src={videoUrl} track={viewTrack} time={time} playing={playing} onTime={onVideoTime} onEnd={() => setPlaying(false)} />
            ) : (
              <Viewer3D scene={scene} time={time} />
            )}
            {/* Glass over a still picture only: while the clip plays, the button below pauses it. */}
            {!playing && (
              <GlassButton size="md" pull={false} icon={<Play size={16} />} iconPosition="start" className="!absolute bottom-2 left-2" onClick={() => setPlaying(true)} fallback={null}>
                Play
              </GlassButton>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button className="h-10 w-10 rounded-full bg-surface-3 grid place-items-center shrink-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <input
              type="range"
              className="flex-1 accent-[var(--accent)]"
              min={0}
              max={end || 1}
              step={0.01}
              value={time}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Position in the clip"
            />
            <span className="mono text-[12px] text-muted w-12 text-right">{time.toFixed(1)} s</span>
          </div>
        </Card>

        {a.reps.length > 0 && a.rows.length > 0 && (
          <Card className="p-4">
            <div className="flex items-baseline justify-between mb-3">
              <Eyebrow>Left and right</Eyebrow>
              {a.swapped && <span className="eyebrow !text-[11px] !text-caution">Sides swapped</span>}
            </div>
            <LrTable rows={a.rows} />
          </Card>
        )}

        {a.reps.length > 0 && a.rows.length > 0 && (
          <Card className="p-4 space-y-5">
            {charts.map((c) => (
              <LabChart key={c.title} title={c.title} unit={c.unit} t={s.t} lines={c.lines} time={time} onSeek={seek} />
            ))}
          </Card>
        )}

        {a.reps.length > 0 && a.rows.length > 0 && (
          <Card className="p-4">
            <Eyebrow>{r.test === 'jump' ? 'Every jump' : 'Every rep'}</Eyebrow>
            <p className="text-[12px] text-dim mt-1 mb-2 print:hidden">Tap one to see it.</p>
            <RepTable test={r.test} reps={a.reps} onPick={seek} />
          </Card>
        )}

        {others.length > 0 && (
          <Card className="divide-y divide-line">
            <div className="px-4 pt-4 pb-2">
              <Eyebrow>Earlier {def.name.toLowerCase()} results</Eyebrow>
            </div>
            {others.slice(0, 8).map((o) => (
              <button key={o.id} onClick={() => nav(`/lab/r/${o.id}`)} className="w-full px-4 py-3 text-left">
                <span className="block eyebrow !text-[12px]">{new Date(o.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className="block text-[13.5px] mt-0.5">{headline(o.analysis)}</span>
              </button>
            ))}
          </Card>
        )}

        <Card className="p-4">
          <Eyebrow>How it’s measured</Eyebrow>
          <div className="mt-2 space-y-2 text-[13px] text-muted leading-relaxed">
            {[...METHOD[r.test], ...(r.test === 'jump' ? [jumpPrecision(a)] : []), ...LIMITS].map((m) => (
              <p key={m}>{m}</p>
            ))}
            <p className="text-dim">
              Pose model: {r.model === 'heavy' ? 'most accurate' : 'faster'} · {viewTrack.frames.length} frames at {viewTrack.fps} a second
            </p>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-2 print:hidden">
          <button className="btn btn-ghost" onClick={swap}>
            <ArrowLeftRight size={16} /> Swap sides
          </button>
          {confirmDelete ? (
            <button
              className="btn btn-quiet !text-stop"
              onClick={async () => {
                await deleteLab(r.id);
                nav('/lab', { replace: true });
              }}
            >
              <Trash2 size={16} /> Delete for good
            </button>
          ) : (
            <button className="btn btn-quiet" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={16} /> Delete
            </button>
          )}
        </div>
        <p className="text-[12px] text-dim text-center print:hidden">Swap if the clip was filmed with the selfie camera: the knee that moved is shown on the wrong side.</p>
      </div>
    </div>
  );
}
