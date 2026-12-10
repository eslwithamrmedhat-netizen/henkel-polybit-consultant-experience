import { ShieldCheck } from 'lucide-react';
import { useStore } from '@/store/store';
import { useTodayContext } from '@/store/hooks';
import { sessionState } from '@/domain/metrics';
import type { SessionRef } from '@/domain/schedule';
import { sessionTitle } from './mission';

/** On a RED / concern day, recovery can replace today's sessions without breaking the streak. */
export function RecoveryChoice({ refs }: { refs: SessionRef[] }) {
  const { state, today } = useTodayContext();
  const chooseRecovery = useStore((s) => s.chooseRecovery);
  const clearSession = useStore((s) => s.clearSession);
  const open = refs.filter((r) => ['today', 'upcoming', 'missed'].includes(sessionState(state, r)));
  const chosen = refs.filter((r) => sessionState(state, r) === 'recovery');
  return (
    <div className="mt-4 border-t border-line pt-4" onClick={(e) => e.stopPropagation()}>
      {open.length > 0 && (
        <>
          <p className="text-[13px] text-muted leading-relaxed">
            Choosing recovery today keeps you on plan. No XP lost, streak protected.
          </p>
          <button
            className="btn btn-ghost w-full mt-3 !text-[12px]"
            onClick={() => open.forEach((r) => chooseRecovery(r.session.id, today))}
          >
            <ShieldCheck size={16} /> Choose recovery today
          </button>
        </>
      )}
      {chosen.length > 0 && (
        <div className="mt-2 space-y-1">
          {chosen.map((r) => (
            <div key={r.session.id} className="flex items-center justify-between text-[12.5px]">
              <span className="text-muted">{sessionTitle(r)} — Recovery</span>
              <button className="eyebrow !text-accent-hi" onClick={() => clearSession(r.session.id)}>
                Undo
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
