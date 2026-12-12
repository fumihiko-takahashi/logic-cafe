import { useData, isSolved } from '../store/store';
import { link, navigate } from '../app/router';
import { getGenre } from '../puzzles/registry';
import { deductionList } from '../puzzles/deduction';
import { nanpureId, NANPURE_ROAST_NOTE } from '../puzzles/nanpure';
import { Back, RoastBadge } from '../components/parts';
import { ROASTS, type PuzzleMeta } from '../puzzles/types';
import { NotFound } from './NotFound';
import type { SaveData } from '../store/storage';

function Status({ d, m }: { d: SaveData; m: PuzzleMeta }) {
  if (isSolved(d, m.id)) return <span class="status solved">☕ いただきました</span>;
  if (d.inProgress[m.id]) return <span class="status">途中から</span>;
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

export function Menu({ genre }: { genre: string }) {
  const d = useData();
  const g = getGenre(genre);
  if (!g) return <NotFound />;

  return (
    <div class="page">
      <Back>店内に戻る</Back>
      <h1 class="page-title">{g.name}</h1>
      <p class="lead">{g.description}</p>

      {g.id === 'deduction' &&
        ROASTS.map((r) => (
          <section class="section" key={r}>
            <h2><RoastBadge roast={r} /></h2>
            <div class="list">
              {deductionList(r).map((m) => <Item key={m.id} d={d} m={m} />)}
            </div>
          </section>
        ))}

      {g.id === 'nanpure' && (
        <>
          <section class="section">
            <h2>新しい一枚を淹れる</h2>
            <div class="list">
              {ROASTS.map((r) => (
                <button
                  key={r}
                  class="card card-link item"
                  style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                  onClick={() => navigate(`play/${nanpureId(r, Math.floor(Math.random() * 1e9))}`)}
                >
                  <span>
                    <RoastBadge roast={r} />
                    <br />
                    <span class="meta">{NANPURE_ROAST_NOTE[r]}</span>
                  </span>
                  <span class="status">淹れる</span>
                </button>
              ))}
            </div>
          </section>
          <NanpureInProgress d={d} />
        </>
      )}
    </div>
  );
}

function NanpureInProgress({ d }: { d: SaveData }) {
  const g = getGenre('nanpure')!;
  const ids = Object.keys(d.inProgress).filter((id) => id.startsWith('nanpure-'));
  if (ids.length === 0) return null;
  return (
    <section class="section">
      <h2>途中の盤面</h2>
      <div class="list">
        {ids.map((id) => {
          const m = g.meta(id);
          return m ? <Item key={id} d={d} m={m} /> : null;
        })}
      </div>
    </section>
  );
}
