/**
 * 線つなぎ：同じ番号の 2 つの点を、縦横に進む線でつなぐ。線どうしは交わらず、
 * すべてのマスを線が通る。答えは一つに決まる問題だけを出す。
 */
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Puzzle {
  n: number;
  /** 各ペアの 2 つの点（マスの番号） */
  ends: [number, number][];
  /** 答え：各ペアの線（ends[k][0] から ends[k][1] まで） */
  paths: number[][];
}

export function neighbors(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

export const adjacent = (n: number, a: number, b: number) => neighbors(n, a).includes(b);

/**
 * 答えの数を数える（limit で打ち切り）。線を 1 本ずつ、点から伸ばしていく。
 * 枝刈り：行き止まりになるマス、点どうしが空きマスでつながらない、どの線も通れない空きの区画
 */
export function countSolutions(n: number, ends: readonly [number, number][], limit = 2): number {
  const N = n * n, K = ends.length;
  const NB = Array.from({ length: N }, (_, i) => neighbors(n, i));
  const color = new Int8Array(N).fill(-1);
  ends.forEach(([a, b], k) => { color[a] = k; color[b] = k; });
  const head = ends.map(([a]) => a);
  const done = new Array<boolean>(K).fill(false);
  let empty = N - 2 * K;
  let count = 0;

  const isTail = (k: number, i: number) => ends[k][1] === i;
  /** 空きマス i のまわりで、線が出入りできる口の数 */
  const exits = (i: number) => {
    let e = 0;
    for (const j of NB[i]) {
      const k = color[j];
      if (k === -1) e++;
      else if (!done[k] && (head[k] === j || isTail(k, j))) e++;
    }
    return e;
  };

  const comp = new Int32Array(N);
  const feasible = (): boolean => {
    // 行き止まり
    for (let i = 0; i < N; i++) if (color[i] === -1 && exits(i) < 2) return false;
    // 空きマスの区画
    comp.fill(-1);
    let nc = 0;
    const stack: number[] = [];
    for (let i = 0; i < N; i++) {
      if (color[i] !== -1 || comp[i] !== -1) continue;
      comp[i] = nc; stack.push(i);
      while (stack.length) {
        const x = stack.pop()!;
        for (const y of NB[x]) if (color[y] === -1 && comp[y] === -1) { comp[y] = nc; stack.push(y); }
      }
      nc++;
    }
    const used = new Uint8Array(nc);
    for (let k = 0; k < K; k++) {
      if (done[k]) continue;
      const h = head[k], t = ends[k][1];
      if (NB[h].includes(t)) {
        // すぐ隣なら、そのままつなげる。まわりの区画も使える
        for (const y of NB[h]) if (color[y] === -1) for (const z of NB[t]) if (color[z] === -1 && comp[y] === comp[z]) used[comp[y]] = 1;
        continue;
      }
      let ok = false;
      for (const y of NB[h]) {
        if (color[y] !== -1) continue;
        for (const z of NB[t]) if (color[z] === -1 && comp[y] === comp[z]) { ok = true; used[comp[y]] = 1; }
      }
      if (!ok) return false;
    }
    for (let c = 0; c < nc; c++) if (!used[c]) return false;
    return true;
  };

  const rec = () => {
    if (count >= limit) return;
    // 伸ばし方のいちばん少ない線を選ぶ
    let bestK = -1, bestMoves: number[] = [];
    for (let k = 0; k < K; k++) {
      if (done[k]) continue;
      const moves: number[] = [];
      for (const j of NB[head[k]]) if (color[j] === -1 || isTail(k, j)) moves.push(j);
      if (!moves.length) return;
      if (bestK < 0 || moves.length < bestMoves.length) { bestK = k; bestMoves = moves; }
    }
    if (bestK < 0) { if (empty === 0) count++; return; }
    const k = bestK, h = head[k];
    for (const j of bestMoves) {
      if (isTail(k, j)) {
        done[k] = true;
        if (feasible()) rec();
        done[k] = false;
      } else {
        color[j] = k; head[k] = j; empty--;
        if (feasible()) rec();
        color[j] = -1; head[k] = h; empty++;
      }
      if (count >= limit) return;
    }
  };
  if (feasible()) rec();
  return count;
}

interface Spec { n: number; pairs: [number, number]; minLen: number }
export const SPEC: Record<Roast, Spec> = {
  light: { n: 5, pairs: [4, 5], minLen: 3 },
  medium: { n: 6, pairs: [5, 6], minLen: 3 },
  dark: { n: 8, pairs: [7, 8], minLen: 4 },
};

/** マスをすべて線で埋めた答えを、ランダムに 1 つ作る（作れなければ null） */
function randomPaths(n: number, rng: () => number, maxPairs: number, minLen: number): number[][] | null {
  const N = n * n;
  const owner = new Int16Array(N).fill(-1);
  const paths: number[][] = [];
  const free = (i: number) => owner[i] === -1;
  const freeDeg = (i: number) => neighbors(n, i).filter(free).length;
  const target = Math.ceil(N / maxPairs) + 1;
  for (;;) {
    const open = Array.from({ length: N }, (_, i) => i).filter(free);
    if (!open.length) break;
    // 動ける先の少ないマスから始める（取り残されるマスを減らす）
    const minDeg = Math.min(...open.map(freeDeg));
    const starts = open.filter((i) => freeDeg(i) === minDeg);
    const s = starts[Math.floor(rng() * starts.length)];
    const path = [s];
    owner[s] = paths.length;
    const want = target + Math.floor(rng() * 4) - 1;
    while (path.length < want) {
      const last = path[path.length - 1];
      // 自分の線に（一つ前以外で）触れるマスには進まない（近道ができて答えが増えるのを防ぐ）
      const opts = neighbors(n, last).filter((j) => free(j) && neighbors(n, j).every((x) => x === last || owner[x] !== paths.length));
      if (!opts.length) break;
      opts.sort((a, b) => freeDeg(a) - freeDeg(b));
      const pick = rng() < 0.7 ? opts[0] : opts[Math.floor(rng() * opts.length)];
      path.push(pick);
      owner[pick] = paths.length;
    }
    paths.push(path);
  }
  // 短すぎる線は、隣の線の端につなげる
  for (let guard = 0; guard < 50; guard++) {
    const k = paths.findIndex((p) => p.length < minLen);
    if (k < 0) break;
    const p = paths[k], rp = p.slice().reverse();
    let merged = false;
    for (let m = 0; m < paths.length && !merged; m++) {
      if (m === k) continue;
      const q = paths[m];
      const qa = q[0], qb = q[q.length - 1];
      if (adjacent(n, qb, p[0])) paths[m] = [...q, ...p];
      else if (adjacent(n, qb, rp[0])) paths[m] = [...q, ...rp];
      else if (adjacent(n, p[p.length - 1], qa)) paths[m] = [...p, ...q];
      else if (adjacent(n, rp[rp.length - 1], qa)) paths[m] = [...rp, ...q];
      else continue;
      merged = true;
    }
    if (!merged) return null;
    paths.splice(k, 1);
  }
  if (paths.some((p) => p.length < minLen)) return null;
  // 自分の線に触れていないか、もう一度確かめる
  for (const p of paths) {
    for (let a = 0; a < p.length; a++) for (let b = a + 2; b < p.length; b++) if (adjacent(n, p[a], p[b])) return null;
  }
  return paths;
}

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x6c696e6b) >>> 0);
  for (;;) {
    const paths = randomPaths(spec.n, rng, spec.pairs[1], spec.minLen);
    if (!paths || paths.length < spec.pairs[0] || paths.length > spec.pairs[1]) continue;
    const ends = paths.map((p) => [p[0], p[p.length - 1]] as [number, number]);
    if (countSolutions(spec.n, ends) !== 1) continue;
    // 番号の付け方を混ぜる（上から順に 1, 2, … にならないように）
    const order = shuffle(paths.map((_, k) => k), rng);
    return { n: spec.n, ends: order.map((k) => ends[k]), paths: order.map((k) => paths[k]) };
  }
}

/** 引いた線が答えになっているか（すべてのペアがつながり、すべてのマスを通る） */
export function isSolved(p: Puzzle, lines: readonly (readonly number[])[]): boolean {
  const seen = new Set<number>();
  for (let k = 0; k < p.ends.length; k++) {
    const l = lines[k] ?? [];
    if (l.length < 2) return false;
    const [a, b] = p.ends[k];
    if (!((l[0] === a && l[l.length - 1] === b) || (l[0] === b && l[l.length - 1] === a))) return false;
    for (let i = 0; i < l.length; i++) {
      if (seen.has(l[i])) return false;
      seen.add(l[i]);
      if (i > 0 && !adjacent(p.n, l[i - 1], l[i])) return false;
    }
  }
  return seen.size === p.n * p.n;
}

/**
 * 今の線では、もう合わせられないところ（答えは使わない）
 *   pairs：線の先から空きマスを通って、相手の点までたどり着けないペア
 *   cells：つながっていないどの線の先からも届かず、もう埋められない空きマス
 */
export function linkClashes(p: Pick<Puzzle, 'n' | 'ends'>, lines: readonly (readonly number[])[]): { pairs: number[]; cells: number[] } {
  const { n, ends } = p;
  const owner = new Int16Array(n * n).fill(-1);
  ends.forEach(([a, b], k) => { owner[a] = k; owner[b] = k; });
  lines.forEach((l, k) => l.forEach((i) => { owner[i] = k; }));
  const isEnd = (i: number) => ends.some(([a, b]) => a === i || b === i);
  const free = (i: number) => owner[i] < 0;
  const pairs: number[] = [];
  const reached = new Uint8Array(n * n);
  ends.forEach(([a, b], k) => {
    const l = lines[k] ?? [];
    const head = l.length ? l[l.length - 1] : a;
    const target = l.length && l[0] === b ? a : b;
    if (l.length >= 2 && head === target) return; // つながっている
    const seen = new Uint8Array(n * n);
    const q = [head];
    seen[head] = 1;
    let ok = false;
    for (let t = 0; t < q.length; t++) {
      for (const j of neighbors(n, q[t])) {
        if (j === target) ok = true;
        if (seen[j] || !free(j)) continue;
        seen[j] = 1;
        reached[j] = 1;
        q.push(j);
      }
    }
    if (!ok) pairs.push(k);
  });
  const cells: number[] = [];
  for (let i = 0; i < n * n; i++) if (free(i) && !isEnd(i) && !reached[i]) cells.push(i);
  return { pairs, cells };
}
