import { ChevronRight, LifeBuoy, PenLine, Wind } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx, Eyebrow, ScreenHeader } from '@/components/ui';
import { addDays, fmtShort, type ISODate } from '@/domain/dates';
import { downloadText } from '@/domain/export';
import { useToday } from '@/store/hooks';
import { useStore } from '@/store/store';
import { moodLabel, promptFor, TOOLS } from '@/mind/content';
import { daysSinceScreen, insights, journalMarkdown, moodByDay, scoreScreen } from '@/mind/insights';
import { useMind } from '@/mind/store';
import type { JournalEntry } from '@/mind/types';

/** Mood over the last 30 days: one dot per day written, on five levels. */
function MoodStrip({ entries, today }: { entries: JournalEntry[]; today: ISODate }) {
  const mood = moodByDay(entries);
  const W = 300;
  const H = 70;
  const days = 30;
  const x = (k: number) => 6 + ((days - 1 - k) / (days - 1)) * (W - 12);
  const y = (m: number) => H - 8 - ((m - 1) / 4) * (H - 18);
  const pts = [...Array(days)].map((_, k) => ({ k, m: mood.get(addDays(today, -k)) })).filter((p): p is { k: number; m: number } => p.m != null);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[70px] block" role="img" aria-label={`Mood on ${pts.length} of the last 30 days`}>
      {[1, 3, 5].map((m) => (
        <line key={m} x1={0} x2={W} y1={y(m)} y2={y(m)} stroke="var(--line)" strokeWidth={1} />
      ))}
      {pts.length > 1 && (
        <polyline
          points={[...pts]
            .reverse()
            .map((p) => `${x(p.k)},${y(p.m)}`)
            .join(' ')}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={1.2}
          strokeOpacity={0.6}
        />
      )}
      {pts.map((p) => (
        <circle key={p.k} cx={x(p.k)} cy={y(p.m)} r={3.2} fill={p.m <= 2 ? 'var(--caution)' : 'var(--text)'} />
      ))}
    </svg>
  );
}

export default function Mind() {
  const nav = useNavigate();
  const today = useToday();
  const state = useStore();
  const { entries, screens, ready } = useMind();
  const [open, setOpen] = useState<string | null>(null);
  const todays = entries.filter((e) => e.date === today);
  const notes = insights(entries, state, today);
  const since = daysSinceScreen(screens, today);
  const last = screens[0] ? scoreScreen(screens[0]) : null;
  const month = entries.filter((e) => e.date > addDays(today, -30)).length;

  return (
    <div className="pb-nav">
      <ScreenHeader
        back
        eyebrow="Private · on this phone only"
        title="Journal"
        right={
          <button onClick={() => nav('/mind/help')} className="flex items-center gap-1.5 text-[14px] font-semibold text-muted h-10">
            <LifeBuoy size={17} /> Get help
          </button>
        }
      />
      <div className="px-5 space-y-7">
        <section>
          <Eyebrow>Today · {fmtShort(today)}</Eyebrow>
          {todays.length ? (
            todays.map((e) => (
              <button key={e.id} onClick={() => nav(`/mind/e/${e.id}`)} className="w-full text-left mt-2">
                <span className="display text-[26px]">{moodLabel(e.mood)}</span>
                {e.feelings.length > 0 && <span className="block text-[14px] text-muted mt-0.5">{e.feelings.join(' · ')}</span>}
                {e.text && (
                  <span data-raw className="block text-[15px] mt-2 leading-relaxed line-clamp-3">
                    {e.text}
                  </span>
                )}
              </button>
            ))
          ) : (
            <p className="text-[19px] leading-snug mt-2 display-wide">{promptFor(today)}</p>
          )}
          <button className="btn btn-primary w-full mt-4" onClick={() => nav('/mind/write')}>
            <PenLine size={18} /> {todays.length ? 'Write again' : 'Write today'}
          </button>
        </section>

        <section className="rule-top">
          <div className="flex items-baseline justify-between">
            <Eyebrow>Mood · last 30 days</Eyebrow>
            <span className="eyebrow !text-[12px]">{month} entries</span>
          </div>
          {ready && month > 0 ? <MoodStrip entries={entries} today={today} /> : <p className="text-[14px] text-muted mt-2">Write a few days and your mood shows here.</p>}
          {notes.length > 0 && (
            <ul className="mt-3 space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="text-[14.5px] leading-relaxed">
                  {n.text}
                  {n.id === 'low' && (
                    <button onClick={() => nav('/mind/help')} className="ml-1 font-semibold text-accent-hi">
                      Who to talk to
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rule-top">
          <button className="w-full flex items-center justify-between text-left" onClick={() => nav('/mind/check')}>
            <span>
              <span className="block display-wide text-[15px]">Two-week check</span>
              <span className="block text-[13.5px] text-muted mt-0.5">
                {since == null
                  ? 'Four questions on mood and worry. Takes a minute.'
                  : since >= 14
                    ? `Last done ${since} days ago. Due again.`
                    : `Done ${since === 0 ? 'today' : `${since} day${since === 1 ? '' : 's'} ago`}${last?.flagged ? ' · worth talking to someone' : ''}.`}
              </span>
            </span>
            <ChevronRight size={16} className="text-dim shrink-0" />
          </button>
        </section>

        <section className="rule-top">
          <Eyebrow>When it’s heavy</Eyebrow>
          <div className="divide-y divide-line mt-1">
            {TOOLS.map((t) => (
              <div key={t.id} className="py-3">
                <button
                  className="w-full flex items-center justify-between text-left"
                  onClick={() => (t.id === 'breathe' ? nav('/mind/breathe') : setOpen((o) => (o === t.id ? null : t.id)))}
                  aria-expanded={t.id === 'breathe' ? undefined : open === t.id}
                >
                  <span className="display-wide text-[15px]">{t.title}</span>
                  {t.id === 'breathe' ? <Wind size={16} className="text-dim" /> : <ChevronRight size={16} className={cx('text-dim transition-transform', open === t.id && 'rotate-90')} />}
                </button>
                {open === t.id && <p className="text-[14px] text-muted mt-1.5 leading-relaxed">{t.line}</p>}
              </div>
            ))}
          </div>
        </section>

        {entries.length > 0 && (
          <section className="rule-top">
            <Eyebrow>Past entries</Eyebrow>
            <div className="divide-y divide-line mt-1">
              {entries
                .filter((e) => e.date !== today)
                .slice(0, 60)
                .map((e) => (
                  <button key={e.id} onClick={() => nav(`/mind/e/${e.id}`)} className="w-full text-left py-3 flex gap-3">
                    <span className="w-[4.6rem] shrink-0 eyebrow !text-[12.5px] pt-0.5 whitespace-nowrap">{fmtShort(e.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold">{moodLabel(e.mood)}</span>
                      {e.text && (
                        <span data-raw className="block text-[13.5px] text-muted truncate">
                          {e.text}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
            </div>
            <button className="btn-quiet mt-2" onClick={() => downloadText(`journal-${today}.md`, journalMarkdown(entries), 'text/markdown')}>
              Download my journal
            </button>
          </section>
        )}

        <p className="text-[12.5px] text-dim leading-relaxed pt-2">
          Your journal never leaves this phone: it isn’t synced, sent to the coach or shown in notifications. This is a space to reflect, not a medical service.
        </p>
      </div>
    </div>
  );
}
