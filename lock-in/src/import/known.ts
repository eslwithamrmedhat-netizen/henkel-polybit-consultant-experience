import { BLOCK1 } from '@/program/block1';
import type { Block } from '@/program/types';
import type { Known } from './parseBlock';

/** Movement identities learned from loaded blocks so imported blocks keep history continuity. */
export function knownFrom(blocks: Block[] = [BLOCK1]): Known {
  const byName: Known['byName'] = new Map();
  for (const b of blocks)
    for (const w of b.weeks)
      for (const d of w.days)
        for (const s of d.sessions)
          for (const sec of s.sections)
            for (const e of sec.exercises)
              if (!byName.has(e.name.toLowerCase())) byName.set(e.name.toLowerCase(), { key: e.key, log: e.log, kpi: e.retest ? undefined : e.kpi });
  return { byName, warmupTracks: BLOCK1.warmupTracks, stopRules: BLOCK1.stopRules };
}
