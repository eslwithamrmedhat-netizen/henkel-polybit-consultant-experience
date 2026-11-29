import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';

export interface HealthDay {
  date: string;
  restingHR?: number;
  restingHRSources?: string[];
  hrvSDNN?: number;
  hrvSources?: string[];
  bodyMassKg?: number;
  respiratoryRate?: number;
  sleepHours?: number;
  sleepSource?: string;
  sleepStagesMin?: Record<string, number>;
  workouts?: { start: string; minutes: number; activityType: number; source: string; kcal?: number }[];
}

interface LockInHealthPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  requestAuthorization(): Promise<{ requested: boolean }>;
  getDailySummary(opts: { days: number }): Promise<{ days: HealthDay[] }>;
}

const LockInHealth = registerPlugin<LockInHealthPlugin>('LockInHealth');

export async function healthAvailable() {
  if (!isNative()) return false;
  try {
    return (await LockInHealth.isAvailable()).available;
  } catch {
    return false;
  }
}

export const requestHealthAccess = () => LockInHealth.requestAuthorization();
export const readHealthDays = async (days = 7) => (await LockInHealth.getDailySummary({ days })).days;

/** HKWorkoutActivityType raw values → labels (subset that matters for this program). */
export const WORKOUT_TYPES: Record<number, string> = {
  8: 'Boxing',
  11: 'Cross training',
  13: 'Cycling',
  20: 'Functional strength',
  28: 'Martial arts',
  35: 'Rowing',
  37: 'Running',
  41: 'Football',
  46: 'Swimming',
  50: 'Strength training',
  52: 'Walking',
  63: 'HIIT',
  65: 'Kickboxing',
  73: 'Mixed cardio',
  3000: 'Other',
};

/** Apple Health workout types that map to the sports LOCK IN asks about. */
export const SPORT_WORKOUT_TYPES: Record<number, 'kickboxing' | 'football'> = { 65: 'kickboxing', 8: 'kickboxing', 28: 'kickboxing', 41: 'football' };
