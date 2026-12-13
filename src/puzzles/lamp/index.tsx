// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('lamp');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'lamp', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const lampGenre: Genre = {
  id: 'lamp',
  name: '照明',
  short: '部屋を照らす',
  description: '黒いマスの数字を手がかりに照明を置き、すべての白いマスを照らします。照明どうしは照らし合えません。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
