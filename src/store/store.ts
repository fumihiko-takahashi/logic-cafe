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

export function recordSolve(p: { puzzleId: string; genre: GenreId; roast: Roast; hintsUsed: number; daily: boolean }): void {
  const rec: SolveRecord = { ...p, date: todayString() };
  update((d) => {
    const inProgress = { ...d.inProgress };
    delete inProgress[p.puzzleId];
    return { ...d, solves: [...d.solves, rec], inProgress };
  });
}

export function isSolved(d: SaveData, id: string): boolean {
  return d.solves.some((s) => s.puzzleId === id);
}
