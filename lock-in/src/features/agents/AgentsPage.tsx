import { useState } from 'react';
import { Bot, Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import { agentsBase, connect, disconnect, mcpLink, pushNow, readToken } from '@/agents/client';
import { Card, Divider, ScreenHeader, Toggle, cx } from '@/components/ui';
import { useStore } from '@/store/store';

/** Status of each agent, from what its maker has published (checked December 2026). */
const AGENTS: { name: string; status: 'try' | 'docs' | 'none'; how: string }[] = [
  {
    name: 'Claude',
    status: 'try',
    how: 'In Claude, open settings, go to Connectors, add a custom connector, paste your link and choose no sign-in. Some people report that Claude refuses connectors without sign-in, so it may not connect; we haven’t been able to test it with Claude itself.',
  },
  {
    name: 'Claude Duet',
    status: 'docs',
    how: 'Anthropic hasn’t said whether connectors you add in Claude also reach Claude Duet, and we haven’t been able to test it.',
  },
  {
    name: 'Meta Muse',
    status: 'docs',
    how: 'Meta hasn’t documented adding your own connector to the Muse app. Muse Code, Meta’s terminal agent, can add it as a remote MCP server with your link.',
  },
  {
    name: 'Instinct',
    status: 'none',
    how: 'Instinct hasn’t published a way to add connectors yet. We’ll add steps here when it does.',
  },
  {
    name: 'Any other MCP agent',
    status: 'try',
    how: 'Add a remote MCP server (Streamable HTTP) with your link. Agents that take headers can use the address without the code and send it as a bearer token instead.',
  },
];

const BADGE = { try: ['Paste your link', 'text-go'], docs: ['Not documented', 'text-caution'], none: ['Not available yet', 'text-muted'] } as const;

const SHARED = [
  'Your program, this week’s plan and today’s sessions with every exercise',
  'Sessions you finished in the last 14 days, with your best set per exercise',
  'Morning check-in scores (sleep, energy, stress, soreness, motivation)',
  'Watch and strap numbers: recovery, HRV, resting heart rate, sleep, strain',
];

const NEVER = 'Never shared: your name, email, journal writing, photos, notes, body weight, video links or keys.';

export default function AgentsPage() {
  const agents = useStore((s) => s.agents);
  const setAgents = useStore((s) => s.setAgents);
  const base = agentsBase();
  const [token, setToken] = useState<string | null>(() => readToken());
  const [busy, setBusy] = useState<'' | 'on' | 'off' | 'push'>('');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const on = !!agents?.enabled && !!token;
  const link = base && token ? mcpLink(base, token) : '';

  const run = async (kind: 'on' | 'off' | 'push', fn: () => Promise<unknown>) => {
    setBusy(kind);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy('');
      setToken(readToken());
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr('Couldn’t copy. Select the link and copy it yourself.');
    }
  };

  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="Read-only · off until you turn it on" title="AI agents" />
      <div className="px-4 space-y-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Bot size={18} className={on ? 'text-accent-hi' : 'text-muted'} />
              <span className="display-wide text-[14px]">Your agent link</span>
            </div>
            <span className={cx('chip', on && '!text-go !border-go/50')}>{on ? 'On' : 'Off'}</span>
          </div>
          <p className="text-[14px] text-muted leading-snug mt-3">
            Give an AI agent one link and it can read your plan and progress to answer questions, plan your day or keep you on track. It can’t change anything in LOCK IN.
          </p>

          {!base ? (
            <p className="text-[14px] text-caution leading-snug mt-3">This copy of the app has no agents server set up (VITE_AGENTS_URL), so it can’t make a link.</p>
          ) : on ? (
            <>
              <div className="mt-4 rounded-[10px] border border-[var(--line-2)] p-3">
                <div data-raw className="font-mono text-[12.5px] break-all text-ink select-all">
                  {link}
                </div>
              </div>
              <p className="text-[13px] text-muted leading-snug mt-2">Anyone with this link can read what’s listed below. Keep it like a password; make a new link if it gets out.</p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button className="btn btn-primary" onClick={copy}>
                  {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}
                </button>
                <button className="btn btn-ghost" disabled={!!busy} onClick={() => run('on', connect)}>
                  {busy === 'on' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} New link
                </button>
              </div>
              <div className="flex items-center justify-between mt-4 text-[13px] text-muted">
                <span>{agents?.lastPush ? `Updated ${new Date(agents.lastPush).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Not uploaded yet'}</span>
                <button className="text-ink/80" disabled={!!busy} onClick={() => run('push', pushNow)}>
                  {busy === 'push' ? 'Updating…' : 'Update now'}
                </button>
              </div>
              <button className="btn btn-ghost w-full mt-3" disabled={!!busy} onClick={() => run('off', disconnect)}>
                {busy === 'off' ? <Loader2 size={16} className="animate-spin" /> : null} Turn off and delete shared data
              </button>
            </>
          ) : (
            <button className="btn btn-primary w-full mt-4" disabled={!!busy} onClick={() => run('on', connect)}>
              {busy === 'on' ? <Loader2 size={16} className="animate-spin" /> : null} Make my link
            </button>
          )}
          {(err || agents?.error) && <p className="text-[13px] text-stop leading-snug mt-3">{err || agents?.error}</p>}
        </Card>

        <Card className="p-5">
          <div className="display-wide text-[14px]">What an agent can read</div>
          <ul className="mt-3 space-y-2 text-[14px] leading-snug">
            {SHARED.map((s) => (
              <li key={s} className="flex gap-2">
                <Check size={15} className="text-go shrink-0 mt-0.5" /> {s}
              </li>
            ))}
          </ul>
          <Divider className="my-3" />
          <Toggle
            on={!!agents?.shareMood}
            onChange={(v) => {
              setAgents({ shareMood: v });
              // Upload straight away, so turning mood off takes effect now.
              if (on) void run('push', pushNow);
            }}
            label={<span className="text-[14px]">Also share my daily mood (1–5)</span>}
          />
          <p className="text-[13px] text-muted leading-snug -mt-1">Only the number from your journal, never what you wrote.</p>
          <p className="text-[13px] text-muted leading-snug mt-3">{NEVER}</p>
        </Card>

        <Card className="px-5 py-2">
          {AGENTS.map((a, i) => (
            <div key={a.name}>
              {i > 0 && <Divider />}
              <div className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] text-ink">{a.name}</span>
                  <span className={cx('text-[13px] shrink-0', BADGE[a.status][1])}>{BADGE[a.status][0]}</span>
                </div>
                <p className="text-[13px] text-muted leading-snug mt-1">{a.how}</p>
              </div>
            </div>
          ))}
        </Card>
        <p className="text-[12.5px] text-muted leading-snug px-1">
          LOCK IN isn’t made by or affiliated with Anthropic, Meta or Instinct. Agents read a copy that updates when you use the app; it can be a few minutes behind.
        </p>
      </div>
    </div>
  );
}
