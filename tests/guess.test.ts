import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { LENGTH, allCodes, candidates, certainFacts, feedback, memoMistake, pickFact, secretFor, simulate, suggest, isValidGuess, type Row } from '../src/puzzles/guess/engine';
import { mulberry32 } from '../src/lib/random';

const roasts: Roast[] = ['light', 'medium', 'dark'];

describe('feedback', () => {
  it('counts hits and blows', () => {
    expect(feedback([1, 2, 3], [1, 2, 3])).toEqual({ hit: 3, blow: 0 });
    expect(feedback([1, 2, 3], [3, 1, 2])).toEqual({ hit: 0, blow: 3 });
    expect(feedback([1, 2, 3], [1, 3, 4])).toEqual({ hit: 1, blow: 1 });
    expect(feedback([0, 1, 2, 3], [4, 5, 6, 7])).toEqual({ hit: 0, blow: 0 });
    expect(feedback([0, 1, 2, 3, 4], [4, 3, 2, 1, 0])).toEqual({ hit: 1, blow: 4 });
  });
  it('is symmetric in total digits shared', () => {
    const a = [5, 1, 9, 0], b = [9, 1, 7, 5];
    const f = feedback(a, b), g = feedback(b, a);
    expect(f.hit).toBe(g.hit);
    expect(f.blow).toBe(g.blow);
  });
});

describe.each(roasts)('guess %s', (roast) => {
  const n = LENGTH[roast];
  it('secret is valid and deterministic', () => {
    for (let s = 1; s <= 200; s++) {
      const a = secretFor(roast, s);
      expect(isValidGuess(a, n)).toBe(true);
      expect(secretFor(roast, s)).toEqual(a);
    }
    expect(new Set(Array.from({ length: 50 }, (_, i) => secretFor(roast, i + 1).join(''))).size).toBeGreaterThan(40);
  });

  it('enumerates all codes', () => {
    const expected = n === 3 ? 720 : n === 4 ? 5040 : 30240;
    expect(allCodes(n).length).toBe(expected);
  });

  it('candidate filtering keeps the secret and only consistent codes', () => {
    const secret = secretFor(roast, 7);
    const rng = mulberry32(3);
    const all = allCodes(n);
    const rows: Row[] = [];
    for (let i = 0; i < 3; i++) {
      const g = all[Math.floor(rng() * all.length)];
      rows.push({ guess: g, ...feedback(secret, g) });
      const c = candidates(n, rows);
      expect(c.some((x) => x.join() === secret.join())).toBe(true);
      for (const x of c.slice(0, 200)) for (const r of rows) expect(feedback(x, r.guess)).toEqual({ hit: r.hit, blow: r.blow });
    }
  });

  it('hint facts and suggestions are always consistent with the secret', () => {
    for (let s = 1; s <= 8; s++) {
      const secret = secretFor(roast, s);
      const rng = mulberry32(s);
      const rows: Row[] = [];
      for (let t = 0; t < 8; t++) {
        const c = candidates(n, rows);
        const sug = suggest(c)!;
        expect(c.length).toBeGreaterThan(0);
        expect(candidates(n, rows).some((x) => x.join() === sug.join())).toBe(true);
        for (const f of certainFacts(c)) {
          if (f.kind === 'used') expect(secret.includes(f.digit)).toBe(true);
          if (f.kind === 'unused') expect(secret.includes(f.digit)).toBe(false);
          if (f.kind === 'at') expect(secret[f.pos]).toBe(f.digit);
        }
        const pf = pickFact(c, new Array(10).fill(0));
        if (pf.kind === 'count') expect(c.filter((x) => x.includes(pf.digit)).length).toBe(pf.with);
        const g = c[Math.floor(rng() * c.length)];
        rows.push({ guess: g, ...feedback(secret, g) });
        if (g.join() === secret.join()) break;
      }
    }
  });

  it('memo mistakes are detected', () => {
    const secret = secretFor(roast, 3);
    const g = allCodes(n)[100];
    const rows: Row[] = [{ guess: g, ...feedback(secret, g) }];
    const c = candidates(n, rows);
    const memo = new Array(10).fill(0);
    expect(memoMistake(c, memo)).toBe(-1);
    const missing = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !secret.includes(d))!;
    memo[missing] = 2;
    expect(memoMistake(c, memo)).toBe(-1);
    const all = new Array(10).fill(0);
    all[secret[0]] = 2;
    const cs = candidates(n, [{ guess: secret, ...feedback(secret, secret) }]);
    expect(memoMistake(cs, all)).toBe(secret[0]);
  });

  it('a simulated consistent-guess strategy finishes within a bound', () => {
    const rng = mulberry32(11);
    let sum = 0;
    const N = 60;
    for (let s = 1; s <= N; s++) {
      const t = simulate(secretFor(roast, s), rng);
      expect(t).toBeLessThanOrEqual(14);
      sum += t;
    }
    expect(sum / N).toBeLessThan(7.5);
  });

  it('is fast', () => {
    const t = performance.now();
    for (let s = 1; s <= 100; s++) secretFor(roast, s);
    expect(performance.now() - t).toBeLessThan(200);
  });
});

describe('difficulty separation', () => {
  it('more digits means a larger candidate space', () => {
    expect(allCodes(3).length).toBeLessThan(allCodes(4).length);
    expect(allCodes(4).length).toBeLessThan(allCodes(5).length);
  });
});
