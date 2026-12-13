import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { cluesOf, generate, keepFixed, validFixed, lineClue, nextStep, SIZE, solve, solveLine } from '../src/puzzles/nonogram/engine';
import { pictures } from '../src/puzzles/nonogram/pictures';
import { nonogramGenre } from '../src/puzzles/nonogram';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const bits = (rows: string[]) => rows.join('').split('').map((c) => (c === '#' ? 1 : 0));

describe('nonogram line solver', () => {
  it('finds the forced cells of one line', () => {
    expect(Array.from(solveLine([3], [-1, -1, -1, -1, -1])!)).toEqual([-1, -1, 1, -1, -1]);
    expect(Array.from(solveLine([5], [-1, -1, -1, -1, -1])!)).toEqual([1, 1, 1, 1, 1]);
    expect(Array.from(solveLine([1, 1], [-1, -1, -1])!)).toEqual([1, 0, 1]);
    expect(Array.from(solveLine([], [-1, -1, -1])!)).toEqual([0, 0, 0]);
    expect(Array.from(solveLine([2], [-1, 1, -1, -1, -1])!)).toEqual([-1, 1, -1, 0, 0]);
    expect(Array.from(solveLine([2, 1], [-1, -1, -1, -1, 0])!)).toEqual([1, 1, 0, 1, 0]);
  });
  it('reports contradictions', () => {
    expect(solveLine([3], [1, 0, 1])).toBeNull();
    expect(solveLine([1, 1], [1, 1, -1])).toBeNull();
  });
  it('agrees with brute force on every short line', () => {
    const n = 6;
    for (let mask = 0; mask < 1 << n; mask++) {
      const line = Array.from({ length: n }, (_, i) => (mask >> i) & 1);
      const clue = lineClue(line);
      // 数字に合う並べ方をすべて数え上げる
      const all: number[][] = [];
      for (let m = 0; m < 1 << n; m++) {
        const l = Array.from({ length: n }, (_, i) => (m >> i) & 1);
        if (lineClue(l).join() === clue.join()) all.push(l);
      }
      const known = Array.from({ length: n }, (_, i) => ((mask * 7 + i) % 3 === 0 ? line[i] : -1));
      const res = solveLine(clue, known)!;
      for (let i = 0; i < n; i++) {
        const fits = all.filter((l) => known.every((k, j) => k < 0 || k === l[j]));
        const v = fits.every((l) => l[i] === fits[0][i]) ? fits[0][i] : -1;
        expect(res[i]).toBe(v);
      }
    }
  });
});

describe('nonogram pictures', () => {
  it('has enough pictures per roast with unique ids and names', () => {
    for (const r of roasts) expect(pictures.filter((p) => p.roast === r).length).toBeGreaterThanOrEqual(8);
    expect(new Set(pictures.map((p) => p.id)).size).toBe(pictures.length);
    expect(new Set(pictures.map((p) => p.rows.join('/'))).size).toBe(pictures.length);
    for (const p of pictures) {
      expect(p.id).toMatch(/^nonogram-[a-z]+$/);
      expect(p.id).not.toMatch(/^nonogram-(light|medium|dark)-\d+$/);
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.note.length).toBeGreaterThan(0);
    }
  });

  it.each(pictures.map((p) => [p.id, p] as const))('%s: right size, only # and ., line-solvable to itself', (_id, p) => {
    const n = SIZE[p.roast];
    expect(p.rows).toHaveLength(n);
    for (const row of p.rows) expect(row).toMatch(new RegExp(`^[#.]{${n}}$`));
    const sol = bits(p.rows);
    expect(sol.some((x) => x === 1)).toBe(true);
    const res = solve(n, cluesOf(n, sol));
    expect(res.solved).toBe(true);
    expect(Array.from(res.grid)).toEqual(sol);
  });
});

describe.each(roasts)('nonogram generator %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: right size and line-solvable', (seed) => {
    const p = generate(roast, seed);
    expect(p.n).toBe(SIZE[roast]);
    expect(p.solution).toHaveLength(p.n * p.n);
    const res = solve(p.n, p.clues);
    expect(res.solved).toBe(true);
    expect(Array.from(res.grid)).toEqual(p.solution);
    expect(p.clues).toEqual(cluesOf(p.n, p.solution));
  });

  it('is deterministic and varies with the seed', () => {
    expect(generate(roast, 9).solution).toEqual(generate(roast, 9).solution);
    expect(generate(roast, 9).solution).not.toEqual(generate(roast, 10).solution);
  });

  it('generates quickly', () => {
    const t = performance.now();
    for (let s = 100; s < 120; s++) generate(roast, s);
    expect((performance.now() - t) / 20).toBeLessThan(50);
  });
});

describe('nonogram hints', () => {
  const cases: [string, number, number[]][] = [
    ...roasts.map((r) => [`generated ${r}`, SIZE[r], generate(r, 5).solution] as [string, number, number[]]),
    ...pictures.filter((_, i) => i % 5 === 0).map((p) => [p.id, p.rows.length, bits(p.rows)] as [string, number, number[]]),
  ];
  it.each(cases)('nextStep only gives correct cells and finishes %s', (_name, n, solution) => {
    const clues = cluesOf(n, solution);
    const marks = new Array<number>(n * n).fill(-1);
    const done = () => marks.every((m, c) => (m === 1 ? 1 : 0) === solution[c]);
    for (let guard = 0; guard < n * n * 2 && !done(); guard++) {
      const step = nextStep(n, clues, marks);
      expect(step).not.toBeNull();
      expect(step!.value).toBe(solution[step!.cell]);
      expect(marks[step!.cell]).toBe(-1);
      marks[step!.cell] = step!.value;
    }
    expect(done()).toBe(true);
  });

  it('prefers a cell to fill over a cross', () => {
    const solution = bits(['#####', '.....', '.....', '.....', '.....']);
    const step = nextStep(5, cluesOf(5, solution), new Array<number>(25).fill(-1))!;
    expect(step.value).toBe(1);
  });
});

describe('nonogram genre', () => {
  const g = nonogramGenre;
  it('meta works for generated and handmade ids', () => {
    for (const r of roasts) {
      const m = g.meta(g.generator!.newId(r, 42))!;
      expect(m.genre).toBe('nonogram');
      expect(m.roast).toBe(r);
      expect(g.generator!.isGenerated(m.id)).toBe(true);
    }
    for (const p of pictures) {
      const m = g.meta(p.id)!;
      expect(m.roast).toBe(p.roast);
      expect(m.title).not.toContain(p.name);
      expect(g.generator!.isGenerated(p.id)).toBe(false);
    }
    expect(g.meta('nonogram-nothing')).toBeUndefined();
    expect(g.meta('nanpure-light-1')).toBeUndefined();
  });
  it('list filters by roast', () => {
    expect(g.list!().length).toBe(pictures.length);
    for (const r of roasts) {
      const l = g.list!(r);
      expect(l.length).toBe(pictures.filter((p) => p.roast === r).length);
      expect(l.every((m) => m.roast === r)).toBe(true);
    }
  });
});

describe('nonogram fixed cells', () => {
  const sol = bits(pictures[0].rows);
  it('keepFixed forces fixed cells to the solution', () => {
    const marks = sol.map(() => -1);
    const c = sol.findIndex((x) => x === 1);
    const out = keepFixed(marks, [c], sol);
    expect(out[c]).toBe(1);
    expect(marks[c]).toBe(-1);
  });
  it('validFixed accepts old saves and rejects bad lists', () => {
    const marks = sol.map(() => -1);
    marks[2] = sol[2];
    expect(validFixed([], marks, sol)).toBe(true);
    expect(validFixed([2], marks, sol)).toBe(true);
    expect(validFixed([2, 2], marks, sol)).toBe(false);
    expect(validFixed([sol.length], marks, sol)).toBe(false);
    expect(validFixed([3], marks, sol)).toBe(false);
    expect(validFixed(undefined, marks, sol)).toBe(false);
  });
});
