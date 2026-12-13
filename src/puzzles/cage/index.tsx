// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('cage');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'cage', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const cageGenre: Genre = {
  id: 'cage',
  name: '計算ブロック',
  short: '計算で数字を埋める',
  description: '太わくの中の数字が、示された計算の答えになるように埋めます。縦と横には同じ数字が入りません。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
