import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, countSolutions, isMagic, grade, nextStep, solveWith, SIZE, magicTotal } from '../src/puzzles/magic/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const given = (g: number[]) => g.filter(Boolean).length;

describe.each(roasts)('magic %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: valid, unique, right difficulty', (seed) => {
    const p = generate(roast, seed);
    expect(p.n).toBe(SIZE[roast]);
    expect(p.total).toBe(magicTotal(p.n));
    expect(isMagic(p.n, p.solution)).toBe(true);
    p.givens.forEach((v, i) => { if (v) expect(v).toBe(p.solution[i]); });
    const r = countSolutions(p.n, p.givens);
    expect(r.count).toBe(1);
    expect(r.first).toEqual(p.solution);
    const want = roast === 'light' ? 'line' : roast === 'medium' ? 'cand' : 'trial';
    expect(grade(p)).toBe(want);
  });

  it('is deterministic', () => {
    expect(generate(roast, 42)).toEqual(generate(roast, 42));
    expect(generate(roast, 42)).not.toEqual(generate(roast, 43));
  });

  it('hint walkthrough reaches the solution', () => {
    const p = generate(roast, 7);
    const g = p.givens.slice();
    let guard = 0;
    while (g.includes(0) && guard++ < 40) {
      const s = nextStep(p.n, g);
      expect(s).not.toBeNull();
      expect(s!.value).toBe(p.solution[s!.cell]);
      expect(g[s!.cell]).toBe(0);
      g[s!.cell] = s!.value;
    }
    expect(g).toEqual(p.solution);
  });

  it('is fast and varied', () => {
    const t = performance.now();
    const sols = new Set<string>();
    let worst = 0;
    for (let s = 100; s < 140; s++) {
      const t0 = performance.now();
      sols.add(generate(roast, s).solution.join(','));
      worst = Math.max(worst, performance.now() - t0);
    }
    expect(sols.size).toBeGreaterThan(35);
    expect((performance.now() - t) / 40).toBeLessThan(80);
    expect(worst).toBeLessThan(400);
  });
});

describe('magic difficulty separation', () => {
  it('light is solved by single-blank lines alone, medium is not', () => {
    for (let s = 1; s <= 8; s++) {
      expect(solveWith(4, generate('light', s).givens, 'line').solved).toBe(true);
      const m = generate('medium', s);
      expect(solveWith(5, m.givens, 'line').solved).toBe(false);
      expect(solveWith(5, m.givens, 'cand').solved).toBe(true);
      const d = generate('dark', s);
      expect(solveWith(5, d.givens, 'cand').solved).toBe(false);
      expect(solveWith(5, d.givens, 'trial').solved).toBe(true);
    }
    expect(given(generate('light', 1).givens)).toBeGreaterThanOrEqual(given(generate('dark', 1).givens));
  });
});
