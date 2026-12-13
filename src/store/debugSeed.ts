// 確認用アーティファクト（`vite build --mode artifact`）でだけ使う、デバッグ用の解答ログ。
// 起動のたびに、スタンプカードが 10 枚ほど埋まった状態から始める。
import { GENRE_IDS, type Roast } from '../puzzles/types';
import type { SolveRecord } from './storage';

const ROASTS: Roast[] = ['light', 'medium', 'dark'];

export function debugSolves(count = 104): SolveRecord[] {
  const out: SolveRecord[] = [];
  // 季節ごとに台紙の色が変わるよう、ほぼ 1 年前から 3 日おきに解いたことにする
  const start = new Date();
  start.setDate(start.getDate() - count * 3);
  for (let i = 0; i < count; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i * 3);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      puzzleId: `debug-${i}`,
      genre: GENRE_IDS[i % GENRE_IDS.length],
      roast: ROASTS[i % ROASTS.length],
      date,
      hintsUsed: 0,
      daily: i % 7 === 0,
    });
  }
  return out;
}
