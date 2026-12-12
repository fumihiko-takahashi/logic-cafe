import { describe, expect, it } from 'vitest';
import alphametics from '../src/data/puzzles/alphametic.json';
import insights from '../src/data/puzzles/insight.json';
import { isUniqueAlphametic, solveAlphametic, symbolsOf, type Alphametic } from '../src/puzzles/masked-calc/alphametic';
import { isTrue, solutions } from '../src/puzzles/insight/matchsticks';

const al = alphametics as Alphametic[];

describe('覆面算', () => {
  for (const p of al) {
    it(`${p.id}「${p.title}」は答えが一つで、10 文字以内`, () => {
      expect(symbolsOf(p.addends, p.result).length).toBeLessThanOrEqual(10);
      expect(isUniqueAlphametic(p.addends, p.result)).toBe(true);
      const s = solveAlphametic(p.addends, p.result)[0];
      const num = (w: string) => Number([...w].map((c) => s[c]).join(''));
      expect(p.addends.reduce((t, w) => t + num(w), 0)).toBe(num(p.result));
    });
  }

  it('解説に書いた数字が実際の答えと一致する（一部を抜き取り確認）', () => {
    const s = solveAlphametic(['ココア', 'マキアート'], 'カウンター')[0];
    expect(s).toMatchObject({ キ: 9, ウ: 0, コ: 8, ア: 7, ト: 5, ー: 2, タ: 1, ン: 6, マ: 3, カ: 4 });
  });
});

type Insight = { id: string; answerType: string; answer: string; choices?: string[]; figure?: { type: string; expr?: string } };
const ins = insights as Insight[];
const byId = (id: string) => ins.find((p) => p.id === id)!;

describe('ひらめき問題', () => {
  it('選択式は答えが選択肢に一つだけ含まれる', () => {
    for (const p of ins.filter((x) => x.answerType === 'choice')) {
      expect(p.choices!.filter((c) => c === p.answer)).toHaveLength(1);
    }
  });

  it('マッチ棒：1 本動かして作れる正しい式は答えだけで、ほかの選択肢も正しい式', () => {
    for (const p of ins.filter((x) => x.figure?.type === 'match')) {
      expect(solutions(p.figure!.expr!)).toEqual([p.answer]);
      for (const c of p.choices!) expect(isTrue(c)).toBe(true);
    }
  });

  it('数列 2, 6, 12, 20, 30 の次', () => {
    const seq = Array.from({ length: 6 }, (_, i) => (i + 1) * (i + 2));
    expect(seq.slice(0, 5)).toEqual([2, 6, 12, 20, 30]);
    expect(String(seq[5])).toBe(byId('insight-01').answer);
  });

  it('3×3 の正方形の数', () => {
    let n = 0;
    for (let k = 1; k <= 3; k++) n += (4 - k) ** 2;
    expect(String(n)).toBe(byId('insight-02').answer);
  });

  it('3 時から針が重なるまで', () => {
    expect(90 / 5.5).toBeCloseTo(16 + 4 / 11);
  });

  it('8 枚のコインは 2 回（3 回の結果で 9 通りまで区別できる）', () => {
    let k = 0;
    while (3 ** k < 8) k++;
    expect(String(k)).toBe(byId('insight-05').answer);
  });

  it('店主の年齢', () => {
    for (let d = 1; d < 50; d++) if (4 * d + 20 === 2 * (d + 20)) expect(String(4 * d)).toBe(byId('insight-06').answer);
  });

  it('三角形の数（頂点からの 4 本の線から 2 本 × 底辺 2 本）', () => {
    expect(String(((4 * 3) / 2) * 2)).toBe(byId('insight-08').answer);
  });

  it('100 個のランプ', () => {
    const on = new Array(101).fill(false);
    for (let k = 1; k <= 100; k++) for (let i = k; i <= 100; i += k) on[i] = !on[i];
    expect(String(on.filter(Boolean).length)).toBe(byId('insight-09').answer);
  });

  it('1 から 100 までに出てくる数字の 1', () => {
    let n = 0;
    for (let i = 1; i <= 100; i++) n += [...String(i)].filter((c) => c === '1').length;
    expect(String(n)).toBe(byId('insight-10').answer);
  });
});
