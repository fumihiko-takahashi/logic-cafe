// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('slide');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'slide', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const slideGenre: Genre = {
  id: 'slide',
  name: 'スライド',
  short: '駒を出口へ運ぶ',
  description: '箱の中の駒をすべらせて、大きな駒を出口まで運びます。少ない手数を目指しましょう。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
