// 数当て（Hit & Blow 形式）のエンジン
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export const LENGTH: Record<Roast, number> = { light: 3, medium: 4, dark: 5 };

/**
 * 「いま合う候補から 1 つ選んで打つ」だけの戦略で、全ての答えを順に試して数えた平均の手数。
 * 乱数で選ぶ戦略を試して算出した値（3 桁は全 720 通り、4・5 桁は 1500 通りの無作為抽出。実測 5.25 / 5.48 / 5.99、最大 9 手）。
 */
export const TYPICAL: Record<Roast, number> = { light: 5.3, medium: 5.5, dark: 6.0 };

export interface Feedback { hit: number; blow: number }
export interface Row { guess: number[]; hit: number; blow: number }

export function secretFor(roast: Roast, seed: number): number[] {
  const rng = mulberry32((seed ^ 0x6e756d65) >>> 0);
  return shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng).slice(0, LENGTH[roast]);
}

export function isValidGuess(g: number[], n: number): boolean {
  return g.length === n && g.every((d) => Number.isInteger(d) && d >= 0 && d <= 9) && new Set(g).size === n;
}

export function feedback(secret: number[], guess: number[]): Feedback {
  let hit = 0, common = 0;
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === secret[i]) hit++;
    if (secret.includes(guess[i])) common++;
  }
  return { hit, blow: common - hit };
}

/** n 桁・全て異なる数の全列挙 */
const allCache = new Map<number, number[][]>();
export function allCodes(n: number): number[][] {
  const hit = allCache.get(n);
  if (hit) return hit;
  const out: number[][] = [];
  const cur: number[] = [];
  const used = new Array<boolean>(10).fill(false);
  const rec = () => {
    if (cur.length === n) { out.push(cur.slice()); return; }
    for (let d = 0; d < 10; d++) {
      if (used[d]) continue;
      used[d] = true; cur.push(d);
      rec();
      cur.pop(); used[d] = false;
    }
  };
  rec();
  allCache.set(n, out);
  return out;
}

/** これまでの結果すべてと矛盾しない数 */
export function candidates(n: number, rows: Row[]): number[][] {
  let c = allCodes(n);
  for (const r of rows) {
    c = c.filter((x) => {
      const f = feedback(x, r.guess);
      return f.hit === r.hit && f.blow === r.blow;
    });
  }
  return c;
}

export type Fact =
  | { kind: 'used'; digit: number }
  | { kind: 'unused'; digit: number }
  | { kind: 'at'; digit: number; pos: number }
  | { kind: 'count'; digit: number; with: number; total: number };

/** 候補全体から言える確実なこと。memo（0 未定 / 1 使う / 2 使わない）にまだ反映されていないものを優先する */
export function certainFacts(cands: number[][]): Fact[] {
  const facts: Fact[] = [];
  if (!cands.length) return facts;
  const n = cands[0].length;
  const total = cands.length;
  for (let d = 0; d < 10; d++) {
    const k = cands.reduce((a, c) => a + (c.includes(d) ? 1 : 0), 0);
    if (k === total) facts.push({ kind: 'used', digit: d });
    else if (k === 0) facts.push({ kind: 'unused', digit: d });
  }
  for (let p = 0; p < n; p++) {
    const d = cands[0][p];
    if (cands.every((c) => c[p] === d)) facts.push({ kind: 'at', digit: d, pos: p });
  }
  return facts;
}

/** 確実なことが何もないときに言える、本当のこと（一番どちらとも言える数字の登場数） */
export function balancedFact(cands: number[][]): Fact {
  const total = cands.length;
  let best = 0, bestK = 0, bestGap = Infinity;
  for (let d = 0; d < 10; d++) {
    const k = cands.reduce((a, c) => a + (c.includes(d) ? 1 : 0), 0);
    const gap = Math.abs(k * 2 - total);
    if (gap < bestGap) { bestGap = gap; best = d; bestK = k; }
  }
  return { kind: 'count', digit: best, with: bestK, total };
}

/** 2 段階目のヒント：memo にまだ入っていない確実な事実を優先して 1 つ */
export function pickFact(cands: number[][], memo: number[]): Fact {
  const facts = certainFacts(cands);
  const fresh = facts.find((f) =>
    (f.kind === 'used' && memo[f.digit] !== 1) || (f.kind === 'unused' && memo[f.digit] !== 2));
  return fresh ?? facts.find((f) => f.kind === 'at') ?? facts[0] ?? balancedFact(cands);
}

/** memo が候補全体と食い違っている数字（○なのにどの候補にも無い、×なのに全候補にある） */
export function memoMistake(cands: number[][], memo: number[]): number | -1 {
  if (!cands.length) return -1;
  for (let d = 0; d < 10; d++) {
    const k = cands.reduce((a, c) => a + (c.includes(d) ? 1 : 0), 0);
    if (memo[d] === 1 && k === 0) return d;
    if (memo[d] === 2 && k === cands.length) return d;
  }
  return -1;
}

/** 3 段階目：入力欄に入れる候補（先頭のもの。答えを知っているわけではない） */
export function suggest(cands: number[][]): number[] | null {
  return cands.length ? cands[0] : null;
}

/** 合う候補を毎回乱数で選んで打つ戦略の手数（上限つき） */
export function simulate(secret: number[], rng: () => number, limit = 30): number {
  const n = secret.length;
  let c = allCodes(n);
  for (let t = 1; t <= limit; t++) {
    const g = c[Math.floor(rng() * c.length)];
    const f = feedback(secret, g);
    if (f.hit === n) return t;
    c = c.filter((x) => { const y = feedback(x, g); return y.hit === f.hit && y.blow === f.blow; });
  }
  return limit;
}
