// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('flip');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'flip', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const flipGenre: Genre = {
  id: 'flip',
  name: '裏返し',
  short: '色をそろえる',
  description: 'マスを押すと、そのマスと上下左右のマスが裏返ります。すべてのマスを同じ色にそろえます。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
