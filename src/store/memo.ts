// メモ帳（手書き）の中身。問題ごとに、この端末のブラウザ（localStorage）に保存する。
// 進み具合（logic-cafe:v1）とは分けて持つ。書き出し・読み込みには含めない、その場かぎりの下書きだから。
// 解き終えた問題のメモは消す（Play.tsx）。解きかけのまま残るのは、新しく書いた 30 問ぶんまで。
const KEY = 'logic-cafe:memo';
const KEEP = 30; // 新しく書いた問題から 30 問ぶんだけ残す

type Memos = Record<string, string[]>;

function readAll(): Memos {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Memos) : {};
  } catch {
    return {};
  }
}

export function loadMemo(id: string): string[] {
  const v = readAll()[id];
  return Array.isArray(v) ? v.filter((d) => typeof d === 'string') : [];
}

export function saveMemo(id: string, strokes: string[]): void {
  const all = readAll();
  delete all[id]; // 入れ直して、いちばん新しいものにする
  if (strokes.length) all[id] = strokes;
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - KEEP))) delete all[old];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 容量がいっぱいのときは保存しない（遊ぶのには困らない）
  }
}
