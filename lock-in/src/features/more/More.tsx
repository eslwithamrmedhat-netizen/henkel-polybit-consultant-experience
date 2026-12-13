import { agentsConnected } from '@/agents/client';
import { ChevronRight, Pin, Search, X } from 'lucide-react';
import { hasProgram, isPersonalProgram, PROGRAM } from '@/program/program';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx } from '@/components/ui';
import { achievements, levelFor, totalXp } from '@/domain/metrics';
import { useAppState } from '@/store/hooks';
import { useStore } from '@/store/store';
import { DEFAULT_QUICK, GROUPS, MAX_QUICK, quickTools, searchFeatures, visibleFeatures, type Feature } from './features';

/*
 * More: every tool in one place. A search box, the pinned tools as big tiles (the same ones Today shows),
 * then short labelled groups. Rows are 64px tall, titles 16px, and each tool can be pinned to Today.
 */
export default function More() {
  const state = useAppState();
  const nav = useNavigate();
  const setSettings = useStore((s) => s.setSettings);
  const [q, setQ] = useState('');

  const xp = totalXp(state);
  const earned = achievements(state).filter((a) => a.earned).length;
  const agentsOn = agentsConnected(state.agents);
  // Live details for a few rows.
  const liveSub: Record<string, string> = {
    achievements: `${levelFor(xp).name} · ${xp} XP · ${earned} of 7 earned`,
    programs: hasProgram() ? `Running ${PROGRAM.name} · AI coach · upload yours` : 'AI coach · upload yours',
    agents: agentsOn ? 'Connected · read-only' : 'Claude · any MCP agent',
    ...(isPersonalProgram() ? { fuel: 'Fuel the build · maintenance phase' } : {}),
  };
  const sub = (f: Feature) => liveSub[f.id] ?? f.sub;

  const pinnedIds = state.settings.quickTools ?? DEFAULT_QUICK;
  const pinned = quickTools(state.settings.quickTools);
  const isPinned = (id: string) => pinnedIds.includes(id);
  const togglePin = (id: string) => {
    const next = isPinned(id) ? pinnedIds.filter((x) => x !== id) : [...pinnedIds, id].slice(-MAX_QUICK);
    setSettings({ quickTools: next });
  };

  const results = useMemo(() => searchFeatures(q), [q]);
  const all = visibleFeatures();

  const row = (f: Feature) => {
    const Icon = f.icon;
    const on = isPinned(f.id);
    return (
      <li key={f.id} className="flex items-center">
        <button onClick={() => nav(f.to)} className="flex-1 min-w-0 flex items-center gap-3.5 pl-4 pr-1 min-h-[64px] py-2.5 text-left focus-ring rounded-[18px]">
          <span aria-hidden className="h-10 w-10 shrink-0 rounded-xl bg-surface-3 grid place-items-center text-ink">
            <Icon size={19} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[16px] font-semibold leading-tight">{f.title}</span>
            <span className="block text-[13px] text-muted mt-0.5 leading-snug">{sub(f)}</span>
          </span>
        </button>
        <button
          onClick={() => togglePin(f.id)}
          aria-pressed={on}
          aria-label={on ? `Remove ${f.title} from Today` : `Add ${f.title} to Today`}
          title={on ? 'On Today' : 'Add to Today'}
          className={cx('h-11 w-11 shrink-0 grid place-items-center rounded-full focus-ring', on ? 'text-accent-hi' : 'text-dim')}
        >
          <Pin size={17} fill={on ? 'currentColor' : 'none'} />
        </button>
        <ChevronRight aria-hidden size={16} className="text-dim mr-3 shrink-0" />
      </li>
    );
  };

  return (
    <div className="pb-nav">
      <header className="pt-safe px-5 pt-6">
        <h1 className="text-[34px] font-bold tracking-[-0.03em] leading-none">More</h1>
        <p className="text-[15px] text-muted mt-2">Every tool in LOCK IN. Pin the ones you use to Today.</p>
      </header>

      <div className="px-4 mt-4 space-y-5">
        <label className="relative block">
          <span className="sr-only">Find a tool</span>
          <Search aria-hidden size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a tool: timer, food, WHOOP…"
            className="field field-left !pl-10 !pr-10 !text-[16px]"
            enterKeyHint="search"
          />
          {q && (
            <button aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 h-11 w-11 grid place-items-center text-dim">
              <X size={17} />
            </button>
          )}
        </label>

        {q.trim() ? (
          <section aria-label="Search results">
            {results.length ? <ul className="tile !p-0 divide-y divide-line">{results.map(row)}</ul> : <p className="text-[15px] text-muted px-1">Nothing matches “{q.trim()}”. Try a simpler word.</p>}
          </section>
        ) : (
          <>
            <section aria-labelledby="pinned-h">
              <div className="flex items-baseline justify-between px-1 mb-2">
                <h2 id="pinned-h" className="text-[13px] font-semibold text-muted">
                  On Today
                </h2>
                {state.settings.quickTools && (
                  <button className="text-[13px] text-muted underline underline-offset-2 min-h-[32px]" onClick={() => setSettings({ quickTools: undefined })}>
                    Reset
                  </button>
                )}
              </div>
              {pinned.length ? (
                <div className="grid grid-cols-3 gap-2.5">
                  {pinned.map((f) => {
                    const Icon = f.icon;
                    return (
                      <button key={f.id} onClick={() => nav(f.to)} className="tile !p-3 min-h-[92px] flex flex-col items-start justify-between text-left focus-ring">
                        <Icon aria-hidden size={22} className="text-accent-hi" />
                        <span className="text-[15px] font-semibold leading-tight">{f.short}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[14px] text-muted px-1">
                  Nothing pinned. Tap <Pin aria-hidden size={13} className="inline -mt-0.5" /> next to a tool to add it.
                </p>
              )}
            </section>

            {GROUPS.map((g) => {
              const items = all.filter((f) => f.group === g.id);
              if (!items.length) return null;
              return (
                <section key={g.id} aria-labelledby={`g-${g.id}`}>
                  <h2 id={`g-${g.id}`} className="text-[13px] font-semibold text-muted px-1 mb-2">
                    {g.title}
                  </h2>
                  <ul className="tile !p-0 divide-y divide-line">{items.map(row)}</ul>
                </section>
              );
            })}
          </>
        )}
        <p className="text-center text-[13px] text-dim pt-2">All data stays on this device · Works offline</p>
      </div>
    </div>
  );
}
