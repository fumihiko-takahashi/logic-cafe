import { useState } from 'preact/hooks';
import { link, navigate } from '../../app/router';
import { Back } from '../../components/parts';
import { BEAN_TIERS, beanTotal, CITIES, MENUS, SERIES_NAME, cityById } from '../../collection/data';
import { MENU_STAMP } from '../../progress/collection';
import { WorldMap, areaOfCity } from './WorldMap';
import { useCollection, useUnseen } from './hooks';

export function Top() {
  const state = useCollection();
  const [area, setArea] = useState(() => (state.here.cityId ? areaOfCity(state.here.lat, state.here.lon) : 'world'));
  const unseen = useUnseen(state);
  const count = (ids: string[]) => ids.filter((i) => unseen.has(i)).length;
  const here = state.here.cityId ? cityById.get(state.here.cityId) : null;

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">旅のノート</h1>
      <p class="lead">
        スタンプカードが 1 枚埋まるごとに、地図から次の行き先を選んで旅に出られます。旅先では、その土地のカフェメニューも集まります。
      </p>

      {state.tickets > 0 && (
        <div class="card ticket">
          <p>
            スタンプカードが埋まりました。次の行き先を選べます
            {state.tickets > 1 && `（あと ${state.tickets} 回）`}。
          </p>
          <a class="btn" href={link('zukan/trip')}>行き先を選ぶ</a>
        </div>
      )}

      <section class="section">
        <WorldMap state={state} area={area} onArea={setArea} onOpenCity={(c) => navigate(`zukan/card/${c}`)} />
        <p class="lead map-note">
          今いる場所：{here ? `${here.name}（${here.country}）` : `${state.here.name}（出発地）`}
          {state.cities.length > 0 && '　ピンを押すと街のカードが開きます。'}
        </p>
      </section>

      <section class="section">
        <h2>集めたカード</h2>
        <div class="series-grid">
          <SeriesLink to="zukan/cities" name={SERIES_NAME.city} have={state.cities.length} total={CITIES.length} fresh={0}
            sub="スタンプカード 1 枚ごとに 1 都市" />
          <SeriesLink to="zukan/menus" name={SERIES_NAME.menu} have={state.menus.length} total={MENUS.length}
            fresh={count(state.menus.map((m) => m.id))} sub={`各カードの ${MENU_STAMP} 個目のスタンプで 1 枚`} />
          <SeriesLink to="zukan/beans" name={SERIES_NAME.beans} have={state.beans.length} total={beanTotal(state.owned)}
            fresh={count(state.beans.map((b) => b.id))} sub={`パズルと難しさごとに ${BEAN_TIERS.join('・')} 問`} />
        </div>
        {state.menusWaiting > 0 && (
          <p class="lead" style={{ marginTop: '10px' }}>
            行き先を選ぶと、旅先のカフェメニューを {state.menusWaiting} 枚受け取れます。
          </p>
        )}
        {state.menusHeld > 0 && (
          <p class="lead" style={{ marginTop: '10px' }}>
            今あるメニューはすべて集まりました。あと {state.menusHeld} 枚分は、メニューが追加されたときに加わります。
          </p>
        )}
      </section>
    </div>
  );
}

function SeriesLink({ to, name, have, total, sub, fresh }: { to: string; name: string; have: number; total: number; sub: string; fresh: number }) {
  return (
    <a class="card card-link series" href={link(to)}>
      <h3>
        {name}
        <span class="chev" aria-hidden="true">›</span>
      </h3>
      <p class="count"><strong>{have}</strong> / {total} 枚{fresh > 0 && <span class="new">新しく {fresh} 枚</span>}</p>
      <div class="bar" aria-hidden="true"><span style={{ width: `${(have / total) * 100}%` }} /></div>
      <p class="sub">{sub}</p>
    </a>
  );
}
