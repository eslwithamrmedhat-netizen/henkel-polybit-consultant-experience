import { LifeBuoy, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { cx, Eyebrow, haptic, ScreenHeader, Sheet } from '@/components/ui';
import { HelpLines } from './MindHelp';
import { fmtShort } from '@/domain/dates';
import { useToday } from '@/store/hooks';
import { FEELINGS, MOODS, promptFor } from '@/mind/content';
import { needsHelpNow } from '@/mind/help';
import { deleteEntry, saveEntry, useMind } from '@/mind/store';
import type { JournalEntry } from '@/mind/types';

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function WriteEntry() {
  const { id } = useParams();
  const nav = useNavigate();
  const today = useToday();
  const { entries, ready } = useMind();
  const existing = id ? entries.find((e) => e.id === id) : undefined;
  const [mood, setMood] = useState<number | undefined>();
  const [feelings, setFeelings] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [usePrompt, setUsePrompt] = useState(true);
  const [loaded, setLoaded] = useState(!id);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!existing || loaded) return;
    setMood(existing.mood);
    setFeelings(existing.feelings);
    setText(existing.text);
    setUsePrompt(!!existing.prompt);
    setLoaded(true);
  }, [existing, loaded]);

  const date = existing?.date ?? today;
  const prompt = existing?.prompt ?? promptFor(date);
  const urgent = needsHelpNow(text);

  const save = async () => {
    if (!mood) return;
    haptic(14);
    const e: JournalEntry = {
      id: existing?.id ?? newId(),
      date,
      at: existing?.at ?? Date.now(),
      mood,
      feelings,
      text: text.trim(),
      prompt: usePrompt && text.trim() ? prompt : undefined,
    };
    await saveEntry(e);
    nav('/mind', { replace: true });
  };

  if (id && ready && !existing) {
    return (
      <div className="pb-nav">
        <ScreenHeader back title="Not found" />
        <p className="px-5 text-muted">This entry was deleted.</p>
      </div>
    );
  }

  return (
    <div className="pb-safe">
      <ScreenHeader
        back
        eyebrow={`Journal · ${fmtShort(date)}`}
        title={existing ? 'Edit entry' : 'How are you?'}
        right={
          existing && (
            <button
              aria-label="Delete entry"
              className="h-10 w-10 grid place-items-center text-muted"
              onClick={async () => {
                if (!confirm('Delete this entry?')) return;
                await deleteEntry(existing.id);
                nav('/mind', { replace: true });
              }}
            >
              <Trash2 size={18} />
            </button>
          )
        }
      />
      <div className="px-5 space-y-6">
        <div role="radiogroup" aria-label="Mood" className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m.value}
              role="radio"
              aria-checked={mood === m.value}
              onClick={() => {
                haptic();
                setMood(m.value);
              }}
              className={cx('h-14 rounded-[10px] text-[14px] font-semibold transition-colors', mood === m.value ? 'bg-ink text-bg' : 'bg-surface-2 text-muted')}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div>
          <Eyebrow>Feelings · pick any</Eyebrow>
          <div className="flex flex-wrap gap-x-4 gap-y-2.5 mt-2.5">
            {FEELINGS.map((f) => {
              const on = feelings.includes(f);
              return (
                <button
                  key={f}
                  aria-pressed={on}
                  onClick={() => setFeelings((p) => (on ? p.filter((x) => x !== f) : [...p, f]))}
                  className={cx('text-[15px] pb-0.5 border-b-2 transition-colors', on ? 'border-accent text-ink font-semibold' : 'border-transparent text-muted')}
                >
                  {f}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rule-top">
          <div className="flex items-start justify-between gap-3">
            <p className={cx('text-[16px] leading-snug display-wide', !usePrompt && 'text-dim line-through')}>{prompt}</p>
            <button className="eyebrow !text-[12.5px] shrink-0 pt-0.5" onClick={() => setUsePrompt((u) => !u)}>
              {usePrompt ? 'Skip prompt' : 'Use prompt'}
            </button>
          </div>
          <textarea
            className="w-full mt-3 min-h-[180px] bg-surface-2 rounded-[12px] p-3.5 text-[16px] leading-relaxed outline-none focus:ring-1 focus:ring-accent resize-y"
            placeholder={usePrompt ? 'Write as much or as little as you like.' : 'What’s on your mind?'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Journal entry"
          />
        </div>

        {urgent && (
          <div className="rule-top" role="note">
            <p className="text-[15px] leading-relaxed">It sounds like things are really hard right now. You don’t have to handle this alone.</p>
            <button className="btn btn-ghost w-full mt-3" onClick={() => setHelp(true)}>
              <LifeBuoy size={18} /> Talk to someone now
            </button>
          </div>
        )}

        <Sheet open={help} onClose={() => setHelp(false)} title="Get help" tall>
          <HelpLines />
        </Sheet>

        <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-4 bg-bg border-t border-line">
          <button disabled={!mood || !loaded} className="btn btn-primary w-full" onClick={save}>
            {mood ? 'Save' : 'Pick a mood to save'}
          </button>
        </div>
      </div>
    </div>
  );
}
