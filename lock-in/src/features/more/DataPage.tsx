import { AlertTriangle, Download, FileJson, FileSpreadsheet, Printer, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader, Sheet } from '@/components/ui';
import { backupJson, downloadText, logsCsv, parseBackup } from '@/domain/export';
import { blockReviewMarkdown } from '@/domain/review';
import { todayISO } from '@/domain/schedule';
import { allPhotos, clearPhotos, restorePhotos } from '@/store/photos';
import { snapshot, useStore } from '@/store/store';
import { isArtifact } from '@/native/artifactEnv';
import { clearMind } from '@/mind/store';
import { clearMyLooks } from '@/studio/myLooks';
import { clearLab } from '@/lab/history';

export default function DataPage() {
  const nav = useNavigate();
  const importState = useStore((s) => s.importState);
  const reset = useStore((s) => s.reset);
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetText, setResetText] = useState('');
  const today = todayISO(snapshot());

  const exportBackup = async (withPhotos: boolean) => {
    const photos = withPhotos ? await allPhotos() : undefined;
    downloadText(`lock-in-backup-${today}.json`, backupJson(snapshot(), photos), 'application/json');
  };

  const onImport = async (f: File) => {
    try {
      const { state, photos } = parseBackup(await f.text());
      importState(state);
      if (photos) await restorePhotos(photos);
      setMsg('Backup restored.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Import failed.');
    }
  };

  const Btn = ({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) => (
    <button onClick={onClick} className="w-full flex items-center gap-4 px-4 py-4 text-left">
      <span className="h-10 w-10 rounded-xl bg-surface-3 grid place-items-center text-muted">{icon}</span>
      <span>
        <span className="block display-wide text-[13px]">{title}</span>
        <span className="block eyebrow !text-[12px] mt-0.5">{sub}</span>
      </span>
    </button>
  );

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="On-device only" title="Data" />
      <div className="px-4 space-y-3">
        <Eyebrow className="px-1">Export</Eyebrow>
        <Card className="divide-y divide-line">
          {Btn({ icon: <FileJson size={18} />, title: 'EXPORT BACKUP · JSON', sub: 'ALL LOGS AND SETTINGS', onClick: () => exportBackup(false) })}
          {Btn({ icon: <FileJson size={18} />, title: 'BACKUP + PHOTOS · JSON', sub: 'INCLUDES PROGRESS PHOTOS (LARGER FILE)', onClick: () => exportBackup(true) })}
          {Btn({
            icon: <FileSpreadsheet size={18} />,
            title: 'TRAINING LOG · CSV',
            sub: 'ONE ROW PER SET, SCORE AND CHECK-IN',
            onClick: () => downloadText(`lock-in-log-${today}.csv`, logsCsv(snapshot()), 'text/csv'),
          })}
          {Btn({
            icon: <Download size={18} />,
            title: 'BLOCK REVIEW REPORT · MD',
            sub: 'FOR A COACH OR AI TO BUILD BLOCK 2',
            onClick: () => downloadText(`lock-in-block-1-review-${today}.md`, blockReviewMarkdown(snapshot()), 'text/markdown'),
          })}
          {!isArtifact() && Btn({ icon: <Printer size={18} />, title: 'PRINTABLE SUMMARY', sub: 'PRINT OR SAVE AS PDF', onClick: () => nav('/print') })}
        </Card>

        <Eyebrow className="px-1 pt-3">Restore</Eyebrow>
        <Card className="divide-y divide-line">{Btn({ icon: <Upload size={18} />, title: 'IMPORT BACKUP', sub: 'REPLACES CURRENT DATA', onClick: () => file.current?.click() })}</Card>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        {msg && <p className="mono text-[12px] text-accent-hi px-1">{msg}</p>}

        <Eyebrow className="px-1 pt-3">Danger</Eyebrow>
        <Card className="divide-y divide-line !border-stop/30">
          {Btn({ icon: <AlertTriangle size={18} className="text-stop" />, title: 'RESET DATA', sub: 'DELETES EVERYTHING ON THIS DEVICE', onClick: () => setConfirmReset(true) })}
        </Card>
      </div>

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset data">
        <p className="text-[14px] leading-relaxed">This permanently deletes every log, check-in, photo, journal entry, movement lab result and setting on this device. Export a backup first.</p>
        <p className="eyebrow mt-4">Type reset to confirm</p>
        <input className="field field-left mt-2" value={resetText} onChange={(e) => setResetText(e.target.value)} />
        <button
          className="btn w-full mt-4 bg-stop text-white disabled:opacity-30"
          disabled={resetText !== 'RESET'}
          onClick={async () => {
            reset();
            await clearPhotos();
            await clearMind();
            clearMyLooks();
            await clearLab();
            setConfirmReset(false);
            nav('/', { replace: true });
          }}
        >
          Delete all data
        </button>
      </Sheet>
    </div>
  );
}
