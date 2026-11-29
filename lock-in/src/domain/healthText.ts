/**
 * Parse the text an Apple Shortcut produces from Health, e.g.
 *   "LOCKIN rhr=52 hrv=61,5 kg=84.6 sleep=26400"
 * Tolerant: any order, comma decimals, missing values. Sleep may arrive in seconds, minutes or hours.
 */
export interface HealthText {
  restingHR?: number;
  hrvSDNN?: number;
  bodyMassKg?: number;
  sleepHours?: number;
  recovery?: number;
  hrvRmssd?: number;
}

const n = (v?: string) => {
  if (!v) return undefined;
  const x = parseFloat(v.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(x) && x > 0 ? x : undefined;
};

export function parseHealthText(text: string): HealthText | undefined {
  const pairs = new Map<string, string>();
  for (const m of text.matchAll(/([a-zA-Z]+)\s*[=:]\s*([\d.,]+)/g)) pairs.set(m[1].toLowerCase(), m[2]);
  const sleepRaw = n(pairs.get('sleep'));
  const sleepHours = sleepRaw === undefined ? undefined : sleepRaw > 1440 ? sleepRaw / 3600 : sleepRaw > 24 ? sleepRaw / 60 : sleepRaw;
  const out: HealthText = {
    restingHR: n(pairs.get('rhr')),
    hrvSDNN: n(pairs.get('hrv')),
    bodyMassKg: n(pairs.get('kg') ?? pairs.get('weight')),
    sleepHours: sleepHours !== undefined ? Math.round(sleepHours * 10) / 10 : undefined,
    recovery: n(pairs.get('rec') ?? pairs.get('recovery')),
    hrvRmssd: n(pairs.get('whrv')),
  };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}
