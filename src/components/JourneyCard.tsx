// トップの「今いる街」：旅とカフェのアプリであることを、入口でまず見せる
import { useEffect, useState } from 'preact/hooks';
import '../styles/art.css';
import { Art } from './Art';
import { Postmark } from './Postmark';
import { link } from '../app/router';
import { loadPlaceArt } from '../collection/placeArt';
import { BEANS, CITIES, MENUS, cityById, regionById } from '../collection/data';
import { STAMPS_PER_CARD } from '../progress/rules';
import type { CollectionState } from '../progress/collection';

export function JourneyCard({ coll, stampsOnCard }: { coll: CollectionState; stampsOnCard: number }) {
  const city = coll.here.cityId ? cityById.get(coll.here.cityId) : null;
  const [art, setArt] = useState('');
  useEffect(() => {
    let alive = true;
    loadPlaceArt(city?.id ?? null).then((a) => alive && setArt(a));
    return () => void (alive = false);
  }, [city?.id]);

  const region = regionById.get(coll.here.region);
  const regionMenus = MENUS.filter((m) => m.region === coll.here.region);
  const regionGot = regionMenus.filter((m) => coll.owned.has(m.id)).length;
  const left = STAMPS_PER_CARD - stampsOnCard;
  const to = coll.tickets > 0 ? 'zukan/trip' : city ? `zukan/card/${city.id}` : 'zukan';

  return (
    <a class="card card-link journey" href={link(to)}>
      <div class="journey-photo">
        <div class="journey-art">{art && <Art markup={art} wide label={city ? `${city.name}の風景` : '旅の支度をしたテーブル'} />}</div>
        <Postmark class="journey-pm" top={(city?.id ?? 'tokyo').replace(/-/g, ' ').toUpperCase()} waves />
      </div>
      <div class="journey-body">
        <p class="journey-place">
          <strong>{city ? city.name : '東京'}</strong>
          <span>{city ? city.country : '出発地'}</span>
        </p>
        {coll.tickets > 0 ? (
          <p class="journey-next go">スタンプカードが埋まりました。次の行き先を選べます ›</p>
        ) : (
          <p class="journey-next">
            {city ? '次の街へ' : '最初の旅へ'}：スタンプあと <strong>{left}</strong> 個
          </p>
        )}
        <p class="journey-menu">
          {region?.name}のカフェメニュー {regionGot} / {regionMenus.length}
        </p>
        <dl class="zukan-counts">
          <div><dt>訪れた街</dt><dd>{coll.cities.length} / {CITIES.length}</dd></div>
          <div><dt>カフェメニュー</dt><dd>{coll.menus.length} / {MENUS.length}</dd></div>
          <div><dt>世界の豆</dt><dd>{coll.beans.length} / {BEANS.length}</dd></div>
        </dl>
      </div>
    </a>
  );
}
