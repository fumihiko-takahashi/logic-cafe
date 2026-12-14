import { useRef, useState } from 'preact/hooks';
import { getData, travelTo } from '../../store/store';
import { navigate } from '../../app/router';
import { Back } from '../../components/parts';
import { cityById } from '../../collection/data';
import { arrivalMenus, tripCandidates, unvisitedCities } from '../../progress/collection';
import { STAMPS_PER_CARD } from '../../progress/rules';
import { useProgress } from '../../progress/useProgress';
import { distanceKm } from '../../lib/geo';
import { playPage } from '../../lib/sound';
import { WorldMap, areaOfCity } from './WorldMap';
import { setArrival } from './arrival';

/** 次の行き先を選ぶ */
export function Trip() {
  const { coll: state, card, all } = useProgress();
  const stampsOnCard = card.current.length;
  const [free, setFree] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const select = (id: string) => {
    setSelected(id);
    confirmRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const cands = tripCandidates(state);
  const [area, setArea] = useState(() => areaOfCity(state.here.lat, state.here.lon));

  if (state.tickets === 0) {
    return (
      <div class="page">
        <Back to="zukan">旅のノートに戻る</Back>
        <h1 class="page-title">次の行き先</h1>
        <p class="lead">スタンプカードが 1 枚埋まると、次の行き先を選べます。今のスタンプカードはあと {STAMPS_PER_CARD - stampsOnCard} 個です。</p>
      </div>
    );
  }
  if (unvisitedCities(state).length === 0) {
    return (
      <div class="page">
        <Back to="zukan">旅のノートに戻る</Back>
        <h1 class="page-title">次の行き先</h1>
        <p class="lead">今ある街はすべて訪れました。旅のきっぷが {state.tickets} 枚たまっています。新しい街が追加されたら使えます。</p>
      </div>
    );
  }

  const sel = selected ? cityById.get(selected) : null;
  const go = () => {
    if (!sel) return;
    setArrival(sel.id, arrivalMenus(all, getData().journey, sel.id));
    travelTo(sel.id);
    playPage();
    navigate(`zukan/card/${sel.id}`);
  };

  return (
    <div class="page">
      <Back to="zukan">旅のノートに戻る</Back>
      <h1 class="page-title">次の行き先を選ぶ</h1>
      <p class="lead">今いる場所（{state.here.name}）から近い街を 3 つ選びました。「地図から選ぶ」で、ほかの街も選べます。</p>

      <section class="section">
        <span class="seg trip-mode" role="group" aria-label="行き先の選び方">
          <button aria-pressed={!free} onClick={() => setFree(false)}>近くの街から</button>
          <button aria-pressed={free} onClick={() => setFree(true)}>地図から選ぶ</button>
        </span>
        {free && <p class="lead map-note">地図の点を押すと、その街を選べます。</p>}
        <div class="list">
          {cands.map((c) => (
            <button key={c.id} class={`item trip-item${selected === c.id ? ' on' : ''}`} aria-pressed={selected === c.id}
              onClick={() => { select(c.id); setArea(areaOfCity(c.lat, c.lon)); }}>
              <span>
                <span class="name">{c.name}</span>
                <span class="meta">　{c.country}</span>
              </span>
              <span class="status">約 {Math.round(distanceKm(state.here, c) / 100) * 100} km</span>
            </button>
          ))}
        </div>
      </section>

      <div ref={confirmRef} class={`card trip-confirm${sel ? '' : ' empty'}`} aria-live="polite">
        {sel ? (
          <>
            <p><strong>{sel.name}</strong>（{sel.country}）へ旅立ちます。</p>
            <button class="btn" onClick={go}>この街へ行く</button>
          </>
        ) : (
          <p class="lead">行き先を選んでください。</p>
        )}
      </div>

      <section class="section">
        <WorldMap state={state} area={area} onArea={setArea}
          choose={{ candidates: cands.map((c) => c.id), free, selected, onSelect: select }} />
      </section>
    </div>
  );
}
