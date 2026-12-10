import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Eyebrow } from '@/components/ui';
import { loadsDroppingTwoSessions } from '@/domain/metrics';
import { dayLoad } from '@/domain/extra';
import { todayISO } from '@/domain/schedule';
import { isDefaultProgram } from '@/program/program';
import { useAppState } from '@/store/hooks';

export function FuelCard({ compact }: { compact?: boolean }) {
  const state = useAppState();
  const nav = useNavigate();
  const dropping = loadsDroppingTwoSessions(state);
  const today = todayISO(state);
  const extraKcal = dayLoad(state, today).extraKcal;
  return (
    <Shell compact={compact} onClick={compact ? () => nav('/more/fuel') : undefined}>
      <div className="flex items-center justify-between">
        <Eyebrow>{isDefaultProgram() ? 'FUEL THE BUILD' : 'FUEL'}</Eyebrow>
        {isDefaultProgram() && <span className="chip">MAINTENANCE PHASE</span>}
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
          {isDefaultProgram()
            ? 'Maintenance. That’s what lets the A-lifts climb across the block.'
            : 'Protein at every meal, water through the day. Eat for the work you’re doing, then judge the weekly trend.'}
        </p>
      )}
      {extraKcal > 0 && (
        <p className="text-[12.5px] text-accent-hi mt-2">
          + ≈{extraKcal} kcal for today’s kickboxing / football — maintenance includes it.
        </p>
      )}
    </Shell>
  );
}

/** On Today it's an unboxed ruled section; on its own page a card. */
function Shell({ compact, onClick, children }: { compact?: boolean; onClick?: () => void; children: ReactNode }) {
  if (compact)
    return (
      <section className="rule-top !mt-6 cursor-pointer" onClick={onClick}>
        {children}
      </section>
    );
  return <Card className="p-4">{children}</Card>;
}
