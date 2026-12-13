// 解答ログからスタンプを計算する。保存はせず、毎回ここで求める。
import type { SolveRecord } from '../store/storage';
import type { GenreId, Roast } from '../puzzles/types';

export const STAMPS_PER_CARD = 10;

export interface Stamp {
  puzzleId: string;
  genre: GenreId;
  roast: Roast;
  daily: boolean;
  date: string;
}

/** その解答でスタンプがもらえるか（ヒントを使って解いたときはもらえない。決まりができる前の記録は除く） */
export function earnsStamp(s: SolveRecord): boolean {
  return !(s.hintRule && s.hintsUsed > 0);
}

/**
 * スタンプがもらえる解答のうち、問題ごとに最初のものだけを、解いた順に並べる（解き直しは数えない）。
 * ヒントを使って解いた問題も、あとでヒントなしで解けば、そのときにスタンプが押される
 */
export function stamps(solves: SolveRecord[]): Stamp[] {
  const seen = new Set<string>();
  const out: Stamp[] = [];
  for (const s of solves) {
    if (seen.has(s.puzzleId) || !earnsStamp(s)) continue;
    seen.add(s.puzzleId);
    out.push({ puzzleId: s.puzzleId, genre: s.genre, roast: s.roast, daily: s.daily, date: s.date });
  }
  return out;
}

export interface CardState {
  /** 埋まったカードの枚数 */
  completed: number;
  /** 今のカードに押されたスタンプ */
  current: Stamp[];
  /** 埋まったカード（古い順） */
  filled: Stamp[][];
}

export function cardState(all: Stamp[]): CardState {
  const completed = Math.floor(all.length / STAMPS_PER_CARD);
  const filled: Stamp[][] = [];
  for (let i = 0; i < completed; i++) filled.push(all.slice(i * STAMPS_PER_CARD, (i + 1) * STAMPS_PER_CARD));
  return { completed, current: all.slice(completed * STAMPS_PER_CARD), filled };
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** カードの台紙の季節。そのカードの最初のスタンプの月で決める */
export function seasonOf(date: string | undefined): Season {
  const m = date ? Number(date.slice(5, 7)) : new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}
