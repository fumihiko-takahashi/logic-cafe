import { link } from '../../app/router';
import { Back } from '../../components/parts';
import { Art } from '../../components/Art';
import { artOf } from '../../collection/art';
import { MENUS, REGIONS, SERIES_NAME } from '../../collection/data';
import { MENU_STAMP, regionComplete } from '../../progress/collection';
import { useCollection, useUnseen } from './hooks';

export function Menus() {
  const state = useCollection();
  const unseen = useUnseen(state);
  const dateOf = new Map(state.menus.map((m) => [m.id, m.date]));
  // 手に入れたメニューがなく、今いる地域でもない地域は 1 行にまとめる
  const regions = REGIONS.map((r) => ({ region: r, items: MENUS.filter((m) => m.region === r.id) })).filter((x) => x.items.length > 0);
  const isStarted = (id: string, items: { id: string }[]) => id === state.here.region || items.some((m) => dateOf.has(m.id));
  const started = regions.filter((x) => isStarted(x.region.id, x.items));
  const untouched = regions.filter((x) => !isStarted(x.region.id, x.items)).map((x) => ({ name: x.region.name, count: x.items.length }));
  return (
    <div class="page">
      <Back to="zukan">旅のノートに戻る</Back>
      <h1 class="page-title">{SERIES_NAME.menu}</h1>
      <p class="lead">
        各スタンプカードの {MENU_STAMP} 個目のスタンプで 1 枚。今いる街の地域のメニューから、決まった順に加わります（集め終えた地域は、近い地域から）。
      </p>
      {untouched.length > 0 && (
        <p class="lead">まだ訪れていない地域：{untouched.map((r) => r.name).join('・')}（各 {untouched[0].count} 種）</p>
      )}
      {started.map(({ region: r, items }) => {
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
