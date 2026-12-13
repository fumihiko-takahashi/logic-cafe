import { describe, expect, it } from 'vitest';
import { cardState, seasonOf, stamps } from '../src/progress/rules';
import type { SolveRecord } from '../src/store/storage';

const rec = (id: string, daily = false, date = '2026-12-12'): SolveRecord => ({
  puzzleId: id, genre: 'deduction', roast: 'light', date, hintsUsed: 0, daily,
});

describe('スタンプ', () => {
  it('解き直しは数えない', () => {
    expect(stamps([rec('a'), rec('b'), rec('a')]).map((s) => s.puzzleId)).toEqual(['a', 'b']);
  });

  it('10 個で 1 枚埋まり、残りは今のカードに入る', () => {
    const all = stamps(Array.from({ length: 23 }, (_, i) => rec(`p${i}`)));
    const c = cardState(all);
    expect(c.completed).toBe(2);
    expect(c.current).toHaveLength(3);
    expect(c.filled[1][0].puzzleId).toBe('p10');
  });

  it('ヒントを使って解いたときはスタンプなし。あとでヒントなしで解くと、その日に押される', () => {
    const hinted = { ...rec('a', false, '2026-12-10'), hintsUsed: 2, hintRule: true };
    expect(stamps([hinted])).toEqual([]);
    const all = stamps([hinted, rec('b'), { ...rec('a', false, '2026-12-13'), hintRule: true }]);
    expect(all.map((s) => [s.puzzleId, s.date])).toEqual([['b', '2026-12-12'], ['a', '2026-12-13']]);
  });

  it('決まりができる前にヒントを使って解いた記録は、スタンプをそのまま残す', () => {
    expect(stamps([{ ...rec('a'), hintsUsed: 3 }]).map((s) => s.puzzleId)).toEqual(['a']);
  });

  it('本日のブレンドの印を残す', () => {
    expect(stamps([rec('x', true)])[0].daily).toBe(true);
  });

  it('台紙の季節は月で決まる', () => {
    expect(seasonOf('2026-04-01')).toBe('spring');
    expect(seasonOf('2026-07-01')).toBe('summer');
    expect(seasonOf('2026-10-01')).toBe('autumn');
    expect(seasonOf('2026-01-15')).toBe('winter');
  });
});
