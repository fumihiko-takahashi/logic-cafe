// 敷き詰めのエンジン。わく（マスの集まり）を、ポリオミノの板ですきまなく埋める。
// 作り方：わくを乱数で板に切り分け、板を回したり裏返したりして並べ直す。答えは 1 つとは限らない（どれでもよい）。
// 解き方（solve）：空いている最初のマスに、残りの板を全部の向きで当てはめていく、厳密被覆の探索。
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export type Cell = [number, number];

/** 板の向き：rot 回だけ右に 90°回してから、flip なら左右を裏返す */
export interface Orient {
  rot: number;
  flip: number;
}

export interface Pack {
  rows: number;
  cols: number;
  /** わくのマス（行優先、true = わくの中） */
  frame: boolean[];
  /** 板の形（トレイでの最初の向き。行優先に並べ、左上を 0,0 にそろえたもの） */
  pieces: Cell[][];
  /** 答えの一つ：板ごとの向きと、左上の位置 */
  solution: { rot: number; flip: number; r: number; c: number }[];
}

export const SIZE: Record<Roast, string> = { light: '4×4〜5×5', medium: '6×6', dark: '8×8' };

// ---------- 形の計算 ----------
export function normalize(cells: Cell[]): Cell[] {
  const r0 = Math.min(...cells.map((x) => x[0]));
  const c0 = Math.min(...cells.map((x) => x[1]));
  return cells
    .map(([r, c]) => [r - r0, c - c0] as Cell)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** 右回りに rot 回 90°回してから、flip なら左右を裏返す */
export function xf(cells: Cell[], rot: number, flip: number): Cell[] {
  let cs = cells.map(([r, c]) => [r, c] as Cell);
  for (let k = 0; k < ((rot % 4) + 4) % 4; k++) cs = cs.map(([r, c]) => [c, -r] as Cell);
  if (flip) cs = cs.map(([r, c]) => [r, -c] as Cell);
  return normalize(cs);
}

export const key = (cells: Cell[]): string => normalize(cells).map((x) => x.join(',')).join(';');

/** 回転・裏返しを同一視した形のキー */
export function canon(cells: Cell[]): string {
  let best = '';
  for (let f = 0; f < 2; f++) for (let r = 0; r < 4; r++) {
    const k = key(xf(cells, r, f));
    if (best === '' || k < best) best = k;
  }
  return best;
}

export function dims(cells: Cell[]): { h: number; w: number } {
  return { h: Math.max(...cells.map((x) => x[0])) + 1, w: Math.max(...cells.map((x) => x[1])) + 1 };
}

/** 向きが違っても同じ形になるものを除いた、板の向きの一覧 */
export function orients(cells: Cell[]): { cells: Cell[]; rot: number; flip: number }[] {
  const seen = new Set<string>();
  const out: { cells: Cell[]; rot: number; flip: number }[] = [];
  for (let f = 0; f < 2; f++) for (let r = 0; r < 4; r++) {
    const c = xf(cells, r, f);
    const k = key(c);
    if (!seen.has(k)) { seen.add(k); out.push({ cells: c, rot: r, flip: f }); }
  }
  return out;
}

/** 目標の形（normalize 済み）になる向きを探す */
export function orientFor(base: Cell[], target: Cell[]): Orient | null {
  const tk = key(target);
  for (let f = 0; f < 2; f++) for (let r = 0; r < 4; r++) {
    if (key(xf(base, r, f)) === tk) return { rot: r, flip: f };
  }
  return null;
}

// ---------- 探索 ----------
interface Type {
  size: number;
  count: number;
  /** 各向きの、最初のマス（行優先で最初）からの相対位置 */
  orients: Cell[][];
}

export interface Placement {
  type: number;
  cells: number[];
}

export interface SolveResult {
  solutions: Placement[][];
  nodes: number;
  /** 打ち切った（解が見つからなかったのが、本当に無いのかは分からない） */
  capped: boolean;
}

export function makeTypes(shapes: Cell[][]): { types: Type[]; typeOf: number[] } {
  const types: Type[] = [];
  const byCanon = new Map<string, number>();
  const typeOf: number[] = [];
  for (const s of shapes) {
    const k = canon(s);
    let t = byCanon.get(k);
    if (t === undefined) {
      t = types.length;
      byCanon.set(k, t);
      types.push({
        size: s.length,
        count: 0,
        orients: orients(s).map((o) => o.cells.map(([r, c]) => [r - o.cells[0][0], c - o.cells[0][1]] as Cell)),
      });
    }
    types[t].count++;
    typeOf.push(t);
  }
  return { types, typeOf };
}

/** 空きマス free（1 = 空き）を、types の板（count 枚ずつ）で埋める解を探す */
export function solveTypes(
  rows: number,
  cols: number,
  freeIn: Uint8Array,
  typesIn: Type[],
  opts: { maxSolutions?: number; maxNodes?: number; rng?: () => number; budget?: { nodes: number } } = {},
): SolveResult {
  const maxSol = opts.maxSolutions ?? 1;
  const maxNodes = opts.maxNodes ?? 200000;
  const free = freeIn.slice();
  const n = rows * cols;
  const counts = typesIn.map((t) => t.count);
  const order = opts.rng ? shuffle(typesIn.map((_, i) => i), opts.rng) : typesIn.map((_, i) => i);
  const orientOrder = typesIn.map((t) => (opts.rng ? shuffle(t.orients, opts.rng) : t.orients));
  const solutions: Placement[][] = [];
  const cur: Placement[] = [];
  let nodes = 0;
  let capped = false;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);

  // 空き領域それぞれの大きさを、残りの板の大きさの足し合わせで作れるかを確かめる
  const reachCache = new Map<string, Uint8Array>();
  const maxSize = typesIn.reduce((m, t) => Math.max(m, t.size), 0);
  const bySize = new Array<number>(maxSize + 1).fill(0);
  const feasible = (): boolean => {
    // 残りの板を大きさごとに数えた数が同じなら、作れる合計も同じなので使い回す
    bySize.fill(0);
    let any = false;
    for (let t = 0; t < typesIn.length; t++) if (counts[t] > 0) { bySize[typesIn[t].size] += counts[t]; any = true; }
    const ck = bySize.join(',');
    let reach = reachCache.get(ck);
    if (!reach) {
      reach = new Uint8Array(n + 1);
      reach[0] = 1;
      for (let s = 1; s <= maxSize; s++) for (let q = 0; q < bySize[s]; q++) for (let v = n; v >= s; v--) if (reach[v - s]) reach[v] = 1;
      reachCache.set(ck, reach);
    }
    seen.fill(0);
    for (let s = 0; s < n; s++) {
      if (!free[s] || seen[s]) continue;
      let sp = 0, size = 0;
      stack[sp++] = s;
      seen[s] = 1;
      while (sp) {
        const x = stack[--sp];
        size++;
        const r = (x / cols) | 0, c = x % cols;
        if (r > 0 && free[x - cols] && !seen[x - cols]) { seen[x - cols] = 1; stack[sp++] = x - cols; }
        if (r < rows - 1 && free[x + cols] && !seen[x + cols]) { seen[x + cols] = 1; stack[sp++] = x + cols; }
        if (c > 0 && free[x - 1] && !seen[x - 1]) { seen[x - 1] = 1; stack[sp++] = x - 1; }
        if (c < cols - 1 && free[x + 1] && !seen[x + 1]) { seen[x + 1] = 1; stack[sp++] = x + 1; }
      }
      if (!reach[size]) return false;
    }
    return any || !free.some((v) => v);
  };

  const dfs = (from: number): boolean => {
    if (capped) return true;
    let f = from;
    while (f < n && !free[f]) f++;
    if (f >= n) {
      if (counts.every((x) => x === 0)) {
        solutions.push(cur.slice());
        return solutions.length >= maxSol;
      }
      return false;
    }
    if (++nodes > maxNodes || (opts.budget && --opts.budget.nodes < 0)) { capped = true; return true; }
    if (!feasible()) return false;
    const fr = (f / cols) | 0, fc = f % cols;
    for (const t of order) {
      if (counts[t] === 0) continue;
      for (const o of orientOrder[t]) {
        const cells: number[] = [];
        let ok = true;
        for (const [dr, dc] of o) {
          const r = fr + dr, c = fc + dc;
          if (r < 0 || r >= rows || c < 0 || c >= cols || !free[r * cols + c]) { ok = false; break; }
          cells.push(r * cols + c);
        }
        if (!ok) continue;
        for (const x of cells) free[x] = 0;
        counts[t]--;
        cur.push({ type: t, cells });
        const stop = dfs(f + 1);
        cur.pop();
        counts[t]++;
        for (const x of cells) free[x] = 1;
        if (stop) return true;
      }
    }
    return false;
  };
  dfs(0);
  return { solutions, nodes, capped };
}

/** 板ごとの置き場所の数（空きマス free の上で、向きも含めて数える） */
export function countFits(rows: number, cols: number, free: Uint8Array, shape: Cell[]): number {
  let total = 0;
  for (const o of orients(shape)) {
    const cs = o.cells;
    const { h, w } = dims(cs);
    for (let r = 0; r + h <= rows; r++) for (let c = 0; c + w <= cols; c++) {
      if (cs.every(([dr, dc]) => free[(r + dr) * cols + c + dc])) total++;
    }
  }
  return total;
}

// ---------- 作る ----------
function frameFor(roast: Roast, rng: () => number): { rows: number; cols: number; frame: boolean[]; sizes: number[] } {
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rng() * xs.length)];
  if (roast === 'light') {
    const opt = pick([0, 1, 2, 3]);
    if (opt === 0) return { rows: 4, cols: 4, frame: new Array(16).fill(true), sizes: [4, 4, 4, 4] };
    if (opt === 1) return { rows: 4, cols: 4, frame: new Array(16).fill(true), sizes: [3, 3, 3, 3, 4] };
    if (opt === 2) return { rows: 4, cols: 5, frame: new Array(20).fill(true), sizes: [4, 4, 4, 4, 4] };
    // 5×5 から四隅の 1 つを抜いた 24 マス → 3 と 4 の板
    const frame = new Array(25).fill(true);
    frame[pick([0, 4, 20, 24])] = false;
    return { rows: 5, cols: 5, frame, sizes: [4, 4, 4, 4, 4, 4] };
  }
  if (roast === 'medium') {
    const sizes: number[] = [];
    for (;;) {
      const k = 7 + Math.floor(rng() * 3);
      sizes.length = 0;
      for (let i = 0; i < k; i++) sizes.push(3 + Math.floor(rng() * 3));
      if (sizes.reduce((a, b) => a + b, 0) === 36) break;
    }
    return { rows: 6, cols: 6, frame: new Array(36).fill(true), sizes };
  }
  const opt = pick([0, 1, 2]);
  const frame = new Array(64).fill(true);
  if (opt === 0) return { rows: 8, cols: 8, frame, sizes: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4] };
  if (opt === 1) {
    // 中ほどに 2×2 の穴
    const r = 2 + Math.floor(rng() * 3), c = 2 + Math.floor(rng() * 3);
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) frame[(r + a) * 8 + c + b] = false;
    return { rows: 8, cols: 8, frame, sizes: new Array(12).fill(5) };
  }
  // 四隅を 1 つずつ抜く
  for (const i of [0, 7, 56, 63]) frame[i] = false;
  return { rows: 8, cols: 8, frame, sizes: new Array(12).fill(5) };
}

/** わくを、指定の大きさの板に切り分ける。行き止まりになったら、その板だけ何度かやり直す */
function partition(rows: number, cols: number, frame: boolean[], sizes: number[], rng: () => number): Cell[][] | null {
  const n = rows * cols;
  const owner = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (!frame[i]) owner[i] = -2;
  const left = shuffle(sizes, rng);
  const pieces: Cell[][] = [];
  const nb = (x: number): number[] => {
    const r = (x / cols) | 0, c = x % cols;
    const o: number[] = [];
    if (r > 0) o.push(x - cols);
    if (r < rows - 1) o.push(x + cols);
    if (c > 0) o.push(x - 1);
    if (c < cols - 1) o.push(x + 1);
    return o;
  };
  // 残りの空き領域が、残りの板の大きさで埋められる大きさか
  const roomsOk = (from: number): boolean => {
    const reach = new Uint8Array(n + 1);
    reach[0] = 1;
    for (let k = from; k < left.length; k++) for (let v = n; v >= left[k]; v--) if (reach[v - left[k]]) reach[v] = 1;
    const seen = new Uint8Array(n);
    for (let s0 = 0; s0 < n; s0++) {
      if (owner[s0] !== -1 || seen[s0]) continue;
      const st = [s0];
      seen[s0] = 1;
      let size = 0;
      while (st.length) {
        const x = st.pop()!;
        size++;
        for (const y of nb(x)) if (owner[y] === -1 && !seen[y]) { seen[y] = 1; st.push(y); }
      }
      if (!reach[size]) return false;
    }
    return true;
  };
  for (let p = 0; p < sizes.length; p++) {
    let s = 0;
    while (s < n && owner[s] !== -1) s++;
    if (s >= n) return null;
    const size = left[p];
    let done = false;
    for (let attempt = 0; attempt < 14 && !done; attempt++) {
      const cells = [s];
      owner[s] = p;
      const straight = rng() < 0.3;
      let ok = true;
      while (cells.length < size) {
        const pool: number[] = [];
        const src = straight && rng() < 0.6 ? [cells[cells.length - 1]] : cells;
        for (const x of src) for (const y of nb(x)) if (owner[y] === -1) pool.push(y);
        if (!pool.length) { ok = false; break; }
        const y = pool[Math.floor(rng() * pool.length)];
        owner[y] = p;
        cells.push(y);
      }
      if (ok && roomsOk(p + 1)) {
        pieces.push(cells.map((x) => [(x / cols) | 0, x % cols] as Cell));
        done = true;
      } else for (const x of cells) owner[x] = -1;
    }
    if (!done) return null;
  }
  return owner.some((v) => v === -1) ? null : pieces;
}

function acceptable(roast: Roast, pieces: Cell[][]): boolean {
  const groups = new Map<string, number>();
  for (const p of pieces) groups.set(canon(p), (groups.get(canon(p)) ?? 0) + 1);
  const maxSame = Math.max(...groups.values());
  const limit = roast === 'dark' ? 3 : 2;
  if (maxSame > limit) return false;
  if (roast === 'light' && groups.size < 3) return false;
  // まっすぐな板は目立ちすぎるので、1 枚まで
  const lines = pieces.filter((p) => p.length >= 4 && dims(p).h * dims(p).w === p.length).length;
  return lines <= 1;
}

/** 解の数（上限つき）。少ないほど「置ける場所が限られる」ので、むずかしい */
export function countSolutions(p: Pack, cap = 40, maxNodes = 20000): SolveResult {
  const { types } = makeTypes(p.pieces);
  const free = Uint8Array.from(p.frame.map((x) => (x ? 1 : 0)));
  return solveTypes(p.rows, p.cols, free, types, { maxSolutions: cap, maxNodes });
}

export function generate(roast: Roast, seed: number): Pack {
  const rng = mulberry32((seed * 2654435761 + (roast === 'light' ? 11 : roast === 'medium' ? 22 : 33)) >>> 0);
  const candidates = roast === 'dark' ? 5 : roast === 'medium' ? 3 : 1;
  let best: Pack | null = null;
  let bestScore = Infinity;
  let guard = 0;
  let made = 0;
  for (; made < candidates && guard < 400; guard++) {
    const { rows, cols, frame, sizes } = frameFor(roast, rng);
    const parts = partition(rows, cols, frame, sizes, rng);
    if (!parts || !acceptable(roast, parts)) continue;
    // 板をばらばらの向きにして、並べ直す
    const order = shuffle(parts.map((_, i) => i), rng);
    const pieces: Cell[][] = [];
    const solution: Pack['solution'] = [];
    for (const i of order) {
      const target = normalize(parts[i]);
      const r0 = Math.min(...parts[i].map((x) => x[0])), c0 = Math.min(...parts[i].map((x) => x[1]));
      const rot = Math.floor(rng() * 4), flip = Math.floor(rng() * 2);
      const base = xf(target, rot, flip);
      const o = orientFor(base, target)!;
      pieces.push(base);
      solution.push({ rot: o.rot, flip: o.flip, r: r0, c: c0 });
    }
    const pk: Pack = { rows, cols, frame, pieces, solution };
    made++;
    if (candidates === 1) return pk;
    const res = countSolutions(pk, 400, 2500);
    const score = res.solutions.length;
    if (score < bestScore) { best = pk; bestScore = score; }
  }
  if (best) return best;
  // 万一の逃げ道：決まった切り分け（まず起こらない）
  const rows = 4, cols = 4;
  const parts: Cell[][] = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => [r, c] as Cell));
  return {
    rows, cols, frame: new Array(16).fill(true), pieces: parts,
    solution: parts.map((_, i) => ({ rot: 0, flip: 0, r: i, c: 0 })),
  };
}

// ---------- 盤面の状態と判定 ----------
export interface PieceState {
  rot: number;
  flip: number;
  /** 盤の上の左上の位置。null = トレイ */
  at: [number, number] | null;
}

export const initialStates = (p: Pack): PieceState[] => p.pieces.map(() => ({ rot: 0, flip: 0, at: null }));

export const shapeOf = (p: Pack, i: number, s: PieceState): Cell[] => xf(p.pieces[i], s.rot, s.flip);

/** 盤の上の板のマスの番号（わくの外や重なりがあれば null） */
export function cellsAt(p: Pack, shape: Cell[], r: number, c: number): number[] | null {
  const out: number[] = [];
  for (const [dr, dc] of shape) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= p.rows || cc < 0 || cc >= p.cols || !p.frame[rr * p.cols + cc]) return null;
    out.push(rr * p.cols + cc);
  }
  return out;
}

/** 板 i 以外が占めているマス（owner: 板の番号 / -1） */
export function occupancy(p: Pack, states: PieceState[], except = -1): Int16Array {
  const occ = new Int16Array(p.rows * p.cols).fill(-1);
  states.forEach((s, i) => {
    if (i === except || !s.at) return;
    const cs = cellsAt(p, shapeOf(p, i, s), s.at[0], s.at[1]);
    if (cs) for (const x of cs) occ[x] = i;
  });
  return occ;
}

export function fitsAt(p: Pack, occ: Int16Array, shape: Cell[], r: number, c: number): boolean {
  const cs = cellsAt(p, shape, r, c);
  return !!cs && cs.every((x) => occ[x] < 0);
}

/** 保存データの検査：形が正しく、枠の内側で重なりがないこと */
export function validStates(p: Pack, v: unknown): v is PieceState[] {
  if (!Array.isArray(v) || v.length !== p.pieces.length) return false;
  const occ = new Int16Array(p.rows * p.cols).fill(-1);
  for (let i = 0; i < v.length; i++) {
    const s = v[i] as PieceState | null;
    if (!s || typeof s !== 'object') return false;
    if (!Number.isInteger(s.rot) || s.rot < 0 || s.rot > 3 || (s.flip !== 0 && s.flip !== 1)) return false;
    if (s.at === null) continue;
    if (!Array.isArray(s.at) || s.at.length !== 2 || !Number.isInteger(s.at[0]) || !Number.isInteger(s.at[1])) return false;
    const cs = cellsAt(p, shapeOf(p, i, s), s.at[0], s.at[1]);
    if (!cs || cs.some((x) => occ[x] >= 0)) return false;
    for (const x of cs) occ[x] = i;
  }
  return true;
}

export function isSolved(p: Pack, states: PieceState[]): boolean {
  return states.every((s) => s.at !== null) && validStates(p, states);
}

// ---------- ヒント ----------
export type HintPlan =
  | { kind: 'blocked'; piece: number }
  | { kind: 'next'; piece: number; fits: number; orient: Orient; at: [number, number]; cells: number[] }
  | { kind: 'stuck' } // このままでは詰めきれないと分かったが、どの板が原因かまでは絞れなかった
  | { kind: 'unknown' };

const HINT_BUDGET = 60000;
const HINT_PAIR_MAX = 5;

/** いま置いてある板から、答えまで進めるかを調べ、次の一手（置ける場所がいちばん少ない板）を返す */
export function planHint(p: Pack, states: PieceState[], fixed: readonly number[] = []): HintPlan {
  const n = p.rows * p.cols;
  const free = new Uint8Array(n);
  p.frame.forEach((x, i) => { free[i] = x ? 1 : 0; });
  /** 動かせる（ヒントで確定していない）置いた板。確定した板は正しいので、「ふさいでいる板」には数えない */
  const placed: number[] = [];
  states.forEach((s, i) => {
    if (!s.at) return;
    if (!fixed.includes(i)) placed.push(i);
    for (const x of cellsAt(p, shapeOf(p, i, s), s.at[0], s.at[1])!) free[x] = 0;
  });
  const rest = p.pieces.map((_, i) => i).filter((i) => !states[i].at);
  if (!rest.length) return { kind: 'unknown' };
  // 調べる量は全体で決まった上限まで（超えたら「調べきれなかった」とする）
  const budget = { nodes: HINT_BUDGET };
  const run = (fr: Uint8Array, idx: number[]) => {
    const { types, typeOf } = makeTypes(idx.map((i) => p.pieces[i]));
    return { res: solveTypes(p.rows, p.cols, fr, types, { maxSolutions: 1, maxNodes: 400000, budget }), types, typeOf };
  };
  const first = run(free, rest);
  if (!first.res.solutions.length) {
    if (first.res.capped) return { kind: 'unknown' };
    // どの板を戻せば進めるようになるか（1 枚、だめなら 2 枚。置いた板が多いときは 1 枚だけ）
    const without = (drop: number[]): boolean | null => {
      const fr = free.slice();
      for (const i of drop) for (const x of cellsAt(p, shapeOf(p, i, states[i]), states[i].at![0], states[i].at![1])!) fr[x] = 1;
      const r = run(fr, [...rest, ...drop]);
      if (r.res.solutions.length) return true;
      return r.res.capped ? null : false;
    };
    for (const i of placed) {
      const w = without([i]);
      if (w === null) return { kind: 'stuck' };
      if (w) return { kind: 'blocked', piece: i };
    }
    if (placed.length <= HINT_PAIR_MAX) {
      for (let a = 0; a < placed.length; a++) for (let b = a + 1; b < placed.length; b++) {
        const w = without([placed[a], placed[b]]);
        if (w === null) return { kind: 'stuck' };
        if (w) return { kind: 'blocked', piece: placed[a] };
      }
    }
    return { kind: 'stuck' };
  }
  // 置ける場所がいちばん少ない板
  let pick = rest[0], fewest = Infinity;
  for (const i of rest) {
    const f = countFits(p.rows, p.cols, free, p.pieces[i]);
    if (f < fewest || (f === fewest && p.pieces[i].length > p.pieces[pick].length)) { fewest = f; pick = i; }
  }
  // 解の中で、その板の形が置かれる場所
  const sol = first.res.solutions[0];
  const myType = first.typeOf[rest.indexOf(pick)];
  const same = rest.filter((_, k) => first.typeOf[k] === myType);
  const idx = same.indexOf(pick);
  const mine = sol.filter((pl) => pl.type === myType)[idx];
  const cells = mine.cells.slice().sort((a, b) => a - b);
  const target = normalize(cells.map((x) => [(x / p.cols) | 0, x % p.cols] as Cell));
  const r0 = Math.min(...cells.map((x) => (x / p.cols) | 0)), c0 = Math.min(...cells.map((x) => x % p.cols));
  const orient = orientFor(p.pieces[pick], target)!;
  return { kind: 'next', piece: pick, fits: fewest, orient, at: [r0, c0], cells };
}

// ---------- 保存の形 ----------
export interface SavedState {
  pcs: PieceState[];
  hints: number;
  /** ヒントで置いて確定した板の番号（動かせない） */
  fixed: number[];
}

const sameState = (a: PieceState, b: PieceState) => a.rot === b.rot && a.flip === b.flip && a.at?.[0] === b.at?.[0] && a.at?.[1] === b.at?.[1];

/**
 * 別の履歴の盤面 states に、確定した板（fixed）を current の状態でかぶせる。
 * 確定した板とぶつかる板はトレイに戻す。
 */
export function lockStates(p: Pack, states: PieceState[], current: PieceState[], fixed: readonly number[]): PieceState[] {
  if (!fixed.length) return states;
  const out = states.map((s, i) => (fixed.includes(i) ? current[i] : s));
  const occ = new Uint8Array(p.rows * p.cols);
  for (const i of fixed) for (const x of cellsAt(p, shapeOf(p, i, current[i]), current[i].at![0], current[i].at![1])!) occ[x] = 1;
  return out.map((s, i) => {
    if (fixed.includes(i) || !s.at) return s;
    const cs = cellsAt(p, shapeOf(p, i, s), s.at[0], s.at[1]);
    return cs && cs.every((x) => !occ[x]) ? s : { ...s, at: null };
  });
}

/** 最初から：確定した板だけを残して、あとはトレイに戻す */
export const clearLoose = (states: PieceState[], fixed: readonly number[]): PieceState[] =>
  states.map((s, i) => (fixed.includes(i) || !s.at ? s : { ...s, at: null }));

/** 動かせる板が盤の上にあるか */
export const hasLoose = (states: PieceState[], fixed: readonly number[]): boolean => states.some((s, i) => s.at && !fixed.includes(i));

export { sameState };

/** 保存データを読み戻す。形が正しくなければ null */
export function decodeState(puz: Pack, v: unknown): SavedState | null {
  const o = v as { p?: unknown; hints?: unknown; fixed?: unknown } | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.p)) return null;
  if (!Number.isInteger(o.hints) || (o.hints as number) < 0) return null;
  if (o.p.length !== puz.pieces.length) return null;
  const pcs: PieceState[] = [];
  for (const e of o.p as unknown[]) {
    if (!Array.isArray(e) || e.length !== 4 || !e.every((x) => Number.isInteger(x))) return null;
    const [rot, flip, r, c] = e as number[];
    pcs.push({ rot, flip, at: r < 0 ? null : [r, c] });
  }
  if (!validStates(puz, pcs)) return null;
  // fixed は、盤の上にある板の番号であること。おかしければ捨てる（古い保存には fixed がない）
  let fixed: number[] = [];
  if (Array.isArray(o.fixed)) {
    const seen = new Set<number>();
    const ok = o.fixed.every((i) => Number.isInteger(i) && i >= 0 && i < pcs.length && pcs[i].at !== null && !seen.has(i) && !!seen.add(i));
    if (ok) fixed = o.fixed as number[];
  }
  return { pcs, hints: o.hints as number, fixed };
}
