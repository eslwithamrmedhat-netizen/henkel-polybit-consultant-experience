import { Copy, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { fmtShort, fmtTime } from '@/domain/dates';
import { downloadText } from '@/domain/export';
import { weekHandled } from '@/domain/metrics';
import { blockReviewMarkdown, engineResult, overheadResult, quadResult } from '@/domain/review';
import { PROGRAM } from '@/program/program';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { isArtifact } from '@/native/artifactEnv';
import { todayISO } from '@/domain/schedule';
import { EngineRetestCard, OverheadRetestCard, QuadRetestCard } from './RetestCards';

export default function BlockReview() {
  const state = useAppState();
  const setRetest = useStore((s) => s.setRetest);
  const nav = useNavigate();
  const [copied, setCopied] = useState(false);
  const block = PROGRAM.blocks[0];
  const complete = [1, 2, 3, 4].every((w) => weekHandled(state, w));
  const oh = overheadResult(state);
  const qd = quadResult(state);
  const eng = engineResult(state);
  const running = state.retests.running.calvesOk;

  const md = () => blockReviewMarkdown(state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(md());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      downloadText(`lock-in-block-1-review-${todayISO(state)}.md`, md(), 'text/markdown');
    }
  };

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="BLOCK 1 · WEEKS 1–4" title="BLOCK REVIEW" />
      <div className="px-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <ResultTile label="OVERHEAD" value={oh} good={oh === 'PASS'} sub="PASS / FAIL" />
          <ResultTile label="QUAD" value={qd} good={qd === 'PASS'} sub="PASS / HOLD" />
          <ResultTile label="ENGINE" value={eng.time !== undefined ? fmtTime(eng.time) : 'PENDING'} good={eng.time !== undefined} sub={eng.split !== undefined ? `${fmtTime(eng.split)} /500M` : '2K ROW RESULT'} />
          <ResultTile label="RUNNING" value={running === undefined ? 'PENDING' : running ? 'OK' : 'NOT OK'} good={running === true} sub="CALVES / ACHILLES" />
        </div>

        <Eyebrow className="px-1 pt-3">RE-TESTS</Eyebrow>
        <OverheadRetestCard />
        <QuadRetestCard />
        <EngineRetestCard />

        <Card className="p-4">
          <Eyebrow className="!text-accent-hi">RUNNING · AFTER JERRY (W3 SAT)</Eyebrow>
          <div className="display-wide text-[14px] mt-2">CALVES / ACHILLES OK THE NEXT DAY?</div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {[
              [true, 'YES'],
              [false, 'NO'],
            ].map(([v, l]) => (
              <button
                key={String(v)}
                onClick={() => setRetest('running', { calvesOk: v as boolean })}
                className={cx('h-12 rounded-xl border text-[13px] font-semibold tracking-[0.12em]', running === v ? (v ? 'bg-go/15 border-go text-go' : 'bg-caution/15 border-caution text-caution') : 'border-line-2 text-muted')}
              >
                {l as string}
              </button>
            ))}
          </div>
        </Card>

        <Eyebrow className="px-1 pt-3">WHAT DECIDES BLOCK 2 · VERBATIM</Eyebrow>
        <Card className="p-4 space-y-4">
          {block.decisionRules.map((d) => {
            const active =
              (d.id === 'overhead' && oh !== 'PENDING') ||
              (d.id === 'quad' && qd !== 'PENDING') ||
              (d.id === 'engine' && eng.time !== undefined) ||
              (d.id === 'running' && running !== undefined);
            return (
              <div key={d.id} className={cx('pl-3 border-l-2', active ? 'border-accent' : 'border-line-2')}>
                <div className="display-wide text-[12.5px]">{d.title}</div>
                <p className="text-[13.5px] text-ink/85 mt-1 leading-relaxed">{d.body}</p>
                {d.id === 'overhead' && oh !== 'PENDING' && <Outcome text={oh === 'PASS' ? 'YOUR RESULT: PASS' : 'YOUR RESULT: FAIL'} />}
                {d.id === 'quad' && qd !== 'PENDING' && <Outcome text={qd === 'PASS' ? 'YOUR RESULT: NO ESCALATION' : 'YOUR RESULT: ESCALATION'} />}
                {d.id === 'engine' && eng.time !== undefined && <Outcome text={`YOUR 2K: ${fmtTime(eng.time)} · SPLIT ${fmtTime(eng.split)}`} />}
                {d.id === 'running' && running !== undefined && <Outcome text={running ? 'YOUR RESULT: CALVES & ACHILLES QUIET' : 'YOUR RESULT: CALVES / ACHILLES COMPLAINED'} />}
              </div>
            );
          })}
        </Card>

        <Card className="p-4">
          <Eyebrow>HOW THE BLOCK ACTUALLY FELT</Eyebrow>
          <textarea
            className="field field-left mt-3 !h-28 !py-3 !text-[14px] !font-sans resize-none"
            placeholder="A few honest lines for whoever builds Block 2."
            value={state.retests.notes ?? ''}
            onChange={(e) => useStore.setState((s) => ({ retests: { ...s.retests, notes: e.target.value } }))}
          />
        </Card>

        <div className="card p-5 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_0%,var(--accent-soft),transparent)]" />
          <div className="relative">
            <Eyebrow>{complete ? fmtShort(todayISO(state)) : 'WHEN WEEK 4 IS DONE'}</Eyebrow>
            <div className="display text-[38px] mt-2">{complete ? 'BLOCK 1 COMPLETE' : 'BLOCK 1 IN PROGRESS'}</div>
            <div className="display-wide text-[12px] text-accent-hi mt-1">RESULTS READY FOR BLOCK 2</div>
            <p className="text-[12.5px] text-muted mt-3">This app does not generate Block 2 programming. Export the review and hand it to your coach.</p>
            <div className="grid gap-2 mt-5">
              <button className="btn btn-primary" onClick={copy}>
                <Copy size={16} /> {copied ? 'COPIED' : 'EXPORT REVIEW (COPY)'}
              </button>
              <div className={isArtifact() ? 'grid gap-2' : 'grid grid-cols-2 gap-2'}>
                <button className="btn btn-ghost !text-[12px]" onClick={() => downloadText(`lock-in-block-1-review-${todayISO(state)}.md`, md(), 'text/markdown')}>
                  <Download size={15} /> .MD
                </button>
                {!isArtifact() && (
                  <button className="btn btn-ghost !text-[12px]" onClick={() => nav('/print')}>
                    <Printer size={15} /> PRINT
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResultTile({ label, value, sub, good }: { label: string; value: string; sub: string; good: boolean }) {
  return (
    <Card className="p-4">
      <Eyebrow className="!text-[9.5px]">{label}</Eyebrow>
      <div className={cx('display text-[30px] mt-2', value === 'PENDING' ? 'text-dim' : good ? 'text-go' : 'text-caution')}>{value}</div>
      <div className="eyebrow !text-[9px] mt-1">{sub}</div>
    </Card>
  );
}

function Outcome({ text }: { text: string }) {
  return <div className="mono text-[11px] text-accent-hi mt-2">→ {text}</div>;
}
