// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('sum');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'sum', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const sumGenre: Genre = {
  id: 'sum',
  name: 'クロスサム',
  short: '合計で数字を埋める',
  description: '白いマスに 1〜9 を入れ、縦と横の合計を手がかりの数にそろえます。ひと続きの中では同じ数字を使いません。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
