// 推理パズル（正直者と嘘つき・犯人探し）の判定エンジン。
// 証言を小さな論理式で表し、ありうる世界を総当たりして答えが一つに決まるかを調べる。
import type { Roast } from '../types';

export type Expr =
  | { liar: string }
  | { honest: string }
  | { culprit: string }
  | { not: Expr }
  | { and: Expr[] }
  | { or: Expr[] }
  | { same: [string, string] }
  | { count: { of?: string[]; kind: 'liar' | 'honest'; op: '=' | '>=' | '<=' | 'odd' | 'even'; n?: number } }
  | { liarsAreCulprits: true }
  | { culpritIsLiar: true };

export interface Person {
  id: string;
  name: string;
}

export interface Statement {
  who: string;
  text: string;
  expr: Expr;
}

export interface DeductionPuzzle {
  id: string;
  title: string;
  roast: Roast;
  estMinutes: number;
  story: string;
  people: Person[];
  statements: Statement[];
  rules: Expr[];
  hasCulprit: boolean;
  ask: 'liars' | 'culprit';
  question: string;
  hints: [string, string, string];
  explanation: string;
}

export interface World {
  liar: Record<string, boolean>;
  culprit: string | null;
}

export function evaluate(e: Expr, w: World, people: Person[]): boolean {
  if ('liar' in e) return w.liar[e.liar];
  if ('honest' in e) return !w.liar[e.honest];
  if ('culprit' in e) return w.culprit === e.culprit;
  if ('not' in e) return !evaluate(e.not, w, people);
  if ('and' in e) return e.and.every((x) => evaluate(x, w, people));
  if ('or' in e) return e.or.some((x) => evaluate(x, w, people));
  if ('same' in e) return w.liar[e.same[0]] === w.liar[e.same[1]];
  if ('culpritIsLiar' in e) return w.culprit !== null && w.liar[w.culprit];
  if ('liarsAreCulprits' in e) return people.every((p) => w.liar[p.id] === (w.culprit === p.id));
  const { of, kind, op, n = 0 } = e.count;
  const ids = of ?? people.map((p) => p.id);
  const k = ids.filter((id) => (kind === 'liar' ? w.liar[id] : !w.liar[id])).length;
  switch (op) {
    case '=': return k === n;
    case '>=': return k >= n;
    case '<=': return k <= n;
    case 'odd': return k % 2 === 1;
    case 'even': return k % 2 === 0;
  }
}

/** 証言とルールに矛盾しない世界をすべて返す */
export function solveWorlds(p: DeductionPuzzle): World[] {
  const ids = p.people.map((x) => x.id);
  const culprits: (string | null)[] = p.hasCulprit ? ids : [null];
  const out: World[] = [];
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const liar: Record<string, boolean> = {};
    ids.forEach((id, i) => (liar[id] = (mask >> i) & 1 ? true : false));
    for (const culprit of culprits) {
      const w: World = { liar, culprit };
      const ok =
        p.statements.every((s) => evaluate(s.expr, w, p.people) === !liar[s.who]) &&
        p.rules.every((r) => evaluate(r, w, p.people));
      if (ok) out.push({ liar: { ...liar }, culprit });
    }
  }
  return out;
}

/** 世界から「問われている答え」を取り出す。嘘つき当てなら嘘つきの ID を並べた文字列 */
export function answerKey(p: DeductionPuzzle, w: World): string {
  if (p.ask === 'culprit') return w.culprit ?? '';
  return p.people.filter((x) => w.liar[x.id]).map((x) => x.id).join(',');
}

export function uniqueAnswer(p: DeductionPuzzle): string | null {
  const keys = new Set(solveWorlds(p).map((w) => answerKey(p, w)));
  return keys.size === 1 ? [...keys][0] : null;
}
