// マッチ棒の式。数字は 7 本の線（a〜g）で表す。
//   a
// f   b
//   g
// e   c
//   d
export type Seg = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';
export const SEGS: Seg[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

export const DIGIT_SEGS: Record<string, Seg[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '1': ['b', 'c'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '4': ['f', 'g', 'b', 'c'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'd', 'c'],
  '7': ['a', 'b', 'c'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'c', 'd', 'f', 'g'],
};

const key = (s: Seg[]) => [...s].sort().join('');
const FROM_KEY = new Map(Object.entries(DIGIT_SEGS).map(([d, s]) => [key(s), d]));

/** 式の 1 文字を、線の集合で表す。'+' は横線 h と縦線 v、'-' は横線 h だけ、'=' は動かさない */
type Sym = { kind: 'digit'; segs: Set<Seg> } | { kind: 'op'; plus: boolean } | { kind: 'eq' };

function parse(expr: string): Sym[] {
  return [...expr].map((ch) => {
    if (ch === '+') return { kind: 'op', plus: true };
    if (ch === '-') return { kind: 'op', plus: false };
    if (ch === '=') return { kind: 'eq' };
    return { kind: 'digit', segs: new Set(DIGIT_SEGS[ch]) };
  });
}

function render(syms: Sym[]): string | null {
  let out = '';
  for (const s of syms) {
    if (s.kind === 'eq') out += '=';
    else if (s.kind === 'op') out += s.plus ? '+' : '-';
    else {
      const d = FROM_KEY.get(key([...s.segs]));
      if (d === undefined) return null;
      out += d;
    }
  }
  return out;
}

/** 「a+b=c」「a-b=c」の形の式が正しいか */
export function isTrue(expr: string): boolean {
  const m = /^(\d+)([+-])(\d+)=(\d+)$/.exec(expr);
  if (!m) return false;
  const [, a, op, b, c] = m;
  return (op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)) === Number(c);
}

/** マッチ棒を 1 本だけ動かしてできる式をすべて返す */
export function oneMoveResults(expr: string): string[] {
  const base = parse(expr);
  const out = new Set<string>();
  const clone = () => base.map((s) => (s.kind === 'digit' ? { kind: 'digit' as const, segs: new Set(s.segs) } : { ...s }));
  // 取り出せる棒：数字の線、または '+' の縦線
  const takes: [number, Seg | 'v'][] = [];
  base.forEach((s, i) => {
    if (s.kind === 'digit') s.segs.forEach((g) => takes.push([i, g]));
    if (s.kind === 'op' && s.plus) takes.push([i, 'v']);
  });
  for (const [ti, tg] of takes) {
    for (let pi = 0; pi < base.length; pi++) {
      const places: (Seg | 'v')[] = [];
      const s = base[pi];
      if (s.kind === 'digit') places.push(...SEGS);
      if (s.kind === 'op') places.push('v');
      for (const pg of places) {
        if (pi === ti && pg === tg) continue;
        const w = clone();
        const from = w[ti];
        if (from.kind === 'digit') from.segs.delete(tg as Seg);
        else if (from.kind === 'op') from.plus = false;
        const to = w[pi];
        if (to.kind === 'digit') {
          if (to.segs.has(pg as Seg)) continue;
          to.segs.add(pg as Seg);
        } else if (to.kind === 'op') {
          if (to.plus) continue;
          to.plus = true;
        }
        const r = render(w);
        if (r) out.add(r);
      }
    }
  }
  out.delete(expr);
  return [...out];
}

export function solutions(expr: string): string[] {
  return oneMoveResults(expr).filter(isTrue);
}
