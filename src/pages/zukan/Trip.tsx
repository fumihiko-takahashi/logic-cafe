import { useState } from 'preact/hooks';
import { travelTo } from '../../store/store';
import { navigate } from '../../app/router';
import { Back } from '../../components/parts';
import { cityById } from '../../collection/data';
import { tripCandidates, unvisitedCities } from '../../progress/collection';
import { STAMPS_PER_CARD } from '../../progress/rules';
import { useProgress } from '../../progress/useProgress';
import { distanceKm } from '../../lib/geo';
import { playPage } from '../../lib/sound';
import { WorldMap, areaOfCity } from './WorldMap';

/** 次の行き先を選ぶ */
export function Trip() {
  const { coll: state, card } = useProgress();
  const stampsOnCard = card.current.length;
  const [free, setFree] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const cands = tripCandidates(state);
  const [area, setArea] = useState(() => areaOfCity(state.here.lat, state.here.lon));

  if (state.tickets === 0) {
    return (
      <div class="page">
        <Back to="zukan">コーヒー図鑑に戻る</Back>
        <h1 class="page-title">次の行き先</h1>
        <p class="lead">スタンプカードが 1 枚埋まると、次の行き先を選べます。今のカードはあと {STAMPS_PER_CARD - stampsOnCard} 個です。</p>
      </div>
    );
  }
  if (unvisitedCities(state).length === 0) {
    return (
      <div class="page">
        <Back to="zukan">コーヒー図鑑に戻る</Back>
        <h1 class="page-title">次の行き先</h1>
        <p class="lead">今ある街はすべて訪れました。新しい街が追加されたら、お預かりしている {state.tickets} 回分の旅に出られます。</p>
      </div>
    );
  }

  const sel = selected ? cityById.get(selected) : null;
  const go = () => {
    if (!sel) return;
    travelTo(sel.id);
    playPage();
    navigate(`zukan/card/${sel.id}`);
  };

  return (
    <div class="page">
      <Back to="zukan">コーヒー図鑑に戻る</Back>
      <h1 class="page-title">次の行き先を選ぶ</h1>
      <p class="lead">今いる場所（{state.here.name}）から近い街を 3 つ選びました。地図からほかの街を自由に選ぶこともできます。</p>

      <section class="section">
        <div class="list">
          {cands.map((c) => (
            <button key={c.id} class={`item trip-item${selected === c.id ? ' on' : ''}`} aria-pressed={selected === c.id}
              onClick={() => { setSelected(c.id); setArea(areaOfCity(c.lat, c.lon)); }}>
              <span>
                <span class="name">{c.name}</span>
                <span class="meta">　{c.country}</span>
              </span>
              <span class="status">約 {Math.round(distanceKm(state.here, c) / 100) * 100} km</span>
            </button>
          ))}
        </div>
      </section>

      <section class="section">
        <WorldMap state={state} area={area} onArea={setArea}
          choose={{ candidates: cands.map((c) => c.id), free, selected, onSelect: setSelected }} />
        <label class="free-toggle">
          <input type="checkbox" checked={free} onChange={(e) => setFree(e.currentTarget.checked)} />
          地図から自由に選ぶ（淡い点を押すと選べます）
        </label>
      </section>

      <div class={`card trip-confirm${sel ? '' : ' empty'}`} aria-live="polite">
        {sel ? (
          <>
            <p><strong>{sel.name}</strong>（{sel.country}）へ旅立ちます。</p>
            <button class="btn" onClick={go}>ここへ行く</button>
          </>
        ) : (
          <p class="lead">行き先を選んでください。</p>
        )}
      </div>
    </div>
  );
}
