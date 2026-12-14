import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import {
  ballCount, bestPlan, candsAfter, decided, generate, initialCands, kindsOf, planToBalls, respond, resultFor, solvable, validPlacement,
  type BalancePuzzle, type Cand, type Kinds, type Result, type Weighing,
} from '../src/puzzles/balance/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const kinds = (p: BalancePuzzle, cs: Cand[]): Kinds => {
  const k: Kinds = { u: 0, h: 0, l: 0, g: 0 };
  kindsOf(p, cs).forEach((t) => k[t]++);
  return k;
};

/** ヒントの量り方に従って量り、answer(結果) で返ってくる結果を使って最後まで進める */
function playOut(p: BalancePuzzle, answer: (ws: Weighing[], l: number[], r: number[]) => Result): Weighing[] {
  const ws: Weighing[] = [];
  for (let i = 0; i < p.k; i++) {
    const cs = candsAfter(p, ws);
    const plan = bestPlan(p.mode, kinds(p, cs), p.k - ws.length);
    if (plan === 'done') break;
    expect(plan).not.toBeNull();
    const { l, r } = planToBalls(p, cs, plan!);
    expect(validPlacement(p, l, r)).toBe(true);
    ws.push({ l, r, res: answer(ws, l, r) });
  }
  return ws;
}

describe('balance puzzles', () => {
  it.each(roasts)('%s: every variant is solvable in k weighings but not in k-1', (roast) => {
    for (let s = 0; s < 60; s++) {
      const p = generate(roast, s);
      expect(solvable(p, initialCands(p), p.k)).toBe(true);
      expect(solvable(p, initialCands(p), p.k - 1)).toBe(false);
    }
  });
  it('matches the known limits', () => {
    expect(bestPlan('both', { u: 12, h: 0, l: 0, g: 0 }, 3)).not.toBeNull();
    expect(bestPlan('both', { u: 13, h: 0, l: 0, g: 0 }, 3)).toBeNull();
    expect(bestPlan('both', { u: 13, h: 0, l: 0, g: 1 }, 3)).not.toBeNull();
    expect(bestPlan('ball', { u: 13, h: 0, l: 0, g: 0 }, 3)).not.toBeNull();
    expect(bestPlan('ball', { u: 14, h: 0, l: 0, g: 0 }, 3)).toBeNull();
    expect(bestPlan('heavy', { u: 0, h: 9, l: 0, g: 0 }, 2)).not.toBeNull();
    expect(bestPlan('heavy', { u: 0, h: 10, l: 0, g: 0 }, 2)).toBeNull();
  });
  it.each(roasts)('%s: following the hints finds every possible answer', (roast) => {
    for (let s = 0; s < 20; s++) {
      const p = generate(roast, s);
      for (const truth of initialCands(p)) {
        const ws = playOut(p, (_ws, l, r) => resultFor(truth, l, r));
        const d = decided(p, candsAfter(p, ws));
        expect(d?.ball).toBe(truth.ball);
        if (p.mode === 'both') expect(d?.dir).toBe(truth.dir);
      }
    }
  });
  it.each(roasts)('%s: following the hints against the adversary also decides', (roast) => {
    for (let s = 0; s < 12; s++) {
      const p = generate(roast, s);
      const ws = playOut(p, (w, l, r) => respond(p, s, w, l, r));
      expect(decided(p, candsAfter(p, ws))).not.toBeNull();
    }
  });
  it('the adversary punishes a poor first weighing', () => {
    const p: BalancePuzzle = { n: 12, ref: false, k: 3, mode: 'both', pre: [] };
    const ws: Weighing[] = [{ l: [0], r: [1], res: respond(p, 5, [], [0], [1]) }];
    expect(ws[0].res).toBe(0);
    expect(solvable(p, candsAfter(p, ws), 2)).toBe(false);
  });
  it('responses stay consistent and deterministic', () => {
    const p = generate('medium', 3);
    const ws: Weighing[] = [];
    for (let i = 0; i < p.k; i++) {
      const l = [i, i + 1, i + 2], r = [i + 3, i + 4, i + 5];
      const res = respond(p, 77, ws, l, r);
      expect(respond(p, 77, ws, l, r)).toBe(res);
      ws.push({ l, r, res });
      expect(candsAfter(p, ws).length).toBeGreaterThan(0);
    }
  });
  it('reference ball is only for dark and is never a candidate', () => {
    const p: BalancePuzzle = { n: 13, ref: true, k: 3, mode: 'both', pre: [] };
    expect(ballCount(p)).toBe(14);
    expect(initialCands(p).every((c) => c.ball < p.n)).toBe(true);
    expect(validPlacement(p, [13, 0], [1, 2])).toBe(true);
    expect(validPlacement(p, [0, 1], [2])).toBe(false);
    expect(validPlacement(p, [0], [0])).toBe(false);
  });
  it('decided: ball mode needs only the ball', () => {
    const p: BalancePuzzle = { n: 12, ref: false, k: 3, mode: 'ball', pre: [] };
    expect(decided(p, [{ ball: 3, dir: 1 }, { ball: 3, dir: -1 }])?.ball).toBe(3);
    const q: BalancePuzzle = { ...p, mode: 'both' };
    expect(decided(q, [{ ball: 3, dir: 1 }, { ball: 3, dir: -1 }])).toBeNull();
  });

  it.each(roasts)('%s: seeds give many different starting positions', (roast) => {
    const seen = new Set<string>();
    for (let s = 0; s < 200; s++) {
      const p = generate(roast, s);
      const k = kinds(p, initialCands(p));
      seen.add(`${p.mode} ${p.n} ${p.ref} ${p.k} ${p.pre.length} ${k.u} ${k.h} ${k.l} ${k.g}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(30);
  });
  it('a given first result narrows the candidates and is consistent', () => {
    let withPre = 0;
    for (let s = 0; s < 100; s++) {
      const p = generate('light', s);
      if (!p.pre.length) continue;
      withPre++;
      const full = initialCands({ ...p, pre: [] }).length;
      expect(initialCands(p).length).toBeGreaterThan(0);
      expect(initialCands(p).length).toBeLessThan(full);
      expect(validPlacement(p, p.pre[0].l, p.pre[0].r)).toBe(true);
      expect(decided(p, initialCands(p))).toBeNull();
    }
    expect(withPre).toBeGreaterThan(10);
  });
  it('generates quickly', () => {
    for (const roast of roasts) {
      const t = performance.now();
      for (let s = 0; s < 100; s++) generate(roast, s);
      expect((performance.now() - t) / 100).toBeLessThan(50);
    }
  });
});
