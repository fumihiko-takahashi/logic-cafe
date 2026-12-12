import { useData } from '../store/store';
import { link } from '../app/router';
import { GENRES, UPCOMING, dailyPuzzleId, genreOfPuzzle } from '../puzzles/registry';
import { RoastBadge, StampCardView } from '../components/parts';
import { cardState, stamps } from '../progress/rules';
import { todayString } from '../lib/date';

export function Home() {
  const d = useData();
  const today = todayString();
  const dailyId = dailyPuzzleId(today);
  const dailyMeta = genreOfPuzzle(dailyId)?.meta(dailyId);
  const dailyDone = d.solves.some((s) => s.daily && s.date === today);
  const all = stamps(d.solves);
  const card = cardState(all);

  return (
    <div class="page">
      <section class="section">
        <h2>本日のブレンド</h2>
        {dailyMeta && (
          <div class="card daily">
            <span class="kicker">{genreOfPuzzle(dailyId)?.name}</span>
            <h3>{dailyMeta.title}</h3>
            <div class="row">
              <RoastBadge roast={dailyMeta.roast} />
              <span class="lead">目安 {dailyMeta.estMinutes} 分</span>
            </div>
            {dailyDone ? (
              <p class="done">本日のブレンドはいただきました。また明日どうぞ。</p>
            ) : (
              <div class="row">
                <a class="btn" href={link('daily')}>いただく</a>
              </div>
            )}
          </div>
        )}
      </section>

      <section class="section">
        <h2>メニュー</h2>
        <div class="menu-grid">
          {GENRES.map((g) => (
            <a key={g.id} class="card card-link genre" href={link(`menu/${g.id}`)}>
              <h3>{g.name}</h3>
              <p>{g.description}</p>
            </a>
          ))}
          {UPCOMING.map((g) => (
            <div key={g.name} class="card genre soon" aria-disabled="true">
              <span class="tag">近日お出しします</span>
              <h3>{g.name}</h3>
              <p>{g.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section class="section">
        <a href={link('stamps')} style={{ textDecoration: 'none' }} aria-label="スタンプカードを見る">
          <StampCardView stamps={card.current} number={card.completed + 1} />
        </a>
        <p class="lead" style={{ marginTop: '8px' }}>
          これまでに押したスタンプ {all.length} 個
          {card.completed > 0 && `・埋まったカード ${card.completed} 枚`}
        </p>
      </section>
    </div>
  );
}
