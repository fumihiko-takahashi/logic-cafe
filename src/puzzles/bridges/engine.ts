// 橋（島つなぎ）のエンジン。
// 盤面は rows × cols のマス。島（数字つきの丸）を縦か横の橋でつなぐ。
//   ・島と島の間の橋は 0〜2 本。橋どうしは交わらず、島の上も通らない。
//   ・島の数字は、その島につながる橋の数。すべての島が 1 つにつながる。
//
// 「つなげられる組」を link と呼ぶ（縦か横に並び、間に島がない 2 つの島）。状態は link ごとの橋の数。
//
// 解き方（solve）は人が使う推論だけで進める。推論だけで最後まで解ければ、答えは 1 つに決まる。
//   basic   ：島の数字と残りの数、橋が通った所を横切る link はなくなる
//   connect ：島のグループが他の島から切り離される橋はかけられない
//   trial   ：ある link の橋の数を仮定して進め、矛盾が出たらその数ではない
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

export interface Island {
  r: number;
  c: number;
  n: number;
}

export interface Link {
  a: number;
  b: number;
  horizontal: boolean;
  /** 交わる link */
  cross: number[];
}

export interface Bridges {
  rows: number;
  cols: number;
  islands: Island[];
  links: Link[];
  /** 島ごとの、つながる link の番号 */
  inc: number[][];
  /** link ごとの答えの橋の数 */
  solution: number[];
}

export type Level = 'basic' | 'connect' | 'trial';

export interface Step {
  link: number;
  /** この数にする（今より大きい） */
  value: number;
  reason: 'island' | 'connect' | 'trial';
  /** 手がかりになる島 */
  island: number;
}

// ---------- 盤面の形 ----------
/** 島の並び（上から下、左から右の順）から、つなげられる組を作る */
export function buildGraph(rows: number, cols: number, islands: Island[]): Pick<Bridges, 'links' | 'inc'> {
  const at = new Map<number, number>();
  islands.forEach((s, i) => at.set(s.r * cols + s.c, i));
  const links: Link[] = [];
  islands.forEach((s, i) => {
    for (let c = s.c + 1; c < cols; c++) {
      const j = at.get(s.r * cols + c);
      if (j !== undefined) { links.push({ a: i, b: j, horizontal: true, cross: [] }); break; }
    }
    for (let r = s.r + 1; r < rows; r++) {
      const j = at.get(r * cols + s.c);
      if (j !== undefined) { links.push({ a: i, b: j, horizontal: false, cross: [] }); break; }
    }
  });
  links.forEach((x, i) => {
    if (!x.horizontal) return;
    const y0 = islands[x.a].r, c1 = islands[x.a].c, c2 = islands[x.b].c;
    links.forEach((y, j) => {
      if (y.horizontal) return;
      const c = islands[y.a].c, r1 = islands[y.a].r, r2 = islands[y.b].r;
      if (c1 < c && c < c2 && r1 < y0 && y0 < r2) { x.cross.push(j); y.cross.push(i); }
    });
  });
  const inc: number[][] = islands.map(() => []);
  links.forEach((x, i) => { inc[x.a].push(i); inc[x.b].push(i); });
  return { links, inc };
}

// ---------- 推論 ----------
interface Change {
  link: number;
  kind: 'lo' | 'hi';
  value: number;
  rule: 'island' | 'connect' | 'trial';
  island: number;
}

/** lo = 少なくともこの数、hi = 多くてもこの数 */
interface Bounds {
  lo: Int8Array;
  hi: Int8Array;
}

function components(g: Bridges, lo: Int8Array) {
  const N = g.islands.length;
  const parent = Array.from({ length: N }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  g.links.forEach((l, i) => { if (lo[i] > 0) parent[find(l.a)] = find(l.b); });
  const root = parent.map((_, i) => find(i));
  const size = new Array<number>(N).fill(0);
  const cap = new Array<number>(N).fill(0);
  g.islands.forEach((s, i) => {
    const used = g.inc[i].reduce((t, l) => t + lo[l], 0);
    size[root[i]]++;
    cap[root[i]] += s.n - used;
  });
  return { root, size, cap };
}

/** 決まることがなくなるまで推論を進める。矛盾が出たら false */
function propagate(g: Bridges, b: Bounds, level: Level, log?: Change[]): boolean {
  const { lo, hi } = b;
  const N = g.islands.length;
  const setLo = (link: number, v: number, rule: Change['rule'], island: number) => {
    lo[link] = v;
    log?.push({ link, kind: 'lo', value: v, rule, island });
  };
  const setHi = (link: number, v: number, rule: Change['rule'], island: number) => {
    hi[link] = v;
    log?.push({ link, kind: 'hi', value: v, rule, island });
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < N; i++) {
      const n = g.islands[i].n;
      let sLo = 0, sHi = 0;
      for (const l of g.inc[i]) { sLo += lo[l]; sHi += hi[l]; }
      if (sLo > n || sHi < n) return false;
      for (const l of g.inc[i]) {
        const nl = n - (sHi - hi[l]);
        if (nl > lo[l]) { setLo(l, nl, 'island', i); changed = true; }
        const nh = n - (sLo - lo[l]);
        if (nh < hi[l]) { setHi(l, nh, 'island', i); changed = true; }
        if (lo[l] > hi[l]) return false;
      }
    }
    for (let l = 0; l < g.links.length; l++) {
      if (lo[l] === 0) continue;
      for (const x of g.links[l].cross) {
        if (lo[x] > 0) return false;
        if (hi[x] > 0) { setHi(x, 0, 'island', g.links[l].a); changed = true; }
      }
    }
    if (level === 'basic' || changed) continue;
    // つながり：グループが、残りの橋を使い切って他の島から離れてはいけない
    const { root, size, cap } = components(g, lo);
    const escape = new Set<number>();
    for (let l = 0; l < g.links.length; l++) {
      const { a, b: bb } = g.links[l];
      if (root[a] !== root[bb] && hi[l] > lo[l]) { escape.add(root[a]); escape.add(root[bb]); }
    }
    for (let i = 0; i < N; i++) {
      if (root[i] !== i || size[i] === N) continue;
      if (cap[i] === 0 || !escape.has(i)) return false;
    }
    for (let l = 0; l < g.links.length; l++) {
      if (hi[l] <= lo[l]) continue;
      const { a, b: bb } = g.links[l];
      const ra = root[a], rb = root[bb];
      const total = ra === rb ? cap[ra] : cap[ra] + cap[rb];
      const count = ra === rb ? size[ra] : size[ra] + size[rb];
      if (total - 2 === 0 && count < N) { setHi(l, lo[l], 'connect', a); changed = true; }
    }
  }
  return true;
}

/** 仮置き：link の橋の数を決め打ちして矛盾が出れば、その数ではない。false なら矛盾 */
function trial(g: Bridges, b: Bounds, log?: Change[]): boolean {
  for (let progress = true; progress; ) {
    progress = false;
    for (let l = 0; l < g.links.length && !progress; l++) {
      for (let v = b.lo[l]; v <= b.hi[l]; v++) {
        if (b.lo[l] === b.hi[l]) break;
        const t: Bounds = { lo: b.lo.slice(), hi: b.hi.slice() };
        t.lo[l] = t.hi[l] = v;
        if (propagate(g, t, 'connect')) continue;
        if (v === b.lo[l]) {
          b.lo[l]++;
          log?.push({ link: l, kind: 'lo', value: b.lo[l], rule: 'trial', island: g.links[l].a });
        } else if (v === b.hi[l]) {
          b.hi[l]--;
          log?.push({ link: l, kind: 'hi', value: b.hi[l], rule: 'trial', island: g.links[l].a });
        } else continue;
        if (b.lo[l] > b.hi[l] || !propagate(g, b, 'connect', log)) return false;
        progress = true;
        break;
      }
    }
  }
  return true;
}

function run(g: Bridges, b: Bounds, level: Level, log?: Change[]): boolean {
  if (!propagate(g, b, level, log)) return false;
  return level === 'trial' ? trial(g, b, log) : true;
}

function isConnected(g: Bridges, counts: ArrayLike<number>): boolean {
  const { size, root } = components(g, Int8Array.from(counts as ArrayLike<number>));
  return size[root[0]] === g.islands.length;
}

export interface SolveResult {
  solved: boolean;
  /** 決まった橋の数（解けなかったときは、少なくともこの数） */
  counts: number[];
}

export function solve(g: Bridges, level: Level): SolveResult {
  const b: Bounds = { lo: new Int8Array(g.links.length), hi: new Int8Array(g.links.length).fill(2) };
  const ok = run(g, b, level);
  const solved = ok && b.lo.every((x, i) => x === b.hi[i]) && isConnected(g, b.lo);
  return { solved, counts: Array.from(b.lo) };
}

/** 数字・交差・つながり・本数の上限がすべて合っているか */
export function isValid(g: Bridges, counts: ArrayLike<number>): boolean {
  if (counts.length !== g.links.length) return false;
  for (let l = 0; l < g.links.length; l++) {
    if (!(counts[l] >= 0 && counts[l] <= 2)) return false;
    if (counts[l] > 0 && g.links[l].cross.some((x) => counts[x] > 0)) return false;
  }
  for (let i = 0; i < g.islands.length; i++) {
    if (g.inc[i].reduce((t, l) => t + counts[l], 0) !== g.islands[i].n) return false;
  }
  return isConnected(g, counts);
}

/**
 * いまの橋の数（すべて正しいとする）から、次に決まる橋を 1 つ返す。
 * いまより橋が増える所だけを返す（なければ null）
 */
export function nextStep(g: Bridges, counts: ArrayLike<number>): Step | null {
  for (const level of ['basic', 'connect', 'trial'] as Level[]) {
    const b: Bounds = { lo: Int8Array.from(counts as ArrayLike<number>), hi: new Int8Array(g.links.length).fill(2) };
    const log: Change[] = [];
    run(g, b, level, log);
    const hit = log.find((c) => c.kind === 'lo' && c.value > counts[c.link]);
    if (hit) {
      const reason: Step['reason'] = level === 'basic' ? 'island' : level;
      return { link: hit.link, value: hit.value, reason, island: hit.island };
    }
  }
  return null;
}

// ---------- 作る ----------
export const SIZE: Record<Roast, number> = { light: 7, medium: 9, dark: 9 };
export const ISLANDS: Record<Roast, [number, number]> = { light: [8, 11], medium: [14, 18], dark: [19, 24] };
const LEVEL: Record<Roast, Level> = { light: 'basic', medium: 'connect', dark: 'trial' };
const DIRS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

interface Draft {
  islands: Island[];
  /** [島の番号, 島の番号, 本数] */
  bridges: [number, number, number][];
}

/** 島をつないだ形をランダムに育てる */
function grow(rows: number, cols: number, target: number, rng: () => number): Draft {
  // 0 = 空き、1 = 島、2 = 橋
  const occ = new Uint8Array(rows * cols);
  const islands: Island[] = [];
  const bridges: Draft['bridges'] = [];
  const add = (r: number, c: number) => { occ[r * cols + c] = 1; islands.push({ r, c, n: 0 }); return islands.length - 1; };
  const free = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols && occ[r * cols + c] === 0;
  const bridge = (a: number, b: number, k: number) => {
    const A = islands[a], B = islands[b];
    const dr = Math.sign(B.r - A.r), dc = Math.sign(B.c - A.c);
    for (let r = A.r + dr, c = A.c + dc; r !== B.r || c !== B.c; r += dr, c += dc) occ[r * cols + c] = 2;
    bridges.push([a, b, k]);
  };
  const amount = () => (rng() < 0.4 ? 2 : 1);
  add(Math.floor(rng() * rows), Math.floor(rng() * cols));
  for (let tries = 0; islands.length < target && tries < target * 40; tries++) {
    const from = Math.floor(rng() * islands.length);
    const [dr, dc] = DIRS[Math.floor(rng() * 4)];
    const S = islands[from];
    let run = 0;
    while (free(S.r + dr * (run + 1), S.c + dc * (run + 1))) run++;
    if (run < 2) continue;
    const d = 2 + Math.floor(rng() * Math.min(run - 1, 4));
    const r = S.r + dr * d, c = S.c + dc * d;
    // となりに別の島があるとごちゃつくので避ける
    if (DIRS.some(([a, b]) => (a !== -dr || b !== -dc) && r + a >= 0 && r + a < rows && c + b >= 0 && c + b < cols && occ[(r + a) * cols + c + b] === 1)) continue;
    const to = add(r, c);
    bridge(from, to, amount());
    // 一直線上に別の島があれば、ときどきつなぐ
    for (const [er, ec] of DIRS) {
      if (er === -dr && ec === -dc) continue;
      let k = 1;
      while (free(r + er * k, c + ec * k)) k++;
      const rr = r + er * k, cc = c + ec * k;
      if (k >= 2 && rr >= 0 && rr < rows && cc >= 0 && cc < cols && occ[rr * cols + cc] === 1 && rng() < 0.3) {
        bridge(to, islands.findIndex((s) => s.r === rr && s.c === cc), amount());
      }
    }
  }
  return { islands, bridges };
}

function finish(rows: number, cols: number, d: Draft): Bridges {
  const order = d.islands.map((_, i) => i).sort((x, y) => d.islands[x].r - d.islands[y].r || d.islands[x].c - d.islands[y].c);
  const newIndex: number[] = [];
  order.forEach((old, i) => (newIndex[old] = i));
  const islands = order.map((o) => ({ ...d.islands[o] }));
  const ends = new Map<number, number>();
  d.bridges.forEach(([a, b, k]) => {
    const x = newIndex[a], y = newIndex[b];
    ends.set(Math.min(x, y) * 1000 + Math.max(x, y), k);
    islands[x].n += k;
    islands[y].n += k;
  });
  const { links, inc } = buildGraph(rows, cols, islands);
  const solution = links.map((l) => ends.get(Math.min(l.a, l.b) * 1000 + Math.max(l.a, l.b)) ?? 0);
  return { rows, cols, islands, links, inc, solution };
}

export function generate(roast: Roast, seed: number): Bridges {
  const rng = mulberry32(seed * 7919 + 13);
  const n = SIZE[roast];
  const [min, max] = ISLANDS[roast];
  const level = LEVEL[roast];
  let best: Bridges | null = null;
  for (let attempt = 0; attempt < 2000; attempt++) {
    const target = min + Math.floor(rng() * (max - min + 1));
    const g = finish(n, n, grow(n, n, target, rng));
    if (g.islands.length < min) continue;
    if (level === 'basic') {
      if (solve(g, 'basic').solved) return g;
    } else if (level === 'connect') {
      if (!solve(g, 'basic').solved && solve(g, 'connect').solved) return g;
    } else if (!solve(g, 'connect').solved && solve(g, 'trial').solved) return g;
    else if (!best && solve(g, 'trial').solved) best = g;
  }
  return best ?? finish(n, n, grow(n, n, min, rng));
}


// ---------- ヒントで確定した link ----------
/** 確定した link の橋の数を答えの数にそろえる（それ以外はそのまま） */
export function keepFixed(counts: ArrayLike<number>, fixed: readonly number[], solution: ArrayLike<number>): number[] {
  const out = Array.from(counts);
  for (const l of fixed) out[l] = solution[l];
  return out;
}

/** 保存された fixed を読む。なければ空、おかしければ捨てる（ここで返す fixed は、盤面が答えと合っているもの） */
export function readFixed(v: unknown, counts: ArrayLike<number>, solution: ArrayLike<number>): number[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  const seen = new Set<number>();
  for (const l of v) {
    if (!Number.isInteger(l) || l < 0 || l >= solution.length || seen.has(l) || counts[l] !== solution[l]) return null;
    seen.add(l);
  }
  return v as number[];
}

/**
 * 今の橋では、もう合わせられない島（答えは使わない）
 *   ・橋が数字より多い
 *   ・まだかけられる橋（交わらず、相手の島にも余りがある）を足しても数字に届かない
 *   ・数字を満たした島どうしで閉じてしまい、ほかの島とつながれない
 */
export function bridgesClashes(g: Pick<Bridges, 'islands' | 'links' | 'inc'>, counts: ArrayLike<number>): number[] {
  const { islands, links, inc } = g;
  const total = (i: number) => inc[i].reduce((t, l) => t + counts[l], 0);
  const bad = new Set<number>();
  islands.forEach((s, i) => {
    const t = total(i);
    if (t > s.n) { bad.add(i); return; }
    let room = 0;
    for (const l of inc[i]) {
      if (links[l].cross.some((x) => counts[x] > 0)) continue;
      const o = links[l].a === i ? links[l].b : links[l].a;
      room += Math.min(2 - counts[l], Math.max(0, islands[o].n - total(o)));
    }
    if (t + room < s.n) bad.add(i);
  });
  // 橋でつながったまとまりごとに、すべて満たして閉じていないか
  const seen = new Uint8Array(islands.length);
  for (let i0 = 0; i0 < islands.length; i0++) {
    if (seen[i0]) continue;
    const group = [i0];
    seen[i0] = 1;
    for (let q = 0; q < group.length; q++) {
      for (const l of inc[group[q]]) {
        if (!counts[l]) continue;
        const o = links[l].a === group[q] ? links[l].b : links[l].a;
        if (!seen[o]) { seen[o] = 1; group.push(o); }
      }
    }
    if (group.length > 1 && group.length < islands.length && group.every((i) => total(i) === islands[i].n)) group.forEach((i) => bad.add(i));
  }
  return [...bad].sort((a, b) => a - b);
}
