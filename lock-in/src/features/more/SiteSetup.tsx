import { Check, Copy, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ScreenHeader, cx } from '@/components/ui';
import { clockRunning, siteHealth, type SiteHealth } from '@/native/siteHealth';

/*
 * Site setup: for the person who hosts LOCK IN on Cloudflare. Reads /api/health and says, item by item,
 * what works and the one step that turns each missing piece on. Settings take effect after the next upload.
 */
export default function SiteSetup() {
  const [h, setH] = useState<SiteHealth | null>(null);
  const [copied, setCopied] = useState(false);
  const check = () => {
    setH(null);
    siteHealth().then(setH);
  };
  useEffect(check, []);
  const origin = typeof location !== 'undefined' ? location.origin : '';
  const redirect = `${origin}/api/whoop/callback`;
  const worker = h?.host === 'worker';
  // Where secrets live, and whether they need a new upload, depends on how the site was set up.
  const secretsAt = worker ? 'Cloudflare → your LOCK IN Worker → Settings → Variables and Secrets → Add → type Secret' : 'Project → Settings → Variables and Secrets → Add → type Secret';
  const after = worker ? 'It applies straight away.' : 'Then upload the zip again.';
  const ago = h?.lastReminderRun ? Math.max(0, Math.round((Date.now() - Date.parse(h.lastReminderRun)) / 60_000)) : null;

  const items: { title: string; ok: boolean; good: string; fix: string; extra?: React.ReactNode }[] = h
    ? [
        {
          title: 'Server',
          ok: h.server,
          good: 'Running.',
          fix: 'Only the app’s files are being served. Check that the project has the nodejs_compat flag (Settings → Runtime → Compatibility flags) and that the uploaded zip contains _worker.js, then upload it again.',
        },
        {
          title: 'Storage',
          ok: h.storage,
          good: 'Connected (KV). Reminders, WHOOP and AI-agent links can save.',
          fix: worker
            ? 'Deploy again (Deployments → Retry/Deploy): the KV store is created automatically from wrangler.jsonc.'
            : 'Project → Settings → Bindings → Add → KV namespace. Variable name KV, create a namespace, save, then upload the zip again.',
        },
        {
          title: 'Notification engine',
          ok: h.nodeCompat,
          good: 'Working: reminders can be sent.',
          fix: worker
            ? 'Deploy again from the latest code: the nodejs_compat flag comes from wrangler.jsonc.'
            : 'Project → Settings → Runtime → Compatibility flags → add nodejs_compat, then upload the zip again.',
        },
        {
          title: 'AI coach',
          ok: h.coach,
          good: 'Ready. Uploading programs and writing plans works.',
          fix: `${secretsAt}, name ANTHROPIC_API_KEY, paste your key from console.anthropic.com. ${after}`,
        },
        {
          title: 'WHOOP',
          ok: h.whoop,
          good: 'Ready. Connect it in More → WHOOP & Apple Health.',
          fix: `Create a free app at developer.whoop.com with the redirect URL below. Then ${secretsAt}: WHOOP_CLIENT_ID and WHOOP_CLIENT_SECRET. ${after}`,
          extra: (
            <button
              className="mt-2 w-full flex items-center gap-2 rounded-xl bg-surface-3 px-3 min-h-[44px] text-left text-[13px] font-mono break-all focus-ring"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(redirect);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {
                  /* clipboard blocked: the text is still visible to copy by hand */
                }
              }}
              aria-label="Copy the WHOOP redirect URL"
            >
              <span className="flex-1">{redirect}</span>
              {copied ? <Check size={16} className="text-accent-hi shrink-0" /> : <Copy size={16} className="text-dim shrink-0" />}
            </button>
          ),
        },
        {
          title: 'Reminder clock',
          ok: clockRunning(h.lastReminderRun),
          good: `Running. Timed reminders went out ${ago === 0 ? 'just now' : `${ago} min ago`}.`,
          fix: worker
            ? 'The 5-minute schedule starts by itself after a deploy. Check again in 5 minutes.'
            : 'Timed reminders need a clock, because Pages can’t run on a schedule. Create the small “reminder clock” Worker from the setup guide (2 minutes, no keys).',
        },
      ]
    : [];
  const done = items.filter((i) => i.ok).length;

  return (
    <div className="pb-nav">
      <ScreenHeader
        back
        eyebrow="More"
        title="Site setup"
        right={
          <button onClick={check} aria-label="Check again" className="h-10 w-10 grid place-items-center text-muted rounded-full focus-ring">
            <RefreshCw size={18} className={cx(!h && 'animate-spin')} />
          </button>
        }
      />
      <div className="px-4 space-y-3">
        <p className="px-1 text-[15px] text-muted">{h ? `${done} of ${items.length} ready on this site.` : 'Checking this site…'}</p>
        <ul className="space-y-2.5" aria-live="polite">
          {items.map((i) => (
            <li key={i.title} className="tile flex gap-3">
              <span aria-hidden className={cx('h-8 w-8 shrink-0 rounded-full grid place-items-center', i.ok ? 'bg-ink text-bg' : 'bg-surface-3 text-accent-hi')}>
                {i.ok ? <Check size={17} /> : <X size={17} />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[16px] font-semibold">
                  {i.title}
                  <span className="sr-only">{i.ok ? ': ready' : ': needs setup'}</span>
                </div>
                <p className="text-[14px] text-muted mt-0.5 leading-snug">{i.ok ? i.good : i.fix}</p>
                {!i.ok && i.extra}
              </div>
            </li>
          ))}
        </ul>
        <p className="px-1 pt-1 text-[13px] text-dim">
          {worker ? 'Secrets you add in Cloudflare apply straight away.' : 'Settings in Cloudflare apply to the next upload.'} Come back here and tap ↻ to check again.
        </p>
      </div>
    </div>
  );
}
