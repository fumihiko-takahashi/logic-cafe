import { mulberry32 } from '../src/lib/random';
import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import {
  canon, cellsAt, countSolutions, decodeState, fitsAt, generate, initialStates, isSolved, occupancy, orients, planHint, shapeOf, validStates, xf,
  type Pack, type PieceState,
} from '../src/puzzles/pack/engine';

const roasts: Roast[] = ['light', 'medium', 'dark'];
const solved = (p: Pack): PieceState[] => p.solution.map((s) => ({ rot: s.rot, flip: s.flip, at: [s.r, s.c] }));

describe.each(roasts)('pack %s', (roast) => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: the planted solution tiles the frame exactly', (seed) => {
    const p = generate(roast, seed);
    const st = solved(p);
    expect(validStates(p, st)).toBe(true);
    expect(isSolved(p, st)).toBe(true);
    const area = p.frame.filter(Boolean).length;
    expect(p.pieces.reduce((a, s) => a + s.length, 0)).toBe(area);
    const occ = occupancy(p, st);
    p.frame.forEach((on, i) => expect(occ[i] >= 0).toBe(on));
    // 同じ形が多すぎない
    const groups = new Map<string, number>();
    for (const s of p.pieces) groups.set(canon(s), (groups.get(canon(s)) ?? 0) + 1);
    expect(Math.max(...groups.values())).toBeLessThanOrEqual(roast === 'dark' ? 3 : 2);
  });

  it('is deterministic', () => {
    expect(generate(roast, 9)).toEqual(generate(roast, 9));
  });

  it('is fast', () => {
    const t0 = performance.now();
    let worst = 0;
    for (let s = 1; s <= 40; s++) {
      const a = performance.now();
      generate(roast, s);
      worst = Math.max(worst, performance.now() - a);
    }
    expect((performance.now() - t0) / 40).toBeLessThan(150);
    expect(worst).toBeLessThan(400);
  });
});

describe('pack difficulty', () => {
  const stats = (roast: Roast) => {
    const ps = Array.from({ length: 20 }, (_, i) => generate(roast, i + 1));
    const avg = (f: (p: Pack) => number) => ps.reduce((a, p) => a + f(p), 0) / ps.length;
    return {
      area: avg((p) => p.frame.filter(Boolean).length),
      count: avg((p) => p.pieces.length),
      five: avg((p) => p.pieces.filter((s) => s.length === 5).length / p.pieces.length),
      sizes: ps.every((p) => p.pieces.every((s) => s.length >= (roast === 'dark' ? 4 : 3) && s.length <= 5)),
    };
  };
  it('grows with the roast', () => {
    const l = stats('light'), m = stats('medium'), d = stats('dark');
    expect(l.area).toBeLessThan(m.area);
    expect(m.area).toBeLessThan(d.area);
    expect(l.count).toBeLessThan(m.count);
    expect(m.count).toBeLessThan(d.count);
    expect(d.five).toBeGreaterThan(0.9);
    expect(m.five).toBeLessThan(0.7);
    expect(l.sizes && m.sizes && d.sizes).toBe(true);
    expect(l.count).toBeGreaterThanOrEqual(4);
    expect(l.count).toBeLessThanOrEqual(6);
  });

  it('the solver finds a tiling for the starting position', () => {
    for (const r of roasts) {
      const p = generate(r, 3);
      const res = countSolutions(p, 1, 400000);
      expect(res.solutions.length).toBe(1);
    }
  });
});

describe('pack shapes', () => {
  it('rotation and flip keep the shape and have the right number of orientations', () => {
    const L = [[0, 0], [1, 0], [2, 0], [2, 1]] as [number, number][];
    expect(orients(L).length).toBe(8);
    expect(orients([[0, 0], [0, 1], [1, 0], [1, 1]]).length).toBe(1);
    expect(canon(xf(L, 1, 1))).toBe(canon(L));
    // 右回りに 4 回で元に戻る
    expect(xf(L, 4, 0)).toEqual(xf(L, 0, 0));
  });
  it('rejects overlaps and out-of-frame saves', () => {
    const p = generate('light', 1);
    const st = solved(p);
    const bad = st.map((s) => ({ ...s, at: [...st[0].at!] as [number, number] }));
    expect(validStates(p, bad)).toBe(false);
    expect(validStates(p, [{ rot: 0, flip: 0, at: [99, 99] }])).toBe(false);
    expect(validStates(p, initialStates(p))).toBe(true);
    expect(cellsAt(p, shapeOf(p, 0, st[0]), -1, 0)).toBeNull();
  });
});

describe('pack hints', () => {
  it.each(roasts)('following the hints finishes the %s puzzle', (roast) => {
    const p = generate(roast, 5);
    let st = initialStates(p);
    for (let guard = 0; guard < p.pieces.length + 2 && !isSolved(p, st); guard++) {
      const plan = planHint(p, st);
      expect(plan.kind).toBe('next');
      if (plan.kind !== 'next') return;
      expect(st[plan.piece].at).toBeNull();
      st = st.map((s, i) => (i === plan.piece ? { rot: plan.orient.rot, flip: plan.orient.flip, at: plan.at } : s));
      expect(validStates(p, st)).toBe(true);
    }
    expect(isSolved(p, st)).toBe(true);
  });

  it('a placed piece that blocks every tiling is named, and lifting it restores progress', () => {
    const p = generate('light', 2);
    // 板 0 を、どこかに置いて、行き止まりになる場所を探す
    const base = initialStates(p);
    let found: PieceState[] | null = null;
    outer: for (let f = 0; f < 2; f++) for (let rot = 0; rot < 4; rot++) {
      const sh = shapeOf(p, 0, { rot, flip: f, at: null });
      const occ = occupancy(p, base);
      for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
        if (!fitsAt(p, occ, sh, r, c)) continue;
        const st = base.map((s, i) => (i === 0 ? { rot, flip: f, at: [r, c] as [number, number] } : s));
        if (planHint(p, st).kind === 'blocked') { found = st; break outer; }
      }
    }
    expect(found).not.toBeNull();
    const plan = planHint(p, found!);
    expect(plan).toEqual({ kind: 'blocked', piece: 0 });
    const lifted = found!.map((s, i) => (i === 0 ? { ...s, at: null } : s));
    expect(planHint(p, lifted).kind).toBe('next');
  });
});

describe('pack hint budget', () => {
  it('stays fast on dark puzzles with wrong placements', () => {
    let worst = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const p = generate('dark', seed);
      const rng = mulberry32(seed * 7 + 1);
      const st = initialStates(p);
      const want = 1 + Math.floor(rng() * 6);
      for (let n = 0, tries = 0; n < want && tries < 400; tries++) {
        const i = Math.floor(rng() * p.pieces.length);
        if (st[i].at) continue;
        const s: PieceState = { rot: Math.floor(rng() * 4), flip: Math.floor(rng() * 2), at: null };
        const r = Math.floor(rng() * p.rows), c = Math.floor(rng() * p.cols);
        if (fitsAt(p, occupancy(p, st, i), shapeOf(p, i, s), r, c)) { st[i] = { ...s, at: [r, c] }; n++; }
      }
      const t = performance.now();
      const h = planHint(p, st);
      worst = Math.max(worst, performance.now() - t);
      if (h.kind === 'blocked') expect(st[h.piece].at).not.toBeNull();
    }
    expect(worst).toBeLessThan(400);
  });
});

describe('pack decode', () => {
  const p = generate('light', 1);
  const base = { p: p.pieces.map(() => [0, 0, -1, -1]), hints: 0 };
  it('accepts a valid save', () => {
    expect(decodeState(p, base)).not.toBeNull();
    expect(decodeState(p, { ...base, hints: 3 })?.hints).toBe(3);
  });
  it('rejects negative or fractional hints', () => {
    expect(decodeState(p, { ...base, hints: -1 })).toBeNull();
    expect(decodeState(p, { ...base, hints: 1.5 })).toBeNull();
  });
});
