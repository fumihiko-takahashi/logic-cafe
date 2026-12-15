// ルールに合わないところを赤く示す判定。答えの一部だけを入れた盤面では何も出ず、はっきりした矛盾は見つけること
import { describe, it, expect } from 'vitest';
import type { Roast } from '../src/puzzles/types';
import { generate as genLoop, layout as loopLayout, loopClashes } from '../src/puzzles/loop/engine';
import { generate as genLamp, lampClashes, topoOf } from '../src/puzzles/lamp/engine';
import { bridgesClashes, generate as genBridges } from '../src/puzzles/bridges/engine';
import { generate as genLink, linkClashes } from '../src/puzzles/link/engine';
import { generateMushikui, hiddenCells, layout as mushiLayout, mushiClashes } from '../src/puzzles/masked-calc/mushikui';
import { alphaClashes, solveAlphametic } from '../src/puzzles/masked-calc/alphametic';
import { feedback, inputClashes, secretFor } from '../src/puzzles/eqguess/engine';
import alphaData from '../src/data/puzzles/alphametic.json';

const roasts: Roast[] = ['light', 'medium', 'dark'];
/** 決まった並びで、半分ほどを残す */
const keep = (i: number, t: number) => (i * 7 + t * 13) % 3 !== 0;

describe('ループ', () => {
  it('答えの一部では赤くならない', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 4; seed++) {
      const p = genLoop(roast, seed);
      for (let t = 0; t < 4; t++) {
        const marks = p.solution.map((v, e) => (keep(e, t) ? (v ? 1 : 0) : -1));
        expect(loopClashes(p.rows, p.cols, p.clues, marks)).toEqual({ cells: [], verts: [], edges: [] });
      }
      expect(loopClashes(p.rows, p.cols, p.clues, p.solution)).toEqual({ cells: [], verts: [], edges: [] });
    }
  });
  it('枝分かれ・行き止まり・離れた輪・数字', () => {
    const L = loopLayout(3, 3);
    const marks = new Array(L.edges).fill(-1);
    // 左上のマスを囲む小さな輪と、離れた 1 本の線
    for (const e of L.cellEdges[0]) marks[e] = 1;
    marks[L.cellEdges[8][1]] = 1;
    const clues = new Array<number | null>(9).fill(null);
    clues[0] = 3;
    const got = loopClashes(3, 3, clues, marks);
    expect(got.edges.sort()).toEqual([...L.cellEdges[0]].sort());
    expect(got.cells).toEqual([0]);
    // 1 本の点から 3 本出す
    const m2 = new Array(L.edges).fill(-1);
    const v = 5; // 内側の点
    for (const e of L.vertEdges[v].slice(0, 3)) m2[e] = 1;
    expect(loopClashes(3, 3, new Array(9).fill(null), m2).verts).toContain(v);
    // 行き止まり：線が 1 本で、ほかはすべて ×
    const m3 = new Array(L.edges).fill(-1);
    const [a, ...rest] = L.vertEdges[v];
    m3[a] = 1;
    for (const e of rest) m3[e] = 0;
    expect(loopClashes(3, 3, new Array(9).fill(null), m3).verts).toContain(v);
  });
});

describe('照明', () => {
  it('答えの一部では赤くならない', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 4; seed++) {
      const p = genLamp(roast, seed);
      const T = topoOf(p);
      for (let t = 0; t < 4; t++) {
        const marks = p.solution.map((v, c) => (p.wall[c] || !keep(c, t) ? 0 : v ? 1 : 2));
        expect(lampClashes(T, p.clues, marks)).toEqual({ walls: [], dots: [] });
      }
    }
  });
  it('置ける場所が足りない壁、照らせない・', () => {
    const p = genLamp('light', 3);
    const T = topoOf(p);
    const w = T.walls.find((x) => (p.clues[x] ?? 0) > 0)!;
    const marks = new Array(p.n * p.n).fill(0);
    for (const v of T.nbr[w]) marks[v] = 2;
    expect(lampClashes(T, p.clues, marks).walls).toContain(w);
    // すべての白いマスに・をつけると、どこも照らせない
    const all = p.wall.map((x) => (x ? 0 : 2));
    expect(lampClashes(T, p.clues, all).dots.length).toBe(T.whites.length);
  });
});

describe('橋', () => {
  it('答えの一部では赤くならない', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 4; seed++) {
      const g = genBridges(roast, seed);
      for (let t = 0; t < 4; t++) {
        const counts = g.solution.map((v, l) => (keep(l, t) ? v : 0));
        expect(bridgesClashes(g, counts)).toEqual([]);
      }
      expect(bridgesClashes(g, g.solution)).toEqual([]);
    }
  });
  it('多すぎる島、閉じたまとまり', () => {
    const g = genBridges('light', 2);
    const counts = g.solution.map(() => 0);
    const i = g.islands.findIndex((s) => s.n === 1);
    if (i >= 0) {
      counts[g.inc[i][0]] = 2;
      expect(bridgesClashes(g, counts)).toContain(i);
    }
    // 島 0 の橋を、別の向きに数字ぶんかけきって、相手の数字も同じなら閉じる（作れたときだけ確かめる）
    for (let l = 0; l < g.links.length; l++) {
      const { a, b } = g.links[l];
      const na = g.islands[a].n, nb = g.islands[b].n;
      if (na === nb && na <= 2 && g.islands.length > 2) {
        const c2 = g.solution.map(() => 0);
        c2[l] = na;
        expect(bridgesClashes(g, c2)).toEqual(expect.arrayContaining([a, b]));
        break;
      }
    }
  });
});

describe('線つなぎ', () => {
  it('答えの途中では赤くならない', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 4; seed++) {
      const p = genLink(roast, seed);
      for (const frac of [0, 0.3, 0.6, 1]) {
        const lines = p.paths.map((path) => path.slice(0, Math.max(1, Math.round(path.length * frac))));
        expect(linkClashes(p, lines)).toEqual({ pairs: [], cells: [] });
      }
    }
  });
  it('たどり着けないペア', () => {
    // 3×3：1 の点が左上と右上、2 の点が上の真ん中と下の真ん中。2 を先に縦に引くと 1 は通れない
    const p = { n: 3, ends: [[0, 2], [1, 7]] as [number, number][] };
    const got = linkClashes(p, [[0], [1, 4, 7]]);
    expect(got.pairs).toEqual([0]);
    // つながっていないペアがあるうちは、空きマスを赤くしない
    expect(linkClashes(p, [[0], [1, 4, 7]]).cells).toEqual([]);
  });
  it('すべてつながったのに残った空きマス', () => {
    // 3×3：1 は左上と右上を上の行で、2 は左下と右下を下の行でつなぐ。真ん中の行が残る
    const p = { n: 3, ends: [[0, 2], [6, 8]] as [number, number][] };
    expect(linkClashes(p, [[0, 1, 2], [6, 7, 8]])).toEqual({ pairs: [], cells: [3, 4, 5] });
    expect(linkClashes(p, [[0, 1, 2], [6, 7]]).cells).toEqual([]);
  });
});

describe('虫食い算・覆面算', () => {
  it('答えの一部では赤くならない', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 6; seed++) {
      const p = generateMushikui(roast, seed);
      const truth = hiddenCells(p).map((h) => p.lines[h.line].cells[h.index].digit);
      for (let t = 0; t < 4; t++) expect(mushiClashes(p, truth.map((v, i) => (keep(i, t) ? v : -1)))).toEqual([]);
      expect(mushiClashes(p, truth)).toEqual([]);
    }
    for (const a of alphaData as { addends: string[]; result: string }[]) {
      const ans = solveAlphametic(a.addends, a.result, 1)[0];
      const keys = Object.keys(ans);
      for (let t = 0; t < 3; t++) {
        const part = Object.fromEntries(keys.filter((_, i) => keep(i, t)).map((k) => [k, ans[k]]));
        expect(alphaClashes(a.addends, a.result, part)).toEqual([]);
      }
      expect(alphaClashes(a.addends, a.result, ans)).toEqual([]);
    }
  });
  it('一の位が合わない、先頭の 0', () => {
    const p = mushiLayout('add', 123, 456);
    p.lines[0].cells[2].hidden = true; // 3
    p.lines[2].cells[0].hidden = true; // 5（579 の百の位）
    expect(mushiClashes(p, [4, -1])).toEqual([0]);
    expect(mushiClashes(p, [3, 0])).toEqual([1]);
    const m = mushiLayout('mul', 12, 34);
    m.lines[2].cells[1].hidden = true; // 12 × 4 = 48 の 8
    expect(mushiClashes(m, [7])).toEqual([0]);
    expect(alphaClashes(['AB', 'CD'], 'EF', { A: 0 })).toEqual(['A']);
    expect(alphaClashes(['AB', 'CD'], 'EF', { B: 3, D: 4, F: 8 }).sort()).toEqual(['B', 'D', 'F']);
  });
});

describe('式の色当て', () => {
  it('答えはどの手がかりにも合う', () => {
    for (const roast of roasts) for (let seed = 1; seed <= 6; seed++) {
      const secret = secretFor(roast, seed);
      const guesses = ['1+2=3', '12+5=17', '4×3=12', '18÷3+1=7', '9-8=1', '10-2=8', '2×3+4=10'].filter((g) => [...g].length === [...secret].length);
      const rows = guesses.map((g) => ({ guess: g, marks: feedback(secret, g) }));
      expect(inputClashes(rows, secret)).toEqual([]);
    }
  });
  it('手がかりに合わない文字', () => {
    const rows = [{ guess: '12+5=17', marks: feedback('13+4=17', '12+5=17') }];
    // 2 と 5 は式にない、1 文字目は 1
    expect(inputClashes(rows, '2')).toEqual([0]);
    expect(inputClashes(rows, '15')).toEqual([1]);
    expect(inputClashes(rows, '13+4=17')).toEqual([]);
  });
});
