/**
 * Journal entries and screens live in their own IndexedDB store, outside the app state: they are
 * never part of cloud sync, the coach's prompts, backups or notifications. Export is a separate,
 * deliberate download; "Reset data" clears them too.
 */
import { clear, createStore, del, entries, set } from 'idb-keyval';
import { useCallback, useEffect, useState } from 'react';
import type { JournalEntry, MindScreen } from './types';

const db = createStore('lockin-journal', 'items');
const EVENT = 'lockin-journal-changed';

export async function loadMind(): Promise<{
  entries: JournalEntry[];
  screens: MindScreen[];
}> {
  const all = await entries<string, JournalEntry | MindScreen>(db);
  const out = { entries: [] as JournalEntry[], screens: [] as MindScreen[] };
  for (const [k, v] of all) {
    if (k.startsWith('e:')) out.entries.push(v as JournalEntry);
    else if (k.startsWith('s:')) out.screens.push(v as MindScreen);
  }
  out.entries.sort((a, b) => b.at - a.at);
  out.screens.sort((a, b) => b.at - a.at);
  return out;
}

const changed = () => window.dispatchEvent(new Event(EVENT));
export const saveEntry = async (e: JournalEntry) => (await set(`e:${e.id}`, e, db), changed());
export const deleteEntry = async (id: string) => (await del(`e:${id}`, db), changed());
export const saveScreen = async (s: MindScreen) => (await set(`s:${s.at}`, s, db), changed());
export const clearMind = async () => (await clear(db), changed());

/** The journal, kept fresh across screens. `ready` is false until the first read finishes. */
export function useMind() {
  const [state, setState] = useState<{
    entries: JournalEntry[];
    screens: MindScreen[];
    ready: boolean;
  }>({ entries: [], screens: [], ready: false });
  const reload = useCallback(() => {
    loadMind()
      .then((m) => setState({ ...m, ready: true }))
      .catch(() => setState((s) => ({ ...s, ready: true })));
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener(EVENT, reload);
    return () => window.removeEventListener(EVENT, reload);
  }, [reload]);
  return state;
}
