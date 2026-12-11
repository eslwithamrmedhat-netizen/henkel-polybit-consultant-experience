/**
 * Sentence case for display text.
 *
 * Program data, AI-written programs and saved user data still carry ALL-CAPS labels
 * (UPPER · PULL, WARM-UP, MON). The interface reads in sentence case, so every text
 * child passes through sc() on its way to the screen. Acronyms, units and proper
 * nouns keep their own spelling. Strings that already contain no ALL-CAPS words come
 * back untouched, and sc() is idempotent.
 */

const KEEP = new Set(
  (
    'AI API AM PM PR PB XP RPE RPM HR HRV RHR SDNN RMSSD PDF CSV JSON ICS HTML URL ID ISO UTC UI SDK GPU CPU MB GB KB DB BB EZ SA ' +
    'SL RDL OHP HSPU DU AMRAP EMOM HIIT WOD TUT ROM BW KPI BJJ MMA GI UAE OK TV GPS USB DEXA VAPID CORS MOV JPEG PNG HEIC IOS ' +
    'WHOOP NV QM LM ABC XYZ GHD TRX OHS SSB HYROX BOSU RM RX HSW MCP HTTP'
  ).split(' '),
);

const MAP: Record<string, string> = {
  KG: 'kg',
  KGS: 'kg',
  LB: 'lb',
  LBS: 'lb',
  CM: 'cm',
  MM: 'mm',
  KM: 'km',
  MIN: 'min',
  MINS: 'min',
  SEC: 'sec',
  SECS: 'sec',
  MS: 'ms',
  KCAL: 'kcal',
  VS: 'vs',
  AVG: 'avg',
  PCT: '%',
  WK: 'wk',
  CROSSFIT: 'CrossFit',
};

const PROPER = new Set(
  (
    'MON TUE TUES WED THU THUR THURS FRI SAT SUN MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY SUNDAY ' +
    'JAN FEB MAR APR MAY JUN JUL AUG SEP SEPT OCT NOV DEC JANUARY FEBRUARY MARCH APRIL JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER ' +
    'APPLE GARMIN STRAVA CLAUDE ANTHROPIC ACHILLES SAFARI TABATA GREGORIAN NETLIFY GOOGLE CHROME ANDROID IPHONE INSTAGRAM OURA POLAR ' +
    'PLAYTOMIC PRIVILEE CLASSPASS DUBAI ABU DHABI SHARJAH JERRY THAI MUAY ROMANIAN BULGARIAN COPENHAGEN NORDIC ZERCHER INSTINCT DUET MUSE META'
  ).split(' '),
);
// Month and day words that are also ordinary words: only proper when they look like a date.
const AMBIGUOUS = new Set(['MAY', 'MARCH', 'SUN', 'SAT', 'WED']);

const PHRASES: [RegExp, string][] = [
  [/\bLOCK IN\b/g, 'Lock In'],
  [/\bAPPLE HEALTH\b/g, 'Apple Health'],
  [/\bAPPLE WATCH\b/g, 'Apple Watch'],
  [/\bMUAY THAI\b/g, 'Muay Thai'],
];

const CAPS_RUN = /[A-Z]{2}/;
// A word written in lower or title case ("felt", "Gym", "kcal") means a person or the source
// already chose the casing: leave the whole string alone so emphasis and names survive.
const HUMAN = /(?:^|[^A-Za-z])[A-Za-z]?[a-z]{2,}/;
const WORD = /[A-Za-z][A-Za-z0-9]*(?:['’][A-Za-z]+)?/g;
const UNIT_START = new Set(Object.values(MAP).filter((v) => v === v.toLowerCase()));

function title(w: string) {
  return w.charAt(0) + w.slice(1).toLowerCase();
}

function word(w: string, start: boolean, next: string): string {
  if (/[a-z]/.test(w)) return w; // mixed case: PRs, PDFs, iOS, Push
  if (/[0-9]/.test(w)) return w; // A1, VO2, MP4
  const bare = w.replace(/['’].*$/, '');
  if (w.length === 1) return w === 'A' && !start ? 'a' : w;
  if (KEEP.has(bare)) return w;
  if (MAP[bare]) return MAP[bare] + w.slice(bare.length).toLowerCase();
  if (PROPER.has(bare)) {
    if (AMBIGUOUS.has(bare) && !/^\s*\d/.test(next) && !start) return w.toLowerCase();
    return title(w);
  }
  return w.toLowerCase();
}

/** Sentence-case one string. Labels joined with · — | are handled part by part. */
export function sentence(s: string): string {
  if (!CAPS_RUN.test(s)) return s;
  if (!HUMAN.test(s)) return caps(s);
  const parts = s.split(/(\s*[·—|\n]\s*)/);
  return parts.map((p, i) => (i % 2 || !CAPS_RUN.test(p) ? p : HUMAN.test(p) ? mixed(p) : caps(p))).join('');
}

// Two or more ALL-CAPS words in a row ("SKI / ROW BATTLE", "FOR TIME") inside written text.
const CAPS_WORDS = /\b[A-Z][A-Z'’]*[A-Z](?:(?:\s*[/+&]\s*|\s+)[A-Z][A-Z'’]*[A-Z]?\b)+/g;
const UNIT = new RegExp(`(?<=\\d\\s?)(?:${Object.keys(MAP).join('|')})\\b`, 'g');

/**
 * Text that also has written words. A single capitalised word is left alone (emphasis, a name:
 * "Felt GREAT today"); a run of caps words is a label from program data and is cased.
 */
function mixed(s: string): string {
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  s = s.replace(CAPS_WORDS, (run, at: number) => {
    const start = at === 0 || /[.!?:(]\s*$/.test(s.slice(0, at));
    return start ? caps(run) : caps('x\u0001' + run).slice(2);
  });
  return s.replace(UNIT, (u) => MAP[u]);
}

function caps(s: string): string {
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  let out = '';
  let last = 0;
  let segStart = true;
  for (const m of s.matchAll(WORD)) {
    const i = m.index ?? 0;
    const gap = s.slice(last, i);
    if (out && /[·.!?:—|\n]\s*$|^\s*[·—|]/.test(gap)) segStart = true;
    // a segment that opens with a number ("3/7 EARNED") is already started
    if (segStart && /[0-9]/.test(gap.split(/[·.!?:—|\n]/).pop() ?? '')) segStart = false;
    out += gap;
    const raw = m[0];
    // glued to a number (1RM, 2K): part of that token, keep it
    let w = i > 0 && /[0-9]/.test(s[i - 1]) ? raw : word(raw, segStart, s.slice(i + raw.length));
    // first word of a segment that we lowered: capitalise it, unless it is a unit (kg, min)
    if (segStart && w !== raw && w === w.toLowerCase() && !UNIT_START.has(w)) w = w.charAt(0).toUpperCase() + w.slice(1);
    out += w;
    segStart = false;
    last = i + raw.length;
  }
  return out + s.slice(last);
}

/** Display text through sentence case. Anything that is not a string passes through. */
export function sc<T>(x: T): T {
  return (typeof x === 'string' ? sentence(x) : x) as T;
}
