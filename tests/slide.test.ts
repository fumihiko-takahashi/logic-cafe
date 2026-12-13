import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { analyze, applyMove, bestMove, distOf, generate, isGoalPieces, RANGE, rooms, toGrid, piecesOf, CELLS } from '../src/puzzles/slide/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

describe.each(roasts)('slide %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: valid layout, solvable, optimal length in range', (seed) => {
    const p = generate(roast, seed);
    const g = toGrid(p.pieces);
    expect(g.length).toBe(CELLS);
    expect(Array.from(g).filter((x) => x === 0).length).toBe(2);
    expect(p.pieces.filter((q) => q.kind === 'm').length).toBe(1);
    expect(isGoalPieces(p.pieces)).toBe(false);
    expect(piecesOf(g).map((q) => [q.kind, q.r, q.c])).toEqual(p.pieces.map((q) => [q.kind, q.r, q.c]));
    const a = analyze(p.pieces)!;
    expect(a).not.toBeNull();
    expect(distOf(a, p.pieces)).toBe(p.optimal);
    expect(p.optimal).toBeGreaterThanOrEqual(RANGE[roast][0]);
    expect(p.optimal).toBeLessThanOrEqual(RANGE[roast][1]);
  });

  it('is deterministic', () => {
    expect(generate(roast, 9).pieces).toEqual(generate(roast, 9).pieces);
  });

  it('hints walk to a solution in exactly the optimal number of moves', () => {
    const p = generate(roast, 3);
    const a = analyze(p.pieces)!;
    let ps = p.pieces;
    let n = 0;
    while (!isGoalPieces(ps)) {
      const mv = bestMove(a, ps);
      expect(mv).not.toBeNull();
      const next = applyMove(ps, mv!);
      expect(next).not.toBeNull();
      expect(distOf(a, next!)).toBe(distOf(a, ps)! - 1);
      ps = next!;
      n++;
      expect(n).toBeLessThanOrEqual(p.optimal);
    }
    expect(n).toBe(p.optimal);
  });
});

describe('slide difficulty and speed', () => {
  it('separates the levels by optimal length', () => {
    const mean = (r: Roast) => [1, 2, 3, 4, 5].map((s) => generate(r, s).optimal).reduce((x, y) => x + y) / 5;
    expect(mean('light')).toBeLessThan(mean('medium'));
    expect(mean('medium')).toBeLessThan(mean('dark'));
    expect(mean('dark')).toBeGreaterThanOrEqual(60);
  });

  it('generates quickly (average under 100 ms)', () => {
    const t = performance.now();
    let n = 0;
    for (const r of roasts) for (let s = 100; s < 120; s++, n++) generate(r, s);
    expect((performance.now() - t) / n).toBeLessThan(100);
  });
});

describe('slide moves', () => {
  it('rejects illegal moves and allows multi-cell slides', () => {
    const p = generate('light', 2);
    const rm = rooms(p.pieces);
    for (const q of p.pieces) {
      const d = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let k = 0; k < 4; k++) {
        expect(applyMove(p.pieces, [q.id, d[k][0] * (rm[q.id][k] + 1), d[k][1] * (rm[q.id][k] + 1)])).toBeNull();
        if (rm[q.id][k] > 0) expect(applyMove(p.pieces, [q.id, d[k][0] * rm[q.id][k], d[k][1] * rm[q.id][k]])).not.toBeNull();
      }
    }
    expect(applyMove(p.pieces, [0, 1, 1])).toBeNull();
  });
});
