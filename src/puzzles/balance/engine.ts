/**
 * 天秤：見た目が同じ玉の中に、重さの違う玉が 1 つだけある。天秤を決められた回数だけ使って、その玉を見つける。
 *
 * 答えの玉は最初に決めない。量るたびに、それまでの結果と矛盾しない結果のうち、いちばん決めにくくなるものを返す
 * （運では当たらず、正しい量り方でしか解けない）。答えたときに候補が 2 つ以上残っていれば「まだ決めきれない」。
 */
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

/**
 * heavy：重い玉が 1 つと分かっている。玉を当てる
 * ball：重いか軽いかは分からない。玉だけを当てる
 * both：重いか軽いかは分からない。玉と、重いか軽いかを当てる
 */
export type Mode = 'heavy' | 'ball' | 'both';

export interface BalancePuzzle {
  /** 調べる玉の数（番号 0〜n-1） */
  n: number;
  /** 本物と分かっている玉を 1 つ添えるか（番号 n） */
  ref: boolean;
  /** 量れる回数 */
  k: number;
  mode: Mode;
  /** 最初から分かっている量りの結果（「1 回目はもう量ってある」問題）。量れる回数 k には数えない */
  pre: Weighing[];
}

/** 皿にのせた玉。左が重ければ 1、右が重ければ -1、つり合えば 0 */
export type Result = -1 | 0 | 1;
export interface Weighing {
  l: number[];
  r: number[];
  res: Result;
}

/** 候補：玉 ball が、dir = 1 なら重い、-1 なら軽い */
export interface Cand {
  ball: number;
  dir: 1 | -1;
}

/**
 * 問題のひな形。玉の数は ns から選ぶ。pre = 1 なら、量りの結果を 1 つ最初から見せる
 * （どの玉が「重いかも」「軽いかも」「本物」かが問題ごとに変わり、考える量り方も変わる）
 */
interface Template { mode: Mode; ns: number[]; ref: boolean; k: number; pre: 0 | 1 }
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const TEMPLATES: Record<Roast, Template[]> = {
  light: [
    { mode: 'heavy', ns: range(4, 9), ref: false, k: 2, pre: 0 },
    { mode: 'heavy', ns: range(4, 9), ref: false, k: 1, pre: 1 },
    { mode: 'heavy', ns: range(10, 18), ref: false, k: 2, pre: 1 },
    { mode: 'ball', ns: [3, 4], ref: false, k: 2, pre: 0 },
    { mode: 'both', ns: [3], ref: false, k: 2, pre: 0 },
    { mode: 'both', ns: [4], ref: true, k: 2, pre: 0 },
    { mode: 'ball', ns: range(5, 8), ref: false, k: 2, pre: 1 },
  ],
  medium: [
    { mode: 'ball', ns: range(10, 13), ref: false, k: 3, pre: 0 },
    { mode: 'heavy', ns: range(12, 27), ref: false, k: 2, pre: 1 },
    { mode: 'ball', ns: range(9, 13), ref: false, k: 2, pre: 1 },
    { mode: 'both', ns: range(7, 10), ref: false, k: 2, pre: 1 },
    { mode: 'both', ns: range(7, 10), ref: true, k: 2, pre: 1 },
  ],
  dark: [
    { mode: 'both', ns: range(10, 12), ref: false, k: 3, pre: 0 },
    { mode: 'both', ns: [13], ref: true, k: 3, pre: 0 },
    { mode: 'both', ns: range(13, 20), ref: false, k: 3, pre: 1 },
    { mode: 'both', ns: range(13, 20), ref: true, k: 3, pre: 1 },
    { mode: 'ball', ns: range(14, 22), ref: false, k: 3, pre: 1 },
  ],
};

/** 最初からある量りの結果を作る。残りの回数ちょうどで決められ、1 回少ないと決められないものを選ぶ */
function makePre(p: BalancePuzzle, rng: () => number): Weighing[] | null {
  const N = ballCount(p);
  for (let t = 0; t < 300; t++) {
    const per = 1 + Math.floor(rng() * Math.floor(N / 2));
    const order = shuffle(Array.from({ length: N }, (_, i) => i), rng);
    const l = order.slice(0, per).sort((a, b) => a - b);
    const r = order.slice(per, 2 * per).sort((a, b) => a - b);
    const all = initialCands({ ...p, pre: [] });
    const outs = ([1, 0, -1] as Result[]).filter((res) => all.some((c) => resultFor(c, l, r) === res));
    const res = outs[Math.floor(rng() * outs.length)];
    const pre = [{ l, r, res }];
    const cs = initialCands({ ...p, pre });
    if (decided(p, cs)) continue;
    if (solvable(p, cs, p.k) && !solvable(p, cs, p.k - 1)) return pre;
  }
  return null;
}

export function generate(roast: Roast, seed: number): BalancePuzzle {
  const rng = mulberry32((seed ^ 0x62616c32) >>> 0);
  const ts = TEMPLATES[roast];
  for (let t = 0; t < 20; t++) {
    const tp = ts[Math.floor(rng() * ts.length)];
    const n = tp.ns[Math.floor(rng() * tp.ns.length)];
    const p: BalancePuzzle = { n, ref: tp.ref, k: tp.k, mode: tp.mode, pre: [] };
    if (!tp.pre) {
      if (solvable(p, initialCands(p), p.k) && !solvable(p, initialCands(p), p.k - 1)) return p;
      continue;
    }
    const pre = makePre(p, rng);
    if (pre) return { ...p, pre };
  }
  // ここには来ないはずだが、念のための逃げ道（よく知られた 12 個・3 回）
  return roast === 'light'
    ? { n: 9, ref: false, k: 2, mode: 'heavy', pre: [] }
    : { n: 12, ref: false, k: 3, mode: roast === 'medium' ? 'ball' : 'both', pre: [] };
}

/** 天秤にのせられる玉の数（本物の玉を含む） */
export const ballCount = (p: BalancePuzzle) => p.n + (p.ref ? 1 : 0);

/** 量り始めるときの候補（最初から分かっている結果に合うもの） */
export function initialCands(p: BalancePuzzle): Cand[] {
  const out: Cand[] = [];
  for (let b = 0; b < p.n; b++) {
    for (const dir of p.mode === 'heavy' ? [1 as const] : [1 as const, -1 as const]) {
      const c = { ball: b, dir };
      if (p.pre.every((w) => resultFor(c, w.l, w.r) === w.res)) out.push(c);
    }
  }
  return out;
}

/** 候補 c が正しいとき、その量り方で出る結果 */
export function resultFor(c: Cand, l: number[], r: number[]): Result {
  if (l.includes(c.ball)) return c.dir;
  if (r.includes(c.ball)) return (-c.dir) as Result;
  return 0;
}

export function candsAfter(p: BalancePuzzle, ws: Weighing[]): Cand[] {
  return initialCands(p).filter((c) => ws.every((w) => resultFor(c, w.l, w.r) === w.res));
}

/** 答えが一つに決まっていれば、その答え（玉、both なら向きも） */
export function decided(p: BalancePuzzle, cands: Cand[]): Cand | null {
  if (!cands.length) return null;
  if (p.mode === 'both') return cands.length === 1 ? cands[0] : null;
  return cands.every((c) => c.ball === cands[0].ball) ? cands[0] : null;
}

// ---------- 何回で決められるか（玉を「どちらもありうる・重いかも・軽いかも・本物」の 4 種類の数で表す） ----------
export interface Kinds {
  u: number;
  h: number;
  l: number;
  g: number;
}

/** 玉ごとの種類：'u' どちらもありうる、'h' 重いかも、'l' 軽いかも、'g' 本物 */
export function kindsOf(p: BalancePuzzle, cands: Cand[]): ('u' | 'h' | 'l' | 'g')[] {
  const out: ('u' | 'h' | 'l' | 'g')[] = [];
  for (let b = 0; b < ballCount(p); b++) {
    const hv = cands.some((c) => c.ball === b && c.dir === 1);
    const lt = cands.some((c) => c.ball === b && c.dir === -1);
    out.push(hv && lt ? 'u' : hv ? 'h' : lt ? 'l' : 'g');
  }
  return out;
}

const count = (ks: ('u' | 'h' | 'l' | 'g')[]): Kinds => ({
  u: ks.filter((k) => k === 'u').length,
  h: ks.filter((k) => k === 'h').length,
  l: ks.filter((k) => k === 'l').length,
  g: ks.filter((k) => k === 'g').length,
});

const isDone = (mode: Mode, s: Kinds) => (mode === 'both' ? 2 * s.u + s.h + s.l <= 1 : s.u + s.h + s.l <= 1);

/** 皿にのせる数：左右それぞれ、4 種類から何個ずつ */
export interface Plan {
  L: Kinds;
  R: Kinds;
}

/** 量った後の種類の数（左が重い・つり合う・右が重いの 3 通り）。候補がなくなる結果は null */
function branches(s: Kinds, { L, R }: Plan): (Kinds | null)[] {
  const size = (k: Kinds) => k.u * 2 + k.h + k.l;
  const total = s.u + s.h + s.l + s.g;
  const mk = (u: number, h: number, l: number): Kinds | null => {
    const k = { u, h, l, g: total - u - h - l };
    return size(k) ? k : null;
  };
  return [
    mk(0, L.u + L.h, R.u + R.l), // 左が重い
    mk(s.u - L.u - R.u, s.h - L.h - R.h, s.l - L.l - R.l), // つり合う
    mk(0, R.u + R.h, L.u + L.l), // 右が重い
  ];
}

const memo = new Map<string, Plan | null | 'done'>();

/** あと r 回で必ず決められる量り方（決まっていれば 'done'、無理なら null） */
export function bestPlan(mode: Mode, s: Kinds, r: number): Plan | null | 'done' {
  if (isDone(mode, s)) return 'done';
  if (r <= 0) return null;
  // 候補の数が 3^r を超えると決めきれない（玉だけを当てるときは、最後の 1 玉の向きは要らないので少し甘く）
  const cands = 2 * s.u + s.h + s.l;
  if (mode === 'both' && cands > 3 ** r) return null;
  if (mode !== 'both' && s.u + s.h + s.l > 3 ** r) return null;
  const key = `${mode}|${s.u},${s.h},${s.l},${s.g}|${r}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let found: Plan | null = null;
  // 少ない数の玉から順に試す（ヒントで見せる量り方が、なるべく簡単になるように）
  search: for (let per = 1; per <= Math.floor((s.u + s.h + s.l + s.g) / 2); per++) {
    for (let lu = 0; lu <= Math.min(s.u, per); lu++)
      for (let ru = 0; ru <= Math.min(s.u - lu, per); ru++)
        for (let lh = 0; lh <= Math.min(s.h, per - lu); lh++)
          for (let rh = 0; rh <= Math.min(s.h - lh, per - ru); rh++)
            for (let ll = 0; ll <= Math.min(s.l, per - lu - lh); ll++)
              for (let rl = 0; rl <= Math.min(s.l - ll, per - ru - rh); rl++) {
                const lg = per - lu - lh - ll, rg = per - ru - rh - rl;
                if (lg + rg > s.g) continue;
                const plan: Plan = { L: { u: lu, h: lh, l: ll, g: lg }, R: { u: ru, h: rh, l: rl, g: rg } };
                if (branches(s, plan).every((b) => b === null || bestPlan(mode, b, r - 1) !== null)) {
                  found = plan;
                  break search;
                }
              }
  }
  memo.set(key, found);
  return found;
}

/** いまの候補から、あと r 回で決められるか */
export function solvable(p: BalancePuzzle, cands: Cand[], r: number): boolean {
  return bestPlan(p.mode, count(kindsOf(p, cands)), r) !== null;
}

/** 量り方の例を、実際の玉の番号にする（番号の小さい玉から使う） */
export function planToBalls(p: BalancePuzzle, cands: Cand[], plan: Plan): { l: number[]; r: number[] } {
  const ks = kindsOf(p, cands);
  const pool: Record<'u' | 'h' | 'l' | 'g', number[]> = { u: [], h: [], l: [], g: [] };
  ks.forEach((k, b) => pool[k].push(b));
  const take = (k: Kinds) => (['u', 'h', 'l', 'g'] as const).flatMap((t) => pool[t].splice(0, k[t]));
  const l = take(plan.L);
  const r = take(plan.R);
  return { l, r };
}

/**
 * 量った結果を決める。答えの玉はまだ決めていないので、矛盾しない結果のうち、
 * 残りの回数で決めきれなくなるもの → 候補がいちばん多く残るもの、を選ぶ。同じなら、問題ごとの乱数で選ぶ
 */
export function respond(p: BalancePuzzle, seed: number, ws: Weighing[], l: number[], r: number[]): Result {
  const cands = candsAfter(p, ws);
  const left = p.k - ws.length - 1;
  const opts = ([1, 0, -1] as Result[])
    .map((res) => ({ res, cs: cands.filter((c) => resultFor(c, l, r) === res) }))
    .filter((o) => o.cs.length > 0)
    .map((o) => ({ ...o, stuck: !solvable(p, o.cs, left), size: o.cs.length }));
  const worst = Math.max(...opts.map((o) => (o.stuck ? 1000 : 0) + o.size));
  const pick = opts.filter((o) => (o.stuck ? 1000 : 0) + o.size === worst);
  const rng = mulberry32((seed ^ 0x62616c61 ^ Math.imul(ws.length + 1, 0x9e3779b1)) >>> 0);
  return pick[Math.floor(rng() * pick.length)].res;
}

/** 量り方が正しいか：左右に同じ数、重ならない、番号が範囲内、両方とも 1 個以上 */
export function validPlacement(p: BalancePuzzle, l: number[], r: number[]): boolean {
  const all = [...l, ...r];
  return (
    l.length > 0 && l.length === r.length && new Set(all).size === all.length &&
    all.every((b) => Number.isInteger(b) && b >= 0 && b < ballCount(p))
  );
}
