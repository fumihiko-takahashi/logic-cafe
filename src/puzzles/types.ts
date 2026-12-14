import type { VNode } from 'preact';
import type { ComponentType } from 'preact';

export type Roast = 'light' | 'medium' | 'dark';
/** 'balance'（天秤）は終わりにしたパズル。保存データを読むために ID だけ残す（registry.ts の RETIRED） */
export type GenreId =
  | 'nanpure' | 'deduction' | 'masked' | 'insight' | 'loop' | 'nonogram' | 'bridges'
  | 'lamp' | 'guess' | 'pack' | 'slide' | 'flip' | 'jug' | 'balance' | 'skyline'
  | 'trio' | 'hexsum' | 'cards'
  | 'rect' | 'eqguess' | 'link' | 'gomoku' | 'rule';
export const GENRE_IDS: readonly GenreId[] = [
  'nanpure', 'deduction', 'masked', 'insight', 'loop', 'nonogram', 'bridges',
  'lamp', 'guess', 'pack', 'slide', 'flip', 'jug', 'balance', 'skyline',
  'trio', 'hexsum', 'cards',
  'rect', 'eqguess', 'link', 'gomoku', 'rule',
];

/** ヒントを使える最大回数 */
export const MAX_HINTS = 3;

export const ROASTS: Roast[] = ['light', 'medium', 'dark'];
export const ROAST_LABEL: Record<Roast, string> = {
  light: 'やさしい',
  medium: 'ふつう',
  dark: 'むずかしい',
};

export interface PuzzleMeta {
  id: string;
  genre: GenreId;
  title: string;
  roast: Roast;
  estMinutes: number;
}

export interface SolvedResult {
  hintsUsed: number;
  explanation?: string;
  /** 解説に添える図（あれば、解説の文の下に出す） */
  explanationFigure?: VNode;
}

/** 各ジャンルのプレイ画面が受け取るもの */
export interface PlayProps {
  id: string;
  saved: unknown;
  solved: boolean;
  onSave: (state: unknown) => void;
  onSolved: (result: SolvedResult) => void;
}

export interface Genre {
  id: GenreId;
  name: string;
  /** トップの小さなカードに添える一言 */
  short: string;
  description: string;
  meta(id: string): PuzzleMeta | undefined;
  Play: ComponentType<PlayProps>;
  /** 手作り問題の一覧（あれば） */
  list?: (roast?: Roast) => PuzzleMeta[];
  listTitle?: string;
  /** 自動生成の問題（あれば） */
  generator?: {
    title: string;
    note: Record<Roast, string>;
    newId: (roast: Roast, seed: number) => string;
    isGenerated: (id: string) => boolean;
  };
}
