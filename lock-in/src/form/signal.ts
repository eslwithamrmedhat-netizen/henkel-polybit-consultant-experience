/** Signal helpers: gap filling, zero-phase Butterworth low-pass, derivatives, robust stats. */

export function percentile(values: number[], p: number): number {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const i = (v.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

export const median = (v: number[]) => percentile(v, 0.5);

export function mean(v: number[]): number {
  const f = v.filter((x) => Number.isFinite(x));
  return f.length ? f.reduce((s, x) => s + x, 0) / f.length : NaN;
}

/** Linear interpolation over NaN gaps no longer than `maxGap` samples. */
export function fillGaps(x: number[], maxGap: number): number[] {
  const out = x.slice();
  let i = 0;
  while (i < out.length) {
    if (Number.isFinite(out[i])) {
      i++;
      continue;
    }
    const start = i;
    while (i < out.length && !Number.isFinite(out[i])) i++;
    const end = i; // first finite after gap (or length)
    const len = end - start;
    if (start > 0 && end < out.length && len <= maxGap) {
      const a = out[start - 1];
      const b = out[end];
      for (let k = start; k < end; k++) out[k] = a + ((b - a) * (k - start + 1)) / (len + 1);
    }
  }
  return out;
}

function butter2(fc: number, fs: number) {
  const K = Math.tan((Math.PI * fc) / fs);
  const norm = 1 / (1 + Math.SQRT2 * K + K * K);
  const b0 = K * K * norm;
  return { b0, b1: 2 * b0, b2: b0, a1: 2 * (K * K - 1) * norm, a2: (1 - Math.SQRT2 * K + K * K) * norm };
}

function pass(x: number[], c: ReturnType<typeof butter2>): number[] {
  const y = new Array<number>(x.length);
  let x1 = x[0];
  let x2 = x[0];
  let y1 = x[0];
  let y2 = x[0];
  for (let n = 0; n < x.length; n++) {
    const v = c.b0 * x[n] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x[n];
    y2 = y1;
    y1 = v;
    y[n] = v;
  }
  return y;
}

/**
 * Zero-phase 4th-order Butterworth low-pass (a 2nd-order filter run forwards and backwards),
 * the standard filter for human-movement data. The cutoff is corrected for the double pass
 * (Winter). Runs of finite samples are filtered separately; NaNs are kept.
 */
export function lowpass(x: number[], fs: number, cutoff = 6): number[] {
  const fc = Math.min(cutoff / 0.802, fs * 0.45);
  const c = butter2(fc, fs);
  const out = x.slice();
  let i = 0;
  while (i < x.length) {
    if (!Number.isFinite(x[i])) {
      i++;
      continue;
    }
    const s = i;
    while (i < x.length && Number.isFinite(x[i])) i++;
    const run = x.slice(s, i);
    if (run.length < 6) continue;
    const pad = Math.min(run.length - 1, Math.round((fs / fc) * 3));
    const head = Array.from({ length: pad }, (_, k) => 2 * run[0] - run[pad - k]);
    const tail = Array.from({ length: pad }, (_, k) => 2 * run[run.length - 1] - run[run.length - 2 - k]);
    const ext = [...head, ...run, ...tail];
    const f = pass(pass(ext, c).reverse(), c).reverse();
    for (let k = 0; k < run.length; k++) out[s + k] = f[pad + k];
  }
  return out;
}

/** Central-difference derivative (units per second). */
export function derivative(x: number[], fs: number): number[] {
  const d = new Array<number>(x.length).fill(NaN);
  for (let i = 0; i < x.length; i++) {
    const a = x[Math.max(0, i - 1)];
    const b = x[Math.min(x.length - 1, i + 1)];
    const span = Math.min(x.length - 1, i + 1) - Math.max(0, i - 1);
    if (Number.isFinite(a) && Number.isFinite(b) && span > 0) d[i] = ((b - a) * fs) / span;
  }
  return d;
}

/** Least-squares line; returns slope, intercept and r². */
export function linearFit(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  const r2 = sxx && syy ? (sxy * sxy) / (sxx * syy) : 0;
  return { slope, intercept: my - slope * mx, r2 };
}

/** Angle ABC in degrees for 2D or 3D points. */
export function angle(a: number[], b: number[], c: number[]): number {
  const u = a.map((v, i) => v - b[i]);
  const w = c.map((v, i) => v - b[i]);
  const dot = u.reduce((s, v, i) => s + v * w[i], 0);
  const nu = Math.hypot(...u);
  const nw = Math.hypot(...w);
  if (!nu || !nw) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, dot / (nu * nw)))) * 180) / Math.PI;
}
