import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate, solve, isSolved, nextStep, conflicts, litCells, topoOf, SIZE, keepFixed, readFixed, fixedMark } from '../src/puzzles/lamp/engine';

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

describe('lamp fixed cells', () => {
  const p = generate('light', 1);
  const light = p.solution.findIndex((x) => x === 1);
  const dot = p.solution.findIndex((x, c) => x === 0 && !p.wall[c]);
  const empty = p.solution.map(() => 0);
  it('fixedMark is light for solution lights and dot otherwise', () => {
    expect(fixedMark(p.solution, light)).toBe(1);
    expect(fixedMark(p.solution, dot)).toBe(2);
  });
  it('keepFixed forces fixed cells and leaves the rest', () => {
    const out = keepFixed(empty, [light, dot], p.solution);
    expect(out[light]).toBe(1);
    expect(out[dot]).toBe(2);
    expect(out.filter((x) => x > 0)).toHaveLength(2);
    const wrong = empty.slice();
    wrong[light] = 2;
    expect(keepFixed(wrong, [light], p.solution)[light]).toBe(1);
  });
  it('readFixed accepts old saves, rejects bad fixed', () => {
    const marks = keepFixed(empty, [light, dot], p.solution);
    expect(readFixed(undefined, empty, p.solution)).toEqual([]);
    expect(readFixed([light, dot], marks, p.solution)).toEqual([light, dot]);
    expect(readFixed([light, light], marks, p.solution)).toBeNull();
    expect(readFixed([light], empty, p.solution)).toBeNull();
    expect(readFixed([999], marks, p.solution)).toBeNull();
    expect(readFixed(3, marks, p.solution)).toBeNull();
  });
});
