import type { Roast } from '../src/puzzles/types';
import { describe, it, expect } from 'vitest';
import {
  generate,
  sizeForRoast,
  isValidSolution,
  countSolutions,
  logicalSolve,
  nextStep,
  keepFixed,
  validFixed,
  fillNotes,
} from '../src/puzzles/nanpure/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const floors: Record<Roast, number> = { light: 12, medium: 28, dark: 24 };
const seeds = [1, 2, 3, 4];

describe.each(roasts)('nanpure %s', (roast) => {
  it.each(seeds)('seed %i: valid, unique, right difficulty', (seed) => {
    const p = generate(roast, seed);
    expect(p.size).toBe(sizeForRoast(roast));
    expect(isValidSolution(p.solution, p.size)).toBe(true);
    p.givens.forEach((v, i) => {
      if (v !== 0) expect(v).toBe(p.solution[i]);
    });
    expect(countSolutions(p.givens, p.size)).toBe(1);
    expect(p.givens.filter((v) => v !== 0).length).toBeGreaterThanOrEqual(floors[roast]);

    const singles = logicalSolve(p.givens, p.size, 'singles');
    const advanced = logicalSolve(p.givens, p.size, 'advanced');
    if (roast === 'dark') {
      expect(singles.solved).toBe(false);
      expect(advanced.solved).toBe(true);
      expect(advanced.grid).toEqual(p.solution);
    } else {
      expect(singles.solved).toBe(true);
      expect(singles.grid).toEqual(p.solution);
    }

    const step = nextStep(p.givens, p.size);
    expect(step).not.toBeNull();
    expect(step!.value).toBe(p.solution[step!.cell]);
  });

  it('is deterministic', () => {
    expect(generate(roast, 7).givens).toEqual(generate(roast, 7).givens);
  });
});

describe('nextStep walkthrough', () => {
  it.each(['light', 'medium'] as Roast[])('fills the whole %s grid', (roast) => {
    const p = generate(roast, 3);
    const g = p.givens.slice();
    for (let guard = 0; guard < 100 && g.includes(0); guard++) {
      const s = nextStep(g, p.size);
      expect(s).not.toBeNull();
      expect(s!.value).toBe(p.solution[s!.cell]);
      g[s!.cell] = s!.value;
    }
    expect(g).toEqual(p.solution);
  });

  it('returns null on a full grid', () => {
    const p = generate('light', 1);
    expect(nextStep(p.solution, p.size)).toBeNull();
  });
});

describe('nanpure fixed cells', () => {
  const p = generate('light', 1);
  const n = p.solution.length;
  const empty = p.givens.findIndex((v) => v === 0);
  const values = p.givens.map(() => 0);
  it('keepFixed forces fixed cells to the solution', () => {
    const v = values.slice();
    v[empty] = 0;
    const out = keepFixed(v, [empty], p.solution);
    expect(out[empty]).toBe(p.solution[empty]);
    expect(v[empty]).toBe(0);
  });
  it('validFixed accepts old saves and rejects bad lists', () => {
    const v = values.slice();
    v[empty] = p.solution[empty];
    expect(validFixed([], v, p.solution, p.givens)).toBe(true);
    expect(validFixed([empty], v, p.solution, p.givens)).toBe(true);
    expect(validFixed([empty, empty], v, p.solution, p.givens)).toBe(false);
    expect(validFixed([n], v, p.solution, p.givens)).toBe(false);
    expect(validFixed([p.givens.findIndex((g) => g > 0)], v, p.solution, p.givens)).toBe(false);
    expect(validFixed(undefined, v, p.solution, p.givens)).toBe(false);
  });
});

describe('nanpure fillNotes', () => {
  const p = generate('medium', 2);
  const blank = p.givens.map(() => 0);
  const bit = (v: number) => 1 << v;

  it('fills every empty cell with the values its row, column and box allow', () => {
    const notes = fillNotes(p.givens, blank, p.size)!;
    p.givens.forEach((g, i) => {
      if (g) return expect(notes[i]).toBe(0);
      // 正解の数字はかならず候補に残り、同じ行の与えられた数字は入らない
      expect(notes[i] & bit(p.solution[i])).toBeTruthy();
      const r = Math.floor(i / p.size);
      for (let k = 0; k < p.size; k++) {
        const v = p.givens[r * p.size + k];
        if (v) expect(notes[i] & bit(v)).toBe(0);
      }
    });
  });

  it('keeps a player narrowing and only removes impossible values', () => {
    const i = p.givens.findIndex((v) => v === 0);
    const full = fillNotes(p.givens, blank, p.size)!;
    const notes = blank.slice();
    const impossible = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((v) => !(full[i] & bit(v)))!;
    notes[i] = bit(p.solution[i]) | bit(impossible);
    const out = fillNotes(p.givens, notes, p.size)!;
    expect(out[i]).toBe(bit(p.solution[i]));
  });

  it('returns null when nothing changes', () => {
    const full = fillNotes(p.givens, blank, p.size)!;
    expect(fillNotes(p.givens, full, p.size)).toBeNull();
  });
});
