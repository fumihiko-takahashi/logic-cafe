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
