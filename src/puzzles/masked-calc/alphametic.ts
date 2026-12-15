// 覆面算：同じ文字には同じ数字、違う文字には違う数字が入る足し算。
// 文字はカタカナ一字ずつ（「ー」も一つの文字として扱う）。先頭の文字は 0 にならない。
import type { Roast } from '../types';
import { checkSum, type Slot } from './mushikui';

export interface Alphametic {
  id: string;
  title: string;
  roast: Roast;
  estMinutes: number;
  addends: string[];
  result: string;
  note: string;
  explanation: string;
}

export function symbolsOf(addends: string[], result: string): string[] {
  const seen: string[] = [];
  for (const w of [...addends, result]) for (const ch of w) if (!seen.includes(ch)) seen.push(ch);
  return seen;
}

/** すべての解を返す（limit 個で打ち切り）。下の桁から一桁ずつ決める */
export function solveAlphametic(addends: string[], result: string, limit = 2): Record<string, number>[] {
  const words = [...addends, result];
  const width = result.length;
  if (addends.some((w) => w.length > width)) return [];
  const leading = new Set(words.filter((w) => w.length > 1).map((w) => w[0]));
  const col = (w: string, i: number) => (i < w.length ? w[w.length - 1 - i] : null);
  const assign = new Map<string, number>();
  const used = new Array<boolean>(10).fill(false);
  const out: Record<string, number>[] = [];

  // 桁 i の、まだ決まっていない文字を順に決め、最後に答えの文字を検算する
  const columnSymbols: string[][] = [];
  for (let i = 0; i < width; i++) {
    const s: string[] = [];
    for (const w of addends) {
      const c = col(w, i);
      if (c && !s.includes(c)) s.push(c);
    }
    columnSymbols.push(s);
  }

  const tryDigit = (ch: string, d: number) => !used[d] && !(d === 0 && leading.has(ch));

  const solveCol = (i: number, carry: number): void => {
    if (out.length >= limit) return;
    if (i === width) {
      if (carry === 0) out.push(Object.fromEntries(assign));
      return;
    }
    const pending = columnSymbols[i].filter((c) => !assign.has(c));
    const fill = (k: number): void => {
      if (out.length >= limit) return;
      if (k < pending.length) {
        const ch = pending[k];
        for (let d = 0; d <= 9; d++) {
          if (!tryDigit(ch, d)) continue;
          assign.set(ch, d);
          used[d] = true;
          fill(k + 1);
          used[d] = false;
          assign.delete(ch);
        }
        return;
      }
      let sum = carry;
      for (const w of addends) {
        const c = col(w, i);
        if (c) sum += assign.get(c)!;
      }
      const digit = sum % 10;
      const r = col(result, i)!;
      if (assign.has(r)) {
        if (assign.get(r) === digit) solveCol(i + 1, Math.floor(sum / 10));
      } else if (tryDigit(r, digit)) {
        assign.set(r, digit);
        used[digit] = true;
        solveCol(i + 1, Math.floor(sum / 10));
        used[digit] = false;
        assign.delete(r);
      }
    };
    fill(0);
  };

  solveCol(0, 0);
  return out;
}

export function isUniqueAlphametic(addends: string[], result: string): boolean {
  return symbolsOf(addends, result).length <= 10 && solveAlphametic(addends, result, 2).length === 1;
}

/** 覆面算で、ルールに合わない文字（答えは使わない）。先頭の 0 と、一の位から確かめて合わない桁 */
export function alphaClashes(addends: string[], result: string, assign: Record<string, number>): string[] {
  const bad = new Set<string>();
  for (const w of [...addends, result]) {
    const cs = [...w];
    if (cs.length > 1 && assign[cs[0]] === 0) bad.add(cs[0]);
  }
  const slots = (w: string): Slot<string>[] => [...w].reverse().map((ch) => ({ v: assign[ch], key: ch }));
  checkSum(addends.map(slots), slots(result), bad);
  return [...bad];
}
