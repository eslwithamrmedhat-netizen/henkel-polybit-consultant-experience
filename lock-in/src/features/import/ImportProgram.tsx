import { AlertTriangle, FileUp, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, cx, Eyebrow, ScreenHeader, Sheet } from '@/components/ui';
import { fmtShort } from '@/domain/dates';
import type { ImportResult } from '@/import/importPdf';
import { personalBlock } from '@/program/program';
import { blockExercises, checkExercise, checkSources } from '@/program/validation';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { BlockValidation } from '../dev/Validation';

/** Upload a program PDF → parse → review against the PDF → activate. Nothing goes live without review. */
export default function ImportProgram() {
  const state = useAppState();
  const activate = useStore((s) => s.activateBlock);
  const remove = useStore((s) => s.removeBlock);
  const nav = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  const onFile = async (f: File) => {
    setBusy(true);
    setError(null);
    setRes(null);
    try {
      const { importProgramPdf } = await import('@/import/importPdf');
      setRes(await importProgramPdf(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this PDF.');
    } finally {
      setBusy(false);
    }
  };

  const imported = Object.values(state.importedBlocks).sort((a, b) => a.block.number - b.block.number);

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Blocks 2–4" title="Import program" />
      <div className="px-4 space-y-3">
        <Card className="p-5">
          <p className="text-[13.5px] text-ink/85 leading-relaxed">
            Upload the next block’s PDF. Lock In reads it on this device, rebuilds every session, and shows it side by side with the PDF. Nothing becomes active until you approve it.
          </p>
          <button className="btn btn-primary w-full mt-4" onClick={() => file.current?.click()} disabled={busy}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : <FileUp size={18} />} {busy ? 'reading PDF…' : 'choose PDF'}
          </button>
          <input
            ref={file}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          {error && <p className="mono text-[12px] text-stop mt-3">{error}</p>}
        </Card>

        {res && <Review res={res} onActivate={() => setConfirm(true)} />}

        {imported.length > 0 && (
          <>
            <Eyebrow className="px-1 pt-3">Active imported blocks</Eyebrow>
            <Card className="divide-y divide-line">
              {imported.map((b) => (
                <div key={b.block.number} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="display-wide text-[13px]">
                      Block {b.block.number} · {b.block.name}
                    </div>
                    <div className="eyebrow !text-[12px] mt-0.5">
                      {b.fileName} · {fmtShort(b.importedAt.slice(0, 10))}
                    </div>
                  </div>
                  <button aria-label={`Remove block ${b.block.number}`} className="h-9 w-9 grid place-items-center text-dim" onClick={() => setRemoving(b.block.number)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </Card>
          </>
        )}
      </div>

      <Sheet open={confirm && !!res} onClose={() => setConfirm(false)} title={`Activate block ${res?.block.number}`}>
        {res && (
          <>
            <p className="text-[14px] leading-relaxed">
              Weeks {res.block.weekNumbers[0]}–{res.block.weekNumbers[3]} will be scheduled from this PDF{state.importedBlocks[res.block.number] ? ', replacing the current import' : ''}. Logs you already made for these weeks are kept.
            </p>
            <button
              className="btn btn-primary w-full mt-5"
              onClick={() => {
                activate({ block: res.block, rawText: res.rawText, fileName: res.fileName, importedAt: new Date().toISOString() });
                setConfirm(false);
                nav('/journey');
              }}
            >
              Activate
            </button>
          </>
        )}
      </Sheet>
      <Sheet open={removing !== null} onClose={() => setRemoving(null)} title={`Remove block ${removing}`}>
        <p className="text-[14px] leading-relaxed">These weeks go back to locked. Your logs stay on the device and return if you import the PDF again.</p>
        <button
          className="btn w-full mt-5 bg-stop text-white"
          onClick={() => {
            if (removing) remove(removing);
            setRemoving(null);
          }}
        >
          Remove
        </button>
      </Sheet>
    </div>
  );
}

function Review({ res, onActivate }: { res: ImportResult; onActivate: () => void }) {
  const b = res.block;
  const sources = checkSources(res.rawText, [b]);
  const srcBad = sources.filter((s) => !s.ok).length;
  const fields = blockExercises(b).flatMap(checkExercise);
  const fieldBad = fields.filter((c) => !c.ok).length;
  const isBlock1 = b.number === 1;
  const sameAsBuiltIn = isBlock1 ? compareToBlock1(res) : undefined;
  const canActivate = !isBlock1 && b.number >= 2 && b.number <= 4 && b.weeks.length > 0;
  const clean = srcBad === 0 && fieldBad === 0 && res.unplaced.length === 0 && res.warnings.length === 0;

  return (
    <div className="space-y-3">
      <Card className="p-5">
        <Eyebrow className="!text-accent-hi">{res.fileName}</Eyebrow>
        <div className="display text-[38px] mt-2">Block {b.number || '?'}</div>
        <div className="display-wide text-[13px] text-muted mt-1">{b.name}</div>
        {b.subtitle && <div className="mono text-[13px] text-muted mt-2">{b.subtitle}</div>}
        <div className="grid grid-cols-4 gap-2 mt-5">
          {[
            ['WEEKS', res.stats.weeks],
            ['SESSIONS', res.stats.sessions],
            ['MOVES', res.stats.exercises],
            ['LINES', `${res.stats.placed}/${res.stats.lines}`],
          ].map(([l, v]) => (
            <div key={l as string}>
              <Eyebrow className="!text-[12px]">{l as string}</Eyebrow>
              <div className="mono text-[16px] mt-1">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-1.5 mono text-[13px]">
          <div className={srcBad ? 'text-stop' : 'text-go'}>
            {srcBad ? '✗' : '✓'} {sources.length - srcBad}/{sources.length} source lines found in the PDF text
          </div>
          <div className={fieldBad ? 'text-stop' : 'text-go'}>
            {fieldBad ? '✗' : '✓'} {fields.length - fieldBad}/{fields.length} structured fields traceable to their line
          </div>
          <div className={res.unplaced.length ? 'text-caution' : 'text-go'}>
            {res.unplaced.length ? '!' : '✓'} {res.unplaced.length} lines not placed in a session
          </div>
          {sameAsBuiltIn && (
            <div className={sameAsBuiltIn.same === sameAsBuiltIn.total ? 'text-go' : 'text-caution'}>
              {sameAsBuiltIn.same === sameAsBuiltIn.total ? '✓' : '!'} {sameAsBuiltIn.same}/{sameAsBuiltIn.total} movements identical to the built-in Block 1
            </div>
          )}
        </div>
      </Card>

      {(res.warnings.length > 0 || res.unplaced.length > 0) && (
        <Card className="p-4 !border-caution/40">
          <div className="flex items-center gap-2 text-caution">
            <AlertTriangle size={14} />
            <Eyebrow className="!text-caution">Check before activating</Eyebrow>
          </div>
          {res.warnings.map((w) => (
            <p key={w} className="text-[13px] mt-2 leading-relaxed">
              {w}
            </p>
          ))}
          {res.unplaced.map((u, i) => (
            <p key={i} className="text-[12.5px] mt-2 leading-relaxed">
              <span className="mono text-muted">{u.where}: </span>
              {u.text}
            </p>
          ))}
          <p className="text-[13px] text-muted mt-3">Unplaced lines inside a session are kept as that session’s notes, so nothing is dropped.</p>
        </Card>
      )}

      {isBlock1 ? (
        <Card className="p-4">
          <p className="text-[13px] text-muted leading-relaxed">Block 1 is built in and hand-verified, so it can’t be replaced. This import is a comparison only.</p>
        </Card>
      ) : (
        <button className={cx('btn w-full', clean ? 'btn-primary' : 'btn-ghost !text-caution', !canActivate && 'opacity-40 pointer-events-none')} onClick={onActivate}>
          {clean ? `Activate block ${b.number}` : `Activate block ${b.number} anyway`}
        </button>
      )}

      <Eyebrow className="px-1 pt-3">PDF vs parsed data · Review every session</Eyebrow>
      <BlockValidation block={b} rawText={res.rawText} />
    </div>
  );
}

function compareToBlock1(res: ImportResult) {
  const a = blockExercises(res.block);
  const b = blockExercises(personalBlock() ?? res.block);
  const fields = ['sets', 'reps', 'tempo', 'percentage', 'rpe', 'rest', 'load', 'log'] as const;
  let same = 0;
  b.forEach((e) => {
    const x = a.find((y) => y.id === e.id);
    if (x && x.name.startsWith(e.name) && fields.every((f) => x[f] === e[f])) same++;
  });
  return { same, total: b.length };
}
