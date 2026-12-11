import notices from '../../../THIRD_PARTY_NOTICES.md?raw';
import { ScreenHeader } from '@/components/ui';

/**
 * The notices file, shown as plain paragraphs. It ships as text so the licences survive minification;
 * headings become headings and the repo file paths are left out of what people see.
 */
export function creditBlocks(text: string): { heading?: string; body?: string }[] {
  return text
    .replace(/ \(`[^)]*`\)/g, '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b && !b.startsWith('# '))
    .map((b) => (b.startsWith('## ') ? { heading: b.slice(3) } : { body: b }));
}

export default function Credits() {
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="More" title="Credits and licences" />
      <div className="px-5 space-y-3 text-[13px] leading-relaxed text-muted">
        {creditBlocks(notices).map((b, i) =>
          b.heading ? (
            <h2 key={i} data-raw className="pt-4 text-[16px] font-semibold text-ink">
              {b.heading}
            </h2>
          ) : (
            <p key={i} data-raw className="whitespace-pre-line break-words">
              {b.body}
            </p>
          ),
        )}
      </div>
    </div>
  );
}
