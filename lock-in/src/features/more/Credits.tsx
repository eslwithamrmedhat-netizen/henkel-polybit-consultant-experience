import notices from '../../../THIRD_PARTY_NOTICES.md?raw';
import { ScreenHeader } from '@/components/ui';

/** Open-source credits. The notices file ships as text so the licences survive minification. */
export default function Credits() {
  return (
    <div className="pb-nav">
      <ScreenHeader back eyebrow="More" title="Credits and licences" />
      <pre className="px-5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-muted font-[inherit]">{notices}</pre>
    </div>
  );
}
