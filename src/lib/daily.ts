import { hashString } from './random';
import { parseLocalDate } from './date';
import type { Roast } from '../puzzles/types';

// 曜日ごとの難しさ（週のはじめはやさしく、週末はむずかしく）
const ROAST_BY_WEEKDAY: Roast[] = ['dark', 'light', 'light', 'medium', 'medium', 'medium', 'dark'];

export interface DailyPick {
  roast: Roast;
  seed: number;
}

/** 日付から本日のおすすめの問題を決める。全員が同じ日に同じ問題になる */
export function dailyPick(date: string): DailyPick {
  const seed = hashString(`logic-cafe:${date}`);
  const roast = ROAST_BY_WEEKDAY[parseLocalDate(date).getDay()];
  return { roast, seed };
}
