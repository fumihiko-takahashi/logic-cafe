/**
 * 式の色当て：隠れた「正しい式」を当てる。予想した式の 1 文字ごとに、
 * 位置も合う（2）・式にはあるが位置が違う（1）・式にない（0）が返る。
 *
 * 式の決まり：「左辺 = 右辺」。左辺は数と記号（+ - × ÷）を交互に並べ、記号を 1 つ以上使う。
 * 右辺は 0 以上の整数 1 つ。数は 0 から始めない（左辺の数は 1 以上、2 桁まで）。
 * かけ算・わり算を先に計算し、途中で分数になってもよい。
 */
import { mulberry32 } from '../../lib/random';
import { evaluate, type Op } from '../expr';
import type { Roast } from '../types';

export const SYMBOLS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '-', '×', '÷', '='] as const;
export type Sym = (typeof SYMBOLS)[number];
const OPS: Op[] = ['+', '-', '×', '÷'];

export const LENGTH: Record<Roast, number> = { light: 6, medium: 7, dark: 8 };

const cache = new Map<number, string[]>();

/** 長さ len の正しい式をすべて（数と記号を並べながら、その場で計算する） */
export function equations(len: number): string[] {
  const hit = cache.get(len);
  if (hit) return hit;
  const out: string[] = [];
  const nums: number[] = [], ops: Op[] = [];
  const rec = (text: string, k: number) => {
    for (let d = 1; d <= 2 && text.length + d <= k; d++) {
      const lo = d === 1 ? 1 : 10, hi = d === 1 ? 9 : 99;
      for (let v = lo; v <= hi; v++) {
        const t = text + v;
        nums.push(v);
        if (t.length === k) {
          if (ops.length) {
            const f = evaluate(nums, ops);
            if (f && f.d === 1 && f.n >= 0) {
              const rhs = String(f.n);
              if (rhs.length === len - 1 - k) out.push(`${t}=${rhs}`);
            }
          }
        } else if (k - t.length >= 2) {
          for (const o of OPS) { ops.push(o); rec(t + o, k); ops.pop(); }
        }
        nums.pop();
      }
    }
  };
  for (let k = 3; k <= len - 2; k++) rec('', k);
  cache.set(len, out);
  return out;
}

const setCache = new Map<number, Set<string>>();

export function isEquation(s: string, len: number): boolean {
  let set = setCache.get(len);
  if (!set) { set = new Set(equations(len)); setCache.set(len, set); }
  return set.has(s);
}

/** 手がかり：2 = 位置も合う、1 = 式にはあるが位置が違う、0 = 式にない（同じ文字は、答えにある数だけ色がつく） */
export function feedback(secret: string, guess: string): number[] {
  const res = new Array<number>(guess.length).fill(0);
  const left = new Map<string, number>();
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) res[i] = 2;
    else left.set(secret[i], (left.get(secret[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    if (res[i] === 2) continue;
    const k = left.get(guess[i]) ?? 0;
    if (k > 0) { res[i] = 1; left.set(guess[i], k - 1); }
  }
  return res;
}

/** feedback を 3 進数の 1 つの数にしたもの（比べるときに速い） */
function feedbackCode(secret: string, guess: string): number {
  let code = 0;
  const m = feedback(secret, guess);
  for (let i = 0; i < m.length; i++) code = code * 3 + m[i];
  return code;
}

export interface Row { guess: string; marks: number[] }

/** 答えになりうる式（むずかしいは、かけ算かわり算を含む式だけ） */
const answerCache = new Map<Roast, string[]>();
export function answers(roast: Roast): string[] {
  let list = answerCache.get(roast);
  if (!list) {
    list = equations(LENGTH[roast]).filter((s) => roast !== 'dark' || /[×÷]/.test(s));
    answerCache.set(roast, list);
  }
  return list;
}

export function candidates(roast: Roast, rows: readonly Row[]): string[] {
  return answers(roast).filter((c) => rows.every((r) => feedback(c, r.guess).every((m, i) => m === r.marks[i])));
}

export function secretFor(roast: Roast, seed: number): string {
  const list = answers(roast);
  const rng = mulberry32((seed ^ 0x65716773) >>> 0);
  return list[Math.floor(rng() * list.length)];
}

/** ヒントで伝える、候補すべてに共通すること */
export type Fact =
  | { kind: 'at'; pos: number; sym: string }
  | { kind: 'used'; sym: string }
  | { kind: 'unused'; sym: string }
  | { kind: 'mulDiv' }
  | { kind: 'count'; total: number };

/**
 * 候補すべてに共通する、まだ分かっていないことを 1 つ選ぶ。
 * known = すでに位置まで分かっている場所（緑になった場所）
 */
export function pickFact(cands: readonly string[], known: readonly boolean[], tried: ReadonlySet<string>): Fact {
  if (!cands.length) return { kind: 'count', total: 0 };
  const len = cands[0].length;
  for (let i = 0; i < len; i++) {
    if (known[i]) continue;
    if (cands.every((c) => c[i] === cands[0][i])) return { kind: 'at', pos: i, sym: cands[0][i] };
  }
  for (const s of SYMBOLS) {
    if (s === '=') continue;
    if (!tried.has(s) && cands.every((c) => c.includes(s))) return { kind: 'used', sym: s };
  }
  for (const s of SYMBOLS) {
    if (!tried.has(s) && cands.every((c) => !c.includes(s))) return { kind: 'unused', sym: s };
  }
  if (!tried.has('×') && !tried.has('÷') && cands.every((c) => /[×÷]/.test(c))) return { kind: 'mulDiv' };
  return { kind: 'count', total: cands.length };
}

/** 候補のうち、次に試すとよく絞れるもの（返る手がかりの種類がいちばん多いもの。候補が多いときは一部で比べる） */
export function suggest(cands: readonly string[]): string | null {
  if (!cands.length) return null;
  if (cands.length <= 2) return cands[0];
  // 候補が多いときは、試す式も比べる相手も間引く（画面が止まらないように）
  const sample = (list: readonly string[], max: number) =>
    list.length > max ? list.filter((_, i) => i % Math.ceil(list.length / max) === 0) : list;
  const pool = sample(cands, 40);
  const against = sample(cands, 600);
  let best = pool[0], bestKinds = -1;
  const seen = new Set<number>();
  for (const g of pool) {
    seen.clear();
    for (const c of against) seen.add(feedbackCode(c, g));
    if (seen.size > bestKinds) { best = g; bestKinds = seen.size; }
  }
  return best;
}

/** 画面に出す文字（ひき算は全角のマイナス） */
export const symText = (s: string) => (s === '-' ? '−' : s);
export const symSpeech = (s: string) => ({ '+': 'たす', '-': 'ひく', '×': 'かける', '÷': 'わる', '=': 'イコール' } as Record<string, string>)[s] ?? s;

/**
 * 入力中の式のうち、これまでの手がかりに合わない文字の位置（答えは使わず、返ってきた色だけから決める）
 *   ・● で決まった位置に、別の文字を入れた
 *   ・○ か色なしだった位置に、同じ文字を入れた
 *   ・その文字が式にいくつあるか分かっている（色なしが出た）のに、それより多く入れた
 */
export function inputClashes(rows: readonly Row[], input: string): number[] {
  const cs = [...input];
  const bad = new Set<number>();
  const exact = new Map<string, number>();
  for (const r of rows) {
    const g = [...r.guess];
    cs.forEach((c, i) => {
      if (r.marks[i] === 2 && g[i] !== c) bad.add(i);
      if (r.marks[i] !== 2 && g[i] === c) bad.add(i);
    });
    for (const c of new Set(g)) {
      const at = g.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
      if (at.some((i) => r.marks[i] === 0)) exact.set(c, at.filter((i) => r.marks[i] > 0).length);
    }
  }
  for (const [c, k] of exact) {
    const at = cs.map((x, i) => (x === c ? i : -1)).filter((i) => i >= 0);
    if (at.length > k) at.forEach((i) => bad.add(i));
  }
  return [...bad].sort((a, b) => a - b);
}
