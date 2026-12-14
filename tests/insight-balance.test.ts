import { describe, expect, it } from 'vitest';
import insights from '../src/data/puzzles/insight.json';

// 天秤を題材にしたひらめき問題（31〜35）。答えがただ一つに決まることを、総当たりで確かめる。
type Insight = { id: string; answer: string; answerType: string; choices?: string[] };
const byId = (n: number) => (insights as Insight[]).find((p) => p.id === `insight-${n}`)!;

/**
 * 12 個の缶のうち 1 個だけ重さがちがう（重いか軽いかは不明）。天秤を k 回使って、
 * どの缶か・重いか軽いかを必ず言い当てられるか。
 * 状態は「まだ何も分からない缶 u」「重いかもしれない缶 h」「軽いかもしれない缶 l」「本物と分かった缶 g」。
 */
const memo = new Map<string, boolean>();
function solvable(u: number, h: number, l: number, g: number, k: number): boolean {
  const cases = 2 * u + h + l;
  if (cases <= 1) return true;
  if (k === 0 || cases > 3 ** k) return false;
  const key = `${u},${h},${l},${Math.min(g, 12)},${k}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const ok = weighings(u, h, l, g).some((w) => outcomesOk(u, h, l, g, k, w));
  memo.set(key, ok);
  return ok;
}
type W = [number, number, number, number, number, number, number, number]; // 左 u h l g、右 u h l g
function weighings(u: number, h: number, l: number, g: number): W[] {
  const out: W[] = [];
  for (let u1 = 0; u1 <= u; u1++) for (let u2 = 0; u1 + u2 <= u; u2++)
    for (let h1 = 0; h1 <= h; h1++) for (let h2 = 0; h1 + h2 <= h; h2++)
      for (let l1 = 0; l1 <= l; l1++) for (let l2 = 0; l1 + l2 <= l; l2++) {
        const a = u1 + h1 + l1, b = u2 + h2 + l2;
        // 少ない側を本物の缶で埋めて、のせる数をそろえる
        const g1 = Math.max(0, b - a), g2 = Math.max(0, a - b);
        if (a + b === 0 || g1 + g2 > g) continue;
        out.push([u1, h1, l1, g1, u2, h2, l2, g2]);
      }
  return out;
}
function outcomesOk(u: number, h: number, l: number, g: number, k: number, w: W): boolean {
  const [u1, h1, l1, , u2, h2, l2] = w;
  const on = u1 + h1 + l1 + u2 + h2 + l2;
  const total = u + h + l + g;
  // つり合う：のせなかった缶に残る
  const ru = u - u1 - u2, rh = h - h1 - h2, rl = l - l1 - l2;
  if (!solvable(ru, rh, rl, total - ru - rh - rl, k - 1)) return false;
  // 左が重い：左の「不明・重いかも」は重い候補、右の「不明・軽いかも」は軽い候補
  if (!solvable(0, u1 + h1, u2 + l2, total - (u1 + h1 + u2 + l2), k - 1)) return false;
  // 右が重い
  if (!solvable(0, u2 + h2, u1 + l1, total - (u2 + h2 + u1 + l1), k - 1)) return false;
  return on > 0;
}

describe('天秤のひらめき問題', () => {
  it('31 A 2 = B 3、B 2 = C 3 のとき A 4 は C いくつ', () => {
    // A = 9、B = 6、C = 4 が条件を満たす（整数で取れるいちばん小さい組）
    const A = 9, B = 6, C = 4;
    expect(2 * A).toBe(3 * B);
    expect(2 * B).toBe(3 * C);
    expect(String((4 * A) / C)).toBe(byId(31).answer);
  });

  it('32 1・2・4 g を片側にのせてはかれる重さ', () => {
    const ws = [1, 2, 4];
    const set = new Set<number>();
    for (let m = 1; m < 8; m++) set.add(ws.reduce((s, w, i) => s + (m >> i & 1 ? w : 0), 0));
    expect(String(set.size)).toBe(byId(32).answer);
  });

  it('33 10 袋から 1〜10 粒取って 55.7 g なら、重いのはただ 1 袋', () => {
    const hits: number[] = [];
    for (let bad = 1; bad <= 10; bad++) {
      let tenths = 0;
      for (let b = 1; b <= 10; b++) tenths += b * (b === bad ? 11 : 10);
      if (tenths === 557) hits.push(bad);
    }
    expect(hits.map(String)).toEqual([byId(33).answer]);
  });

  it('34 12 個・3 回で成功するのは、1 回目が 4 個と 4 個のときだけ', () => {
    const p = byId(34);
    const works = (k: number) => {
      // 1 回目はまだ本物の缶がないので、不明の缶を k 個ずつのせるだけ
      const w: W = [k, 0, 0, 0, k, 0, 0, 0];
      return outcomesOk(12, 0, 0, 0, 3, w);
    };
    const good = [1, 2, 3, 4, 5, 6].filter(works);
    expect(good).toEqual([4]);
    expect(p.choices!.filter((c) => c === `${good[0]} 個と ${good[0]} 個`)).toEqual([p.answer]);
    // そもそも 12 個は 3 回で解ける（13 個にすると 3 回では解けない、の確認も兼ねる）
    expect(solvable(12, 0, 0, 0, 3)).toBe(true);
    expect(solvable(14, 0, 0, 0, 3)).toBe(false);
  });

  it('35 両方の皿を使って 1〜40 g をはかれる 4 個のおもりは 1・3・9・27 だけ', () => {
    const sets: number[][] = [];
    for (let a = 1; a <= 40; a++) for (let b = a; b <= 40; b++) for (let c = b; c <= 40; c++) for (let d = c; d <= 40; d++) {
      if (a + b + c + d < 40) continue;
      const can = new Set<number>();
      const ws = [a, b, c, d];
      for (let m = 0; m < 81; m++) {
        let s = 0, x = m;
        for (const w of ws) { s += ((x % 3) - 1) * w; x = Math.floor(x / 3); }
        if (s > 0) can.add(s);
      }
      let all = true;
      for (let t = 1; t <= 40 && all; t++) all = can.has(t);
      if (all) sets.push(ws);
    }
    expect(sets).toEqual([[1, 3, 9, 27]]);
    expect(String(sets[0][3])).toBe(byId(35).answer);
  });
});
