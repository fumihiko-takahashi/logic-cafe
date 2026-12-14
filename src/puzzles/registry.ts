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
import { packGenre } from './pack';
import { slideGenre } from './slide';
import { flipGenre } from './flip';
import { jugGenre } from './jug';
import { skylineGenre } from './skyline';
import { trioGenre } from './trio';
import { hexsumGenre } from './hexsum';
import { cardsGenre } from './cards';
import { rectGenre } from './rect';
import { eqguessGenre } from './eqguess';
import { linkGenre } from './link';
import { gomokuGenre } from './gomoku';
import { ruleGenre } from './rule';

/** ホームでの並び。遊び方の近いものをまとめる */
export const GENRE_GROUPS: { name: string; genres: Genre[] }[] = [
  { name: '盤面に書きこむ', genres: [nanpureGenre, loopGenre, nonogramGenre, bridgesGenre, lampGenre, skylineGenre, linkGenre] },
  { name: '動かして試す', genres: [packGenre, slideGenre, flipGenre, jugGenre, guessGenre, gomokuGenre] },
  { name: '読んで考える', genres: [deductionGenre, maskedGenre, insightGenre, ruleGenre] },
  { name: '数で組み立てる', genres: [trioGenre, hexsumGenre, cardsGenre, rectGenre, eqguessGenre] },
];

export const GENRES: Genre[] = GENRE_GROUPS.flatMap((g) => g.genres);

export function getGenre(id: string): Genre | undefined {
  return GENRES.find((g) => g.id === id);
}

/**
 * 終わりにしたパズル。もう遊べないが、解いた記録・スタンプ・手に入れた豆は残す（減らない・失わない）。
 * ID は保存データの確かめに使うので、GENRE_IDS からは消さない
 */
export const RETIRED: { id: GenreId; name: string; note: string }[] = [
  { id: 'balance', name: '天秤', note: '天秤のパズルは、ひらめき問題の中の問題になりました。' },
];

/** パズルの名前（終わりにしたパズルも含む） */
export function genreName(id: string): string {
  return getGenre(id)?.name ?? RETIRED.find((r) => r.id === id)?.name ?? '';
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
