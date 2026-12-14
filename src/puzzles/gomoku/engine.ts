/**
 * 詰め五目：黒は毎回「四」（次に五がそろう形）を作り、白はそれを止めるしかない。四を続けて、五をそろえる。
 * 五は縦・横・斜めに 5 つ以上並べば勝ち（長連も勝ちとする）。
 *
 * 黒の手のあと：
 * - 黒が五をそろえたら勝ち
 * - 黒の手が四でない、または白が先に五をそろえられる形が残っていたら、その手は打てない
 * - 黒の四の止めどころが 1 つなら、白はそこに打つ。2 つ以上（両四・活四）なら、白は一つを止め、黒が残りで勝つ
 */
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

export const EMPTY = 0, BLACK = 1, WHITE = 2;
export const SIZE = 9;
const DIRS: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];

export type Board = Int8Array;

const inside = (n: number, r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n;

/** i に color を置くと五（以上）がそろうか（i が空いている前提） */
export function makesFive(b: Board, n: number, i: number, color: number): boolean {
  const r = Math.floor(i / n), c = i % n;
  for (const [dr, dc] of DIRS) {
    let k = 1;
    for (let s = 1; inside(n, r + dr * s, c + dc * s) && b[(r + dr * s) * n + c + dc * s] === color; s++) k++;
    for (let s = 1; inside(n, r - dr * s, c - dc * s) && b[(r - dr * s) * n + c - dc * s] === color; s++) k++;
    if (k >= 5) return true;
  }
  return false;
}

/** color が次に打てば五になる空き点 */
export function winPoints(b: Board, n: number, color: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n * n; i++) if (b[i] === EMPTY && makesFive(b, n, i, color)) out.push(i);
  return out;
}

/** i を通る 4 本の線の上（i から 4 マス以内）で、color が次に打てば五になる空き点（i に color が置いてある前提） */
export function winPointsThrough(b: Board, n: number, i: number, color: number): number[] {
  const out: number[] = [];
  const r = Math.floor(i / n), c = i % n;
  for (const [dr, dc] of DIRS) for (let s = -4; s <= 4; s++) {
    if (!s) continue;
    const rr = r + dr * s, cc = c + dc * s;
    if (!inside(n, rr, cc)) continue;
    const j = rr * n + cc;
    if (b[j] === EMPTY && !out.includes(j) && makesFive(b, n, j, color)) out.push(j);
  }
  return out;
}

export function hasFive(b: Board, n: number, color: number): boolean {
  for (let i = 0; i < n * n; i++) {
    if (b[i] !== color) continue;
    b[i] = EMPTY;
    const f = makesFive(b, n, i, color);
    b[i] = color;
    if (f) return true;
  }
  return false;
}

export type MoveResult =
  | { kind: 'five' }
  | { kind: 'notFour' }
  | { kind: 'whiteWins'; at: number }
  | { kind: 'four'; block: number; next: Board; doubled: boolean };

/** 黒が i に打った結果 */
export function playBlack(b: Board, n: number, i: number): MoveResult {
  if (makesFive(b, n, i, BLACK)) return { kind: 'five' };
  const next = b.slice() as Board;
  next[i] = BLACK;
  const wins = winPoints(next, n, BLACK);
  if (!wins.length) return { kind: 'notFour' };
  const w = winPoints(next, n, WHITE);
  if (w.length) return { kind: 'whiteWins', at: w[0] };
  next[wins[0]] = WHITE;
  return { kind: 'four', block: wins[0], next, doubled: wins.length >= 2 };
}

/**
 * 四になる黒の手（五になる手も含む）。
 * 黒にはもともと五になる点がない（あれば五を打つ）ので、新しい四は打った石を通る線の上にしかできない
 */
function fourMoves(b: Board, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n * n; i++) {
    if (b[i] !== EMPTY) continue;
    if (makesFive(b, n, i, BLACK)) { out.push(i); continue; }
    const r = Math.floor(i / n), c = i % n;
    let near = 0;
    for (const [dr, dc] of DIRS) for (let s = -4; s <= 4; s++) {
      if (!s) continue;
      const rr = r + dr * s, cc = c + dc * s;
      if (inside(n, rr, cc) && b[rr * n + cc] === BLACK) near++;
    }
    if (near < 3) continue;
    b[i] = BLACK;
    const ok = winPointsThrough(b, n, i, BLACK).length > 0;
    b[i] = EMPTY;
    if (ok) out.push(i);
  }
  return out;
}

/** depth 手以内（黒の手の数）で勝てる最初の手。勝てなければ -1 */
export function winningMove(b: Board, n: number, depth: number): number {
  if (depth <= 0) return -1;
  const moves = fourMoves(b, n);
  for (const m of moves) if (makesFive(b, n, m, BLACK)) return m;
  if (depth < 2) return -1;
  for (const m of moves) {
    const res = playBlack(b, n, m);
    if (res.kind !== 'four') continue;
    if (res.doubled) return m;
    if (winningMove(res.next, n, depth - 1) >= 0) return m;
  }
  return -1;
}

/**
 * 最短で何手（黒の手の数）で勝てるか。max 手までに勝てなければ -1。
 * 同じ局面に別の順で来ることが多いので、調べた結果を覚えておく
 */
export function shortestWin(b: Board, n: number, max: number): number {
  const memo = new Map<string, { limit: number; res: number }>();
  const rec = (x: Board, limit: number): number => {
    if (limit <= 0) return Infinity;
    const key = boardText(x);
    const hit = memo.get(key);
    if (hit && (hit.res <= limit || hit.limit >= limit)) return hit.res <= limit ? hit.res : Infinity;
    const moves = fourMoves(x, n);
    let best = Infinity;
    if (moves.some((m) => makesFive(x, n, m, BLACK))) best = 1;
    else if (limit >= 2) {
      for (const m of moves) {
        const res = playBlack(x, n, m);
        if (res.kind !== 'four') continue;
        if (res.doubled) { best = 2; break; }
        const sub = rec(res.next, Math.min(limit, best - 1) - 1);
        if (1 + sub < best) best = 1 + sub;
      }
    }
    memo.set(key, { limit, res: best });
    return best <= limit ? best : Infinity;
  };
  const r = rec(b, max);
  return Number.isFinite(r) ? r : -1;
}

export interface Puzzle { n: number; board: Board; moves: number }

interface Spec { moves: [number, number]; black: [number, number]; white: [number, number] }
export const SPEC: Record<Roast, Spec> = {
  light: { moves: [2, 2], black: [7, 9], white: [6, 8] },
  medium: { moves: [3, 4], black: [9, 11], white: [8, 10] },
  dark: { moves: [5, 6], black: [10, 13], white: [9, 12] },
};

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const n = SIZE;
  const rng = mulberry32((seed ^ 0x676f6d6b) >>> 0);
  const between = (a: [number, number]) => a[0] + Math.floor(rng() * (a[1] - a[0] + 1));
  for (;;) {
    const b = new Int8Array(n * n) as Board;
    // 真ん中寄りの 7×7 に石を置く
    const place = (color: number, k: number) => {
      let guard = 0;
      while (k > 0 && guard++ < 500) {
        const r = 1 + Math.floor(rng() * (n - 2)), c = 1 + Math.floor(rng() * (n - 2));
        const i = r * n + c;
        if (b[i] !== EMPTY) continue;
        b[i] = color;
        k--;
      }
    };
    place(BLACK, between(spec.black));
    place(WHITE, between(spec.white));
    if (hasFive(b, n, BLACK) || hasFive(b, n, WHITE)) continue;
    // はじめから四がある（1 手で五になる）・白に四がある局面は使わない
    if (winPoints(b, n, BLACK).length || winPoints(b, n, WHITE).length) continue;
    const d = shortestWin(b, n, spec.moves[1]);
    if (d < spec.moves[0]) continue;
    return { n, board: b, moves: d };
  }
}

/** 盤面を文字にする（保存・テスト用）。. 空き、x 黒、o 白 */
export const boardText = (b: Board) => Array.from(b, (v) => '.xo'[v]).join('');
