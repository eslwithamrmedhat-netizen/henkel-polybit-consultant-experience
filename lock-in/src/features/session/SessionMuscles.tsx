import { BodyFigure } from '@/body/BodyMap';
import { MUSCLE_LABEL } from '@/body/muscles';
import { sessionMuscles } from '@/body/volume';
import type { Session } from '@/program/types';
import { useAppState } from '@/store/hooks';

/** Small front and back figure: what today's strength work hits. Hidden when nothing can be placed. */
export default function SessionMuscles({ session }: { session: Session }) {
  const shape = useAppState().settings.bodyShape ?? 'male';
  const { main, helpers } = sessionMuscles(session);
  if (!main.length) return null;
  const shade = (m: (typeof main)[number]) => (main.includes(m) ? 3 : helpers.includes(m) ? 1 : 0);
  const list = (ms: typeof main) => ms.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(', ');
  return (
    <div className="flex items-center gap-4 py-4 border-b border-line">
      <div className="grid grid-cols-2 gap-1 w-[112px] shrink-0">
        <BodyFigure shape={shape} side="front" shade={shade} className="w-full h-auto" />
        <BodyFigure shape={shape} side="back" shade={shade} className="w-full h-auto" />
      </div>
      <div className="text-[14px] leading-snug">
        <div>
          <span className="text-muted">Main: </span>
          {list(main)}
        </div>
        {helpers.length > 0 && (
          <div className="mt-1 text-muted">Helpers: {list(helpers)}</div>
        )}
      </div>
    </div>
  );
}
