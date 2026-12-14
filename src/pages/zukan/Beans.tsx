import { link } from '../../app/router';
import { Back } from '../../components/parts';
import { Art } from '../../components/Art';
import { GenreIcon } from '../../components/icons';
import { artOf } from '../../collection/art';
import { BEANS, BEAN_TIERS, SERIES_NAME } from '../../collection/data';
import { comboKey } from '../../progress/collection';
import { GENRES, RETIRED } from '../../puzzles/registry';
import { ROASTS, ROAST_LABEL } from '../../puzzles/types';
import { useCollection, useUnseen } from './hooks';

export function Beans() {
  const state = useCollection();
  const unseen = useUnseen(state);
  return (
    <div class="page">
      <Back to="zukan">旅のノートに戻る</Back>
      <h1 class="page-title">{SERIES_NAME.beans}</h1>
      <p class="lead">
        パズルと難しさの組み合わせごとに、初めて解いた問題が {BEAN_TIERS.map((t) => `${t} 問`).join('・')}になると 1 枚ずつ加わります。
        推理パズルとひらめき問題は、今のところどの難しさも 20 問に届いていないので、20 問の段階は問題を追加しながら開放していきます。
      </p>
      {GENRES.map((g) => (
        <section key={g.id} class="section">
          <h2 class="with-icon"><GenreIcon genre={g.id} />{g.name}</h2>
          {ROASTS.map((r) => {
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
      {RETIRED.map((g) => {
        const mine = BEANS.filter((b) => b.genre === g.id && state.owned.has(b.id));
        if (!mine.length) return null;
        return (
          <section key={g.id} class="section">
            <h2 class="with-icon"><GenreIcon genre={g.id} />{g.name}</h2>
            <p class="lead">{g.note}手に入れた豆は、そのまま残ります。</p>
            <div class="zukan-grid three">
              {mine.map((b) => (
                <a key={b.id} class="zcard" href={link(`zukan/card/${b.id}`)}>
                  <Art markup={artOf(b.id)} label={b.name} />
                  <span class="zname">{b.name}{unseen.has(b.id) && <span class="new">新</span>}</span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
