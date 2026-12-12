import { useMemo } from 'preact/hooks';
import { useData } from '../../store/store';
import { useProgress } from '../../progress/useProgress';
import type { CollectionState } from '../../progress/collection';

export function useCollection(): CollectionState {
  return useProgress().coll;
}

/** まだ「新しく加わった」表示を見せていないカード */
export function useUnseen(state: CollectionState): Set<string> {
  const d = useData();
  return useMemo(() => new Set([...state.owned].filter((id) => !d.seenCards.includes(id))), [state.owned, d.seenCards]);
}
