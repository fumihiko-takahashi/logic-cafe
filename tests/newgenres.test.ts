import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { mulberry32 } from '../src/lib/random';
import * as R from '../src/puzzles/rect/engine';
import * as E from '../src/puzzles/eqguess/engine';
import * as L from '../src/puzzles/link/engine';
import * as G from '../src/puzzles/gomoku/engine';
import * as U from '../src/puzzles/rule/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
const avgMs = (f: (s: number) => unknown, k = 20) => {
  const t = performance.now();
  for (let s = 1; s <= k; s++) f(s * 7919);
  return (performance.now() - t) / k;
};

describe.each(roasts)('長方形の和 %s', (roast) => {
  const spec = R.SPEC[roast];
  it.each(seeds)('seed %i: the target has the planned number of rectangles', (seed) => {
    const p = R.generate(roast, seed);
    expect(p.nums).toHaveLength(spec.n * spec.n);
    p.nums.forEach((v) => { expect(v).not.toBe(0); expect(v).toBeGreaterThanOrEqual(spec.min); expect(v).toBeLessThanOrEqual(spec.max); });
    // 総当たりで数え直す（2 マス以上）
    let k = 0;
    for (let r0 = 0; r0 < p.n; r0++) for (let r1 = r0; r1 < p.n; r1++) for (let c0 = 0; c0 < p.n; c0++) for (let c1 = c0; c1 < p.n; c1++) {
      if (r0 === r1 && c0 === c1) continue;
      let s = 0;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) s += p.nums[r * p.n + c];
      if (s === p.target) k++;
    }
    expect(R.rectsFor(p.n, p.nums, p.target)).toHaveLength(k);
    expect(k).toBeGreaterThanOrEqual(spec.count[0]);
    expect(k).toBeLessThanOrEqual(spec.count[1]);
  });
  it('is deterministic and quick', () => {
    expect(R.generate(roast, 42)).toEqual(R.generate(roast, 42));
    expect(avgMs((s) => R.generate(roast, s))).toBeLessThan(100);
  });
});

describe('長方形の和 corners', () => {
  it('makes the same rectangle from either pair of corners', () => {
    expect(R.rectFrom(5, 18, 6)).toEqual({ r0: 1, c0: 1, r1: 3, c1: 3 });
    expect(R.rectFrom(5, 16, 8)).toEqual({ r0: 1, c0: 1, r1: 3, c1: 3 });
  });
});

describe('式の色当て', () => {
  it('only lists true equations of the right length', () => {
    const jsValue = (lhs: string) => Function(`return ${lhs.replace(/×/g, '*').replace(/÷/g, '/')}`)() as number;
    for (const len of [6, 7, 8]) {
      const list = E.equations(len);
      expect(new Set(list).size).toBe(list.length);
      for (const s of list) {
        expect(s).toHaveLength(len);
        const [l, r] = s.split('=');
        expect(/^[1-9][0-9]?([+\-×÷][1-9][0-9]?)+$/.test(l)).toBe(true);
        expect(/^(0|[1-9][0-9]*)$/.test(r)).toBe(true);
        expect(Math.abs(jsValue(l) - Number(r))).toBeLessThan(1e-9);
      }
    }
    expect(E.equations(6)).toContain('4×3=12');
    expect(E.equations(8)).toContain('18÷3+1=7');
    expect(E.isEquation('4×3=13', 6)).toBe(false);
  });
  it('finds every equation a brute force finds (length 6)', () => {
    const syms = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '+', '-', '×', '÷'];
    const want = new Set<string>();
    const rec = (s: string) => {
      if (s.length === 4 || s.length === 3 || s.length === 2) {
        // 左辺 s、右辺は残りの長さ
      }
      if (s.length >= 3 && /^[1-9][0-9]?([+\-×÷][1-9][0-9]?)+$/.test(s)) {
        const v = Function(`return ${s.replace(/×/g, '*').replace(/÷/g, '/')}`)() as number;
        const rhs = String(v);
        if (Number.isInteger(v) && v >= 0 && s.length + 1 + rhs.length === 6) want.add(`${s}=${rhs}`);
      }
      if (s.length < 4) for (const c of syms) rec(s + c);
    };
    rec('');
    expect(new Set(E.equations(6))).toEqual(want);
  });
  it('colours repeated symbols only as often as the answer has them', () => {
    // 答えの 1 は 2 つとも緑で数え終わるので、2 つ目の 1 は色なし
    expect(E.feedback('12+5=17', '11+6=17')).toEqual([2, 0, 2, 0, 2, 2, 2]);
    expect(E.feedback('12+5=17', '21+5=26')).toEqual([1, 1, 2, 2, 2, 0, 0]);
    expect(E.feedback('4×3=12', '2×6=12')).toEqual([0, 2, 0, 2, 2, 2]);
    expect(E.feedback('9-3=6', '3+3=6').slice(0, 3)).toEqual([0, 0, 2]);
  });
  it.each(roasts)('%s: secrets are valid, and hints are true of the secret', (roast) => {
    const n = E.LENGTH[roast];
    for (const seed of seeds) {
      const secret = E.secretFor(roast, seed);
      expect(E.isEquation(secret, n)).toBe(true);
      if (roast === 'dark') expect(/[×÷]/.test(secret)).toBe(true);
      const guess = E.equations(n)[seed * 37 % E.equations(n).length];
      const rows = [{ guess, marks: E.feedback(secret, guess) }];
      const cands = E.candidates(roast, rows);
      expect(cands).toContain(secret);
      const f = E.pickFact(cands, new Array(n).fill(false), new Set());
      if (f.kind === 'at') expect(secret[f.pos]).toBe(f.sym);
      if (f.kind === 'used') expect(secret.includes(f.sym)).toBe(true);
      if (f.kind === 'unused') expect(secret.includes(f.sym)).toBe(false);
      if (f.kind === 'mulDiv') expect(/[×÷]/.test(secret)).toBe(true);
      expect(cands).toContain(E.suggest(cands));
    }
  });
  it('dark hints only consider equations with × or ÷', () => {
    const all = E.candidates('dark', []);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((c) => /[×÷]/.test(c))).toBe(true);
    expect(all.length).toBeLessThan(E.equations(8).length);
  });
  it.each(roasts)('%s: the first suggestion is quick', (roast) => {
    const cands = E.candidates(roast, []);
    const t = performance.now();
    expect(cands).toContain(E.suggest(cands));
    expect(performance.now() - t).toBeLessThan(400);
  });
});

/** 線つなぎの答えを、枝刈りなしの総当たりで数える */
function naiveLink(n: number, ends: [number, number][], limit = 3): number {
  const own = new Int8Array(n * n).fill(-1);
  ends.forEach(([a, b], k) => { own[a] = k; own[b] = k; });
  let cnt = 0;
  const go = (k: number, cur: number) => {
    if (cnt >= limit) return;
    if (k === ends.length) { if (own.every((x) => x >= 0)) cnt++; return; }
    for (const j of L.neighbors(n, cur)) {
      if (j === ends[k][1]) { const nk = k + 1; go(nk, nk < ends.length ? ends[nk][0] : -1); continue; }
      if (own[j] !== -1) continue;
      own[j] = k; go(k, j); own[j] = -1;
    }
  };
  go(0, ends[0][0]);
  return cnt;
}

describe('線つなぎ solver', () => {
  it('counts the same as a brute force on random small boards', () => {
    const rng = mulberry32(7);
    let one = 0, many = 0;
    for (let t = 0; t < 300; t++) {
      const n = 4 + (t % 2);
      const cells = Array.from({ length: n * n }, (_, i) => i).sort(() => rng() - 0.5);
      const k = 3 + Math.floor(rng() * 2);
      const ends: [number, number][] = Array.from({ length: k }, (_, i) => [cells[2 * i], cells[2 * i + 1]]);
      const want = Math.min(naiveLink(n, ends), 2);
      expect(L.countSolutions(n, ends, 2), JSON.stringify({ n, ends })).toBe(want);
      if (want === 1) one++;
      if (want === 2) many++;
    }
    expect(one).toBeGreaterThan(5);
    expect(many).toBeGreaterThan(5);
  });
});

describe.each(roasts)('線つなぎ %s', (roast) => {
  const spec = L.SPEC[roast];
  it.each(seeds)('seed %i: one answer, and the stored answer fills the board', (seed) => {
    const p = L.generate(roast, seed);
    expect(p.n).toBe(spec.n);
    expect(p.ends.length).toBeGreaterThanOrEqual(spec.pairs[0]);
    expect(p.ends.length).toBeLessThanOrEqual(spec.pairs[1]);
    expect(L.isSolved(p, p.paths)).toBe(true);
    p.paths.forEach((l) => expect(l.length).toBeGreaterThanOrEqual(spec.minLen));
    expect(L.countSolutions(p.n, p.ends, 2)).toBe(1);
    if (p.n <= 5) expect(naiveLink(p.n, p.ends)).toBe(1);
  });
  it('is deterministic and quick', () => {
    expect(L.generate(roast, 42)).toEqual(L.generate(roast, 42));
    expect(avgMs((s) => L.generate(roast, s), 10)).toBeLessThan(150);
  });
});

describe('線つなぎ checking', () => {
  it('rejects lines that skip, overlap or leave cells empty', () => {
    const p = L.generate('light', 1);
    expect(L.isSolved(p, p.paths.map((l) => l.slice().reverse()))).toBe(true);
    expect(L.isSolved(p, p.paths.slice(0, -1))).toBe(false);
    const skip = p.paths.map((l) => l.slice());
    skip[0] = [skip[0][0], skip[0][skip[0].length - 1]];
    expect(L.isSolved(p, skip)).toBe(false);
  });
});

describe('詰め五目 rules', () => {
  const n = 9;
  const board = (rows: string[]) => Int8Array.from(rows.join('').split('').map((c) => '.xo'.indexOf(c))) as G.Board;
  it('needs a four on every move, and white blocks it', () => {
    const b = board([
      '.........', '.........', '.........', '..xxx....', '.........', '.........', '.........', '.........', '.........']);
    expect(G.playBlack(b, n, 32).kind).toBe('four'); // ..xxxx.. → 両端が空いた四
    expect(G.playBlack(b, n, 0).kind).toBe('notFour');
    const r = G.playBlack(b, n, 32);
    if (r.kind === 'four') expect(r.doubled).toBe(true);
    expect(G.shortestWin(b, n, 3)).toBe(2);
  });
  it('refuses a four when white can make five first', () => {
    const b = board([
      'oooo.....', '.........', '.........', '..xxx....', '.........', '.........', '.........', '.........', '.........']);
    // 白はすでに四。黒が 32 に四を作っても、白が先に五をそろえる
    const r = G.playBlack(b, n, 32);
    expect(r.kind).toBe('whiteWins');
  });
});

describe.each(roasts)('詰め五目 %s', (roast) => {
  const spec = G.SPEC[roast];
  it.each(seeds.slice(0, 8))('seed %i: wins in the stated number of moves and not fewer', (seed) => {
    const p = G.generate(roast, seed);
    expect(G.hasFive(p.board, p.n, G.BLACK)).toBe(false);
    expect(G.winPoints(p.board, p.n, G.BLACK)).toHaveLength(0);
    expect(G.winPoints(p.board, p.n, G.WHITE)).toHaveLength(0);
    expect(p.moves).toBeGreaterThanOrEqual(spec.moves[0]);
    expect(p.moves).toBeLessThanOrEqual(spec.moves[1]);
    expect(G.winningMove(p.board, p.n, p.moves - 1)).toBe(-1);
    // ヒントの手を順に打つと、ちょうど最短の手数で勝てる
    let b = p.board, k = 0;
    for (;;) {
      const left = G.shortestWin(b, p.n, 8);
      const m = G.winningMove(b, p.n, left);
      expect(m).toBeGreaterThanOrEqual(0);
      k++;
      const r = G.playBlack(b, p.n, m);
      if (r.kind === 'five') break;
      expect(r.kind).toBe('four');
      if (r.kind === 'four') b = r.next;
      expect(k).toBeLessThan(10);
    }
    expect(k).toBe(p.moves);
  });
  it('is deterministic and quick enough', () => {
    expect(G.boardText(G.generate(roast, 42).board)).toBe(G.boardText(G.generate(roast, 42).board));
    expect(avgMs((s) => G.generate(roast, s), 8)).toBeLessThan(400);
  });
});

describe.each(roasts)('規則当て %s', (roast) => {
  const spec = U.SPEC[roast];
  it.each(seeds)('seed %i: examples fit every option, and every option can be told apart', (seed) => {
    const p = U.generate(roast, seed);
    expect(p.options).toHaveLength(spec.options);
    expect(new Set(p.options).size).toBe(spec.options);
    expect(p.options).toContain(p.answer);
    for (const t of p.examples) for (const id of p.options) expect(U.ruleById(id).test(t)).toBe(true);
    for (const id of p.options) {
      if (id === p.answer) continue;
      const t = U.separating(id, p.answer);
      expect(U.ruleById(id).test(t)).not.toBe(U.ruleById(p.answer).test(t));
    }
    // 結果を正しく積み重ねれば、答えだけが残る
    let tests: { t: U.Triple; ok: boolean }[] = p.examples.map((t) => ({ t, ok: true }));
    for (let k = 0; k < 20; k++) {
      const left = U.consistent(p, tests);
      expect(left).toContain(p.answer);
      if (left.length === 1) break;
      const t = U.bestTest(left, new Set(tests.map((x) => x.t.join(','))))!;
      tests = [...tests, { t, ok: U.ruleById(p.answer).test(t) }];
    }
    expect(U.consistent(p, tests)).toEqual([p.answer]);
  });
  it('is deterministic and quick', () => {
    expect(U.generate(roast, 42)).toEqual(U.generate(roast, 42));
    expect(avgMs((s) => U.generate(roast, s), 10)).toBeLessThan(150);
  });
});
