import { useData } from '../store/store';
import { Back, StampCardView } from '../components/parts';
import { cardState, stamps } from '../progress/rules';
import { StampDeck } from '../components/StampDeck';

export function Stamps() {
  const d = useData();
  const all = stamps(d.solves);
  const card = cardState(all);

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">スタンプカード</h1>
      <p class="lead">
        1 問解くごとにスタンプを 1 つ。金色は本日のおすすめの問題で押したものです。10 個で 1 枚が埋まり、下に重なっていきます。
      </p>

      <section class="section">
        <h2>今のスタンプカード</h2>
        <StampCardView stamps={card.current} number={card.completed + 1} />
      </section>

      <section class="section">
        <h2>埋まったスタンプカード</h2>
        {card.filled.length === 0 ? (
          <p class="lead">まだ埋まったスタンプカードはありません。最初の 1 枚が埋まると、ここに重なっていきます。</p>
        ) : (
          <StampDeck cards={card.filled} />
        )}
      </section>
    </div>
  );
}
