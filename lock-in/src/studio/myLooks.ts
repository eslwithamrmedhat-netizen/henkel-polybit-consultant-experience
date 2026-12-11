/** Looks the user saves from their own edits. Small settings only (no pictures), kept in this browser. */
import type { Grade } from './grade';

export interface MyLook {
  id: string;
  name: string;
  grade: Partial<Grade>;
}

const KEY = 'lockin.studio.looks';

export function loadMyLooks(): MyLook[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string' && x.grade && typeof x.grade === 'object') : [];
  } catch {
    return [];
  }
}

function store(looks: MyLook[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(looks));
  } catch {
    /* storage full or blocked: the look lasts this visit only */
  }
}

export function addMyLook(grade: Grade): MyLook {
  const looks = loadMyLooks();
  let n = looks.length + 1;
  while (looks.some((l) => l.name === `My look ${n}`)) n++;
  const look: MyLook = { id: `mine-${Date.now().toString(36)}`, name: `My look ${n}`, grade: { ...grade } };
  store([...looks, look]);
  return look;
}

export function removeMyLook(id: string) {
  store(loadMyLooks().filter((l) => l.id !== id));
}

const STYLE_KEY = 'lockin.studio.style';
const CONSENT_KEY = 'lockin.studio.aiOk';

/** The person's usual style in their own words, sent with each AI grade. */
export function loadStyle(): string {
  try {
    return localStorage.getItem(STYLE_KEY) ?? '';
  } catch {
    return '';
  }
}
export function saveStyle(text: string) {
  try {
    if (text.trim()) localStorage.setItem(STYLE_KEY, text.slice(0, 300));
    else localStorage.removeItem(STYLE_KEY);
  } catch {
    /* lasts this visit only */
  }
}

/** Whether the person has seen and accepted that AI grade sends a small copy to Claude. */
export function aiConsented(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
}
export function setAiConsent() {
  try {
    localStorage.setItem(CONSENT_KEY, '1');
  } catch {
    /* asked again next visit */
  }
}

/** Saved looks, the style line and the AI notice: all cleared by Delete all data. */
export function clearMyLooks() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(STYLE_KEY);
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    /* nothing to clear */
  }
}
