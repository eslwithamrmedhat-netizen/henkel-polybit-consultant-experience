import { useNavigate } from 'react-router-dom';
import { cx, Eyebrow, Scale, Toggle } from '@/components/ui';
import { fmtTime } from '@/domain/dates';
import { topSet } from '@/domain/metrics';
import { engineResult, overheadResult, quadResult } from '@/domain/review';
import { ALL_SESSIONS } from '@/program/program';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';

function Verdict({ v }: { v: string }) {
  const cls = v === 'PASS' || v === 'LOGGED' ? 'text-go border-go/50' : v === 'PENDING' ? 'text-muted border-line-2' : 'text-caution border-caution/50';
  return <span className={cx('chip !h-7 !text-[11px]', cls)}>{v}</span>;
}

function retestTop(state: ReturnType<typeof useAppState>, id: 'overhead' | 'quad') {
  const ref = ALL_SESSIONS.find((r) => r.session.retest === id)!;
  const ex = ref.session.sections.flatMap((s) => s.exercises).find((e) => e.retest === id)!;
  return { ref, top: topSet(state.sessions[ref.session.id]?.exercises[ex.id]?.sets) };
}

export function OverheadRetestCard({ inSession }: { inSession?: boolean }) {
  const state = useAppState();
  const setRetest = useStore((s) => s.setRetest);
  const nav = useNavigate();
  const o = state.retests.overhead;
  const { ref, top } = retestTop(state, 'overhead');
  return (
    <div className="card p-4 !border-accent/40">
      <div className="flex items-center justify-between">
        <Eyebrow className="!text-accent-hi">★ OVERHEAD RE-TEST · MON</Eyebrow>
        <Verdict v={overheadResult(state)} />
      </div>
      <p className="text-[12.5px] text-muted mt-2 leading-relaxed">
        Score the press 0–10 during, and again tomorrow morning. Pass = 2/10 or less both times.
      </p>
      {!inSession && (
        <button className="mono text-[12.5px] mt-3 text-ink" onClick={() => nav(`/session/${ref.session.id}`)}>
          SEATED NEUTRAL-GRIP DB PRESS · {top ? `${top.load} KG × ${top.reps}` : 'LOG IN SESSION →'}
        </button>
      )}
      <div className="mt-4">
        <div className="display-wide text-[11px] mb-2">PAIN DURING · 0–10</div>
        <Scale min={0} max={10} value={o.painDuring} danger={2} onChange={(n) => setRetest('overhead', { painDuring: n })} />
      </div>
      <div className="mt-4">
        <div className="display-wide text-[11px] mb-2">TOMORROW MORNING · 0–10</div>
        <Scale min={0} max={10} value={o.painMorning} danger={2} onChange={(n) => setRetest('overhead', { painMorning: n })} />
      </div>
      <Toggle on={!!o.plateHold} onChange={(v) => setRetest('overhead', { plateHold: v })} label={<span className="text-[13px]">30s overhead plate hold (light) done</span>} />
    </div>
  );
}

export function QuadRetestCard({ inSession }: { inSession?: boolean }) {
  const state = useAppState();
  const setRetest = useStore((s) => s.setRetest);
  const nav = useNavigate();
  const q = state.retests.quad;
  const { ref, top } = retestTop(state, 'quad');
  return (
    <div className="card p-4 !border-accent/40">
      <div className="flex items-center justify-between">
        <Eyebrow className="!text-accent-hi">★ QUAD RE-TEST · THU</Eyebrow>
        <Verdict v={quadResult(state)} />
      </div>
      <p className="text-[12.5px] text-muted mt-2 leading-relaxed">
        Rate quad tightness tonight and over the next 48 hours against how week 1 felt.
      </p>
      {!inSession && (
        <button className="mono text-[12.5px] mt-3 text-ink" onClick={() => nav(`/session/${ref.session.id}`)}>
          FRONT SQUAT · BUILD TO 70% × 3 · {top ? `${top.load} KG × ${top.reps}` : 'LOG IN SESSION →'}
        </button>
      )}
      {(
        [
          ['week1', 'WEEK 1 REFERENCE'],
          ['tightTonight', 'TONIGHT'],
          ['tight24', 'NEXT 24 HOURS'],
          ['tight48', 'NEXT 48 HOURS'],
        ] as const
      ).map(([k, label]) => (
        <div className="mt-4" key={k}>
          <div className="display-wide text-[11px] mb-2">QUAD TIGHTNESS · {label} · 0–10</div>
          <Scale min={0} max={10} value={q[k]} onChange={(n) => setRetest('quad', { [k]: n })} />
        </div>
      ))}
      <div className="mt-5">
        <div className="display-wide text-[11px] mb-2">ESCALATION VS WEEK 1?</div>
        <div className="grid grid-cols-2 gap-2">
          {[
            [false, 'NO ESCALATION'],
            [true, 'ESCALATION'],
          ].map(([v, l]) => (
            <button
              key={String(v)}
              onClick={() => setRetest('quad', { escalation: v as boolean })}
              className={cx('h-11 rounded-xl border text-[12px] font-semibold tracking-[0.1em]', q.escalation === v ? (v ? 'bg-caution/15 border-caution text-caution' : 'bg-go/15 border-go text-go') : 'border-line-2 text-muted')}
            >
              {l as string}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EngineRetestCard() {
  const state = useAppState();
  const nav = useNavigate();
  const e = engineResult(state);
  const ref = ALL_SESSIONS.find((r) => r.session.retest === 'engine')!;
  return (
    <div className="card p-4 !border-accent/40" onClick={() => nav(`/session/${ref.session.id}`)}>
      <div className="flex items-center justify-between">
        <Eyebrow className="!text-accent-hi">★ ENGINE RE-TEST · SAT</Eyebrow>
        <Verdict v={e.time !== undefined ? 'LOGGED' : 'PENDING'} />
      </div>
      <div className="grid grid-cols-2 gap-3 mt-4">
        <div>
          <Eyebrow className="!text-[9px]">2000M ROW</Eyebrow>
          <div className="mono text-[28px] mt-1">{fmtTime(e.time)}</div>
        </div>
        <div>
          <Eyebrow className="!text-[9px]">AVG SPLIT</Eyebrow>
          <div className="mono text-[28px] mt-1">{e.split !== undefined ? fmtTime(e.split) : '—'}</div>
        </div>
      </div>
      <p className="text-[12.5px] text-muted mt-3">All out, even splits. Log in the Saturday session.</p>
    </div>
  );
}
