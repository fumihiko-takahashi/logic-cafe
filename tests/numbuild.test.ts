import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { evaluate, exprText, fracText, intValue } from '../src/puzzles/expr';
import * as T from '../src/puzzles/trio/engine';
import * as H from '../src/puzzles/hexsum/engine';
import * as C from '../src/puzzles/cards/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

/** エンジンとは別に、JavaScript の計算で式の値を出す（かけ算・わり算が先になる） */
const jsValue = (nums: number[], ops: string[]) =>
  Function(`return ${nums.map((n, i) => (i ? `${ops[i - 1].replace('×', '*').replace('÷', '/')} (${n})` : `(${n})`)).join(' ')}`)() as number;
const isTarget = (v: number, t: number) => Number.isFinite(v) && Math.abs(v - t) < 1e-9;

describe('expressions', () => {
  it('multiplies and divides before adding and subtracting', () => {
    expect(intValue([2, 3, 4], ['+', '×'])).toBe(14);
    expect(intValue([8, 2, 3], ['-', '×'])).toBe(2);
    expect(intValue([9, 3, 2], ['÷', '-'])).toBe(1);
    expect(intValue([2, 3, 4, 5], ['×', '+', '×'])).toBe(26);
  });
  it('keeps fractions exact', () => {
    expect(fracText(evaluate([7, 2], ['÷'])!)).toBe('7/2');
    expect(intValue([7, 2, 4], ['÷', '×'])).toBe(14);
    expect(intValue([7, 7, 2, 9, 6], ['×', '÷', '-', '÷'])).toBe(23);
    expect(intValue([1, 3], ['÷'])).toBeNull();
  });
  it('refuses division by zero', () => {
    expect(evaluate([4, 0], ['÷'])).toBeNull();
  });
  it('shows minus with a full-width sign', () => {
    expect(exprText([8, 3, -2], ['-', '+'])).toBe('8 − 3 + −2');
  });
});

describe.each(roasts)('三枚の式 %s', (roast) => {
  const spec = T.SPEC[roast];
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('seed %i: lists every set of three that makes the target', (seed) => {
    const p = T.generate(roast, seed);
    expect(p.tiles).toHaveLength(T.TILE_COUNT);
    expect(new Set(p.tiles.map((t) => t.op + t.n)).size).toBe(T.TILE_COUNT);
    p.tiles.forEach((t) => expect(spec.ops).toContain(t.op));
    // 総当たりで数え直す
    const want = new Set<string>();
    for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) for (let c = 0; c < 10; c++) {
      if (a === b || b === c || a === c) continue;
      const v = jsValue([p.tiles[a].n, p.tiles[b].n, p.tiles[c].n], [p.tiles[b].op, p.tiles[c].op]);
      if (isTarget(v, p.target)) want.add(T.setKey([a, b, c]));
    }
    expect(new Set(p.answers.map((x) => T.setKey(x.set)))).toEqual(want);
    expect(p.answers.length).toBeGreaterThanOrEqual(spec.count[0]);
    expect(p.answers.length).toBeLessThanOrEqual(spec.count[1]);
    expect(p.target).toBeGreaterThanOrEqual(spec.target[0]);
    expect(p.target).toBeLessThanOrEqual(spec.target[1]);
    for (const x of p.answers) expect(intValue(T.exprOf(p.tiles, x.order).nums, T.exprOf(p.tiles, x.order).ops)).toBe(p.target);
    // 違う組が同じ式に見えない（目標になる並べ方すべてで比べる）
    const owner = new Map<string, string>();
    for (const x of p.answers) for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((q) => q.map((k) => x.set[k]))) {
      const e = T.exprOf(p.tiles, o);
      if (intValue(e.nums, e.ops) !== p.target) continue;
      const text = T.textOf(p.tiles, o), key = T.setKey(x.set);
      expect(owner.get(text) ?? key, `${text}`).toBe(key);
      owner.set(text, key);
    }
    if (roast === 'dark') expect(p.answers.some((x) => x.order.slice(1).some((i) => p.tiles[i].op === '÷'))).toBe(true);
  });
  it('is deterministic', () => {
    expect(T.generate(roast, 42)).toEqual(T.generate(roast, 42));
  });
  it('generates quickly', () => {
    const t = performance.now();
    for (let s = 1; s <= 30; s++) T.generate(roast, s);
    expect((performance.now() - t) / 30).toBeLessThan(100);
  });
});

describe('六角形の和 board', () => {
  it('has 19 cells and 27 straight lines of three', () => {
    expect(H.CELL_COUNT).toBe(19);
    expect(H.LINES).toHaveLength(27);
    expect(new Set(H.LINES.map(H.lineKey)).size).toBe(27);
  });
  it('recognises a line in any order and refuses other picks', () => {
    const l = H.LINES[5];
    expect(H.lineOf([l[2], l[0], l[1]])).toEqual(l);
    // 真ん中が抜けた 3 マスや、曲がった 3 マスは並びではない
    const center = H.CELLS.findIndex((c) => c.q === 0 && c.r === 0);
    const at = (q: number, r: number) => H.CELLS.findIndex((c) => c.q === q && c.r === r);
    expect(H.lineOf([at(-1, 0), center, at(1, 0)])).not.toBeNull();
    expect(H.lineOf([at(-1, 0), center, at(0, 1)])).toBeNull();
    expect(H.lineOf([at(-2, 0), center, at(2, 0)])).toBeNull();
    expect(H.lineOf([at(-1, 0), center])).toBeNull();
  });
});

describe.each(roasts)('六角形の和 %s', (roast) => {
  const spec = H.SPEC[roast];
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('seed %i: targets have the planned number of lines', (seed) => {
    const p = H.generate(roast, seed);
    expect(p.targets).toHaveLength(spec.rounds);
    expect(new Set(p.targets).size).toBe(spec.rounds);
    p.nums.forEach((n) => { expect(n).toBeGreaterThanOrEqual(spec.min); expect(n).toBeLessThanOrEqual(spec.max); });
    for (const t of p.targets) {
      const k = H.linesFor(p.nums, t).length;
      expect(k).toBeGreaterThanOrEqual(spec.count[0]);
      expect(k).toBeLessThanOrEqual(spec.count[1]);
    }
  });
  it('is deterministic', () => {
    expect(H.generate(roast, 42)).toEqual(H.generate(roast, 42));
  });
});

describe.each(roasts)('数式づくり %s', (roast) => {
  const spec = C.SPEC[roast];
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('seed %i: every listed arrangement works and none is missing', (seed) => {
    const p = C.generate(roast, seed);
    expect(p.nums).toHaveLength(spec.size);
    expect(p.ops).toHaveLength(spec.size - 1);
    spec.must.forEach((m) => expect(p.ops).toContain(m));
    expect(p.solutions.length).toBeGreaterThanOrEqual(1);
    expect(p.solutions.length).toBeLessThanOrEqual(spec.max);
    // 総当たりで、目標になる式（表示の違うもの）を数え直す
    const want = new Set<string>();
    for (const a of C.permutations(p.nums.length)) for (const b of C.permutations(p.ops.length)) {
      const ns = a.map((i) => p.nums[i]), os = b.map((i) => p.ops[i]);
      if (isTarget(jsValue(ns, os), p.target)) want.add(exprText(ns, os));
    }
    expect(new Set(p.solutions.map((s) => C.textOf(p, s)))).toEqual(want);
    for (const s of p.solutions) {
      expect([...s.nums].sort()).toEqual([...p.nums.keys()].sort());
      expect([...s.ops].sort()).toEqual([...p.ops.keys()].sort());
    }
  });
  it('is deterministic', () => {
    expect(C.generate(roast, 42)).toEqual(C.generate(roast, 42));
  });
  it('generates quickly', () => {
    const t = performance.now();
    for (let s = 1; s <= 30; s++) C.generate(roast, s);
    expect((performance.now() - t) / 30).toBeLessThan(200);
  });
  it('hints toward the answer that matches the cards already placed', () => {
    const p = C.generate(roast, 3);
    const want = p.solutions[p.solutions.length - 1];
    const nums = p.nums.map((_, k) => (k === 0 ? want.nums[0] : -1));
    const ops = p.ops.map((_, k) => (k === 0 ? want.ops[0] : -1));
    const got = C.closestSolution(p, nums, ops);
    expect(p.nums[got.nums[0]]).toBe(p.nums[want.nums[0]]);
    expect(p.ops[got.ops[0]]).toBe(p.ops[want.ops[0]]);
  });
});
