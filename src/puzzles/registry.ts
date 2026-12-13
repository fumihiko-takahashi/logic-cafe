import type { Genre, GenreId, Roast } from './types';
import { dailyPick } from '../lib/daily';
import { deductionGenre } from './deduction';
import { nanpureGenre } from './nanpure';
import { maskedGenre } from './masked-calc';
import { insightGenre } from './insight';
import { loopGenre } from './loop';
import { nonogramGenre } from './nonogram';
import { bridgesGenre } from './bridges';
import { lampGenre } from './lamp';
import { guessGenre } from './guess';
import { cageGenre } from './cage';
import { sumGenre } from './sum';
import { magicGenre } from './magic';
import { packGenre } from './pack';
import { slideGenre } from './slide';
import { flipGenre } from './flip';

/** ホームでの並び。遊び方の近いものをまとめる */
export const GENRE_GROUPS: { name: string; genres: Genre[] }[] = [
  { name: '数字を入れる', genres: [nanpureGenre, cageGenre, sumGenre, magicGenre] },
  { name: '線を引く・塗る・置く', genres: [loopGenre, nonogramGenre, bridgesGenre, lampGenre] },
  { name: '動かして試す', genres: [packGenre, slideGenre, flipGenre, guessGenre] },
  { name: '読んで考える', genres: [deductionGenre, maskedGenre, insightGenre] },
];

export const GENRES: Genre[] = GENRE_GROUPS.flatMap((g) => g.genres);

export function getGenre(id: string): Genre | undefined {
  return GENRES.find((g) => g.id === id);
}

export function genreOfPuzzle(puzzleId: string): Genre | undefined {
  return getGenre(puzzleId.split('-')[0]);
}

/**
 * 次の問題。自動生成の問題を解いた後は新しい問題を、手作りの問題の後は
 * 同じ難しさのまだ解いていない問題（なければ別の難しさ）を出す
 */
export function nextPuzzleId(genre: GenreId, roast: Roast, solved: Set<string>, fromId: string, rng: () => number = Math.random): string | null {
  const g = getGenre(genre);
  if (!g) return null;
  const seed = Math.floor(rng() * 1e9);
  if (g.generator && (g.generator.isGenerated(fromId) || !g.list)) return g.generator.newId(roast, seed);
  const pick = g.list?.(roast).find((m) => !solved.has(m.id)) ?? g.list?.().find((m) => !solved.has(m.id));
  if (pick) return pick.id;
  return g.generator ? g.generator.newId(roast, seed) : null;
}

/** 本日のおすすめの問題の問題 ID */
export function dailyPuzzleId(date: string): string {
  const { roast, seed } = dailyPick(date);
  const pickable = GENRES.filter((g) => g.generator || g.list?.(roast).length);
  const g = pickable[seed % pickable.length];
  if (g.generator) return g.generator.newId(roast, seed);
  const pool = g.list!(roast);
  return pool[Math.floor(seed / pickable.length) % pool.length].id;
}
