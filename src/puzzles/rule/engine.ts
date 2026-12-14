/**
 * 規則当て：3 つの数の並び（1〜20）に、隠れた規則がある。並びを試すと、規則に合うか（○×）が返る。
 * 試した結果をもとに、選択肢の中から隠れた規則を当てる。
 * 最初に見せる 2 つの例は、どの選択肢にも合うものにする（例だけでは決められない）。
 */
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export type Triple = [number, number, number];
export const MIN = 1, MAX = 20;

export interface Rule { id: string; text: string; test: (t: Triple) => boolean; level: 1 | 2 | 3 }

const even = (x: number) => x % 2 === 0;

export const RULES: Rule[] = [
  { id: 'asc', text: '小さい順に並んでいる', test: ([a, b, c]) => a < b && b < c, level: 1 },
  { id: 'desc', text: '大きい順に並んでいる', test: ([a, b, c]) => a > b && b > c, level: 1 },
  { id: 'allEven', text: '3 つとも偶数', test: (t) => t.every(even), level: 1 },
  { id: 'allOdd', text: '3 つとも奇数', test: (t) => t.every((x) => !even(x)), level: 1 },
  { id: 'distinct', text: '3 つとも違う数', test: ([a, b, c]) => a !== b && b !== c && a !== c, level: 1 },
  { id: 'under10', text: '3 つとも 10 より小さい', test: (t) => t.every((x) => x < 10), level: 1 },
  { id: 'firstLtLast', text: '最初の数より、最後の数が大きい', test: ([a, , c]) => a < c, level: 2 },
  { id: 'sumEven', text: '3 つの合計が偶数', test: ([a, b, c]) => even(a + b + c), level: 2 },
  { id: 'anyEven', text: '少なくとも 1 つは偶数', test: (t) => t.some(even), level: 2 },
  { id: 'midMax', text: '真ん中の数が、いちばん大きい', test: ([a, b, c]) => b > a && b > c, level: 2 },
  { id: 'midMin', text: '真ん中の数が、いちばん小さい', test: ([a, b, c]) => b < a && b < c, level: 2 },
  { id: 'firstMax', text: '最初の数が、いちばん大きい', test: ([a, b, c]) => a > b && a > c, level: 2 },
  { id: 'sumLe30', text: '3 つの合計が 30 以下', test: ([a, b, c]) => a + b + c <= 30, level: 2 },
  { id: 'anyTenPlus', text: '少なくとも 1 つは 10 以上', test: (t) => t.some((x) => x >= 10), level: 2 },
  { id: 'arith', text: '同じ数ずつ増える（減る）。差が 0 でもよい', test: ([a, b, c]) => b - a === c - b, level: 3 },
  { id: 'sumAB', text: '最初の 2 つの和が、最後の数', test: ([a, b, c]) => a + b === c, level: 3 },
  { id: 'sum3', text: '3 つの合計が 3 の倍数', test: ([a, b, c]) => (a + b + c) % 3 === 0, level: 3 },
  { id: 'nearStep', text: '隣どうしの差が、どれも 3 以下', test: ([a, b, c]) => Math.abs(a - b) <= 3 && Math.abs(b - c) <= 3, level: 3 },
  { id: 'lastMax', text: '最後の数が、いちばん大きい', test: ([a, b, c]) => c > a && c > b, level: 3 },
  { id: 'anyFive', text: '少なくとも 1 つは 5 の倍数', test: (t) => t.some((x) => x % 5 === 0), level: 3 },
];

export const ruleById = (id: string) => RULES.find((r) => r.id === id)!;

/** すべての並び（20×20×20） */
export const ALL: Triple[] = [];
for (let a = MIN; a <= MAX; a++) for (let b = MIN; b <= MAX; b++) for (let c = MIN; c <= MAX; c++) ALL.push([a, b, c]);

export interface Puzzle {
  /** 選択肢（規則の id）。answer はこの中の一つ */
  options: string[];
  answer: string;
  /** 最初に見せる例（答えの規則に合い、どの選択肢にも合う） */
  examples: Triple[];
}

interface Spec { options: number; maxLevel: 1 | 2 | 3; close: boolean }
export const SPEC: Record<Roast, Spec> = {
  light: { options: 4, maxLevel: 2, close: false },
  medium: { options: 5, maxLevel: 3, close: false },
  dark: { options: 6, maxLevel: 3, close: true },
};

/** 2 つの規則の答えが同じになる並びの割合 */
function agreement(a: Rule, b: Rule): number {
  let k = 0;
  for (const t of ALL) if (a.test(t) === b.test(t)) k++;
  return k / ALL.length;
}

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x72756c65) >>> 0);
  const pool = RULES.filter((r) => r.level <= spec.maxLevel);
  for (;;) {
    const answer = pool[Math.floor(rng() * pool.length)];
    if (roast === 'light' && answer.level > 1 && rng() < 0.5) continue;
    let others = shuffle(pool.filter((r) => r !== answer), rng);
    // むずかしいは、答えとよく似た（同じ結果になることが多い）規則を選択肢に入れる
    if (spec.close) others = others.map((r) => ({ r, a: agreement(r, answer) + rng() * 0.1 })).sort((x, y) => y.a - x.a).map((x) => x.r);
    const opts = [answer, ...others.slice(0, spec.options - 1)];
    // どの選択肢にも合う例が 2 つ以上あるか
    const common = ALL.filter((t) => opts.every((r) => r.test(t)));
    if (common.length < 2) continue;
    // 選択肢どうしは、必ずどこかで結果が分かれる
    let ok = true;
    for (let i = 0; i < opts.length && ok; i++) for (let j = i + 1; j < opts.length; j++) if (agreement(opts[i], opts[j]) === 1) { ok = false; break; }
    if (!ok) continue;
    const ex = shuffle(common, rng).slice(0, 2);
    return { options: shuffle(opts, rng).map((r) => r.id), answer: answer.id, examples: ex };
  }
}

/** 試した結果に合う選択肢 */
export function consistent(p: Puzzle, tests: readonly { t: Triple; ok: boolean }[]): string[] {
  return p.options.filter((id) => tests.every((x) => ruleById(id).test(x.t) === x.ok));
}

/** 合う選択肢をいちばんよく分ける並び（結果が ○ と × に、なるべく半分ずつ分かれる） */
export function bestTest(cands: readonly string[], tried: ReadonlySet<string>): Triple | null {
  if (cands.length < 2) return null;
  let best: Triple | null = null, bestScore = Infinity;
  for (const t of ALL) {
    if (tried.has(t.join(','))) continue;
    const yes = cands.filter((id) => ruleById(id).test(t)).length;
    const score = Math.abs(yes * 2 - cands.length);
    if (yes > 0 && yes < cands.length && score < bestScore) { best = t; bestScore = score; if (score === 0) break; }
  }
  return best;
}

/** 選んだ規則と答えの規則で、結果が分かれる並びの一つ（まちがえたときに見せる） */
export function separating(a: string, b: string): Triple {
  const ra = ruleById(a), rb = ruleById(b);
  const splits = (t: Triple) => ra.test(t) !== rb.test(t);
  // 同じ数を含まない並びがあれば、そちらを見せる（同じ数のときの決まりに迷わないように）
  return ALL.find((t) => splits(t) && t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) ?? ALL.find(splits)!;
}
