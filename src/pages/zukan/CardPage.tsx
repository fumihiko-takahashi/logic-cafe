import { useEffect } from 'preact/hooks';
import { markSeen } from '../../store/store';
import { link } from '../../app/router';
import { Back } from '../../components/parts';
import { Art } from '../../components/Art';
import { artOf } from '../../collection/art';
import { SERIES_NAME, SERIES_ROUTE, cardDetail, cardName, seriesOf } from '../../collection/data';
import { arrivalCards } from './arrival';
import { NotFound } from '../NotFound';
import { useCollection } from './hooks';

export function CardPage({ id }: { id: string }) {
  const state = useCollection();
  const series = seriesOf(id);
  const owned = state.owned.has(id);
  // 行き先を選んだ直後は、その旅で受け取ったメニューも知らせる
  const got = arrivalCards(id);
  useEffect(() => {
    if (owned) markSeen([id, ...got]);
  }, [id, owned]);
  if (!series) return <NotFound />;

  const backTo = SERIES_ROUTE[series];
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
  const { title, sub, body } = cardDetail(id, date) ?? { title: '', sub: '', body: '' };

  return (
    <div class="page">
      <Back to={backTo}>{backLabel}</Back>
      <article class={`card zdetail zdetail-${series}`}>
        <Art markup={artOf(id)} wide={series === 'city'} label={title} />
        <p class="kicker">{SERIES_NAME[series]}</p>
        <h1>{title}</h1>
        <p class="zsub">{sub}</p>
        <p class="zbody">{body}</p>
      </article>
      {got.length > 0 && (
        <div class="arrival-got mt-m">
          {got.map((cid) => (
            <p key={cid} class="got-card">
              <a href={link(`zukan/card/${cid}`)}>
                旅のノート（{SERIES_NAME[seriesOf(cid) ?? 'menu']}）に「{cardName(cid)}」が加わりました ›
              </a>
            </p>
          ))}
        </div>
      )}
      {series === 'city' && (
        <p class="row mt-m">
          <a class="btn ghost" href={link('zukan')}>地図で見る</a>
        </p>
      )}
    </div>
  );
}
