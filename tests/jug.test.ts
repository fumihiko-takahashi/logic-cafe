import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { applyMove, generate, isGoal, JUGS, legalMoves, MIN_RANGE, shortest, type Move } from '../src/puzzles/jug/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

const run = (caps: number[], start: number[], moves: Move[], tap: boolean) =>
  moves.reduce<number[]>((a, m) => applyMove(caps, a, m, tap)!, start);

describe('jug moves', () => {
  it('pours until the source is empty or the target is full', () => {
    expect(applyMove([5, 3], [5, 0], [0, 1], true)).toEqual([2, 3]);
    expect(applyMove([5, 3], [2, 0], [0, 1], true)).toEqual([0, 2]);
    expect(applyMove([5, 3], [0, 3], [1, 0], true)).toEqual([3, 0]);
  });
  it('fills from the tap and empties into the sink only when allowed', () => {
    expect(applyMove([5, 3], [0, 0], [-1, 0], true)).toEqual([5, 0]);
    expect(applyMove([5, 3], [5, 2], [1, -1], true)).toEqual([5, 0]);
    expect(applyMove([5, 3], [0, 0], [-1, 0], false)).toBeNull();
    expect(applyMove([5, 3], [5, 2], [1, -1], false)).toBeNull();
  });
  it('rejects moves that change nothing or are out of range', () => {
    expect(applyMove([5, 3], [0, 0], [0, 1], true)).toBeNull();
    expect(applyMove([5, 3], [5, 3], [0, 1], true)).toBeNull();
    expect(applyMove([5, 3], [5, 0], [0, 0], true)).toBeNull();
    expect(applyMove([5, 3], [5, 0], [0, 2], true)).toBeNull();
    expect(applyMove([5, 3], [5, 0], [-1, 0], true)).toBeNull();
  });
  it('finds the well-known shortest answer', () => {
    expect(shortest([5, 3], [0, 0], 4, true)).toHaveLength(6);
    expect(shortest([8, 5, 3], [8, 0, 0], 4, false)).toHaveLength(6);
    expect(shortest([6, 4], [0, 0], 3, true)).toBeNull();
  });
});

describe.each(roasts)('jug %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('seed %i: the solution reaches the target in the stated minimum', (seed) => {
    const p = generate(roast, seed);
    expect(p.caps).toHaveLength(JUGS[roast]);
    expect(p.tap).toBe(roast !== 'dark');
    expect(isGoal(p.start, p.target)).toBe(false);
    if (p.tap) expect(p.caps).not.toContain(p.target);
    const end = run(p.caps, p.start, p.solution, p.tap);
    expect(isGoal(end, p.target)).toBe(true);
    expect(p.min).toBe(p.solution.length);
    expect(shortest(p.caps, p.start, p.target, p.tap)).toHaveLength(p.min);
    expect(p.min).toBeGreaterThanOrEqual(MIN_RANGE[roast][0]);
    expect(p.min).toBeLessThanOrEqual(MIN_RANGE[roast][1]);
  });
  it('is deterministic', () => {
    expect(generate(roast, 9)).toEqual(generate(roast, 9));
  });
  it('generates quickly', () => {
    const t = performance.now();
    for (let s = 1; s <= 100; s++) generate(roast, s);
    expect((performance.now() - t) / 100).toBeLessThan(50);
  });
  it('keeps the total water when there is no tap', () => {
    const p = generate(roast, 3);
    if (p.tap) return;
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    let a = p.start;
    for (const m of p.solution) {
      a = applyMove(p.caps, a, m, p.tap)!;
      expect(sum(a)).toBe(sum(p.start));
    }
  });
});

describe('jug difficulty and hints', () => {
  it('difficulty separates by minimum moves', () => {
    const avg = (r: Roast) => Array.from({ length: 30 }, (_, i) => generate(r, i + 1).min).reduce((a, b) => a + b, 0) / 30;
    expect(avg('light')).toBeLessThan(avg('medium'));
    expect(avg('medium')).toBeLessThan(avg('dark'));
  });
  it('hint walkthrough reaches the target, even after a detour', () => {
    for (const roast of roasts) {
      const p = generate(roast, 7);
      const detour = legalMoves(p.caps, p.start, p.tap).at(-1)!;
      let a = applyMove(p.caps, p.start, detour, p.tap)!;
      for (let g = 0; g < 50 && !isGoal(a, p.target); g++) {
        const sol = shortest(p.caps, a, p.target, p.tap)!;
        expect(sol.length).toBeGreaterThan(0);
        a = applyMove(p.caps, a, sol[0], p.tap)!;
      }
      expect(isGoal(a, p.target)).toBe(true);
    }
  });
});

describe('jug variety', () => {
  it.each(roasts)('%s: seeds give many different puzzles', (roast) => {
    const seen = new Set<string>();
    for (let s = 1; s <= 300; s++) {
      const p = generate(roast, s);
      seen.add(`${p.caps}/${p.target}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(50);
  });
});
