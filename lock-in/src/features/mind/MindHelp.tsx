import { ExternalLink, Phone } from 'lucide-react';
import { Eyebrow, ScreenHeader } from '@/components/ui';
import { EMERGENCY, HELP_CHECKED, SUPPORT, type HelpLine } from '@/mind/help';
import { isNative } from '@/native/platform';

async function openExternal(url: string) {
  if (isNative()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  } else window.open(url, '_blank', 'noopener');
}

function Line({ l }: { l: HelpLine }) {
  const href = l.tel ? `tel:${l.tel}` : l.url!;
  return (
    <a
      href={href}
      onClick={(e) => {
        if (!l.url) return;
        e.preventDefault();
        openExternal(l.url);
      }}
      className="flex items-center gap-4 py-3.5"
    >
      <span className="flex-1 min-w-0">
        <span className="block display-wide text-[15px]">{l.name}</span>
        <span className="block text-[13.5px] text-muted mt-0.5">{l.detail}</span>
      </span>
      <span data-raw className="flex items-center gap-1.5 text-[15px] font-semibold text-accent-hi shrink-0">
        {l.tel ? <Phone size={15} /> : <ExternalLink size={15} />}
        {l.shown}
      </span>
    </a>
  );
}

/** The help lines, for the help page and the sheet over a journal entry. */
export function HelpLines() {
  return (
    <div className="space-y-7">
      <section>
        <Eyebrow>In danger right now · in the UAE</Eyebrow>
        <div className="divide-y divide-line">
          {EMERGENCY.map((l) => (
            <Line key={l.name} l={l} />
          ))}
        </div>
        <p className="text-[13.5px] text-muted leading-relaxed">Or go to the nearest hospital emergency department.</p>
      </section>
      <section className="rule-top">
        <Eyebrow>Someone to talk to</Eyebrow>
        <div className="divide-y divide-line">
          {SUPPORT.map((l) => (
            <Line key={l.name} l={l} />
          ))}
        </div>
      </section>
      <section className="rule-top">
        <p className="text-[14.5px] leading-relaxed">
          A doctor or counsellor can help with low mood, stress, anxiety and loneliness, and it is confidential. Telling one person you trust is a strong first step.
        </p>
        <p className="text-[12.5px] text-dim mt-4">Numbers checked {HELP_CHECKED}. LOCK IN is not a medical or crisis service.</p>
      </section>
    </div>
  );
}

export default function MindHelp() {
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="You don’t have to handle it alone" title="Get help" />
      <div className="px-5">
        <HelpLines />
      </div>
    </div>
  );
}
