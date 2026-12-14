import { useData } from '../store/store';
import { link } from '../app/router';
import { GENRE_GROUPS, dailyPuzzleId, genreOfPuzzle } from '../puzzles/registry';
import { RoastBadge, StampCardView } from '../components/parts';
import { GenreIcon } from '../components/icons';
import { todayString } from '../lib/date';
import { useProgress } from '../progress/useProgress';
import { genreProgress } from '../progress/collection';
import { JourneyCard } from '../components/JourneyCard';
import { Ticket } from '../components/Ticket';

export function Home() {
  const d = useData();
  const today = todayString();
  const dailyId = dailyPuzzleId(today);
  const dailyGenre = genreOfPuzzle(dailyId);
  const dailyMeta = dailyGenre?.meta(dailyId);
  const dailyDone = d.solves.some((s) => s.daily && s.date === today);
  const { all, card, coll } = useProgress();

  return (
    <div class="page home">
      <h1 class="sr-only">Logic Cafe Travel トップ</h1>
      <p class="tagline">謎を解いて、世界のカフェをめぐる旅へ。</p>
      {/* 広い画面では 2 列（左：今いる街・スタンプカード、右：パズル）。並び順は狭い画面と同じまま、CSS の grid で置き場所だけ変える */}
      <section class="section journey-section">
        <div class="section-head">
          <h2>今いる街</h2>
          <a class="more" href={link('zukan')}>旅のノート ›</a>
        </div>
        <JourneyCard coll={coll} stampsOnCard={card.current.length} />
        <Ticket coll={coll} />
      </section>

      <section class="section puzzles-section">
        <h2>パズルを選ぶ</h2>
        {GENRE_GROUPS.map((grp) => (
          <div key={grp.name} class="genre-group">
            <h3 class="genre-group-name">{grp.name}</h3>
            <div class="genre-tiles">
              {grp.genres.map((g) => {
                const pct = genreProgress(g, coll.solvedBy);
                return (
                <a key={g.id} class="card card-link genre-tile" href={link(`menu/${g.id}`)}
                  aria-label={pct ? `${g.name}、${g.short}、${pct}% 解きました` : undefined}>
                  <span class="genre-side">
                    <span class="genre-badge"><GenreIcon genre={g.id} /></span>
                    {pct > 0 && <span class={`genre-pct${pct === 100 ? ' full' : ''}`} aria-hidden="true">{pct}%</span>}
                  </span>
                  <span class="genre-tile-body">
                    <span class="genre-name">{g.name}</span>
                    <span class="genre-short">{g.short}</span>
                  </span>
                </a>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section class="section daily-section">
        <h2>本日のおすすめの問題</h2>
        {dailyMeta && (
          <div class="card daily">
            <span class="kicker with-icon">
              {dailyGenre && <GenreIcon genre={dailyGenre.id} />}
              {dailyGenre?.name}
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

      <section class="section stamps-section">
        <div class="section-head">
          <h2>スタンプカード</h2>
          <a class="more" href={link('stamps')}>すべて見る ›</a>
        </div>
        <a class="stampcard-link" href={link('stamps')}>
          <StampCardView stamps={card.current} number={card.completed + 1} />
        </a>
        <p class="lead stamps-total">
          これまでに押したスタンプ {all.length} 個
          {card.completed > 0 && `・埋まったスタンプカード ${card.completed} 枚`}
        </p>
      </section>
    </div>
  );
}
