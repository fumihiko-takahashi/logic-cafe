import { useData } from '../store/store';
import { Back, StampCardView } from '../components/parts';
import { cardState, stamps } from '../progress/rules';
import { formatJaDate } from '../lib/date';

export function Stamps() {
  const d = useData();
  const all = stamps(d.solves);
  const card = cardState(all);

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">スタンプカード</h1>
      <p class="lead">
        1 問解くごとにスタンプを 1 つ。金色は本日のおすすめの問題で押したものです。10 個で 1 枚が埋まり、下に並んでいきます。
      </p>

      <section class="section">
        <h2>今のスタンプカード</h2>
        <StampCardView stamps={card.current} number={card.completed + 1} />
      </section>

      <section class="section">
        <h2>埋まったスタンプカード</h2>
        {card.filled.length === 0 ? (
          <p class="lead">まだ埋まったスタンプカードはありません。最初の 1 枚が埋まると、ここに並びます。</p>
        ) : (
          <div class="list">
            {[...card.filled].reverse().map((c, i) => {
              const n = card.filled.length - i;
              return (
                <div key={n}>
                  <StampCardView stamps={c} number={n} />
                  <p class="lead" style={{ marginTop: '6px' }}>
                    {formatJaDate(c[0].date)} 〜 {formatJaDate(c[c.length - 1].date)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
