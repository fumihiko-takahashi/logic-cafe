import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import {
  generate, sizeForRoast, isValidSolution, countSolutions, logicalSolve, nextStep, startGrid, cageHolds,
} from '../src/puzzles/cage/engine';
import { cageGenre } from '../src/puzzles/cage';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const seeds = [1, 2, 3, 4, 5, 6];

describe.each(roasts)('cage %s', (roast) => {
  it.each(seeds)('seed %i: valid, unique, solvable by reasoning', (seed) => {
    const p = generate(roast, seed);
    const n = sizeForRoast(roast);
    expect(p.size).toBe(n);
    expect(isValidSolution(p)).toBe(true);
    // 枠は盤面をちょうど分け、つながっていて、2 マスの − ÷ 以外は + × =
    const seen = new Set<number>();
    for (const c of p.cages) {
      c.cells.forEach((i) => { expect(seen.has(i)).toBe(false); seen.add(i); });
      expect(c.cells.length).toBeGreaterThanOrEqual(1);
      expect(c.cells.length).toBeLessThanOrEqual(4);
      if (c.op === '-' || c.op === '/') expect(c.cells.length).toBe(2);
      if (c.op === '=') expect(c.cells.length).toBe(1);
      expect(cageHolds(c, p.solution)).toBe(true);
      // 連結
      const set = new Set(c.cells), reach = new Set([c.cells[0]]), q = [c.cells[0]];
      while (q.length) {
        const x = q.pop()!;
        for (const y of [x - n, x + n, x % n ? x - 1 : -1, x % n < n - 1 ? x + 1 : -1]) if (set.has(y) && !reach.has(y)) { reach.add(y); q.push(y); }
      }
      expect(reach.size).toBe(c.cells.length);
    }
    expect(seen.size).toBe(n * n);
    expect(countSolutions(p)).toBe(1);
    expect(logicalSolve(p, 'full').solved).toBe(true);
    expect(logicalSolve(p, 'full').grid).toEqual(p.solution);
  });

  it('is deterministic', () => {
    const a = generate(roast, 77), b = generate(roast, 77);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(generate(roast, 78).cages)).not.toBe(JSON.stringify(a.cages));
  });

  it('hint walkthrough reaches the solution', () => {
    for (const seed of [1, 2, 3, 10, 11]) {
      const p = generate(roast, seed);
      const g = startGrid(p);
      for (let guard = 0; guard < 100 && g.includes(0); guard++) {
        const s = nextStep(p, g);
        expect(s).not.toBeNull();
        expect(s!.value).toBe(p.solution[s!.cell]);
        expect(g[s!.cell]).toBe(0);
        g[s!.cell] = s!.value;
      }
      expect(g).toEqual(p.solution);
    }
  });
});

describe('cage difficulty and timing', () => {
  const stats = (roast: Roast) => {
    const t0 = performance.now();
    let worst = 0, singles = 0, cells = 0, cages = 0, basic = 0, ops = new Set<string>();
    const N = 60;
    for (let s = 1; s <= N; s++) {
      const t = performance.now();
      const p = generate(roast, 1000 + s);
      worst = Math.max(worst, performance.now() - t);
      singles += p.cages.filter((c) => c.cells.length === 1).length;
      cages += p.cages.length;
      cells += p.size * p.size;
      if (logicalSolve(p, 'basic').solved) basic++;
      p.cages.forEach((c) => ops.add(c.op));
    }
    return { avg: (performance.now() - t0) / N, worst, singles: singles / N, perCage: cells / cages, basic: basic / N, ops };
  };

  it('three levels really differ', () => {
    const [l, m, d] = roasts.map(stats);
    expect(l.perCage).toBeLessThan(m.perCage);
    expect(m.perCage).toBeLessThan(d.perCage);
    expect(l.singles / 16).toBeGreaterThan(d.singles / 36);
    expect(l.basic).toBe(1);
    expect(d.basic).toBe(0);
    expect(m.ops.has('/') && m.ops.has('-') && m.ops.has('*') && m.ops.has('+')).toBe(true);
    expect(l.ops.has('/')).toBe(false);
  });

  it('generation is fast', () => {
    for (const r of roasts) {
      const s = stats(r);
      expect(s.avg).toBeLessThan(50);
      expect(s.worst).toBeLessThan(500);
    }
  });
});

describe('cage genre', () => {
  it('meta and ids', () => {
    expect(cageGenre.meta('cage-light-5')?.roast).toBe('light');
    expect(cageGenre.meta('cage-x')).toBeUndefined();
    expect(cageGenre.generator!.isGenerated('cage-dark-9')).toBe(true);
  });
});
