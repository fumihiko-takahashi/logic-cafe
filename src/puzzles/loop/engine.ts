// ループ（スリザーリンク系）のエンジン。
// 盤面は rows × cols のマス。点と点を結ぶ辺に線を引き、1 本の輪を作る。マスの数字は、そのマスを囲む線の数。
//
// 辺の番号：横の辺 h(r, c) = r * cols + c（r = 0..rows, c = 0..cols-1）、
//           縦の辺 v(r, c) = H + r * (cols + 1) + c（r = 0..rows-1, c = 0..cols）。H は横の辺の数。
// 辺の状態：-1 = 未定、0 = 線なし（×）、1 = 線あり。
//
// 解き方（solve）は人が使う推論だけで進める。推論だけで最後まで解ければ、答えは 1 つに決まる。
//   基本：マスの数字・点の線の数（0 か 2）・小さな輪を作らない
//   仮置き：ある辺に線を引く（引かない）と仮定して基本の推論を進め、矛盾が出たら逆に決まる
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Loop {
  rows: number;
  cols: number;
  /** マスの数字（行優先）。null = 数字なし */
  clues: (number | null)[];
  /** 答えの辺（1 = 線あり） */
  solution: number[];
}

export type Level = 'basic' | 'trial';

export interface Step {
  edge: number;
  value: 0 | 1;
  reason: 'cell' | 'vertex' | 'loop' | 'trial';
  /** reason が cell のときのマス */
  cell?: number;
  /** reason が vertex のときの点 */
  vertex?: number;
}

// ---------- 盤面の形（大きさごとにキャッシュ） ----------
export interface Layout {
  rows: number;
  cols: number;
  H: number;
  edges: number;
  cellEdges: number[][];
  vertEdges: number[][];
  edgeVerts: [number, number][];
  edgeCells: number[][];
  /** 推論用の平たい表（-1 で埋めた 4 枠・2 枠）と作業領域 */
  vE: Int16Array;
  cE: Int16Array;
  eV: Int16Array;
  eC: Int16Array;
  scratch: { cellQ: Int16Array; vertQ: Int16Array; inCellQ: Uint8Array; inVertQ: Uint8Array; deg: Uint8Array; seen: Uint8Array };
}

function flat(lists: number[][], width: number): Int16Array {
  const out = new Int16Array(lists.length * width).fill(-1);
  lists.forEach((l, i) => l.forEach((x, k) => (out[i * width + k] = x)));
  return out;
}

const layouts = new Map<string, Layout>();

export function layout(rows: number, cols: number): Layout {
  const key = `${rows}x${cols}`;
  const hit = layouts.get(key);
  if (hit) return hit;
  const H = (rows + 1) * cols;
  const edges = H + rows * (cols + 1);
  const h = (r: number, c: number) => r * cols + c;
  const v = (r: number, c: number) => H + r * (cols + 1) + c;
  const vid = (r: number, c: number) => r * (cols + 1) + c;
  const cellEdges: number[][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cellEdges.push([h(r, c), h(r + 1, c), v(r, c), v(r, c + 1)]);
  const vertEdges: number[][] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const es: number[] = [];
      if (r > 0) es.push(v(r - 1, c));
      if (r < rows) es.push(v(r, c));
      if (c > 0) es.push(h(r, c - 1));
      if (c < cols) es.push(h(r, c));
      vertEdges.push(es);
    }
  const edgeVerts: [number, number][] = [];
  const edgeCells: number[][] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c < cols; c++) {
      edgeVerts.push([vid(r, c), vid(r, c + 1)]);
      const cs: number[] = [];
      if (r > 0) cs.push((r - 1) * cols + c);
      if (r < rows) cs.push(r * cols + c);
      edgeCells.push(cs);
    }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c <= cols; c++) {
      edgeVerts.push([vid(r, c), vid(r + 1, c)]);
      const cs: number[] = [];
      if (c > 0) cs.push(r * cols + c - 1);
      if (c < cols) cs.push(r * cols + c);
      edgeCells.push(cs);
    }
  const nc = cellEdges.length, nv = vertEdges.length;
  const L: Layout = {
    rows, cols, H, edges, cellEdges, vertEdges, edgeVerts, edgeCells,
    vE: flat(vertEdges, 4), cE: flat(cellEdges, 4), eV: flat(edgeVerts, 2), eC: flat(edgeCells, 2),
    scratch: {
      cellQ: new Int16Array(nc), vertQ: new Int16Array(nv), inCellQ: new Uint8Array(nc), inVertQ: new Uint8Array(nv),
      deg: new Uint8Array(nv), seen: new Uint8Array(nv),
    },
  };
  layouts.set(key, L);
  return L;
}

/** 辺が横向きか。横なら [r, c]（上から r 本目の線の c 番目）、縦なら [r, c] を返す */
export function edgePos(L: Layout, e: number): { horizontal: boolean; r: number; c: number } {
  if (e < L.H) return { horizontal: true, r: Math.floor(e / L.cols), c: e % L.cols };
  const k = e - L.H;
  return { horizontal: false, r: Math.floor(k / (L.cols + 1)), c: k % (L.cols + 1) };
}

// ---------- 推論 ----------
type State = Int8Array;

/**
 * 基本の推論を、決まる辺がなくなるまで繰り返す。矛盾が出たら false。
 * dirty を渡すと、その辺のまわりだけから調べ始める（仮置きを速くするため）
 */
function propagate(L: Layout, clues: (number | null)[], s: State, dirty?: number[]): boolean {
  const { cellQ, vertQ, inCellQ, inVertQ } = L.scratch;
  const { cE, vE, eV, eC } = L;
  const nc = L.cellEdges.length, nv = L.vertEdges.length;
  let cn = 0, vn = 0;
  inCellQ.fill(0);
  inVertQ.fill(0);
  const touch = (e: number) => {
    for (let k = e * 2; k < e * 2 + 2; k++) {
      const c = eC[k];
      if (c >= 0 && !inCellQ[c]) { inCellQ[c] = 1; cellQ[cn++] = c; }
      const v = eV[k];
      if (!inVertQ[v]) { inVertQ[v] = 1; vertQ[vn++] = v; }
    }
  };
  // 輪の判定は線が増えたときだけでよい（線なしが増えても、つながりは変わらない）
  let onAdded = !dirty || dirty.some((e) => s[e] === 1);
  if (dirty) dirty.forEach(touch);
  else {
    for (let c = 0; c < nc; c++) { inCellQ[c] = 1; cellQ[cn++] = c; }
    for (let v = 0; v < nv; v++) { inVertQ[v] = 1; vertQ[vn++] = v; }
  }
  const set = (e: number, val: 0 | 1) => { s[e] = val; if (val) onAdded = true; touch(e); };

  for (;;) {
    while (cn || vn) {
      while (cn) {
        const c = cellQ[--cn];
        inCellQ[c] = 0;
        const n = clues[c];
        if (n == null) continue;
        let on = 0, unk = 0;
        for (let k = c * 4; k < c * 4 + 4; k++) { const x = s[cE[k]]; if (x === 1) on++; else if (x < 0) unk++; }
        if (on > n || on + unk < n) return false;
        if (!unk) continue;
        if (on === n) { for (let k = c * 4; k < c * 4 + 4; k++) if (s[cE[k]] < 0) set(cE[k], 0); }
        else if (on + unk === n) { for (let k = c * 4; k < c * 4 + 4; k++) if (s[cE[k]] < 0) set(cE[k], 1); }
      }
      while (vn) {
        const v = vertQ[--vn];
        inVertQ[v] = 0;
        let on = 0, unk = 0;
        for (let k = v * 4; k < v * 4 + 4; k++) { const e = vE[k]; if (e < 0) break; const x = s[e]; if (x === 1) on++; else if (x < 0) unk++; }
        if (on > 2 || (on === 1 && unk === 0)) return false;
        if (!unk) continue;
        if (on === 2 || (on === 0 && unk === 1)) { for (let k = v * 4; k < v * 4 + 4; k++) { const e = vE[k]; if (e < 0) break; if (s[e] < 0) set(e, 0); } }
        else if (on === 1 && unk === 1) { for (let k = v * 4; k < v * 4 + 4; k++) { const e = vE[k]; if (e < 0) break; if (s[e] < 0) set(e, 1); } }
      }
    }
    if (!onAdded) return true;
    onAdded = false;
    const r = loopRule(L, clues, s);
    if (r === false) return false;
    if (r.length === 0) return true;
    for (const e of r) set(e, 0);
  }
}

/**
 * 線のつながりを調べる。線の切れ端（道）をたどって両端を求め、
 * 両端を結ぶと完成前に輪が閉じてしまう未定の辺を返す。輪が他の線と共存していれば false。
 * 呼ぶ前に、どの点も線が 2 本以下であること（点の推論）が済んでいること
 */
function loopRule(L: Layout, clues: (number | null)[], s: State): number[] | false {
  const { vE, eV } = L;
  const { deg, seen } = L.scratch;
  const nv = L.vertEdges.length;
  let total2 = 0;
  for (let v = 0; v < nv; v++) {
    let d = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) { const e = vE[k]; if (e < 0) break; if (s[e] === 1) d++; }
    deg[v] = d;
    total2 += d;
  }
  const total = total2 / 2;
  if (!total) return [];
  const other = (e: number, v: number) => (eV[e * 2] === v ? eV[e * 2 + 1] : eV[e * 2]);
  /** v から線をたどった先（反対側の端、または v に戻ったら v）。長さは walkLen に入る */
  let walkLen = 0;
  const walk = (v: number): number => {
    let prev = -1, cur = v;
    walkLen = 0;
    do {
      let next = -1;
      for (let k = cur * 4; k < cur * 4 + 4; k++) { const e = vE[k]; if (e < 0) break; if (s[e] === 1 && e !== prev) { next = e; break; } }
      cur = other(next, cur);
      prev = next;
      walkLen++;
    } while (deg[cur] === 2 && cur !== v);
    return cur;
  };
  seen.fill(0);
  let pathEdges = 0;
  let off: number[] | null = null;
  for (let v = 0; v < nv; v++) {
    if (deg[v] !== 1 || seen[v]) continue;
    const end = walk(v);
    const len = walkLen;
    seen[v] = seen[end] = 1;
    pathEdges += len;
    for (let k = v * 4; k < v * 4 + 4; k++) {
      const e = vE[k];
      if (e < 0) break;
      if (s[e] < 0 && other(e, v) === end && (len !== total || !cluesMatchIfClosed(L, clues, s, e))) (off ??= []).push(e);
    }
  }
  if (pathEdges < total) {
    // どこかに閉じた輪がある。他に線があれば矛盾、輪が 1 つだけなら完成
    if (pathEdges > 0) return false;
    let start = 0;
    while (deg[start] !== 2) start++;
    walk(start);
    if (walkLen !== total) return false;
    const rest: number[] = [];
    for (let e = 0; e < L.edges; e++) if (s[e] < 0) rest.push(e);
    return rest;
  }
  return off ?? [];
}

function cluesMatchIfClosed(L: Layout, clues: (number | null)[], s: State, extra: number): boolean {
  for (let c = 0; c < clues.length; c++) {
    const n = clues[c];
    if (n == null) continue;
    let on = 0;
    for (const e of L.cellEdges[c]) if (s[e] === 1 || e === extra) on++;
    if (on !== n) return false;
  }
  return true;
}

/** 仮置き：未定の辺を 1 本ずつ、引く・引かないと仮定して矛盾を探す。決まった辺があれば true */
function trialPass(L: Layout, clues: (number | null)[], s: State): boolean | 'contradiction' {
  let progress = false;
  for (let e = 0; e < L.edges; e++) {
    if (s[e] >= 0) continue;
    for (const v of [1, 0] as const) {
      const t = s.slice();
      t[e] = v;
      if (!propagate(L, clues, t, [e])) {
        s[e] = (1 - v) as 0 | 1;
        if (!propagate(L, clues, s, [e])) return 'contradiction';
        progress = true;
        break;
      }
    }
  }
  return progress;
}

export interface SolveResult {
  solved: boolean;
  state: number[];
  /** 基本の推論だけでは決まらず、仮置きから先で決めた辺の数（難しさの目安） */
  trials: number;
}

/** 推論だけで解く。level = basic なら仮置きなし */
export function solve(rows: number, cols: number, clues: (number | null)[], level: Level, start?: ArrayLike<number>): SolveResult {
  const L = layout(rows, cols);
  const s: State = start ? Int8Array.from(start) : new Int8Array(L.edges).fill(-1);
  let trials = 0;
  if (!propagate(L, clues, s)) return { solved: false, state: Array.from(s), trials };
  if (level === 'trial') trials = countUnknown(s);
  while (s.includes(-1) && level === 'trial') {
    const r = trialPass(L, clues, s);
    if (r === 'contradiction') return { solved: false, state: Array.from(s), trials };
    if (!r) break;
  }
  const state = Array.from(s);
  return { solved: !s.includes(-1) && isLoopSolution(rows, cols, clues, state), state, trials };
}

const countUnknown = (s: State) => s.reduce((n, x) => n + (x < 0 ? 1 : 0), 0);

/** 線（1 の辺）が 1 本の輪になっていて、数字がすべて合っているか */
export function isLoopSolution(rows: number, cols: number, clues: (number | null)[], edges: ArrayLike<number>): boolean {
  const L = layout(rows, cols);
  for (let c = 0; c < clues.length; c++) {
    const n = clues[c];
    if (n == null) continue;
    if (L.cellEdges[c].filter((e) => edges[e] === 1).length !== n) return false;
  }
  return isSingleLoop(L, edges);
}

function isSingleLoop(L: Layout, edges: ArrayLike<number>): boolean {
  let total = 0;
  let start = -1;
  for (let v = 0; v < L.vertEdges.length; v++) {
    const deg = L.vertEdges[v].filter((e) => edges[e] === 1).length;
    if (deg !== 0 && deg !== 2) return false;
    if (deg) start = v;
  }
  for (let e = 0; e < L.edges; e++) if (edges[e] === 1) total++;
  if (!total) return false;
  // 輪をたどって長さを数える
  let prevEdge = -1, v = start, len = 0;
  do {
    const e = L.vertEdges[v].find((x) => edges[x] === 1 && x !== prevEdge)!;
    const [a, b] = L.edgeVerts[e];
    v = a === v ? b : a;
    prevEdge = e;
    len++;
  } while (v !== start && len <= total);
  return len === total;
}

// ---------- ヒント ----------

/** 今の盤面から、推論で決まる辺を 1 本返す（線を引く辺を優先して探す） */
export function nextStep(rows: number, cols: number, clues: (number | null)[], marks: ArrayLike<number>): Step | null {
  const L = layout(rows, cols);
  const s: State = Int8Array.from(marks);
  // 理由を残しながら 1 本ずつ決めていき、線を引く辺が出たらそれを返す
  let firstOff: Step | null = null;
  for (let guard = 0; guard < L.edges; guard++) {
    const step = singleStep(L, clues, s);
    if (!step) return firstOff;
    if (step.value === 1 && marks[step.edge] !== 1) return step;
    if (!firstOff && marks[step.edge] < 0) firstOff = step;
    s[step.edge] = step.value;
  }
  return firstOff;
}

function singleStep(L: Layout, clues: (number | null)[], s: State): Step | null {
  for (let c = 0; c < clues.length; c++) {
    const n = clues[c];
    if (n == null) continue;
    let on = 0, unk = 0;
    for (const e of L.cellEdges[c]) { if (s[e] === 1) on++; else if (s[e] < 0) unk++; }
    if (!unk) continue;
    if (on === n) return { edge: L.cellEdges[c].find((e) => s[e] < 0)!, value: 0, reason: 'cell', cell: c };
    if (on + unk === n) return { edge: L.cellEdges[c].find((e) => s[e] < 0)!, value: 1, reason: 'cell', cell: c };
  }
  for (let v = 0; v < L.vertEdges.length; v++) {
    let on = 0, unk = 0;
    for (const e of L.vertEdges[v]) { if (s[e] === 1) on++; else if (s[e] < 0) unk++; }
    if (!unk) continue;
    const edge = L.vertEdges[v].find((e) => s[e] < 0)!;
    if (on === 2 || (on === 0 && unk === 1)) return { edge, value: 0, reason: 'vertex', vertex: v };
    if (on === 1 && unk === 1) return { edge, value: 1, reason: 'vertex', vertex: v };
  }
  const loop = loopRule(L, clues, s);
  if (loop && loop.length) return { edge: loop[0], value: 0, reason: 'loop' };
  for (let e = 0; e < L.edges; e++) {
    if (s[e] >= 0) continue;
    for (const v of [1, 0] as const) {
      const t = s.slice();
      t[e] = v;
      if (!propagate(L, clues, t, [e])) return { edge: e, value: (1 - v) as 0 | 1, reason: 'trial' };
    }
  }
  return null;
}

// ---------- 問題を作る ----------

export const SIZE: Record<Roast, number> = { light: 5, medium: 7, dark: 9 };
const LEVEL: Record<Roast, Level> = { light: 'basic', medium: 'trial', dark: 'trial' };

/** 盤面の中に、穴もくびれもない領域を育て、その境界を輪にする */
function randomLoop(rows: number, cols: number, rng: () => number): number[] {
  const L = layout(rows, cols);
  const n = rows * cols;
  const inside = new Uint8Array(n);
  const neighbors = (c: number) => {
    const r = Math.floor(c / cols), k = c % cols;
    const out: number[] = [];
    if (r > 0) out.push(c - cols);
    if (r < rows - 1) out.push(c + cols);
    if (k > 0) out.push(c - 1);
    if (k < cols - 1) out.push(c + 1);
    return out;
  };
  const boundary = () => {
    const edges = new Array<number>(L.edges).fill(0);
    for (let c = 0; c < n; c++) if (inside[c]) for (const e of L.cellEdges[c]) edges[e] ^= 1;
    return edges;
  };
  inside[Math.floor(rng() * n)] = 1;
  const target = Math.floor(n * (0.5 + rng() * 0.12));
  let count = 1;
  let stuck = 0;
  while (count < target && stuck < 3) {
    const cand: number[] = [];
    for (let c = 0; c < n; c++) if (!inside[c] && neighbors(c).some((x) => inside[x])) cand.push(c);
    // 内側との接し方が少ないマスほど選ばれやすくする（くねくねした輪になる）
    const scored = shuffle(cand, rng).sort((a, b) => neighbors(a).filter((x) => inside[x]).length - neighbors(b).filter((x) => inside[x]).length);
    let added = false;
    for (const c of scored) {
      if (rng() < 0.35) continue;
      inside[c] = 1;
      if (isSingleLoop(L, boundary())) { added = true; count++; break; }
      inside[c] = 0;
    }
    stuck = added ? 0 : stuck + 1;
  }
  return boundary();
}

export function generate(roast: Roast, seed: number): Loop {
  const rng = mulberry32(seed ^ 0x6c6f6f70);
  const size = SIZE[roast];
  const level = LEVEL[roast];
  const L = layout(size, size);
  for (;;) {
    const solution = randomLoop(size, size, rng);
    const clues: (number | null)[] = L.cellEdges.map((es) => es.filter((e) => solution[e] === 1).length);
    if (!solve(size, size, clues, level).solved) continue;
    for (const c of shuffle(clues.map((_, i) => i), rng)) {
      const keep = clues[c];
      clues[c] = null;
      if (!solve(size, size, clues, level).solved) clues[c] = keep;
    }
    // むずかしいは、仮置きが要る問題だけにする
    if (roast === 'dark' && solve(size, size, clues, 'basic').solved) continue;
    return { rows: size, cols: size, clues, solution };
  }
}

// ---------- ヒントで確定した辺 ----------

/** 確定した辺を答えの値にそろえた印の配列を返す */
export function keepFixed(marks: readonly number[], fixed: readonly number[], solution: readonly number[]): number[] {
  const out = marks.slice();
  for (const e of fixed) out[e] = solution[e];
  return out;
}

/** 保存された fixed が正しいか：範囲内・重複なし・盤面の値が答えと同じ */
export function validFixed(fixed: unknown, marks: readonly number[], solution: readonly number[]): fixed is number[] {
  if (!Array.isArray(fixed)) return false;
  const seen = new Set<number>();
  for (const e of fixed) {
    if (!Number.isInteger(e) || e < 0 || e >= marks.length || seen.has(e) || marks[e] !== solution[e]) return false;
    seen.add(e);
  }
  return true;
}

// ---------- ルールに合わないところ ----------
export interface LoopClash {
  /** 数字に合わせられなくなったマス（線が多すぎる、× が多くて足りない） */
  cells: number[];
  /** 枝分かれした点、行き止まりになった点 */
  verts: number[];
  /** ほかの線と離れて閉じてしまった小さな輪の辺 */
  edges: number[];
}

/** marks：辺ごとに -1 = 何もなし、0 = ×、1 = 線。答えは使わない */
export function loopClashes(rows: number, cols: number, clues: (number | null)[], marks: ArrayLike<number>): LoopClash {
  const L = layout(rows, cols);
  const cells: number[] = [];
  clues.forEach((k, c) => {
    if (k == null) return;
    const on = L.cellEdges[c].filter((e) => marks[e] === 1).length;
    const free = L.cellEdges[c].filter((e) => marks[e] !== 0 && marks[e] !== 1).length;
    if (on > k || on + free < k) cells.push(c);
  });
  const verts: number[] = [];
  const deg = L.vertEdges.map((es) => es.filter((e) => marks[e] === 1).length);
  L.vertEdges.forEach((es, v) => {
    const free = es.filter((e) => marks[e] !== 0 && marks[e] !== 1).length;
    if (deg[v] > 2 || (deg[v] === 1 && free === 0)) verts.push(v);
  });
  // 閉じた輪が、ほかにも線があるのにできていたら、その輪は余計
  const edges: number[] = [];
  let total = 0;
  for (let e = 0; e < L.edges; e++) if (marks[e] === 1) total++;
  const seen = new Uint8Array(L.edges);
  for (let e0 = 0; e0 < L.edges; e0++) {
    if (marks[e0] !== 1 || seen[e0]) continue;
    const comp: number[] = [];
    const stack = [e0];
    seen[e0] = 1;
    let closed = true;
    while (stack.length) {
      const e = stack.pop()!;
      comp.push(e);
      for (const v of L.edgeVerts[e]) {
        if (deg[v] !== 2) closed = false;
        for (const f of L.vertEdges[v]) if (marks[f] === 1 && !seen[f]) { seen[f] = 1; stack.push(f); }
      }
    }
    if (closed && comp.length < total) edges.push(...comp);
  }
  return { cells, verts, edges: edges.sort((a, b) => a - b) };
}
