// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('pack');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'pack', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const packGenre: Genre = {
  id: 'pack',
  name: '敷き詰め',
  short: '板をすきまなく詰める',
  description: 'いろいろな形の板を回したり裏返したりして、わくの中にすきまなく詰めます。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
