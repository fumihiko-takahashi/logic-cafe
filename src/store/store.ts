import { useEffect, useState } from 'preact/hooks';
import { loadData, saveData, type SaveData, type SolveRecord } from './storage';
import { todayString } from '../lib/date';
import type { GenreId, Roast } from '../puzzles/types';

let data: SaveData = loadData();
const listeners = new Set<() => void>();

export function getData(): SaveData {
  return data;
}

export function update(fn: (d: SaveData) => SaveData): void {
  data = fn(data);
  saveData(data);
  listeners.forEach((l) => l());
}

export function replaceData(next: SaveData): void {
  update(() => next);
}

/** 保存データを読み、変化したら再描画するフック */
export function useData(): SaveData {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return data;
}

export function saveProgress(id: string, state: unknown): void {
  update((d) => ({ ...d, inProgress: { ...d.inProgress, [id]: state } }));
}

/** 途中の盤面を消す（解き終えた問題を、最初から解き直すとき） */
export function clearProgress(id: string): void {
  update((d) => {
    if (!(id in d.inProgress)) return d;
    const inProgress = { ...d.inProgress };
    delete inProgress[id];
    return { ...d, inProgress };
  });
}

export function recordSolve(p: { puzzleId: string; genre: GenreId; roast: Roast; hintsUsed: number; daily: boolean }): void {
  const rec: SolveRecord = { ...p, date: todayString(), hintRule: true };
  update((d) => {
    const inProgress = { ...d.inProgress };
    delete inProgress[p.puzzleId];
    return { ...d, solves: [...d.solves, rec], inProgress };
  });
}

export function isSolved(d: SaveData, id: string): boolean {
  return d.solves.some((s) => s.puzzleId === id);
}

/** 旅のきっぷで次の街へ。選んだ街のカードはその場で見ているので「見た」に入れる */
export function travelTo(cityId: string): void {
  update((d) => (d.journey.includes(cityId) ? d : { ...d, journey: [...d.journey, cityId], seenCards: [...d.seenCards, cityId] }));
}

/** 図鑑の「新しく加わった」表示を見せ終えたカード */
export function markSeen(ids: string[]): void {
  const fresh = ids.filter((id) => !data.seenCards.includes(id));
  if (fresh.length) update((d) => ({ ...d, seenCards: [...d.seenCards, ...fresh] }));
}
