import type { DeviceDay, DeviceSnapshot, LockInState } from '@/store/store';
import { addDays, type ISODate } from './dates';
import type { ReadinessState } from './readiness';

/** WHOOP's own recovery bands. */
export function whoopZone(recovery?: number): ReadinessState | undefined {
  if (recovery === undefined) return undefined;
  return recovery >= 67 ? 'GREEN' : recovery >= 34 ? 'YELLOW' : 'RED';
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);

/** Resting HR baseline from the 7 days before `date` (Apple Health first, WHOOP second). */
export function rhrBaseline(devices: Record<ISODate, DeviceDay>, date: ISODate): number | undefined {
  const vals: number[] = [];
  for (let i = 1; i <= 7; i++) {
    const d = devices[addDays(date, -i)];
    const v = d?.health?.restingHR ?? d?.whoop?.restingHR;
    if (v) vals.push(v);
  }
  return vals.length >= 3 ? avg(vals) : undefined;
}

/**
 * Device signal for a day. Devices can only move GREEN → YELLOW ("execute, don't chase numbers").
 * They never declare RED: recovery priority stays a decision you make in the check-in.
 */
export function deviceSnapshot(state: Pick<LockInState, 'devices'>, date: ISODate): DeviceSnapshot | undefined {
  const d = state.devices[date];
  if (!d) return undefined;
  const reasons: string[] = [];
  const w = d.whoop;
  const h = d.health;
  let flag = false;
  const wz = whoopZone(w?.recovery);
  if (w?.recovery !== undefined) {
    reasons.push(`WHOOP recovery ${Math.round(w.recovery)}% (${wz?.toLowerCase()})${w.calibrating ? ' · calibrating' : ''}`);
    if (wz !== 'GREEN' && !w.calibrating) flag = true;
  }
  const rhr = h?.restingHR ?? w?.restingHR;
  const base = rhrBaseline(state.devices, date);
  if (rhr !== undefined && base !== undefined && rhr - base >= 7) {
    reasons.push(`Resting HR ${Math.round(rhr)} — ${Math.round(rhr - base)} above your 7-day baseline`);
    flag = true;
  }
  const sleep = w?.sleepHours ?? h?.sleepHours;
  if (sleep !== undefined && sleep < 6) {
    reasons.push(`${sleep.toFixed(1)} h sleep`);
    flag = true;
  }
  if (!reasons.length && rhr === undefined && sleep === undefined) return undefined;
  return {
    zone: flag ? 'YELLOW' : 'GREEN',
    reasons,
    recovery: w?.recovery,
    hrvRmssd: w?.hrvRmssd,
    hrvSdnn: h?.hrvSDNN,
    restingHR: rhr,
    sleepHours: sleep,
  };
}

const RANK: Record<ReadinessState, number> = { GREEN: 0, YELLOW: 1, RED: 2 };

/** Final state = the more conservative of your answers and the device signal (device max: YELLOW). */
export function combineReadiness(subjective: ReadinessState, device?: DeviceSnapshot): ReadinessState {
  if (!device?.zone) return subjective;
  return RANK[device.zone] > RANK[subjective] ? device.zone : subjective;
}
