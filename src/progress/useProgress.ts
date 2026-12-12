// スタンプ・カード・図鑑の状態を保存データから計算する（トップ・プレイ・図鑑で共通）
import { useMemo } from 'preact/hooks';
import { useData } from '../store/store';
import { cardState, stamps } from './rules';
import { collectionState } from './collection';

export function useProgress() {
  const d = useData();
  return useMemo(() => {
    const all = stamps(d.solves);
    return { all, card: cardState(all), coll: collectionState(all, d.journey) };
  }, [d.solves, d.journey]);
}
