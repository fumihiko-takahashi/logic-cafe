import { useData } from '../store/store';
import { link, navigate } from '../app/router';
import { getGenre } from '../puzzles/registry';
import { Back, RoastBadge, tiltOf } from '../components/parts';
import { GenreIcon, StampMark } from '../components/icons';
import { ROASTS, type Genre, type PuzzleMeta } from '../puzzles/types';
import { NotFound } from './NotFound';
import type { SaveData, SolveRecord } from '../store/storage';

/** 消印を押すのは、ヒントを使わずに解けたときだけ */
const unaided = (s: SolveRecord) => s.hintsUsed === 0;

function Status({ d, m }: { d: SaveData; m: PuzzleMeta }) {
  const solve = d.solves.find((s) => s.puzzleId === m.id && unaided(s));
  if (solve) {
    // ヒントなしで解いた問題には、スタンプカードと同じ消印を押す（最初にヒントなしで解いたときのもの）
    return (
      <span class={`solved-mark stamp${solve.daily ? ' gold' : ''}`}>
        <span class="stamp-ink" style={{ transform: `rotate(${tiltOf(m.id)}deg)` }}>
          <StampMark genre={solve.genre} date={solve.date} />
        </span>
        <span class="sr-only">解きました</span>
      </span>
    );
  }
  if (d.inProgress[m.id]) return <span class="status">途中から</span>;
  if (d.solves.some((s) => s.puzzleId === m.id)) return <span class="status">ヒントで解いた</span>;
  return <span class="status">目安 {m.estMinutes} 分</span>;
}

function Item({ d, m }: { d: SaveData; m: PuzzleMeta }) {
  return (
    <a class="card card-link item" href={link(`play/${m.id}`)}>
      <span>
        <span class="name">{m.title}</span>
        <br />
        <RoastBadge roast={m.roast} />
      </span>
      <Status d={d} m={m} />
    </a>
  );
}

/** その難しさの消印。一度でもヒントなしで解いていれば、最初にヒントなしで解いたときの消印を押す */
function SolvedMark({ id, solve }: { id: string; solve: SolveRecord }) {
  return (
    <span class={`solved-mark stamp${solve.daily ? ' gold' : ''}`}>
      <span class="stamp-ink" style={{ transform: `rotate(${tiltOf(id)}deg)` }}>
        <StampMark genre={solve.genre} date={solve.date} />
      </span>
      <span class="sr-only">クリアしました</span>
    </span>
  );
}

function Generator({ d, g }: { d: SaveData; g: Genre }) {
  const gen = g.generator!;
  return (
    <section class="section">
      <h2>{gen.title}</h2>
      <div class="list">
        {ROASTS.map((r) => {
          // 自動で作った問題を、この難しさで解いた記録（解いた順）
          const cleared = d.solves.filter((s) => s.genre === g.id && s.roast === r && gen.isGenerated(s.puzzleId));
          const firstUnaided = cleared.find(unaided);
          return (
            <button
              key={r}
              class="card card-link item"
              style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
              onClick={() => navigate(`play/${gen.newId(r, Math.floor(Math.random() * 1e9))}`)}
            >
              <span>
                <RoastBadge roast={r} />
                <br />
                <span class="meta">{gen.note[r]}</span>
                {cleared.length > 0 && (
                  <>
                    <br />
                    <span class="clear-count">クリア {cleared.length} 回</span>
                  </>
                )}
              </span>
              <span class="gen-side">
                <span class="status">はじめる ›</span>
                {firstUnaided && <SolvedMark id={`${g.id}-${r}`} solve={firstUnaided} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function InProgress({ d, g }: { d: SaveData; g: Genre }) {
  const ids = Object.keys(d.inProgress).filter((id) => g.generator?.isGenerated(id));
  if (ids.length === 0) return null;
  return (
    <section class="section">
      <h2>途中の問題</h2>
      <div class="list">
        {ids.map((id) => {
          const m = g.meta(id);
          return m ? <Item key={id} d={d} m={m} /> : null;
        })}
      </div>
    </section>
  );
}

export function Menu({ genre }: { genre: string }) {
  const d = useData();
  const g = getGenre(genre);
  if (!g) return <NotFound />;

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title title-with-badge">
        <span class="genre-badge"><GenreIcon genre={g.id} /></span>
        {g.name}
      </h1>
      <p class="lead">{g.description}</p>

      {g.list &&
        ROASTS.map((r) => (
          <section class="section" key={r}>
            <h2>
              {g.listTitle && <span style={{ marginRight: '10px' }}>{g.listTitle}</span>}
              <RoastBadge roast={r} />
            </h2>
            <div class="list">
              {g.list!(r).map((m) => <Item key={m.id} d={d} m={m} />)}
            </div>
          </section>
        ))}

      {g.generator && (
        <>
          <Generator d={d} g={g} />
          <InProgress d={d} g={g} />
        </>
      )}
    </div>
  );
}
