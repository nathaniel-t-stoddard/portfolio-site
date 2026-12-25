// The serving half of the model bundles, ported from backend/app/ml/features.py and bundle.py: the
// preprocessor (operating regimes, per-regime standardisation), the tabular features (rolling means,
// spread and slopes from cumulative sums over the whole frame, as NumPy computes them, so every
// rounding matches), the CNN's windows, and the three model kinds. LightGBM is read from its model
// text and walked tree by tree, with TreeSHAP for "why this estimate"; the CNN runs its five layers
// from the weights in its ONNX file.

export const SETTINGS = ["setting1", "setting2", "setting3"] as const;
export const SENSORS = Array.from({ length: 21 }, (_, i) => `s${i + 1}`);
const MEAN_WINDOWS = [5, 15, 30];
const STD_WINDOW = 15;
const SLOPE_WINDOWS = [15, 30];
export const CNN_WINDOW = 30;

/** One cycle's raw reading: settings then s1..s21. */
export interface Raw {
  unit: number;
  cycle: number;
  /** setting1..3, s1..s21 */
  v: ArrayLike<number>;
}

export interface PreprocessorDict {
  sensors: string[];
  centers: number[][];
  scales: number[];
  mean: Record<string, number[]>;
  std: Record<string, number[]>;
}

/** Rows sorted by unit then cycle, with each kept sensor standardised within its regime. */
export interface Norm {
  unit: Int32Array;
  cycle: Float64Array;
  regime: Int32Array;
  /** per kept sensor, one value per row */
  x: Float64Array[];
  /** row -> index into the raw rows given */
  from: Int32Array;
}

export class Preprocessor {
  readonly sensors: string[];
  private readonly idx: number[];
  constructor(readonly d: PreprocessorDict) {
    this.sensors = d.sensors;
    this.idx = d.sensors.map((s) => 3 + SENSORS.indexOf(s));
  }
  get nRegimes(): number {
    return this.d.centers.length;
  }
  regime(v: ArrayLike<number>): number {
    const { centers, scales } = this.d;
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    for (let r = 0; r < centers.length; r++) {
      const c = centers[r] as number[];
      let dist = 0;
      for (let k = 0; k < 3; k++) {
        const diff = (v[k] as number) / (scales[k] as number) - (c[k] as number) / (scales[k] as number);
        dist += diff * diff;
      }
      if (dist < bestD) {
        bestD = dist;
        best = r;
      }
    }
    return best;
  }
  /** Preprocessor.normalise: a stable sort by unit and cycle, then (value - mean) / std per regime. */
  normalise(rows: Raw[]): Norm {
    const order = rows.map((_, i) => i);
    order.sort((a, b) => {
      const x = rows[a] as Raw;
      const y = rows[b] as Raw;
      return x.unit - y.unit || x.cycle - y.cycle || a - b;
    });
    const n = rows.length;
    const out: Norm = {
      unit: new Int32Array(n),
      cycle: new Float64Array(n),
      regime: new Int32Array(n),
      x: this.sensors.map(() => new Float64Array(n)),
      from: Int32Array.from(order),
    };
    order.forEach((src, i) => {
      const r = rows[src] as Raw;
      out.unit[i] = r.unit;
      out.cycle[i] = r.cycle;
      const g = this.regime(r.v);
      out.regime[i] = g;
      this.sensors.forEach((s, k) => {
        const m = (this.d.mean[s] as number[])[g] as number;
        const sd = (this.d.std[s] as number[])[g] as number;
        (out.x[k] as Float64Array)[i] = ((r.v[this.idx[k] as number] as number) - m) / sd;
      });
    });
    return out;
  }
}

export function featureNames(sensors: string[], nRegimes: number): string[] {
  const names = ["cycle"];
  if (nRegimes > 1) for (let r = 0; r < nRegimes; r++) names.push(`regime${r}_share`);
  for (const s of sensors) {
    names.push(s, ...MEAN_WINDOWS.map((w) => `${s}_mean${w}`), `${s}_std${STD_WINDOW}`);
    names.push(...SLOPE_WINDOWS.map((w) => `${s}_slope${w}`));
  }
  return names;
}

/** Position of each row within its engine. */
function positions(unit: Int32Array): Int32Array {
  const pos = new Int32Array(unit.length);
  for (let i = 1; i < unit.length; i++) pos[i] = unit[i] === unit[i - 1] ? (pos[i - 1] as number) + 1 : 0;
  return pos;
}
function cumsum(v: Float64Array): Float64Array {
  const cs = new Float64Array(v.length);
  let acc = 0;
  for (let i = 0; i < v.length; i++) {
    acc += v[i] as number;
    cs[i] = acc;
  }
  return cs;
}
/** _window_sums at one row: the cumulative sum minus the sum w rows back (or before the engine began). */
function windowAt(cs: Float64Array, pos: Int32Array, i: number, w: number): [number, number] {
  const p = pos[i] as number;
  let back: number;
  if (p >= w) back = cs[i - w] as number;
  else {
    const first = i - p;
    back = first > 0 ? (cs[first - 1] as number) : 0;
  }
  return [(cs[i] as number) - back, Math.min(p + 1, w)];
}

/**
 * tabular() for the given rows of a normalised frame (default: every row). The cumulative sums run over
 * the whole frame, as in NumPy, so a row's features come out bit for bit the same as the server's.
 */
export function tabular(norm: Norm, sensors: string[], nRegimes: number, rows?: number[]): Float64Array[] {
  const n = norm.unit.length;
  const pick = rows ?? Array.from({ length: n }, (_, i) => i);
  const pos = positions(norm.unit);
  const t = norm.cycle;
  const nf = featureNames(sensors, nRegimes).length;
  const out = pick.map(() => new Float64Array(nf));
  const csT = cumsum(t);
  const tt = new Float64Array(n);
  for (let i = 0; i < n; i++) tt[i] = (t[i] as number) * (t[i] as number);
  const csTT = cumsum(tt);
  let f = 0;
  pick.forEach((i, k) => {
    (out[k] as Float64Array)[0] = t[i] as number;
  });
  f = 1;
  if (nRegimes > 1) {
    for (let r = 0; r < nRegimes; r++) {
      const hit = new Float64Array(n);
      for (let i = 0; i < n; i++) hit[i] = norm.regime[i] === r ? 1 : 0;
      const cs = cumsum(hit);
      pick.forEach((i, k) => {
        const [hits] = windowAt(cs, pos, i, n + 1);
        (out[k] as Float64Array)[f] = hits / (t[i] as number);
      });
      f++;
    }
  }
  const xt = new Float64Array(n);
  const xx = new Float64Array(n);
  sensors.forEach((_s, si) => {
    const x = norm.x[si] as Float64Array;
    for (let i = 0; i < n; i++) {
      xx[i] = (x[i] as number) * (x[i] as number);
      xt[i] = (x[i] as number) * (t[i] as number);
    }
    const csX = cumsum(x);
    const csXX = cumsum(xx);
    const csXT = cumsum(xt);
    pick.forEach((i, k) => {
      const row = out[k] as Float64Array;
      let c = f;
      row[c++] = x[i] as number;
      for (const w of MEAN_WINDOWS) {
        const [sx, m] = windowAt(csX, pos, i, w);
        row[c++] = sx / m;
      }
      {
        const [sx, m] = windowAt(csX, pos, i, STD_WINDOW);
        const [sxx] = windowAt(csXX, pos, i, STD_WINDOW);
        const v = (sxx - (sx * sx) / m) / (m - 1);
        row[c++] = m >= 2 ? Math.sqrt(Math.max(v, 0)) : 0;
      }
      for (const w of SLOPE_WINDOWS) {
        const [sx, m] = windowAt(csX, pos, i, w);
        const [sxt] = windowAt(csXT, pos, i, w);
        const [st] = windowAt(csT, pos, i, w);
        const [stt] = windowAt(csTT, pos, i, w);
        const mx = sx / m;
        const mt = st / m;
        const v = stt / m - mt * mt;
        const slope = (sxt / m - mx * mt) / v;
        row[c++] = m >= 2 && v > 1e-9 ? slope : 0;
      }
    });
    f += 1 + MEAN_WINDOWS.length + 1 + SLOPE_WINDOWS.length;
  });
  return out;
}

/** The CNN's input for row i: the 30 cycles ending there, padded at the start with the engine's first. */
export function windowFor(norm: Norm, i: number): Float32Array {
  const pos = norm.unit;
  let start = i;
  while (start > 0 && pos[start - 1] === pos[i]) start--;
  const ns = norm.x.length;
  const out = new Float32Array(CNN_WINDOW * ns);
  for (let r = 0; r < CNN_WINDOW; r++) {
    const src = Math.max(start, i - (CNN_WINDOW - 1) + r);
    for (let s = 0; s < ns; s++) out[r * ns + s] = (norm.x[s] as Float64Array)[src] as number;
  }
  return out;
}

/** Rows the CNN scores, in features.windows order: an engine with 30+ cycles gives cycles 30.. then 1..29;
 * a shorter engine gives only its last row. */
export function windowRows(norm: Norm): number[] {
  const rows: number[] = [];
  const n = norm.unit.length;
  let start = 0;
  for (let i = 0; i <= n; i++) {
    if (i === n || (i > start && norm.unit[i] !== norm.unit[start])) {
      const len = i - start;
      if (len >= CNN_WINDOW) {
        for (let k = start + CNN_WINDOW - 1; k < i; k++) rows.push(k);
        for (let k = start; k < start + CNN_WINDOW - 1; k++) rows.push(k);
      } else rows.push(i - 1);
      start = i;
    }
  }
  return rows;
}

// --------------------------------------------------------------------------- LightGBM
interface Tree {
  numLeaves: number;
  splitFeature: Int32Array;
  threshold: Float64Array;
  decisionType: Int32Array;
  left: Int32Array;
  right: Int32Array;
  leafValue: Float64Array;
  leafCount: Float64Array;
  internalCount: Float64Array;
  maxDepth: number;
}

function numbers(line: string | undefined): number[] {
  return line ? line.split(" ").map(Number) : [];
}

export class LightGbm {
  readonly trees: Tree[] = [];
  constructor(text: string) {
    const blocks = text.split(/\n(?=Tree=)/);
    for (const block of blocks) {
      if (!block.startsWith("Tree=")) continue;
      const kv = new Map<string, string>();
      for (const line of block.split("\n")) {
        if (line.startsWith("end of trees")) break;
        const eq = line.indexOf("=");
        if (eq > 0) kv.set(line.slice(0, eq), line.slice(eq + 1));
      }
      const numLeaves = Number(kv.get("num_leaves"));
      const tree: Tree = {
        numLeaves,
        splitFeature: Int32Array.from(numbers(kv.get("split_feature"))),
        threshold: Float64Array.from(numbers(kv.get("threshold"))),
        decisionType: Int32Array.from(numbers(kv.get("decision_type"))),
        left: Int32Array.from(numbers(kv.get("left_child"))),
        right: Int32Array.from(numbers(kv.get("right_child"))),
        leafValue: Float64Array.from(numbers(kv.get("leaf_value"))),
        leafCount: Float64Array.from(numbers(kv.get("leaf_count"))),
        internalCount: Float64Array.from(numbers(kv.get("internal_count"))),
        maxDepth: 0,
      };
      const depth = (node: number): number => (node < 0 ? 0 : 1 + Math.max(depth(tree.left[node] as number), depth(tree.right[node] as number)));
      tree.maxDepth = numLeaves > 1 ? depth(0) : 0;
      this.trees.push(tree);
    }
  }

  private decision(tree: Tree, node: number, fval: number): number {
    const dt = tree.decisionType[node] as number;
    const missing = (dt >> 2) & 3;
    let v = fval;
    if (Number.isNaN(v) && missing !== 2) v = 0;
    const defaultLeft = (dt & 2) !== 0;
    if ((missing === 1 && Math.abs(v) <= 1e-35) || (missing === 2 && Number.isNaN(v)))
      return defaultLeft ? (tree.left[node] as number) : (tree.right[node] as number);
    return v <= (tree.threshold[node] as number) ? (tree.left[node] as number) : (tree.right[node] as number);
  }

  private leaf(tree: Tree, x: ArrayLike<number>): number {
    if (tree.numLeaves <= 1) return 0;
    let node = 0;
    while (node >= 0) node = this.decision(tree, node, x[tree.splitFeature[node] as number] as number);
    return ~node;
  }

  /** booster.predict for one row: the leaf values summed tree by tree */
  predict(x: ArrayLike<number>): number {
    let out = 0;
    for (const tree of this.trees) out += tree.leafValue[this.leaf(tree, x)] as number;
    return out;
  }

  /** booster.predict(pred_contrib=True) for one row: SHAP value per feature, then the expected value. */
  contrib(x: ArrayLike<number>, nFeatures: number): Float64Array {
    const phi = new Float64Array(nFeatures + 1);
    for (const tree of this.trees) {
      phi[nFeatures] = (phi[nFeatures] as number) + expectedValue(tree);
      if (tree.numLeaves > 1) {
        const maxLen = tree.maxDepth + 1;
        const path = newPath((maxLen * (maxLen + 1)) / 2);
        this.shap(tree, x, phi, 0, 0, path, 0, 1, 1, -1);
      }
    }
    return phi;
  }

  /** Tree::TreeSHAP from LightGBM's tree.cpp */
  private shap(
    tree: Tree,
    x: ArrayLike<number>,
    phi: Float64Array,
    node: number,
    depthIn: number,
    parent: Path,
    offset: number,
    zero: number,
    one: number,
    feature: number,
  ): void {
    let depth = depthIn;
    const at = offset + depth;
    if (depth > 0) parent.copy(offset, at, depth);
    extendPath(parent, at, depth, zero, one, feature);
    if (node < 0) {
      for (let i = 1; i <= depth; i++) {
        const w = unwoundPathSum(parent, at, depth, i);
        phi[parent.feature[at + i] as number] =
          (phi[parent.feature[at + i] as number] as number) +
          w * ((parent.one[at + i] as number) - (parent.zero[at + i] as number)) * (tree.leafValue[~node] as number);
      }
      return;
    }
    const split = tree.splitFeature[node] as number;
    const hot = this.decision(tree, node, x[split] as number);
    const cold = hot === tree.left[node] ? (tree.right[node] as number) : (tree.left[node] as number);
    const count = (n: number) => (n >= 0 ? (tree.internalCount[n] as number) : (tree.leafCount[~n] as number));
    const w = count(node);
    const hotZero = count(hot) / w;
    const coldZero = count(cold) / w;
    let inZero = 1;
    let inOne = 1;
    let pathIndex = 0;
    for (; pathIndex <= depth; pathIndex++) if (parent.feature[at + pathIndex] === split) break;
    if (pathIndex !== depth + 1) {
      inZero = parent.zero[at + pathIndex] as number;
      inOne = parent.one[at + pathIndex] as number;
      unwindPath(parent, at, depth, pathIndex);
      depth -= 1;
    }
    this.shap(tree, x, phi, hot, depth + 1, parent, at, hotZero * inZero, inOne, split);
    this.shap(tree, x, phi, cold, depth + 1, parent, at, coldZero * inZero, 0, split);
  }
}

function expectedValue(tree: Tree): number {
  if (tree.numLeaves <= 1) return tree.leafValue[0] as number;
  const total = tree.internalCount[0] as number;
  let v = 0;
  for (let i = 0; i < tree.numLeaves; i++) v += ((tree.leafCount[i] as number) / total) * (tree.leafValue[i] as number);
  return v;
}

interface Path {
  feature: Int32Array;
  zero: Float64Array;
  one: Float64Array;
  pweight: Float64Array;
  copy(from: number, to: number, n: number): void;
}
function newPath(n: number): Path {
  const p = {
    feature: new Int32Array(n),
    zero: new Float64Array(n),
    one: new Float64Array(n),
    pweight: new Float64Array(n),
    copy(from: number, to: number, len: number) {
      p.feature.copyWithin(to, from, from + len);
      p.zero.copyWithin(to, from, from + len);
      p.one.copyWithin(to, from, from + len);
      p.pweight.copyWithin(to, from, from + len);
    },
  };
  return p;
}
function extendPath(p: Path, at: number, depth: number, zero: number, one: number, feature: number): void {
  p.feature[at + depth] = feature;
  p.zero[at + depth] = zero;
  p.one[at + depth] = one;
  p.pweight[at + depth] = depth === 0 ? 1 : 0;
  for (let i = depth - 1; i >= 0; i--) {
    p.pweight[at + i + 1] = (p.pweight[at + i + 1] as number) + (one * (p.pweight[at + i] as number) * (i + 1)) / (depth + 1);
    p.pweight[at + i] = (zero * (p.pweight[at + i] as number) * (depth - i)) / (depth + 1);
  }
}
function unwindPath(p: Path, at: number, depth: number, index: number): void {
  const one = p.one[at + index] as number;
  const zero = p.zero[at + index] as number;
  let next = p.pweight[at + depth] as number;
  for (let i = depth - 1; i >= 0; i--) {
    if (one !== 0) {
      const tmp = p.pweight[at + i] as number;
      p.pweight[at + i] = (next * (depth + 1)) / ((i + 1) * one);
      next = tmp - ((p.pweight[at + i] as number) * zero * (depth - i)) / (depth + 1);
    } else {
      p.pweight[at + i] = ((p.pweight[at + i] as number) * (depth + 1)) / (zero * (depth - i));
    }
  }
  for (let i = index; i < depth; i++) {
    p.feature[at + i] = p.feature[at + i + 1] as number;
    p.zero[at + i] = p.zero[at + i + 1] as number;
    p.one[at + i] = p.one[at + i + 1] as number;
  }
}
function unwoundPathSum(p: Path, at: number, depth: number, index: number): number {
  const one = p.one[at + index] as number;
  const zero = p.zero[at + index] as number;
  let next = p.pweight[at + depth] as number;
  let total = 0;
  for (let i = depth - 1; i >= 0; i--) {
    if (one !== 0) {
      const tmp = (next * (depth + 1)) / ((i + 1) * one);
      total += tmp;
      next = (p.pweight[at + i] as number) - tmp * zero * ((depth - i) / (depth + 1));
    } else {
      total += (p.pweight[at + i] as number) / zero / ((depth - i) / (depth + 1));
    }
  }
  return total;
}

// --------------------------------------------------------------------------- the CNN
interface Tensor {
  shape: number[];
  values: ArrayLike<number>;
}

export class Cnn {
  private readonly w: Record<string, Float32Array>;
  constructor(
    weights: Record<string, Tensor>,
    readonly scale: number,
  ) {
    this.w = Object.fromEntries(Object.entries(weights).map(([k, t]) => [k, Float32Array.from(t.values as ArrayLike<number>)]));
  }

  private conv(x: Float64Array, cin: number, len: number, name: string, k: number): Float64Array {
    const wt = this.w[`${name}.weight`] as Float32Array;
    const b = this.w[`${name}.bias`] as Float32Array;
    const cout = b.length;
    const pad = (k - 1) / 2;
    const out = new Float64Array(cout * len);
    for (let o = 0; o < cout; o++) {
      for (let t = 0; t < len; t++) {
        let acc = b[o] as number;
        for (let c = 0; c < cin; c++) {
          const wb = (o * cin + c) * k;
          const xb = c * len;
          for (let j = 0; j < k; j++) {
            const tt = t + j - pad;
            if (tt >= 0 && tt < len) acc += (wt[wb + j] as number) * (x[xb + tt] as number);
          }
        }
        out[o * len + t] = acc > 0 ? acc : 0;
      }
    }
    return out;
  }

  /** RulCNN.forward for one (window x sensors) input */
  predict(win: Float32Array, nSensors: number): number {
    const len = CNN_WINDOW;
    const x = new Float64Array(nSensors * len);
    for (let t = 0; t < len; t++) for (let s = 0; s < nSensors; s++) x[s * len + t] = win[t * nSensors + s] as number;
    const c1 = this.conv(x, nSensors, len, "conv.0", 5);
    const c2 = this.conv(c1, 32, len, "conv.2", 5);
    const c3 = this.conv(c2, 64, len, "conv.4", 3);
    const w1 = this.w["head.1.weight"] as Float32Array;
    const b1 = this.w["head.1.bias"] as Float32Array;
    const hidden = new Float64Array(b1.length);
    for (let o = 0; o < b1.length; o++) {
      let acc = b1[o] as number;
      const base = o * c3.length;
      for (let i = 0; i < c3.length; i++) acc += (w1[base + i] as number) * (c3[i] as number);
      hidden[o] = acc > 0 ? acc : 0;
    }
    const w2 = this.w["head.4.weight"] as Float32Array;
    let y = (this.w["head.4.bias"] as Float32Array)[0] as number;
    for (let i = 0; i < hidden.length; i++) y += (w2[i] as number) * (hidden[i] as number);
    return Math.fround(Math.fround(y) * this.scale);
  }
}
