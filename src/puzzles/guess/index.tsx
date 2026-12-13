// 作成中のジャンルの仮置き（サブエージェントが本体に置き換える）
import { seededId } from '../seeded';
import type { Genre, PuzzleMeta, Roast } from '../types';

const ids = seededId('guess');
const NOTE: Record<Roast, string> = { light: '', medium: '', dark: '' };

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'guess', title: ids.no(p.seed), roast: p.roast, estMinutes: 5 } : undefined;
}

export const guessGenre: Genre = {
  id: 'guess',
  name: '数当て',
  short: '隠れた数を当てる',
  description: '隠れた数を予想して、返ってくる手がかりから絞りこみます。少ない回数で当てられるでしょうか。',
  meta,
  Play: () => <p>準備中です。</p>,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
