// 仮置き：橋はこれから作る
import type { Genre } from '../types';

export const bridgesGenre: Genre = {
  id: 'bridges',
  name: '橋',
  short: '島を橋でつなぐ',
  description: '島どうしを縦か横の橋でつなぎ、すべての島を一つにします。島の数字は、そこから架かる橋の数。',
  meta: () => undefined,
  Play: () => null,
};
