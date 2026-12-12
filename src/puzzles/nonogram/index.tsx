// 仮置き：ノノグラムはこれから作る
import type { Genre } from '../types';

export const nonogramGenre: Genre = {
  id: 'nonogram',
  name: 'ノノグラム',
  short: '塗って絵を出す',
  description: '列と行の数字を手がかりにマスを塗ると、絵が浮かび上がります。',
  meta: () => undefined,
  Play: () => null,
};
