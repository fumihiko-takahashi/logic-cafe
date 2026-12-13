import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, solve, isLoopSolution, nextStep, layout, SIZE, keepFixed, validFixed } from '../src/puzzles/loop/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

describe.each(roasts)('loop %s', (roast) => {
  it.each([1, 2, 3, 4])('seed %i: a single loop, unique, right difficulty', (seed) => {
    const p = generate(roast, seed);
    expect(p.rows).toBe(SIZE[roast]);
    expect(isLoopSolution(p.rows, p.cols, p.clues, p.solution)).toBe(true);
    const basic = solve(p.rows, p.cols, p.clues, 'basic');
    const trial = solve(p.rows, p.cols, p.clues, 'trial');
    if (roast === 'light') {
      expect(basic.solved).toBe(true);
      expect(basic.state).toEqual(p.solution);
    } else {
      expect(trial.solved).toBe(true);
      expect(trial.state).toEqual(p.solution);
    }
    if (roast === 'dark') expect(basic.solved).toBe(false);
  });

  it('is deterministic', () => {
    expect(generate(roast, 9).clues).toEqual(generate(roast, 9).clues);
  });
});

describe('loop hints', () => {
  it.each(roasts)('nextStep only gives correct edges and finishes the %s puzzle', (roast) => {
    const p = generate(roast, 5);
    const L = layout(p.rows, p.cols);
    const marks = new Array<number>(L.edges).fill(-1);
    for (let guard = 0; guard < L.edges * 2; guard++) {
      if (isLoopSolution(p.rows, p.cols, p.clues, marks.map((x) => (x === 1 ? 1 : 0)))) break;
      const step = nextStep(p.rows, p.cols, p.clues, marks);
      expect(step).not.toBeNull();
      expect(step!.value).toBe(p.solution[step!.edge]);
      marks[step!.edge] = step!.value;
    }
    expect(marks.map((x) => (x === 1 ? 1 : 0))).toEqual(p.solution);
  });

  it('a wrong or open loop is not a solution', () => {
    const p = generate('light', 1);
    const broken = p.solution.slice();
    broken[broken.indexOf(1)] = 0;
    expect(isLoopSolution(p.rows, p.cols, p.clues, broken)).toBe(false);
  });
});

describe('loop fixed edges', () => {
  const p = generate('light', 1);
  const n = p.solution.length;
  it('keepFixed forces fixed edges to the solution and leaves others', () => {
    const marks = new Array<number>(n).fill(-1);
    const e = p.solution.findIndex((x) => x === 1);
    marks[e] = 0;
    marks[(e + 1) % n] = 1;
    const out = keepFixed(marks, [e], p.solution);
    expect(out[e]).toBe(1);
    expect(out[(e + 1) % n]).toBe(1);
    expect(marks[e]).toBe(0);
  });
  it('validFixed accepts old saves (empty) and rejects bad lists', () => {
    const marks = new Array<number>(n).fill(-1);
    marks[3] = p.solution[3];
    expect(validFixed([], marks, p.solution)).toBe(true);
    expect(validFixed([3], marks, p.solution)).toBe(true);
    expect(validFixed([3, 3], marks, p.solution)).toBe(false);
    expect(validFixed([n], marks, p.solution)).toBe(false);
    expect(validFixed([4], marks, p.solution)).toBe(false);
    expect(validFixed(undefined, marks, p.solution)).toBe(false);
  });
});
