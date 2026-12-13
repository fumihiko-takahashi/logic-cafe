import { GENRE_IDS, ROASTS, type GenreId, type Roast } from '../puzzles/types';
import { debugSolves } from './debugSeed';

export interface SolveRecord {
  puzzleId: string;
  genre: GenreId;
  roast: Roast;
  date: string; // YYYY-MM-DD（端末のローカル日付）
  hintsUsed: number;
  daily: boolean;
  /**
   * 「ヒントを使って解いたらスタンプなし」の決まりができてから記録した解答には true が付く。
   * それより前の記録には付かず、ヒントを使っていてもスタンプはそのまま（押したスタンプを減らさないため）
   */
  hintRule?: boolean;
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

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function isSolve(v: unknown): v is SolveRecord {
  if (!isObject(v)) return false;
  return typeof v.puzzleId === 'string'
    && GENRE_IDS.includes(v.genre as GenreId)
    && ROASTS.includes(v.roast as Roast)
    && typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date)
    && typeof v.hintsUsed === 'number'
    && typeof v.daily === 'boolean'
    && (v.hintRule === undefined || typeof v.hintRule === 'boolean');
}

/** 設定は 1 項目ずつ確かめ、知らない値は初期値に戻す */
function normalizeSettings(raw: unknown): Settings {
  const base = defaultData().settings;
  if (!isObject(raw)) return base;
  const pick = <K extends keyof Settings>(key: K, allowed: readonly Settings[K][]): Settings[K] =>
    allowed.includes(raw[key] as Settings[K]) ? (raw[key] as Settings[K]) : base[key];
  return {
    theme: pick('theme', ['auto', 'day', 'night']),
    fontScale: pick('fontScale', [1, 1.15, 1.3]),
    nanpureMistakeHighlight: pick('nanpureMistakeHighlight', [true, false]),
    sound: pick('sound', [true, false]),
  };
}

/** 書き出したデータらしい形か（設定画面の読み込みで、まったく別の文字を受け付けないため） */
export function looksLikeSave(raw: unknown): boolean {
  return isObject(raw) && raw.version === 1 && Array.isArray(raw.solves);
}

/** 読み込んだ JSON を今の形にそろえる。壊れた項目は捨てる。形が変わったときはここで移行する */
export function normalize(raw: unknown): SaveData {
  const base = defaultData();
  if (!isObject(raw)) return base;
  return {
    version: 1,
    settings: normalizeSettings(raw.settings),
    solves: Array.isArray(raw.solves) ? raw.solves.filter(isSolve) : [],
    inProgress: isObject(raw.inProgress) ? raw.inProgress : {},
    journey: isStringArray(raw.journey) ? raw.journey : [],
    seenCards: isStringArray(raw.seenCards) ? raw.seenCards : [],
  };
}

/** 確認用アーティファクトでは、スタンプカードが 10 枚ほど埋まった状態にする（自分の解答ログはその後ろに続く） */
function withDebugSolves(data: SaveData): SaveData {
  if (import.meta.env.MODE !== 'artifact') return data;
  const own = data.solves.filter((s) => !s.puzzleId.startsWith('debug-'));
  return { ...data, solves: [...debugSolves(), ...own] };
}

export function loadData(): SaveData {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return withDebugSolves(text ? normalize(JSON.parse(text)) : defaultData());
  } catch {
    return withDebugSolves(defaultData());
  }
}

export function saveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 保存できない環境（プライベートモードなど）では、その場限りで遊べるようにする
  }
}
