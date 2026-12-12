import { useData } from '../store/store';
import { link } from '../app/router';
import { GENRES, dailyPuzzleId, genreOfPuzzle } from '../puzzles/registry';
import { RoastBadge, StampCardView } from '../components/parts';
import { GenreIcon } from '../components/icons';
import { cardState, stamps } from '../progress/rules';
import { todayString } from '../lib/date';
import { collectionState } from '../progress/collection';
import { JourneyCard } from '../components/JourneyCard';

export function Home() {
  const d = useData();
  const today = todayString();
  const dailyId = dailyPuzzleId(today);
  const dailyMeta = genreOfPuzzle(dailyId)?.meta(dailyId);
  const dailyDone = d.solves.some((s) => s.daily && s.date === today);
  const all = stamps(d.solves);
  const card = cardState(all);
  const coll = collectionState(all, d.journey);

  return (
    <div class="page home">
      <h1 class="sr-only">Logic Cafe トップ</h1>
      <p class="tagline">謎を解いて、世界のカフェをめぐる旅へ。</p>
      <section class="section journey-section">
        <div class="section-head">
          <h2>今いる街</h2>
          <a class="more" href={link('zukan')}>地図を開く ›</a>
        </div>
        <JourneyCard coll={coll} stampsOnCard={card.current.length} />
      </section>

      <section class="section">
        <h2>パズルを選ぶ</h2>
        <div class="menu-grid">
          {GENRES.map((g) => (
            <a key={g.id} class="card card-link genre" href={link(`menu/${g.id}`)}>
              <span class="genre-badge"><GenreIcon genre={g.id} /></span>
              <span class="genre-body">
                <h3>
                  {g.name}
                  <span class="chev" aria-hidden="true">›</span>
                </h3>
                <p>{g.description}</p>
              </span>
            </a>
          ))}
        </div>
      </section>

      <section class="section">
        <h2>本日のおすすめの問題</h2>
        {dailyMeta && (
          <div class="card daily">
            <span class="kicker with-icon">
              {genreOfPuzzle(dailyId) && <GenreIcon genre={genreOfPuzzle(dailyId)!.id} />}
              {genreOfPuzzle(dailyId)?.name}
            </span>
            <h3>{dailyMeta.title}</h3>
            <div class="row">
              <RoastBadge roast={dailyMeta.roast} />
              <span class="lead">目安 {dailyMeta.estMinutes} 分</span>
            </div>
            {dailyDone ? (
              <p class="done">本日のおすすめの問題は解き終わりました。また明日どうぞ。</p>
            ) : (
              <div class="row">
                <a class="btn" href={link('daily')}>解いてみる</a>
              </div>
            )}
          </div>
        )}
      </section>

      <section class="section">
        <div class="section-head">
          <h2>スタンプカード</h2>
          <a class="more" href={link('stamps')}>すべて見る ›</a>
        </div>
        <a class="stampcard-link" href={link('stamps')}>
          <StampCardView stamps={card.current} number={card.completed + 1} />
        </a>
        <p class="lead" style={{ marginTop: '10px' }}>
          これまでに押したスタンプ {all.length} 個
          {card.completed > 0 && `・埋まったカード ${card.completed} 枚`}
        </p>
      </section>

    </div>
  );
}
