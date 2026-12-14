/**
 * 数と記号を並べた式の計算（三枚の式・カードの式で使う）。
 * かけ算・わり算を先に、たし算・ひき算を後に計算する。途中の値は分数のまま正確に扱う。
 */
export type Op = '+' | '-' | '×' | '÷';
export const OPS: readonly Op[] = ['+', '-', '×', '÷'];

export interface Frac { n: number; d: number }

const gcd = (a: number, b: number): number => {
  a = Math.abs(a); b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};
const frac = (n: number, d: number): Frac => {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
};

/** nums[0] ops[0] nums[1] ops[1] nums[2] … を計算する。0 で割るときは null */
export function evaluate(nums: readonly number[], ops: readonly Op[]): Frac | null {
  let total: Frac = { n: 0, d: 1 };
  let term: Frac = { n: nums[0], d: 1 };
  let sign = 1;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i], x = nums[i + 1];
    if (op === '×') term = frac(term.n * x, term.d);
    else if (op === '÷') {
      if (x === 0) return null;
      term = frac(term.n, term.d * x);
    } else {
      total = frac(total.n * term.d + sign * term.n * total.d, total.d * term.d);
      sign = op === '+' ? 1 : -1;
      term = { n: x, d: 1 };
    }
  }
  return frac(total.n * term.d + sign * term.n * total.d, total.d * term.d);
}

/** 整数になる値だけを数で返す（分数や 0 で割る式は null） */
export function intValue(nums: readonly number[], ops: readonly Op[]): number | null {
  const v = evaluate(nums, ops);
  return v && v.d === 1 ? v.n : null;
}

/** 画面に出す記号（ひき算は全角のマイナス） */
export const opText = (op: Op) => (op === '-' ? '−' : op);
/** 読み上げ用の記号 */
export const opSpeech = (op: Op) => ({ '+': 'たす', '-': 'ひく', '×': 'かける', '÷': 'わる' })[op];
/** 数の表示（負の数は全角のマイナス） */
export const numText = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** 値の表示。分数は「13/2」のように書く */
export function fracText(f: Frac): string {
  return f.d === 1 ? numText(f.n) : `${numText(f.n)}/${f.d}`;
}

/** 式の表示「7 + 3 × 2」 */
export function exprText(nums: readonly number[], ops: readonly Op[]): string {
  return nums.map((n, i) => (i === 0 ? numText(n) : `${opText(ops[i - 1])} ${numText(n)}`)).join(' ');
}

/** 式の読み上げ「7 たす 3 かける 2」 */
export function exprSpeech(nums: readonly number[], ops: readonly Op[]): string {
  return nums.map((n, i) => (i === 0 ? `${n}` : `${opSpeech(ops[i - 1])} ${n}`)).join(' ');
}
