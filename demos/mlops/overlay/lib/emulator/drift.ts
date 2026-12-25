// The drift check, ported from backend/app/ml/drift.py: PSI over the training reference's value bins and
// the two-sample Kolmogorov-Smirnov test (SciPy's ks_2samp, with its exact p-value), both against the
// reference reweighted to the window's age mix, plus the share of cycles outside the operating envelope.

import { linspace, npSum, pyRound, rint, searchRight } from "./core.ts";

const EPS = 1e-4;

export interface SensorRef {
  edges: number[];
  counts: number[][];
  means: (number | null)[];
  samples: number[][];
  mean: number;
  std: number;
}
export interface Thresholds {
  psi_warn?: number;
  psi_alert?: number;
  ks_warn?: number;
  ks_alert?: number;
}
export interface Reference {
  age_edges: number[];
  sensors: Record<string, SensorRef>;
  envelope: Record<string, [number, number]>;
  thresholds?: Record<string, Thresholds>;
}

export function ageWeights(ref: Reference, cycles: ArrayLike<number>): Float64Array {
  const w = new Float64Array(ref.age_edges.length + 1);
  for (let i = 0; i < cycles.length; i++) {
    const a = searchRight(ref.age_edges, cycles[i] as number);
    w[a] = (w[a] as number) + 1;
  }
  const total = npSum(w);
  if (total) for (let i = 0; i < w.length; i++) w[i] = (w[i] as number) / total;
  return w;
}

export function expectedProps(r: SensorRef, w: Float64Array): Float64Array {
  const nb = (r.counts[0] as number[]).length;
  const cond = r.counts.map((row) => {
    const total = npSum(row);
    return row.map((c) => (total > 0 ? c / total : 0));
  });
  const ww = r.counts.map((row, a) => (npSum(row) > 0 ? (w[a] as number) : 0));
  const denom = Math.max(npSum(ww), EPS);
  const out = new Float64Array(nb);
  for (let b = 0; b < nb; b++) {
    // (ww[:, None] * cond).sum(axis=0): NumPy adds the rows one after another (not pairwise)
    let acc = 0;
    cond.forEach((row, a) => {
      const term = (ww[a] as number) * (row[b] as number);
      acc = a === 0 ? term : acc + term;
    });
    out[b] = acc / denom;
  }
  return out;
}

export function psi(edges: number[], expected: Float64Array, current: ArrayLike<number>): number {
  const counts = new Float64Array(Math.max(expected.length, edges.length + 1));
  for (let i = 0; i < current.length; i++) {
    const b = searchRight(edges, current[i] as number);
    counts[b] = (counts[b] as number) + 1;
  }
  const n = Math.max(current.length, 1);
  const terms = new Float64Array(expected.length);
  for (let b = 0; b < expected.length; b++) {
    const p = Math.max(expected[b] as number, EPS);
    const q = Math.max((counts[b] as number) / n, EPS);
    terms[b] = (q - p) * Math.log(q / p);
  }
  return npSum(terms);
}

/** The reference sample drawn per age bin in proportion to the window's age mix, then ks_2samp. */
export function ks(r: SensorRef, w: Float64Array, current: ArrayLike<number>, n = 1000): [number, number] {
  const parts: number[] = [];
  r.samples.forEach((samples, a) => {
    const k = pyRound((w[a] as number) * n, 0);
    if (k && samples.length) for (const x of linspace(0, samples.length - 1, k)) parts.push(samples[rint(x)] as number);
  });
  if (!parts.length) return [0, 1];
  return ks2samp(parts, Array.from(current));
}

/** scipy.stats.ks_2samp, two-sided, method "auto" */
export function ks2samp(a: number[], b: number[]): [number, number] {
  const d1 = Float64Array.from(a).sort();
  const d2 = Float64Array.from(b).sort();
  const n1 = d1.length;
  const n2 = d2.length;
  const v1 = linspace(0, 1, n1 + 1);
  const v2 = linspace(0, 1, n2 + 1);
  let maxS = Number.NEGATIVE_INFINITY;
  let minS = Number.POSITIVE_INFINITY;
  let i = 0;
  let j = 0;
  // the ECDFs at every pooled point: count of each sample at or below it
  while (i < n1 || j < n2) {
    const x = j >= n2 || (i < n1 && (d1[i] as number) <= (d2[j] as number)) ? (d1[i] as number) : (d2[j] as number);
    let ci = i;
    let cj = j;
    while (ci < n1 && (d1[ci] as number) <= x) ci++;
    while (cj < n2 && (d2[cj] as number) <= x) cj++;
    const diff = (v1[ci] as number) - (v2[cj] as number);
    if (diff > maxS) maxS = diff;
    if (diff < minS) minS = diff;
    i = ci;
    j = cj;
  }
  const lo = Math.min(Math.max(-minS, 0), 1);
  const d = lo > maxS ? lo : maxS;
  return [d, ksProb(d, n1, n2)];
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

function ksProb(d: number, n1: number, n2: number): number {
  const g = gcd(n1, n2);
  if (Math.max(n1, n2) <= 10000) {
    const lcm = (n1 / g) * n2;
    const h = rint(d * lcm);
    if (h === 0) return 1;
    const prob = n1 === n2 ? probOutsideSquare(n1, h) : outerProbInside(n1, n2, g, h);
    if (Number.isFinite(prob) && prob >= 0 && prob <= 1) return prob;
  }
  // asymptotic fallback (kstwo.sf); not reached by the window sizes this service compares
  const [m, n] = n1 >= n2 ? [n1, n2] : [n2, n1];
  const en = rint((m * n) / (m + n));
  return Math.min(Math.max(kolmogorovSf(d * Math.sqrt(en)), 0), 1);
}

function probOutsideSquare(n: number, h: number): number {
  let P = 0;
  let k = Math.floor(n / h);
  while (k >= 0) {
    let p1 = 1;
    for (let j = 0; j < h; j++) p1 = ((n - k * h - j) * p1) / (n + k * h + j + 1);
    P = p1 * (1 - P);
    k -= 1;
  }
  return 2 * P;
}

/** _compute_outer_prob_inside_method from SciPy's _stats_pythran.py */
function outerProbInside(m0: number, n0: number, g: number, h: number): number {
  const [m, n] = m0 < n0 ? [n0, m0] : [m0, n0];
  const mg = Math.floor(m / g);
  const ng = Math.floor(n / g);
  let minj = 0;
  let maxj = Math.min(Math.ceil(h / mg), n + 1);
  let curlen = maxj - minj;
  const lenA = Math.min(2 * maxj + 2, n + 1);
  const A = new Float64Array(lenA).fill(1);
  for (let k = minj; k < maxj; k++) A[k] = 0;
  for (let i = 1; i <= m; i++) {
    const lastminj = minj;
    const lastlen = curlen;
    minj = Math.max(Math.floor((ng * i - h) / mg) + 1, 0);
    minj = Math.min(minj, n);
    maxj = Math.min(Math.ceil((ng * i + h) / mg), n + 1);
    if (maxj <= minj) return 1;
    let val = minj === 0 ? 0 : 1;
    for (let jj = 0; jj < maxj - minj; jj++) {
      const jv = jj + minj;
      val = ((A[jj + minj - lastminj] as number) * i + val * jv) / (i + jv);
      A[jj] = val;
    }
    curlen = maxj - minj;
    if (lastlen > curlen) for (let k = maxj - minj; k < maxj - minj + (lastlen - curlen); k++) A[k] = 1;
  }
  return A[maxj - minj - 1] as number;
}

/** Kolmogorov's limiting survival function */
function kolmogorovSf(x: number): number {
  if (x <= 0) return 1;
  let s = 0;
  for (let k = 1; k < 100; k++) s += (k % 2 ? 1 : -1) * Math.exp(-2 * k * k * x * x);
  return 2 * s;
}

export interface Window {
  /** per row: settings 1..3 */
  settings: number[][];
  cycle: ArrayLike<number>;
  /** normalised sensor values by name */
  norm: Record<string, ArrayLike<number>>;
}

export interface SensorReport {
  sensor: string;
  psi: number;
  ks: number;
  ks_p: number;
  mean_shift: number;
  status: "ok" | "warn" | "alert";
  psi_warn: number;
  psi_alert: number;
}

export function outsideEnvelope(ref: Reference, settings: number[][]): number {
  if (!settings.length) return 0;
  const names = Object.keys(ref.envelope);
  const bad = new Float64Array(settings.length);
  settings.forEach((row, i) => {
    names.forEach((c) => {
      const [lo, hi] = ref.envelope[c] as [number, number];
      const v = row[Number(c.slice(-1)) - 1] as number;
      if (v < lo || v > hi) bad[i] = 1;
    });
  });
  return npSum(bad) / settings.length;
}

export function compare(
  ref: Reference,
  win: Window,
  opts: { psi_warn: number; psi_alert: number; ks_alpha: number; envelope_alert: number },
) {
  const sensors: SensorReport[] = [];
  const w = ageWeights(ref, win.cycle);
  for (const [s, r] of Object.entries(ref.sensors)) {
    const v = win.norm[s];
    if (!v) continue;
    const p = psi(r.edges, expectedProps(r, w), v);
    const [stat, pval] = ks(r, w, v);
    const ww = r.means.map((m, a) => (m !== null ? (w[a] as number) : 0));
    const prod = r.means.map((m, a) => (ww[a] as number) * (m ?? 0));
    const expectedMean = npSum(prod) / Math.max(npSum(ww), EPS);
    const t = ref.thresholds?.[s];
    const warnAt = Math.max(opts.psi_warn, t?.psi_warn ?? 0);
    const alertAt = Math.max(opts.psi_alert, t?.psi_alert ?? 0);
    const ksWarnAt = t?.ks_warn ?? 1;
    const ksAlertAt = t?.ks_alert ?? 1;
    let status: SensorReport["status"];
    if (p >= alertAt || stat >= ksAlertAt * 1.25) status = "alert";
    else if (p >= warnAt || stat >= ksWarnAt || (!t && pval < opts.ks_alpha)) status = "warn";
    else status = "ok";
    sensors.push({
      sensor: s,
      psi: pyRound(p, 4),
      ks: pyRound(stat, 4),
      ks_p: pval,
      mean_shift: pyRound(npSum(v) / v.length - expectedMean, 3),
      status,
      psi_warn: pyRound(warnAt, 4),
      psi_alert: pyRound(alertAt, 4),
    });
  }
  const env = outsideEnvelope(ref, win.settings);
  const worst = sensors.reduce((m, x) => Math.max(m, x.psi), 0);
  const nAlert = sensors.filter((x) => x.status === "alert").length;
  const status =
    env >= opts.envelope_alert || nAlert ? "alert" : sensors.some((x) => x.status === "warn") ? "warn" : "ok";
  return {
    status,
    rows: win.settings.length,
    outside_envelope: pyRound(env, 4),
    max_psi: worst,
    alerting_sensors: nAlert,
    // Python's sorted is stable
    sensors: sensors.map((x, i) => [x, i] as const).sort((a, b) => b[0].psi - a[0].psi || a[1] - b[1]).map(([x]) => x),
  };
}
