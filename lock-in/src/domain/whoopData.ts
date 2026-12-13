/**
 * WHOOP Developer API (v2) records → one summary per local day. Shared by the phone app (which calls
 * WHOOP directly) and the web app (which gets the raw records through the LOCK IN server).
 */

export interface WhoopDay {
  date: string;
  recovery?: number;
  hrvRmssd?: number;
  restingHR?: number;
  spo2?: number;
  skinTempC?: number;
  calibrating?: boolean;
  sleepHours?: number;
  sleepPerformance?: number;
  sleepEfficiency?: number;
  strain?: number;
  /** Workouts recorded on the strap (any sport), by local start date. */
  workouts?: WhoopWorkout[];
}

export interface WhoopWorkout {
  start: string;
  minutes: number;
  /** WHOOP's sport name, e.g. "running", "kickboxing", "functional-fitness". */
  sport: string;
  kcal?: number;
  strain?: number;
  avgHR?: number;
  maxHR?: number;
}

export interface WhoopRecords {
  recoveries: Record<string, any>[];
  sleeps: Record<string, any>[];
  cycles: Record<string, any>[];
  workouts: Record<string, any>[];
}

/** The collections readWhoopDays needs, as WHOOP's API paths. */
export const WHOOP_COLLECTIONS = { recoveries: '/v2/recovery', sleeps: '/v2/activity/sleep', cycles: '/v2/cycle', workouts: '/v2/activity/workout' } as const;

export const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Recovery, sleep and strain keyed by local wake date; workouts by local start date. */
export function buildWhoopDays({ recoveries, sleeps, cycles, workouts }: WhoopRecords): WhoopDay[] {
  const byDate = new Map<string, WhoopDay>();
  const day = (d: string) => byDate.get(d) ?? (byDate.set(d, { date: d }), byDate.get(d)!);

  const sleepById = new Map<string, Record<string, any>>();
  for (const s of sleeps) {
    sleepById.set(String(s.id), s);
    if (s.nap || s.score_state !== 'SCORED' || !s.end) continue;
    const d = day(localDate(s.end));
    const st = s.score?.stage_summary ?? {};
    const asleepMs = (st.total_light_sleep_time_milli ?? 0) + (st.total_slow_wave_sleep_time_milli ?? 0) + (st.total_rem_sleep_time_milli ?? 0);
    if (asleepMs) d.sleepHours = asleepMs / 3_600_000;
    d.sleepPerformance = s.score?.sleep_performance_percentage ?? d.sleepPerformance;
    d.sleepEfficiency = s.score?.sleep_efficiency_percentage ?? d.sleepEfficiency;
  }
  for (const r of recoveries) {
    if (r.score_state !== 'SCORED' || !r.score) continue;
    const sleep = sleepById.get(String(r.sleep_id));
    const d = day(localDate(sleep?.end ?? r.created_at));
    d.recovery = r.score.recovery_score;
    d.hrvRmssd = r.score.hrv_rmssd_milli;
    d.restingHR = r.score.resting_heart_rate;
    d.spo2 = r.score.spo2_percentage;
    d.skinTempC = r.score.skin_temp_celsius;
    d.calibrating = r.score.user_calibrating;
  }
  for (const c of cycles) {
    if (c.score_state !== 'SCORED' || c.score?.strain === undefined || !c.start) continue;
    day(localDate(c.start)).strain = c.score.strain;
  }
  for (const w of workouts) {
    const wk = whoopWorkout(w);
    if (!wk) continue;
    const d = day(localDate(wk.start));
    (d.workouts ??= []).push(wk);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** One record from GET /v2/activity/workout, or null when it has no usable times. */
export function whoopWorkout(w: Record<string, any>): WhoopWorkout | null {
  if (!w?.start || !w.end) return null;
  const minutes = (Date.parse(w.end) - Date.parse(w.start)) / 60_000;
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const sc = w.score_state === 'SCORED' ? (w.score ?? {}) : {};
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const kj = num(sc.kilojoule);
  return {
    start: new Date(w.start).toISOString(),
    minutes,
    sport: typeof w.sport_name === 'string' && w.sport_name ? w.sport_name : 'activity',
    kcal: kj !== undefined ? kj / 4.184 : undefined,
    strain: num(sc.strain),
    avgHR: num(sc.average_heart_rate),
    maxHR: num(sc.max_heart_rate),
  };
}
