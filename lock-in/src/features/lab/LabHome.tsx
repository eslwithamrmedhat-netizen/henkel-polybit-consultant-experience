import { ChevronRight, Footprints, MoveVertical, PersonStanding, ScanLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow, ScreenHeader } from '@/components/ui';
import { listLab } from '@/lab/history';
import { LAB_TESTS, labTest } from '@/lab/tests';
import type { LabResult, LabTestId } from '@/lab/types';
import { FORM_AVAILABLE } from '../form/FormCheck';
import { headline } from './labParts';

const ICON: Record<LabTestId, typeof Footprints> = { single_leg_squat: PersonStanding, squat: Footprints, jump: MoveVertical };

export default function LabHome() {
  const nav = useNavigate();
  const [history, setHistory] = useState<LabResult[] | null>(null);
  useEffect(() => {
    listLab()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Left against right · One phone · Filmed from the front" title="Movement lab" />
      <div className="px-4 space-y-3">
        <Card className="p-4">
          <p className="text-[13.5px] text-muted leading-relaxed">
            Short movement tests for you, your trainer or your physio. Film one from the front and Lock In tracks 33 body points on every frame: knee angles each side, hip drop, trunk tilt, depth and
            jump height, with a 3D view you can turn and a left-right comparison you can track over time.
          </p>
        </Card>
        {!FORM_AVAILABLE && (
          <Card className="p-4 text-[13.5px] text-muted leading-relaxed">
            The lab runs a pose model on your phone, which this preview can’t load. Open Lock In as an app or on the website to use it.
          </Card>
        )}
        {LAB_TESTS.map((t) => {
          const Icon = ICON[t.id];
          return (
            <button key={t.id} disabled={!FORM_AVAILABLE} onClick={() => nav(`/lab/new/${t.id}`)} className="card w-full flex items-center gap-3 p-4 text-left disabled:opacity-50">
              <Icon size={20} className="text-accent-hi shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block display-wide text-[13px]">{t.name}</span>
                <span className="block text-[13px] text-muted mt-1 leading-snug">{t.sub}</span>
              </span>
              <ChevronRight size={16} className="text-dim" />
            </button>
          );
        })}
        <button onClick={() => nav('/form')} className="w-full flex items-center gap-3 px-4 py-3 text-left text-muted">
          <ScanLine size={16} className="shrink-0" />
          <span className="flex-1 text-[13px]">Filming a lift or a sport instead? Use the form check.</span>
          <ChevronRight size={14} className="text-dim" />
        </button>
        {history && history.length > 0 && (
          <Card className="divide-y divide-line">
            <div className="px-4 pt-4 pb-2">
              <Eyebrow>Past results</Eyebrow>
            </div>
            {history.map((r) => (
              <button key={r.id} onClick={() => nav(`/lab/r/${r.id}`)} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block display-wide text-[12px] truncate">{labTest(r.test).name}</span>
                  <span className="block eyebrow !text-[12px] mt-0.5 truncate">
                    {new Date(r.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {headline(r.analysis)}
                  </span>
                </span>
                <ChevronRight size={16} className="text-dim" />
              </button>
            ))}
          </Card>
        )}
        <p className="text-center eyebrow !text-[12px] !text-dim pt-1">Measured on this phone · Not a diagnosis</p>
      </div>
    </div>
  );
}
