import { useState } from 'preact/hooks';
import { getData, isSolved, recordSolve, saveProgress, useData } from '../store/store';
import { link, navigate } from '../app/router';
import { genreOfPuzzle, nextPuzzleId } from '../puzzles/registry';
import { Back, RoastBadge, StampSlot } from '../components/parts';
import { cardState, stamps, STAMPS_PER_CARD } from '../progress/rules';
import type { SolvedResult } from '../puzzles/types';
import { NotFound } from './NotFound';

interface Done extends SolvedResult {
  stamped: boolean;
}

export function Play({ id, daily = false }: { id: string; daily?: boolean }) {
  const d = useData();
  const genre = genreOfPuzzle(id);
  const meta = genre?.meta(id);
  const [done, setDone] = useState<Done | null>(null);
  if (!genre || !meta) return <NotFound />;

  const solvedBefore = isSolved(d, id);

  const onSolved = (r: SolvedResult) => {
    const stamped = !isSolved(getData(), id);
    recordSolve({ puzzleId: id, genre: genre.id, roast: meta.roast, hintsUsed: r.hintsUsed, daily });
    setDone({ ...r, stamped });
  };

  const all = stamps(d.solves);
  const card = cardState(all);
  const latest = all[all.length - 1];
  const filledNow = done?.stamped && card.current.length === 0 && card.completed > 0;

  const next = () => {
    const nid = nextPuzzleId(genre.id, meta.roast, new Set(getData().solves.map((s) => s.puzzleId)), id);
    navigate(nid ? `play/${nid}` : `menu/${genre.id}`);
  };

  return (
    <div class="page">
      <Back to={daily ? '' : `menu/${genre.id}`}>{daily ? '店内に戻る' : `${genre.name}のメニューへ`}</Back>
      <header class="play-head">
        <span class="lead">{daily ? `本日のおすすめの問題・${genre.name}` : genre.name}</span>
        <h1>{meta.title}</h1>
        <div class="row">
          <RoastBadge roast={meta.roast} />
          {solvedBefore && !done && <span class="status solved">☕ 一度いただいた問題です（スタンプは初回のみ）</span>}
        </div>
      </header>

      <genre.Play
        key={id}
        id={id}
        saved={d.inProgress[id]}
        solved={done !== null}
        onSave={(s) => saveProgress(id, s)}
        onSolved={onSolved}
      />

      {done && (
        <section class="card solved" aria-live="polite">
          <h2>お見事です</h2>
          {done.stamped && latest ? (
            <div class="stamp-line">
              <StampSlot stamp={latest} fresh />
              <span>
                スタンプを押しました。
                {filledNow
                  ? `スタンプカード No.${card.completed} が埋まりました。`
                  : `カード No.${card.completed + 1}：${card.current.length} / ${STAMPS_PER_CARD}`}
              </span>
            </div>
          ) : (
            <p class="lead">解き直しのため、スタンプはありません。</p>
          )}
          {done.explanation && <p class="explain">{done.explanation}</p>}
          <div class="row">
            {!daily && <button class="btn" onClick={next}>{genre.generator?.isGenerated(id) ? 'もう一枚淹れる' : '次の問題へ'}</button>}
            <a class={`btn${daily ? '' : ' ghost'}`} href={link(daily ? '' : `menu/${genre.id}`)}>
              {daily ? '店内に戻る' : 'メニューに戻る'}
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
