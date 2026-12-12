// 虫食い算（Worm-eaten arithmetic）: 一部の数字を隠した筆算を復元する。解は一意。
import { mulberry32, shuffle } from '../../lib/random';

export type Roast = 'light' | 'medium' | 'dark';
export type Kind = 'add' | 'mul';
export interface Cell {
  digit: number;
  hidden: boolean;
}
/** One printed line. `cells` are right-aligned into a grid `width` columns wide: cells[cells.length-1] sits in column width-1-shift. */
export interface Line {
  cells: Cell[];
  shift: number;
  op?: '+' | '×';
  ruleAbove?: boolean;
}
export interface Mushikui {
  kind: Kind;
  a: number;
  b: number;
  width: number;
  lines: Line[];
}

function toCells(n: number): Cell[] {
  return String(n)
    .split('')
    .map((c) => ({ digit: Number(c), hidden: false }));
}

export function layout(kind: Kind, a: number, b: number): Mushikui {
  let lines: Line[];
  if (kind === 'add') {
    lines = [
      { cells: toCells(a), shift: 0 },
      { cells: toCells(b), shift: 0, op: '+' },
      { cells: toCells(a + b), shift: 0, ruleAbove: true },
    ];
  } else {
    lines = [
      { cells: toCells(a), shift: 0 },
      { cells: toCells(b), shift: 0, op: '×' },
      { cells: toCells(a * (b % 10)), shift: 0, ruleAbove: true },
      { cells: toCells(a * Math.floor(b / 10)), shift: 1 },
      { cells: toCells(a * b), shift: 0, ruleAbove: true },
    ];
  }
  const width = Math.max(...lines.map((l) => l.cells.length + l.shift));
  return { kind, a, b, width, lines };
}

export function hiddenCells(p: Mushikui): { line: number; index: number }[] {
  const out: { line: number; index: number }[] = [];
  p.lines.forEach((l, line) =>
    l.cells.forEach((c, index) => {
      if (c.hidden) out.push({ line, index });
    }),
  );
  return out;
}

/** 数値 v が line の長さ・見えている桁と一致するか */
function matchLine(line: Line, v: number): boolean {
  const cells = line.cells;
  const n = cells.length;
  let x = v;
  for (let i = n - 1; i >= 0; i--) {
    const d = x % 10;
    x = (x - d) / 10;
    const c = cells[i];
    if (!c.hidden && c.digit !== d) return false;
  }
  // 桁数が一致（先頭が 0 でなく、余りがない）
  return x === 0 && cells[0].digit !== 0 && (n === 1 || v >= Math.pow(10, n - 1));
}

export function countSolutions(p: Mushikui, limit = 2): number {
  const la = p.lines[0].cells.length;
  const lb = p.lines[1].cells.length;
  const aLo = Math.pow(10, la - 1);
  const aHi = Math.pow(10, la) - 1;
  const bLo = Math.pow(10, lb - 1);
  const bHi = Math.pow(10, lb) - 1;
  let count = 0;
  if (p.kind === 'add') {
    const bs: number[] = [];
    for (let b = bLo; b <= bHi; b++) if (matchLine(p.lines[1], b)) bs.push(b);
    for (let a = aLo; a <= aHi; a++) {
      if (!matchLine(p.lines[0], a)) continue;
      for (const b of bs) {
        if (matchLine(p.lines[2], a + b) && ++count >= limit) return count;
      }
    }
    return count;
  }
  const bs: number[] = [];
  for (let b = bLo; b <= bHi; b++) {
    if (b % 10 === 0 || Math.floor(b / 10) % 10 === 0) continue; // 各桁は非ゼロ
    if (matchLine(p.lines[1], b)) bs.push(b);
  }
  for (let a = aLo; a <= aHi; a++) {
    if (!matchLine(p.lines[0], a)) continue;
    for (const b of bs) {
      if (
        matchLine(p.lines[2], a * (b % 10)) &&
        matchLine(p.lines[3], a * Math.floor(b / 10)) &&
        matchLine(p.lines[4], a * b) &&
        ++count >= limit
      )
        return count;
    }
  }
  return count;
}

export function checkAnswer(p: Mushikui, digits: number[]): boolean {
  const hs = hiddenCells(p);
  if (digits.length !== hs.length) return false;
  return hs.every((h, i) => p.lines[h.line].cells[h.index].digit === digits[i]);
}

interface Spec {
  kind: Kind;
  aLo: number;
  aHi: number;
  bLo: number;
  bHi: number;
  target: number;
}

const SPECS: Record<Roast, Spec> = {
  light: { kind: 'add', aLo: 100, aHi: 999, bLo: 100, bHi: 999, target: 5 },
  medium: { kind: 'mul', aLo: 10, aHi: 99, bLo: 11, bHi: 99, target: 9 },
  dark: { kind: 'mul', aLo: 100, aHi: 999, bLo: 11, bHi: 99, target: 14 },
};

export function generateMushikui(roast: Roast, seed: number): Mushikui {
  const spec = SPECS[roast];
  const rng = mulberry32(seed);
  const randInt = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  let best: Mushikui | null = null;
  let bestCount = -1;
  for (let attempt = 0; attempt < 100; attempt++) {
    const a = randInt(spec.aLo, spec.aHi);
    let b = randInt(spec.bLo, spec.bHi);
    if (spec.kind === 'mul') {
      while (b % 10 === 0 || Math.floor(b / 10) % 10 === 0) b = randInt(spec.bLo, spec.bHi);
    }
    const p = layout(spec.kind, a, b);
    // 各行から 1 マスずつ → 残りをシャッフル
    const firsts: [number, number][] = [];
    const rest: [number, number][] = [];
    for (const li of shuffle(
      p.lines.map((_, i) => i),
      rng,
    )) {
      const idxs = shuffle(
        p.lines[li].cells.map((_, i) => i),
        rng,
      );
      firsts.push([li, idxs[0]]);
      for (let k = 1; k < idxs.length; k++) rest.push([li, idxs[k]]);
    }
    const order = [...shuffle(firsts, rng), ...shuffle(rest, rng)];
    let hidden = 0;
    for (const [li, ci] of order) {
      if (hidden >= spec.target) break;
      const cell = p.lines[li].cells[ci];
      cell.hidden = true;
      if (countSolutions(p, 2) === 1) hidden++;
      else cell.hidden = false;
    }
    if (hidden > bestCount) {
      best = p;
      bestCount = hidden;
    }
    if (hidden >= spec.target) break;
  }
  return best as Mushikui;
}
