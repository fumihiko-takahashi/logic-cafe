import type { Genre, GenreId, Roast } from './types';
import { dailyPick } from '../lib/daily';
import { deductionGenre, deductionList } from './deduction';
import { nanpureGenre, nanpureId } from './nanpure';

export const GENRES: Genre[] = [nanpureGenre, deductionGenre];

/** メニューに「近日」として並べる、まだ用意中のジャンル */
export const UPCOMING = [
  { name: '覆面算', description: '文字や空欄に数字を当てはめて、筆算を完成させます。' },
  { name: 'ひらめき問題', description: '図形やマッチ棒、言葉。見方を変えると答えが見えてきます。' },
];

export function getGenre(id: string): Genre | undefined {
  return GENRES.find((g) => g.id === id);
}

export function genreOfPuzzle(puzzleId: string): Genre | undefined {
  return getGenre(puzzleId.split('-')[0]);
}

/** 同じジャンル・焙煎度で、まだ解いていない次の問題 */
export function nextPuzzleId(genre: GenreId, roast: Roast, solved: Set<string>, rng: () => number = Math.random): string | null {
  if (genre === 'nanpure') return nanpureId(roast, Math.floor(rng() * 1e9));
  return deductionList(roast).find((m) => !solved.has(m.id))?.id ?? deductionList().find((m) => !solved.has(m.id))?.id ?? null;
}

/** 本日のブレンドの問題 ID */
export function dailyPuzzleId(date: string): string {
  const { genre, roast, seed } = dailyPick(date);
  if (genre === 'nanpure') return nanpureId(roast, seed);
  const pool = deductionList(roast);
  return pool[seed % pool.length].id;
}
