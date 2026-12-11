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

/** HKWorkoutActivityType raw values → labels (Apple's full list as of iOS 18; checked against a generated HealthKit enum). */
export const WORKOUT_TYPES: Record<number, string> = {
  1: 'American football',
  2: 'Archery',
  3: 'Australian football',
  4: 'Badminton',
  5: 'Baseball',
  6: 'Basketball',
  7: 'Bowling',
  8: 'Boxing',
  9: 'Climbing',
  10: 'Cricket',
  11: 'Cross training',
  12: 'Curling',
  13: 'Cycling',
  14: 'Dance',
  15: 'Dance training',
  16: 'Elliptical',
  17: 'Equestrian',
  18: 'Fencing',
  19: 'Fishing',
  20: 'Functional strength',
  21: 'Golf',
  22: 'Gymnastics',
  23: 'Handball',
  24: 'Hiking',
  25: 'Hockey',
  26: 'Hunting',
  27: 'Lacrosse',
  28: 'Martial arts',
  29: 'Mind and body',
  30: 'Mixed cardio',
  31: 'Paddle sports',
  32: 'Play',
  33: 'Recovery',
  34: 'Racquetball',
  35: 'Rowing',
  36: 'Rugby',
  37: 'Running',
  38: 'Sailing',
  39: 'Skating',
  40: 'Snow sports',
  41: 'Football',
  42: 'Softball',
  43: 'Squash',
  44: 'Stair climbing',
  45: 'Surfing',
  46: 'Swimming',
  47: 'Table tennis',
  48: 'Tennis',
  49: 'Track and field',
  50: 'Strength training',
  51: 'Volleyball',
  52: 'Walking',
  53: 'Water fitness',
  54: 'Water polo',
  55: 'Water sports',
  56: 'Wrestling',
  57: 'Yoga',
  58: 'Barre',
  59: 'Core training',
  60: 'Cross-country skiing',
  61: 'Downhill skiing',
  62: 'Flexibility',
  63: 'HIIT',
  64: 'Jump rope',
  65: 'Kickboxing',
  66: 'Pilates',
  67: 'Snowboarding',
  68: 'Stairs',
  69: 'Step training',
  70: 'Wheelchair walk',
  71: 'Wheelchair run',
  72: 'Tai chi',
  73: 'Mixed cardio',
  74: 'Hand cycling',
  75: 'Disc sports',
  76: 'Fitness gaming',
  77: 'Cardio dance',
  78: 'Social dance',
  79: 'Pickleball',
  80: 'Cooldown',
  82: 'Swim bike run',
  83: 'Transition',
  84: 'Underwater diving',
  3000: 'Other',
};
