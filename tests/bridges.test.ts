import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, solve, isValid, nextStep, SIZE } from '../src/puzzles/bridges/engine';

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
