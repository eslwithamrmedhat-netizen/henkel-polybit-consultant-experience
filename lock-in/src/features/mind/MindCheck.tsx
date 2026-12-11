import { LifeBuoy } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx, Eyebrow, haptic, ScreenHeader } from '@/components/ui';
import { useToday } from '@/store/hooks';
import { GAD2, PHQ2, SCREEN_ANSWERS, SCREEN_INTRO } from '@/mind/content';
import { scoreScreen } from '@/mind/insights';
import { saveScreen } from '@/mind/store';

const ITEMS = [...PHQ2, ...GAD2];

/** The two-week screen (PHQ-2 + GAD-2). A prompt to talk to someone, never a diagnosis. */
export default function MindCheck() {
  const nav = useNavigate();
  const today = useToday();
  const [a, setA] = useState<(number | undefined)[]>([undefined, undefined, undefined, undefined]);
  const [done, setDone] = useState<ReturnType<typeof scoreScreen> | null>(null);
  const complete = a.every((x) => x != null);

  const finish = async () => {
    const s = {
      date: today,
      at: Date.now(),
      phq: [a[0]!, a[1]!] as [number, number],
      gad: [a[2]!, a[3]!] as [number, number],
    };
    await saveScreen(s);
    haptic(14);
    setDone(scoreScreen(s));
  };

  if (done) {
    return (
      <div className="pb-nav">
        <ScreenHeader back eyebrow="Two-week check" title={done.flagged ? 'Worth a conversation' : 'Thanks for checking in'} />
        <div className="px-5 space-y-5">
          {done.flagged ? (
            <>
              <p className="text-[16px] leading-relaxed">
                Your answers suggest {done.phq >= 3 && done.gad >= 3 ? 'low mood and worry have' : done.phq >= 3 ? 'low mood has' : 'worry has'} been weighing on you. Talking it through with a doctor,
                counsellor or someone you trust can really help.
              </p>
              <button className="btn btn-primary w-full" onClick={() => nav('/mind/help')}>
                <LifeBuoy size={18} /> Who to talk to
              </button>
            </>
          ) : (
            <p className="text-[16px] leading-relaxed">Nothing in your answers stands out. Keep an eye on how you feel, and check in again in two weeks.</p>
          )}
          <p className="text-[13px] text-dim leading-relaxed rule-top">
            This is a short screen (PHQ-2 and GAD-2), not a diagnosis. Your answers stay on this phone. If you ever feel unsafe, call your local emergency number (998 in the UAE).
          </p>
          <button className="btn btn-ghost w-full" onClick={() => nav('/mind', { replace: true })}>
            Back to journal
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-safe">
      <ScreenHeader back eyebrow="Two-week check" title="How have you been?" />
      <div className="px-5 space-y-6">
        <p className="text-[15px] text-muted leading-relaxed">{SCREEN_INTRO}</p>
        {ITEMS.map((q, i) => (
          <fieldset key={q} className="rule-top">
            <legend className="sr-only">{q}</legend>
            <p className="display-wide text-[16px] leading-snug">{q}</p>
            <div className="grid grid-cols-2 gap-1.5 mt-3">
              {SCREEN_ANSWERS.map((label, v) => (
                <button
                  key={label}
                  aria-pressed={a[i] === v}
                  onClick={() => setA((p) => p.map((x, k) => (k === i ? v : x)))}
                  className={cx('min-h-11 px-2 py-2 rounded-[10px] text-[13.5px] leading-tight', a[i] === v ? 'bg-ink text-bg font-semibold' : 'bg-surface-2 text-muted')}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        <Eyebrow className="!text-[12px] !text-dim">PHQ-2 and GAD-2 · Kroenke, Spitzer, Williams</Eyebrow>
        <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-4 bg-bg border-t border-line">
          <button disabled={!complete} className="btn btn-primary w-full" onClick={finish}>
            {complete ? 'See result' : `${a.filter((x) => x != null).length} of 4 answered`}
          </button>
        </div>
      </div>
    </div>
  );
}
