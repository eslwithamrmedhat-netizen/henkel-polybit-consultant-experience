/**
 * Where to get help. 998 and 999 are the UAE emergency numbers. Support lines change, so they
 * come from findahelpline.com, which keeps a checked list per country (the root is linked: the
 * per-country page could not be loaded from the build machine to confirm its address). The national
 * Mental Support Line, 800 HOPE (800 4673), is listed on u.ae and on the page of the Emirates
 * Foundation, which runs it (Arabic and English, call or WhatsApp; the two pages give different hours, so none are shown).
 * Last checked 11 December 2026.
 */
export const HELP_CHECKED = '11 Dec 2026';

export interface HelpLine {
  name: string;
  detail: string;
  /** Digits for a tel: link. */
  tel?: string;
  /** Shown as written (keeps capitals like HOPE). */
  shown?: string;
  url?: string;
}

export const EMERGENCY: HelpLine[] = [
  {
    name: 'Ambulance',
    detail: 'If you or someone else is in danger right now',
    tel: '998',
    shown: '998',
  },
  { name: 'Police', detail: 'Emergency', tel: '999', shown: '999' },
];

export const SUPPORT: HelpLine[] = [
  {
    name: 'Mental Support Line',
    detail: 'UAE national line, 800 HOPE. Free and confidential, in Arabic and English. Call or WhatsApp.',
    tel: '8004673',
    shown: '800 4673',
  },
  {
    name: 'Support lines near you',
    detail: 'Free, confidential lines to talk to someone. Pick your country; kept up to date.',
    url: 'https://findahelpline.com',
    shown: 'findahelpline.com',
  },
];

/**
 * Phrases that should bring the help card forward while writing. A crude check that only ever
 * adds help on screen; it never blocks, stores a flag or sends anything.
 */
const URGENT = [
  /\bkill(ing)? my ?self\b/i,
  /\bsuicid/i,
  /\bend (it all|my life)\b/i,
  /\bself[- ]?harm/i,
  /\bhurt(ing)? my ?self\b/i,
  /\bdon'?t want to (live|be alive|be here)\b/i,
  /\bno reason to live\b/i,
  /\bbetter off (dead|without me)\b/i,
];
export const needsHelpNow = (text: string) => URGENT.some((r) => r.test(text));
