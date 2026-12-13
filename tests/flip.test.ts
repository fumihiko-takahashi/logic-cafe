import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, minSolution, press, isClear, MIN_RANGE, SIZE } from '../src/puzzles/flip/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

function bruteMin(n: number, board: number[]): number {
  const N = n * n;
  let best = Infinity;
  for (let m = 0; m < 1 << N; m++) {
    let b = board;
    let w = 0;
    for (let i = 0; i < N; i++) if (m & (1 << i)) { b = press(n, b, i); w++; }
    if (w < best && isClear(b)) best = w;
  }
  return best;
}

describe.each(roasts)('flip %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: solvable with the stated minimum', (seed) => {
    const p = generate(roast, seed);
    expect(p.n).toBe(SIZE[roast]);
    let b = p.start;
    for (const c of p.solution) b = press(p.n, b, c);
    expect(isClear(b)).toBe(true);
    expect(p.min).toBe(p.solution.length);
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
});

describe('flip difficulty and minimum', () => {
  it('minimum matches brute force on 4x4', () => {
    for (let s = 1; s <= 3; s++) {
      const p = generate('light', s);
      expect(bruteMin(4, p.start)).toBe(p.min);
    }
  });
  it('difficulty separates by minimum presses', () => {
    const avg = (r: Roast) => Array.from({ length: 30 }, (_, i) => generate(r, i + 1).min).reduce((a, b) => a + b, 0) / 30;
    expect(avg('light')).toBeLessThan(avg('medium'));
    expect(avg('medium')).toBeLessThan(avg('dark'));
  });
  it('hint walkthrough reaches a solved board, even after a detour', () => {
    for (const roast of roasts) {
      const p = generate(roast, 7);
      let b = press(p.n, p.start, 3); // 遠回り
      for (let g = 0; g < 100 && !isClear(b); g++) {
        const sol = minSolution(p.n, b)!;
        expect(sol.length).toBeGreaterThan(0);
        b = press(p.n, b, sol[0]);
      }
      expect(isClear(b)).toBe(true);
    }
  });
});
