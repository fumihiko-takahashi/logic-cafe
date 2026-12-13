import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, solve, isSolved, nextStep, conflicts, litCells, topoOf, SIZE } from '../src/puzzles/lamp/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

describe.each(roasts)('lamp %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: valid, unique by reasoning, right difficulty', (seed) => {
    const p = generate(roast, seed);
    expect(p.n).toBe(SIZE[roast]);
    // 答えは正しい配置
    expect(isSolved(p, p.solution)).toBe(true);
    const T = topoOf(p);
    expect(conflicts(T, p.solution)).toEqual([]);
    expect(T.whites.every((c) => litCells(T, p.solution)[c])).toBe(true);
    // 推論で最後まで解け、その答えは solution と一致する（= 一意）
    const trial = solve(p, 'trial');
    expect(trial.solved).toBe(true);
    expect(Array.from(trial.state).map((x) => (x === 1 ? 1 : 0))).toEqual(p.solution);
    const basic = solve(p, 'basic');
    if (roast === 'dark') expect(basic.solved).toBe(false);
    else expect(basic.solved).toBe(true);
    // 数字は壁にだけ、答えと合っている
    p.clues.forEach((k, i) => {
      if (k == null) return;
      expect(p.wall[i]).toBe(true);
      expect(T.nbr[i].filter((v) => p.solution[v] === 1).length).toBe(k);
    });
  });

  it('is deterministic', () => {
    expect(generate(roast, 9)).toEqual(generate(roast, 9));
  });
});

describe('lamp difficulty separation', () => {
  it('light keeps more numbers per wall than medium; sizes differ', () => {
    const ratio = (roast: Roast) => {
      let k = 0, w = 0;
      for (let s = 1; s <= 20; s++) {
        const p = generate(roast, s);
        k += p.clues.filter((x) => x != null).length;
        w += p.wall.filter(Boolean).length;
      }
      return k / w;
    };
    expect(ratio('light')).toBeGreaterThan(ratio('medium'));
    expect(SIZE.light).toBeLessThan(SIZE.medium);
  });
});

describe('lamp hints', () => {
  it.each(roasts)('nextStep only gives correct moves and finishes the %s puzzle', (roast) => {
    const p = generate(roast, 5);
    const marks = new Array<number>(p.n * p.n).fill(0);
    for (let guard = 0; guard < p.n * p.n * 3; guard++) {
      if (isSolved(p, marks)) break;
      const step = nextStep(p, marks);
      expect(step).not.toBeNull();
      expect(p.solution[step!.cell]).toBe(step!.value === 1 ? 1 : 0);
      expect(marks[step!.cell]).toBe(0);
      marks[step!.cell] = step!.value;
    }
    expect(isSolved(p, marks)).toBe(true);
  });

  it('a conflicting or dark board is not solved', () => {
    const p = generate('light', 1);
    const broken = p.solution.slice();
    broken[broken.indexOf(1)] = 0;
    expect(isSolved(p, broken)).toBe(false);
  });
});

describe('lamp timing', () => {
  it.each(roasts)('generates %s quickly', (roast) => {
    const t = performance.now();
    const N = 40;
    for (let s = 100; s < 100 + N; s++) generate(roast, s);
    expect((performance.now() - t) / N).toBeLessThan(150);
  });
});
