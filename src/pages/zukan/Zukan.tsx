// コーヒー図鑑（設計書 7 章）。入口は世界地図。
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../../styles/art.css';
import '../../styles/zukan.css';
import { useData, markSeen, travelTo } from '../../store/store';
import { link, navigate, type ZukanView } from '../../app/router';
import { Back } from '../../components/parts';
import { Art } from '../../components/Art';
import { GenreIcon } from '../../components/icons';
import { artOf } from '../../collection/art';
import {
  BEANS, BEAN_TIERS, CITIES, MENUS, REGIONS, SERIES_NAME, beanById, cityById, menuById, regionById, seriesOf,
} from '../../collection/data';
import { collectionState, comboKey, regionComplete, tripCandidates, unvisitedCities, MENU_STAMP, type CollectionState } from '../../progress/collection';
import { stamps, STAMPS_PER_CARD } from '../../progress/rules';
import { distanceKm } from '../../lib/geo';
import { formatJaDate } from '../../lib/date';
import { GENRES } from '../../puzzles/registry';
import { ROAST_LABEL, type Roast } from '../../puzzles/types';
import { WorldMap, areaOfCity } from './WorldMap';
import { playPage } from '../../lib/sound';
import { NotFound } from '../NotFound';

function useCollection(): CollectionState {
  const d = useData();
  return useMemo(() => collectionState(stamps(d.solves), d.journey), [d.solves, d.journey]);
}

export default function Zukan({ view, id }: { view: ZukanView; id?: string }) {
  switch (view) {
    case 'trip': return <Trip />;
    case 'cities': return <Cities />;
    case 'menus': return <Menus />;
    case 'beans': return <Beans />;
    case 'card': return id ? <CardPage id={id} /> : <NotFound />;
    default: return <Top />;
  }
}

/** まだ「新しく加わった」表示を見せていないカード */
function useUnseen(state: CollectionState): Set<string> {
  const d = useData();
  return useMemo(() => new Set([...state.owned].filter((id) => !d.seenCards.includes(id))), [state.owned, d.seenCards]);
}

function Top() {
  const state = useCollection();
  const [area, setArea] = useState(() => (state.here.cityId ? areaOfCity(state.here.lat, state.here.lon) : 'world'));
  const unseen = useUnseen(state);
  const count = (ids: string[]) => ids.filter((i) => unseen.has(i)).length;
  const here = state.here.cityId ? cityById.get(state.here.cityId) : null;

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">コーヒー図鑑</h1>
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
          <SeriesLink to="zukan/beans" name={SERIES_NAME.beans} have={state.beans.length} total={BEANS.length}
            fresh={count(state.beans.map((b) => b.id))} sub="パズルと難しさごとに 3・10・20 問" />
        </div>
        {state.menusWaiting > 0 && (
          <p class="lead" style={{ marginTop: '10px' }}>
            行き先を選ぶと、旅先のカフェメニューを {state.menusWaiting} 枚受け取れます。
          </p>
        )}
        {state.menusHeld > 0 && (
          <p class="lead" style={{ marginTop: '10px' }}>
            今あるメニューはすべて集まりました。{state.menusHeld} 枚分をお預かりしていて、メニューが追加されたときにお渡しします。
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

/** 次の行き先を選ぶ */
function Trip() {
  const state = useCollection();
  const [free, setFree] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const cands = tripCandidates(state);
  const [area, setArea] = useState(() => areaOfCity(state.here.lat, state.here.lon));

  if (state.tickets === 0) {
    return (
      <div class="page">
        <Back to="zukan">コーヒー図鑑に戻る</Back>
        <h1 class="page-title">次の行き先</h1>
        <p class="lead">スタンプカードが 1 枚埋まると、次の行き先を選べます。今のカードはあと {STAMPS_PER_CARD - (stamps(useData().solves).length % STAMPS_PER_CARD)} 個です。</p>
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
          <input type="checkbox" checked={free} onChange={(e) => setFree((e.target as HTMLInputElement).checked)} />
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

function Cities() {
  const state = useCollection();
  const left = CITIES.length - state.cities.length;
  return (
    <div class="page">
      <Back to="zukan">コーヒー図鑑に戻る</Back>
      <h1 class="page-title">{SERIES_NAME.city}</h1>
      <p class="lead">旅した順に並んでいます。スタンプカードが 1 枚埋まるごとに、地図から次の行き先を選べます。</p>
      <div class="zukan-grid wide">
        {state.cities.map((o, i) => {
          const c = cityById.get(o.id)!;
          return (
            <a key={o.id} class="zcard" href={link(`zukan/card/${o.id}`)}>
              <Art markup={artOf(o.id)} wide label={c.name} />
              <span class="zname">{i + 1}. {c.name}</span>
              <span class="zsub">{c.country}・{formatJaDate(o.date)}</span>
            </a>
          );
        })}
        {left > 0 && (
          <div class="zcard locked wide">
            <span class="q">？</span>
            <span class="zsub">まだ訪れていない街が {left} か所あります</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Menus() {
  const state = useCollection();
  const unseen = useUnseen(state);
  const dateOf = new Map(state.menus.map((m) => [m.id, m.date]));
  return (
    <div class="page">
      <Back to="zukan">コーヒー図鑑に戻る</Back>
      <h1 class="page-title">{SERIES_NAME.menu}</h1>
      <p class="lead">
        各スタンプカードの {MENU_STAMP} 個目のスタンプで 1 枚。今いる街の地域のメニューから、決まった順に加わります（集め終えた地域は、近い地域から）。
      </p>
      {REGIONS.map((r) => {
        const items = MENUS.filter((m) => m.region === r.id);
        if (items.length === 0) return null;
        const got = items.filter((m) => dateOf.has(m.id)).length;
        const done = regionComplete(r.id, state.owned);
        return (
          <section key={r.id} class="section">
            <div class="section-head">
              <h2>{r.name}</h2>
              <span class={`region-count${done ? ' done' : ''}`}>{done ? '訪問済み' : `${got} / ${items.length}`}</span>
            </div>
            <div class="zukan-grid">
              {items.map((m) => dateOf.has(m.id) ? (
                <a key={m.id} class="zcard" href={link(`zukan/card/${m.id}`)}>
                  <Art markup={artOf(m.id)} label={m.name} />
                  <span class="zname">{m.name}{unseen.has(m.id) && <span class="new">新</span>}</span>
                </a>
              ) : (
                <div key={m.id} class="zcard locked" aria-label="まだ手に入れていないメニュー">
                  <span class="q">？</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Beans() {
  const state = useCollection();
  const unseen = useUnseen(state);
  const roasts: Roast[] = ['light', 'medium', 'dark'];
  return (
    <div class="page">
      <Back to="zukan">コーヒー図鑑に戻る</Back>
      <h1 class="page-title">{SERIES_NAME.beans}</h1>
      <p class="lead">
        パズルと難しさの組み合わせごとに、初めて解いた問題が 3 問・10 問・20 問になると 1 枚ずつ加わります。
        推理パズルとひらめき問題は今のところ各 10 問なので、20 問の段階は問題を追加しながら開放していきます。
      </p>
      {GENRES.map((g) => (
        <section key={g.id} class="section">
          <h2 class="with-icon"><GenreIcon genre={g.id} />{g.name}</h2>
          {roasts.map((r) => {
            const n = state.solvedBy[comboKey(g.id, r)] ?? 0;
            return (
              <div key={r} class="bean-row">
                <p class="bean-head">{ROAST_LABEL[r]}<span>解いた問題 {n} 問</span></p>
                <div class="zukan-grid three">
                  {BEAN_TIERS.map((t) => {
                    const b = BEANS.find((x) => x.genre === g.id && x.roast === r && x.tier === t);
                    if (!b) return null;
                    return state.owned.has(b.id) ? (
                      <a key={b.id} class="zcard" href={link(`zukan/card/${b.id}`)}>
                        <Art markup={artOf(b.id)} label={b.name} />
                        <span class="zname">{b.name}{unseen.has(b.id) && <span class="new">新</span>}</span>
                      </a>
                    ) : (
                      <div key={b.id} class="zcard locked" aria-label={`${g.name} ${ROAST_LABEL[r]}を ${t} 問解くと手に入る豆`}>
                        <span class="q">？</span>
                        <span class="zsub">{Math.min(n, t)} / {t} 問</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function CardPage({ id }: { id: string }) {
  const state = useCollection();
  const series = seriesOf(id);
  const owned = state.owned.has(id);
  useEffect(() => {
    if (owned) markSeen([id]);
  }, [id, owned]);
  if (!series) return <NotFound />;

  const backTo = series === 'city' ? 'zukan/cities' : series === 'menu' ? 'zukan/menus' : 'zukan/beans';
  const backLabel = `${SERIES_NAME[series]}に戻る`;
  if (!owned) {
    return (
      <div class="page">
        <Back to={backTo}>{backLabel}</Back>
        <p class="lead" style={{ marginTop: '24px' }}>このカードはまだ手に入れていません。</p>
      </div>
    );
  }
  const date = [...state.cities, ...state.menus, ...state.beans].find((o) => o.id === id)?.date;

  let title = '', sub = '', body = '';
  if (series === 'city') {
    const c = cityById.get(id)!;
    title = c.name; sub = `${c.country}・旅した日 ${date ? formatJaDate(date) : ''}`; body = c.description;
  } else if (series === 'menu') {
    const m = menuById.get(id)!;
    title = m.name; sub = `${regionById.get(m.region)?.name ?? ''}・${date ? formatJaDate(date) : ''}`; body = m.note;
  } else {
    const b = beanById.get(id)!;
    const g = GENRES.find((x) => x.id === b.genre);
    title = b.name; sub = `${b.origin}・${date ? formatJaDate(date) : ''}`;
    body = `${b.note}\n\n${g?.name ?? ''}の「${ROAST_LABEL[b.roast]}」を ${b.tier} 問解いて手に入れました。`;
  }

  return (
    <div class="page">
      <Back to={backTo}>{backLabel}</Back>
      <article class={`card zdetail ${series}`}>
        <Art markup={artOf(id)} wide={series === 'city'} label={title} />
        <p class="kicker">{SERIES_NAME[series]}</p>
        <h1>{title}</h1>
        <p class="zsub">{sub}</p>
        <p class="zbody">{body}</p>
      </article>
      {series === 'city' && (
        <p class="row" style={{ marginTop: '14px' }}>
          <a class="btn ghost" href={link('zukan')}>地図で見る</a>
        </p>
      )}
    </div>
  );
}
