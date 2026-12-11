import type { ISODate } from '@/domain/dates';

/** One journal entry. Kept in IndexedDB on this device only: never synced, sent or put in a notification. */
export interface JournalEntry {
  id: string;
  date: ISODate;
  /** ms since epoch, when first saved. */
  at: number;
  /** 1 (low) to 5 (great). */
  mood: number;
  feelings: string[];
  text: string;
  /** The prompt shown when it was written, if the person answered one. */
  prompt?: string;
}

/** A two-week mood and anxiety screen (PHQ-2 and GAD-2 items, each 0–3). */
export interface MindScreen {
  date: ISODate;
  at: number;
  phq: [number, number];
  gad: [number, number];
}
