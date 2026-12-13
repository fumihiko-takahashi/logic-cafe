import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, solve, isValid, nextStep, SIZE, keepFixed, readFixed } from '../src/puzzles/bridges/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

describe.each(roasts)('bridges %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: valid, unique, right difficulty', (seed) => {
    const p = generate(roast, seed);
    expect(p.rows).toBe(SIZE[roast]);
    expect(isValid(p, p.solution)).toBe(true);
    expect(p.solution.every((x) => x >= 0 && x <= 2)).toBe(true);
    const basic = solve(p, 'basic');
    const connect = solve(p, 'connect');
    const trial = solve(p, 'trial');
    if (roast === 'light') {
      expect(basic.solved).toBe(true);
      expect(basic.counts).toEqual(p.solution);
    } else if (roast === 'medium') {
      expect(basic.solved).toBe(false);
      expect(connect.solved).toBe(true);
      expect(connect.counts).toEqual(p.solution);
    } else {
      expect(connect.solved).toBe(false);
      expect(trial.solved).toBe(true);
      expect(trial.counts).toEqual(p.solution);
    }
  });

  it('is deterministic', () => {
    const a = generate(roast, 9), b = generate(roast, 9);
    expect(a.islands).toEqual(b.islands);
    expect(a.solution).toEqual(b.solution);
  });
});

describe('bridges hints', () => {
  it.each(roasts)('nextStep only gives correct bridges and finishes the %s puzzle', (roast) => {
    const p = generate(roast, 5);
    const counts = new Array<number>(p.links.length).fill(0);
    for (let guard = 0; guard < p.links.length * 3; guard++) {
      if (isValid(p, counts)) break;
      const step = nextStep(p, counts);
      expect(step).not.toBeNull();
      expect(step!.value).toBeGreaterThan(counts[step!.link]);
      expect(step!.value).toBeLessThanOrEqual(p.solution[step!.link]);
      counts[step!.link] = step!.value;
    }
    expect(counts).toEqual(p.solution);
  });

  it('a wrong layout is not valid', () => {
    const p = generate('light', 1);
    const broken = p.solution.slice();
    broken[broken.findIndex((x) => x > 0)] = 0;
    expect(isValid(p, broken)).toBe(false);
  });
});

describe('bridges fixed links', () => {
  const p = generate('light', 1);
  const zeros = p.solution.map(() => 0);
  it('keepFixed forces fixed links to the solution and leaves the rest', () => {
    const l = p.solution.findIndex((x) => x > 0);
    const wrong = zeros.map(() => 1);
    const out = keepFixed(wrong, [l], p.solution);
    expect(out[l]).toBe(p.solution[l]);
    expect(out.filter((_, i) => i !== l).every((x) => x === 1)).toBe(true);
    expect(keepFixed(zeros, [], p.solution)).toEqual(zeros);
  });
  it('keepFixed also fixes links whose solution is 0', () => {
    const l = p.solution.findIndex((x) => x === 0);
    if (l >= 0) expect(keepFixed(p.solution.map(() => 2), [l], p.solution)[l]).toBe(0);
  });
  it('readFixed accepts old saves, rejects bad indices', () => {
    expect(readFixed(undefined, p.solution, p.solution)).toEqual([]);
    expect(readFixed([0, 1], p.solution, p.solution)).toEqual([0, 1]);
    expect(readFixed([0, 0], p.solution, p.solution)).toBeNull();
    expect(readFixed([-1], p.solution, p.solution)).toBeNull();
    expect(readFixed([p.solution.length], p.solution, p.solution)).toBeNull();
    expect(readFixed('x', p.solution, p.solution)).toBeNull();
    const l = p.solution.findIndex((x) => x > 0);
    expect(readFixed([l], zeros, p.solution)).toBeNull(); // 盤面が答えと違う
  });
});
