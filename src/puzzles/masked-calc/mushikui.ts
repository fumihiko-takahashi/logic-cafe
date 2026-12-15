// 虫食い算（Worm-eaten arithmetic）: 一部の数字を隠した筆算を復元する。解は一意。
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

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

// ---------- ルールに合わないところ ----------
/** 筆算の 1 マス。v は数字（分からなければ undefined）、key は赤く示すときの目印（書きこんだマスだけ） */
export interface Slot<K> { v: number | undefined; key?: K }

/**
 * 足し算の筆算を、一の位から確かめる（右の桁がすべて分かっている所まで）。
 * rows・result は右から並べたマス（rows[r][j] が右から j 桁目、ない桁は 0 として扱う）。
 * 合わない桁の、書きこんだマスの目印を bad に入れる
 */
export function checkSum<K>(rows: Slot<K>[][], result: Slot<K>[], bad: Set<K>): void {
  let carry = 0;
  for (let j = 0; j < result.length; j++) {
    const col = rows.map((r) => r[j]).filter(Boolean) as Slot<K>[];
    if (col.some((s) => s.v === undefined)) return;
    const sum = col.reduce((t, s) => t + (s.v as number), carry);
    const r = result[j];
    if (r.v !== undefined && r.v !== sum % 10) {
      for (const s of [...col, r]) if (s.key !== undefined) bad.add(s.key);
      return;
    }
    if (r.v === undefined) return;
    carry = Math.floor(sum / 10);
  }
  // 結果より上に繰り上がりが残ったら、いちばん上の桁が合わない
  if (carry && result.length) {
    const j = result.length - 1;
    for (const s of [...rows.map((r) => r[j]).filter(Boolean), result[j]] as Slot<K>[]) if (s.key !== undefined) bad.add(s.key);
  }
}

/** a × d（d は 1 桁）の途中の答えを、一の位から確かめる */
export function checkTimes<K>(a: Slot<K>[], d: Slot<K>, out: Slot<K>[], bad: Set<K>): void {
  if (d.v === undefined) return;
  let carry = 0;
  for (let j = 0; j < a.length; j++) {
    if (a[j].v === undefined) return;
    const x = (a[j].v as number) * (d.v as number) + carry;
    const o = out[j];
    if (!o || (o.v !== undefined && o.v !== x % 10)) {
      for (const s of [...a.slice(0, j + 1), d, ...(o ? [o] : [])]) if (s.key !== undefined) bad.add(s.key);
      return;
    }
    if (o.v === undefined) return;
    carry = Math.floor(x / 10);
  }
  // 残った繰り上がりと、途中の答えのいちばん上の桁
  const top = out[a.length];
  const mismatch = top ? top.v !== undefined && top.v !== carry : carry > 0;
  if (mismatch || (top && carry === 0)) {
    for (const s of [...a, d, ...out]) if (s.key !== undefined) bad.add(s.key);
  }
}

/** 虫食い算で、ルールに合わないところ（書きこんだ空欄の番号）。答えは使わない */
export function mushiClashes(p: Mushikui, vals: number[]): number[] {
  const holes = hiddenCells(p);
  const bad = new Set<number>();
  const at = new Map(holes.map((h, i) => [`${h.line}:${h.index}`, i]));
  /** 行 li を右から並べたマス */
  const slots = (li: number): Slot<number>[] => {
    const cells = p.lines[li].cells;
    return cells.map((c, idx) => {
      const h = at.get(`${li}:${idx}`);
      if (h === undefined) return { v: c.digit };
      return { v: vals[h] >= 0 ? vals[h] : undefined, key: h };
    }).reverse();
  };
  /** 筆算の位置にそろえる（右にずれた行は、空いた桁を 0 にする） */
  const aligned = (li: number) => [...Array.from({ length: p.lines[li].shift }, () => ({ v: 0 }) as Slot<number>), ...slots(li)];
  // 2 桁以上の数のいちばん上に 0 は入らない
  p.lines.forEach((_, li) => {
    const s = slots(li);
    const top = s[s.length - 1];
    if (s.length > 1 && top.v === 0 && top.key !== undefined) bad.add(top.key);
  });
  if (p.kind === 'add') checkSum([aligned(0), aligned(1)], aligned(2), bad);
  else {
    const a = slots(0), b = slots(1);
    checkTimes(a, b[0], slots(2), bad);
    checkTimes(a, b[1], slots(3), bad);
    checkSum([aligned(2), aligned(3)], aligned(4), bad);
  }
  return [...bad].sort((x, y) => x - y);
}
