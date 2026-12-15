import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { clashes, clueBroken, cluesOf, generate, isSolved, nextStep, SIZE, solve, visible, type Clues } from '../src/puzzles/skyline/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];

/** 行ごとに並べ方を総当たりして、答えの数を数える（limit で打ち切り） */
function countSolutions(n: number, c: Clues, givens: number[], limit = 2): number {
  const perms: number[][] = [];
  const rec = (cur: number[], used: boolean[]) => {
    if (cur.length === n) { perms.push(cur.slice()); return; }
    for (let v = 1; v <= n; v++) if (!used[v]) { used[v] = true; cur.push(v); rec(cur, used); cur.pop(); used[v] = false; }
  };
  rec([], []);
  const rowOpts = Array.from({ length: n }, (_, r) => perms.filter((p) =>
    (!c.left[r] || visible(p) === c.left[r]) && (!c.right[r] || visible(p.slice().reverse()) === c.right[r]) &&
    p.every((v, k) => !givens[r * n + k] || givens[r * n + k] === v)));
  // 列ごとに、外の数字と最初から入っている高さに合う並べ方の「頭の部分」を集めておく
  const colPrefixes = Array.from({ length: n }, (_, k) => {
    const set = new Set<string>();
    for (const p of perms) {
      if (c.top[k] && visible(p) !== c.top[k]) continue;
      if (c.bottom[k] && visible(p.slice().reverse()) !== c.bottom[k]) continue;
      if (!p.every((v, r) => !givens[r * n + k] || givens[r * n + k] === v)) continue;
      for (let r = 1; r <= n; r++) set.add(p.slice(0, r).join(''));
    }
    return set;
  });
  let cnt = 0;
  const cols = Array.from({ length: n }, () => '');
  const go = (r: number) => {
    if (cnt >= limit) return;
    if (r === n) { cnt++; return; }
    for (const p of rowOpts[r]) {
      if (p.some((v, k) => !colPrefixes[k].has(cols[k] + v))) continue;
      p.forEach((v, k) => { cols[k] += v; });
      go(r + 1);
      p.forEach((_, k) => { cols[k] = cols[k].slice(0, -1); });
    }
  };
  go(0);
  return cnt;
}

describe('skyline basics', () => {
  it('counts visible buildings', () => {
    expect(visible([2, 4, 1, 3])).toBe(2);
    expect(visible([3, 1, 4, 2].reverse())).toBe(2);
    expect(visible([1, 2, 3, 4])).toBe(4);
    expect(visible([4, 3, 2, 1])).toBe(1);
  });
  it('checks a solved board against the clues', () => {
    const g = [1, 2, 3, 2, 3, 1, 3, 1, 2];
    const c = cluesOf(3, g);
    expect(isSolved(3, c, g)).toBe(true);
    expect(isSolved(3, c, [2, 1, 3, 1, 3, 2, 3, 2, 1])).toBe(false);
  });
});

describe.each(roasts)('skyline %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: solvable by reasoning, with a single answer', (seed) => {
    const p = generate(roast, seed);
    expect(p.n).toBe(SIZE[roast]);
    expect(isSolved(p.n, cluesOf(p.n, p.solution), p.solution)).toBe(true);
    expect(isSolved(p.n, p.clues, p.solution)).toBe(true);
    p.givens.forEach((v, i) => v && expect(v).toBe(p.solution[i]));
    const r = solve(p.n, p.clues, roast === 'light' ? 'basic' : 'line', p.givens);
    expect(r?.grid).toEqual(p.solution);
    expect(countSolutions(p.n, p.clues, p.givens)).toBe(1);
  });
  it('is deterministic', () => {
    expect(generate(roast, 9)).toEqual(generate(roast, 9));
  });
  it('generates quickly', () => {
    const t = performance.now();
    for (let s = 1; s <= 30; s++) generate(roast, s);
    expect((performance.now() - t) / 30).toBeLessThan(100);
  });
});

describe('skyline difficulty and hints', () => {
  it('hard puzzles need listing the arrangements of a line', () => {
    for (let s = 1; s <= 10; s++) {
      const p = generate('dark', s);
      expect(solve(p.n, p.clues, 'basic', p.givens)).toBeNull();
    }
  });
  it('easy puzzles keep more clues than hard ones', () => {
    const k = (r: Roast) => Object.values(generate(r, 3).clues).flat().filter(Boolean).length / (4 * SIZE[r]);
    expect(k('light')).toBeGreaterThan(k('dark'));
  });
  it('hint walkthrough fills the board with the right heights', () => {
    for (const roast of roasts) {
      const p = generate(roast, 4);
      const g = p.givens.slice();
      for (let guard = 0; guard < p.n * p.n && g.some((v) => !v); guard++) {
        const st = nextStep(p.n, p.clues, g)!;
        expect(st).not.toBeNull();
        expect(st.value).toBe(p.solution[st.cell]);
        g[st.cell] = st.value;
      }
      expect(g).toEqual(p.solution);
    }
  });
});

describe('ルールに合わないところ', () => {
  it('外の数字：はっきり合わないときだけ赤くする', () => {
    expect(clueBroken(4, 2, [0, 0, 0, 0])).toBe(false);
    expect(clueBroken(4, 1, [3, 0, 0, 0])).toBe(true); // 1 なら手前は 4
    expect(clueBroken(4, 4, [0, 4, 0, 0])).toBe(true); // 4 が 2 番目なら多くて 2
    expect(clueBroken(4, 2, [1, 2, 3, 0])).toBe(true); // もう 3 つ見えている
    expect(clueBroken(4, 2, [2, 4, 0, 0])).toBe(false);
    expect(clueBroken(4, 3, [2, 4, 0, 0])).toBe(true); // 4 の後ろは見えない
    expect(clueBroken(4, 2, [2, 4, 1, 3])).toBe(false);
    expect(clueBroken(4, 0, [3, 0, 0, 0])).toBe(false);
  });

  it('同じ行・列の同じ高さと、解いた盤面', () => {
    const pz = generate('light', 7);
    const ok = clashes(pz.n, pz.clues, pz.solution);
    expect(ok.cells).toEqual([]);
    for (const s of ['top', 'bottom', 'left', 'right'] as const) expect(ok.clues[s].every((b) => !b)).toBe(true);
    const g = new Array(16).fill(0);
    g[0] = 2; g[3] = 2; g[12] = 3;
    expect(clashes(4, pz.clues, g).cells).toEqual([0, 3]);
  });
});

it('答えの一部だけ入れた盤面では、赤くならない', () => {
  for (const roast of roasts) {
    for (let seed = 1; seed <= 15; seed++) {
      const pz = generate(roast, seed);
      for (let t = 0; t < 10; t++) {
        const g = pz.solution.map((v, i) => ((i * 7 + t * 13 + seed) % 3 ? v : 0));
        const c = clashes(pz.n, pz.clues, g);
        expect(c.cells).toEqual([]);
        for (const s of ['top', 'bottom', 'left', 'right'] as const) expect(c.clues[s].some(Boolean)).toBe(false);
      }
    }
  }
});
