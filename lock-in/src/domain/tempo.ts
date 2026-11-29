export interface TempoPhase {
  key: 'eccentric' | 'pause' | 'concentric' | 'top';
  label: string;
  digit: string;
  seconds: number; // X → 0.6s (explosive) for the visualizer only
  text: string;
}

const LABELS = ['ECCENTRIC', 'PAUSE', 'CONCENTRIC', 'TOP'] as const;
const KEYS = ['eccentric', 'pause', 'concentric', 'top'] as const;

/** Parse a 4-character tempo (e.g. "32X1"). The prescription itself is never altered. */
export function parseTempo(tempo: string): TempoPhase[] | null {
  const t = tempo.trim().toUpperCase();
  if (!/^[0-9X]{4}$/.test(t)) return null;
  return t.split('').map((digit, i) => {
    const explode = digit === 'X';
    const n = explode ? 0 : Number(digit);
    let text: string;
    if (i === 0) text = explode ? 'EXPLOSIVE DOWN' : `${n} SEC DOWN`;
    else if (i === 1) text = explode ? 'EXPLODE' : n === 0 ? 'NO PAUSE' : `${n} SEC PAUSE`;
    else if (i === 2) text = explode ? 'EXPLODE UP' : `${n} SEC UP`;
    else text = n === 0 ? 'NO PAUSE AT TOP' : `${n} SEC RESET`;
    return { key: KEYS[i], label: LABELS[i], digit, seconds: explode ? 0.6 : n, text };
  });
}
