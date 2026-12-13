import { describe, expect, it } from 'vitest';
import puzzles from '../src/data/puzzles/deduction.json';
import { uniqueAnswer, type DeductionPuzzle } from '../src/puzzles/deduction/engine';

const all = puzzles as DeductionPuzzle[];

const expected: Record<string, string> = {
  'deduction-001': 'B',
  'deduction-002': 'L',
  'deduction-003': 'C',
  'deduction-004': 'A,C',
  'deduction-006': 'C',
  'deduction-007': 'A,B',
  'deduction-008': 'C,D',
  'deduction-009': 'E',
  'deduction-010': 'A,B,D',
  'deduction-015': 'B',
  'deduction-016': 'C',
  'deduction-017': 'A,C',
  'deduction-018': 'B,D',
  'deduction-019': 'B,D',
  'deduction-020': 'B',
  'deduction-021': 'D',
  'deduction-022': 'D',
  'deduction-023': 'A,B',
  'deduction-024': 'A,B,E',
  'deduction-025': 'C,D,E',
  'deduction-026': 'A,E',
  'deduction-027': 'D',
  'deduction-028': 'B',
  'deduction-029': 'A',
  'deduction-030': 'E',
  'deduction-031': 'C',
  'deduction-032': 'B,C',
  'deduction-033': 'C',
  'deduction-034': 'A',
  'deduction-035': 'B,C',
};

describe('推理パズル', () => {
  it('ID が重複していない', () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
  });

  for (const p of all) {
    it(`${p.id}「${p.title}」は答えが一つに決まり、解説と一致する`, () => {
      expect(uniqueAnswer(p)).toBe(expected[p.id]);
    });

    it(`${p.id} の証言はすべて登場人物のもの`, () => {
      const ids = new Set(p.people.map((x) => x.id));
      for (const s of p.statements) expect(ids.has(s.who)).toBe(true);
      expect(p.hints).toHaveLength(3);
    });
  }
});
