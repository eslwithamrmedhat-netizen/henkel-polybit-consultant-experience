import { Printer, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { blockReviewMarkdown } from '@/domain/review';
import { useAppState } from '@/store/hooks';

/** Minimal markdown → printable HTML (headings, lists, bold). */
function render(md: string) {
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`} className="list-disc pl-5 space-y-1 my-2">{list}</ul>);
    list = [];
  };
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>));
  md.split('\n').forEach((line, i) => {
    if (line.startsWith('# ')) {
      flush();
      out.push(<h1 key={i} className="text-[26px] font-extrabold tracking-tight" style={{ fontStretch: '75%' }}>{line.slice(2)}</h1>);
    } else if (line.startsWith('## ')) {
      flush();
      out.push(<h2 key={i} className="text-[13px] font-bold tracking-[0.12em] uppercase mt-6 mb-1 border-b border-black/20 pb-1">{line.slice(3)}</h2>);
    } else if (/^\s*[-\d]+[.)]?\s/.test(line) && (line.trim().startsWith('-') || /^\d+\./.test(line.trim()))) {
      list.push(<li key={i}>{inline(line.trim().replace(/^(-|\d+\.)\s*/, ''))}</li>);
    } else if (line.startsWith('   - ')) {
      list.push(<li key={i} className="ml-5 list-[circle]">{inline(line.trim().slice(2))}</li>);
    } else if (line.trim() === '---') {
      flush();
      out.push(<hr key={i} className="my-4 border-black/20" />);
    } else if (line.trim()) {
      flush();
      out.push(<p key={i} className="my-1">{inline(line)}</p>);
    }
  });
  flush();
  return out;
}

export default function PrintReport() {
  const state = useAppState();
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-white text-black">
      <div className="no-print sticky top-0 flex justify-between items-center px-5 py-3 pt-safe bg-black text-white">
        <button aria-label="Close" onClick={() => nav(-1)}>
          <X size={20} />
        </button>
        <button className="flex items-center gap-2 mono text-[12px]" onClick={() => window.print()}>
          <Printer size={16} /> PRINT / SAVE PDF
        </button>
      </div>
      <article className="max-w-2xl mx-auto px-6 py-8 text-[13px] leading-relaxed">{render(blockReviewMarkdown(state))}</article>
    </div>
  );
}
