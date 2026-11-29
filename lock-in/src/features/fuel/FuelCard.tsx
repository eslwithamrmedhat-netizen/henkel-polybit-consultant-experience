import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow } from '@/components/ui';
import { loadsDroppingTwoSessions } from '@/domain/metrics';
import { useAppState } from '@/store/hooks';

export function FuelCard({ compact }: { compact?: boolean }) {
  const state = useAppState();
  const nav = useNavigate();
  const dropping = loadsDroppingTwoSessions(state);
  return (
    <Card className="p-4" onClick={compact ? () => nav('/more/fuel') : undefined}>
      <div className="flex items-center justify-between">
        <Eyebrow>FUEL THE BUILD</Eyebrow>
        <span className="chip">MAINTENANCE PHASE</span>
      </div>
      {dropping ? (
        <div className="mt-3">
          <div className="display text-[30px] text-accent-hi leading-[0.95]">
            EAT MORE.
            <br />
            DON’T CUT HARDER.
          </div>
          <p className="text-[12.5px] text-muted mt-2">
            {dropping.kpi} has dropped two sessions running. The program: “if loads drop two sessions running, eat more, not less.”
          </p>
        </div>
      ) : (
        <p className="text-[13.5px] text-ink/85 mt-3 leading-relaxed">
          Maintenance. That’s what lets the A-lifts climb across the block.
        </p>
      )}
    </Card>
  );
}
