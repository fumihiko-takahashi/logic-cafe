import type { ComponentType } from 'preact';

export type Roast = 'light' | 'medium' | 'dark';
export type GenreId = 'nanpure' | 'deduction';

export const ROASTS: Roast[] = ['light', 'medium', 'dark'];
export const ROAST_LABEL: Record<Roast, string> = {
  light: 'ライト',
  medium: 'ミディアム',
  dark: 'ダーク',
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
  description: string;
  meta(id: string): PuzzleMeta | undefined;
  Play: ComponentType<PlayProps>;
}
