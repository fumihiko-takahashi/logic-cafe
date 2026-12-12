import type { GenreId, Roast } from '../puzzles/types';

export interface SolveRecord {
  puzzleId: string;
  genre: GenreId;
  roast: Roast;
  date: string; // YYYY-MM-DD（端末のローカル日付）
  hintsUsed: number;
  daily: boolean;
}

export interface Settings {
  theme: 'auto' | 'day' | 'night';
  fontScale: 1 | 1.15 | 1.3;
  nanpureMistakeHighlight: boolean;
  /** 効果音（初期値は鳴らさない） */
  sound: boolean;
}

export interface SaveData {
  version: 1;
  settings: Settings;
  solves: SolveRecord[];
  inProgress: Record<string, unknown>;
  journey: string[];
  seenCards: string[];
}

export const STORAGE_KEY = 'logic-cafe:v1';

export function defaultData(): SaveData {
  return {
    version: 1,
    settings: { theme: 'auto', fontScale: 1, nanpureMistakeHighlight: false, sound: false },
    solves: [],
    inProgress: {},
    journey: [],
    seenCards: [],
  };
}

/** 読み込んだ JSON を今の形にそろえる。形が変わったときはここで移行する */
export function normalize(raw: unknown): SaveData {
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  return {
    version: 1,
    settings: { ...base.settings, ...(r.settings ?? {}) },
    solves: Array.isArray(r.solves) ? r.solves : [],
    inProgress: r.inProgress && typeof r.inProgress === 'object' ? r.inProgress : {},
    journey: Array.isArray(r.journey) ? r.journey : [],
    seenCards: Array.isArray(r.seenCards) ? r.seenCards : [],
  };
}

export function loadData(): SaveData {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? normalize(JSON.parse(text)) : defaultData();
  } catch {
    return defaultData();
  }
}

export function saveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 保存できない環境（プライベートモードなど）では、その場限りで遊べるようにする
  }
}
