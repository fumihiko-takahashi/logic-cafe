import type { Roast } from './types';

/** `${prefix}-${roast}-${seed}` 形式の問題 ID を作る・読む・表示名にする（既存の保存データと同じ形式） */
export function seededId(prefix: string) {
  const re = new RegExp(`^${prefix}-(light|medium|dark)-(\\d+)$`);
  return {
    make: (roast: Roast, seed: number) => `${prefix}-${roast}-${seed >>> 0}`,
    parse(id: string): { roast: Roast; seed: number } | null {
      const m = re.exec(id);
      return m ? { roast: m[1] as Roast, seed: Number(m[2]) } : null;
    },
    /** 表示用の通し番号（例: No.0042） */
    no: (seed: number) => `No.${String(seed % 10000).padStart(4, '0')}`,
  };
}
