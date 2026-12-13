import { LayoutGrid } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '@/store/store';
import { quickTools } from '../more/features';

/** A row of shortcuts on Today: the tools pinned in More (a sensible set until the person picks), then "All tools". */
export function QuickTools() {
  const nav = useNavigate();
  const ids = useStore((s) => s.settings.quickTools);
  const tools = quickTools(ids);
  return (
    <nav aria-label="Tools" className="-mx-4">
      <ul className="flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar snap-x scroll-px-4">
        {tools.map((f) => {
          const Icon = f.icon;
          return (
            <li key={f.id} className="snap-start shrink-0">
              <button onClick={() => nav(f.to)} className="tile !p-0 w-[84px] h-[80px] flex flex-col items-center justify-center gap-1.5 focus-ring">
                <Icon aria-hidden size={22} className="text-accent-hi" />
                <span className="text-[13px] font-medium leading-none">{f.short}</span>
              </button>
            </li>
          );
        })}
        <li className="snap-start shrink-0">
          <button onClick={() => nav('/more')} className="tile !p-0 w-[84px] h-[80px] flex flex-col items-center justify-center gap-1.5 focus-ring">
            <LayoutGrid aria-hidden size={22} className="text-muted" />
            <span className="text-[13px] font-medium leading-none">All tools</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
