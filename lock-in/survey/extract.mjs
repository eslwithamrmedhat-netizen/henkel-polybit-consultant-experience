// Writes i18n/en.json: every English string that needs translating (numbers-only skipped).
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FORMS } from './questions.mjs';
import { TYPES, UI } from './strings.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const set = new Set(Object.values(UI));
Object.values(TYPES).forEach(([n, l]) => (set.add(n), set.add(l)));
for (const f of Object.values(FORMS))
  for (const c of f.cards) {
    [c.kicker, c.nameKicker].forEach((x) => x && set.add(x));
    for (const q of c.questions) {
      [q.title, q.help, q.placeholder].forEach((x) => x && set.add(x));
      (q.options || []).forEach((x) => set.add(x));
      (q.money?.pre || []).forEach((x) => set.add(x));
      Object.values(q.titleBy || {}).forEach((x) => set.add(x));
      (q.labels || []).forEach((x) => set.add(x));
    }
  }
const list = [...set].filter((s) => /\p{L}/u.test(s));
mkdirSync(path.join(here, 'i18n'), { recursive: true });
writeFileSync(path.join(here, 'i18n/en.json'), JSON.stringify(list, null, 1) + '\n');
console.log(list.length, 'strings');
