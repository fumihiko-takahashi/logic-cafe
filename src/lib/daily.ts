import { hashString } from './random';
import { parseLocalDate } from './date';
import type { GenreId, Roast } from '../puzzles/types';

// 曜日ごとの焙煎度（日曜はダーク、週のはじめはライト）
const ROAST_BY_WEEKDAY: Roast[] = ['dark', 'light', 'light', 'medium', 'medium', 'medium', 'dark'];

export interface DailyPick {
  genre: GenreId;
  roast: Roast;
  seed: number;
}

/** 日付から本日のブレンドを決める。全員が同じ日に同じ問題になる */
export function dailyPick(date: string): DailyPick {
  const seed = hashString(`logic-cafe:${date}`);
  const roast = ROAST_BY_WEEKDAY[parseLocalDate(date).getDay()];
  const genre: GenreId = seed % 2 === 0 ? 'nanpure' : 'deduction';
  return { genre, roast, seed };
}
