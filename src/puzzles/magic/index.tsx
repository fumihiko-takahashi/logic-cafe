// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('magic');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'magic', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const magicGenre: Genre = {
  id: 'magic',
  name: '魔方陣',
  short: '合計をそろえる',
  description: '縦・横・斜めのどの列も合計が同じになるように、空いたマスに数字を入れます。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
