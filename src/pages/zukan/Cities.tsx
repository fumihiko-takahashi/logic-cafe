import { link } from '../../app/router';
import { Back } from '../../components/parts';
import { Art } from '../../components/Art';
import { artOf } from '../../collection/art';
import { CITIES, SERIES_NAME, cityById } from '../../collection/data';
import { formatJaDate } from '../../lib/date';
import { useCollection } from './hooks';

export function Cities() {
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
