// トップの「今いる街」に出す絵。今いる街の 1 枚だけを、必要になったときに読み込む。
import { stripSvgComments } from './svg';
import departure from '../data/collection/scene-art/departure.svg?raw';

const loaders = import.meta.glob('../data/collection/city-art/*.svg', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;


/** 街の絵。cityId が null（まだ旅に出ていない）なら出発地の絵 */
export async function loadPlaceArt(cityId: string | null): Promise<string> {
  if (!cityId) return stripSvgComments(departure);
  const load = loaders[`../data/collection/city-art/${cityId}.svg`];
  return load ? stripSvgComments(await load()) : stripSvgComments(departure);
}
