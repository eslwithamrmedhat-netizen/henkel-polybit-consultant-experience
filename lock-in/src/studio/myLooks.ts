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

export function clearMyLooks() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
