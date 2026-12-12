import type { Roast } from '../src/puzzles/types';
import { describe, it, expect } from 'vitest';
import {
  generateMushikui,
  layout,
  hiddenCells,
  countSolutions,
  checkAnswer,
} from '../src/puzzles/masked-calc/mushikui';

const TARGET: Record<Roast, number> = { light: 5, medium: 9, dark: 14 };

describe('mushikui', () => {
  for (const roast of ['light', 'medium', 'dark'] as Roast[]) {
    for (let seed = 1; seed <= 5; seed++) {
      it(`${roast} seed ${seed}`, () => {
        const t0 = performance.now();
        const p = generateMushikui(roast, seed);
        expect(performance.now() - t0).toBeLessThan(300);

        expect(hiddenCells(p).length).toBe(TARGET[roast]);
        expect(countSolutions(p)).toBe(1);

        const full = layout(p.kind, p.a, p.b);
        expect(p.width).toBe(full.width);
        expect(p.lines.length).toBe(full.lines.length);
        p.lines.forEach((l, i) => {
          expect(l.cells.map((c) => c.digit)).toEqual(full.lines[i].cells.map((c) => c.digit));
          expect(l.shift).toBe(full.lines[i].shift);
          expect(l.cells[0].digit).not.toBe(0);
        });
        if (p.kind === 'add') expect(p.lines[2].cells.map((c) => c.digit).join('')).toBe(String(p.a + p.b));
        else expect(p.lines[4].cells.map((c) => c.digit).join('')).toBe(String(p.a * p.b));

        const hs = hiddenCells(p);
        const truth = hs.map((h) => p.lines[h.line].cells[h.index].digit);
        expect(checkAnswer(p, truth)).toBe(true);
        const wrong = truth.slice();
        wrong[0] = (wrong[0] + 1) % 10;
        expect(checkAnswer(p, wrong)).toBe(false);

        expect(JSON.stringify(generateMushikui(roast, seed))).toBe(JSON.stringify(p));
      });
    }
  }
});
