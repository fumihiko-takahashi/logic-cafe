import { useEffect, useState } from 'preact/hooks';
import { clearProgress, getData, isSolved, markSeen, recordSolve, saveProgress, useData } from '../store/store';
import { link, navigate } from '../app/router';
import { genreOfPuzzle, nextPuzzleId } from '../puzzles/registry';
import { Back, RoastBadge, StampSlot } from '../components/parts';
import { GenreIcon, MemoIcon } from '../components/icons';
import { STAMPS_PER_CARD, stamps } from '../progress/rules';
import type { Genre, PuzzleMeta, SolvedResult } from '../puzzles/types';
import { NotFound } from './NotFound';
import { MemoPad } from '../components/MemoPad';
import { SteamCup } from '../components/SteamCup';
import { saveMemo } from '../store/memo';
import { useProgress } from '../progress/useProgress';
import { SERIES_NAME, cardName, seriesOf } from '../collection/data';
import { playCup, playPage } from '../lib/sound';

interface Done extends SolvedResult {
  stamped: boolean;
}

export function Play({ id, daily = false }: { id: string; daily?: boolean }) {
  const genre = genreOfPuzzle(id);
  const meta = genre?.meta(id);
  if (!genre || !meta) return <NotFound />;
  return <PlayPuzzle id={id} daily={daily} genre={genre} meta={meta} />;
}

function PlayPuzzle({ id, daily, genre, meta }: { id: string; daily: boolean; genre: Genre; meta: PuzzleMeta }) {
  const d = useData();
  const [done, setDone] = useState<Done | null>(null);
  const [memo, setMemo] = useState(false);
  /** 「もう一度解く」を押した回数。盤面の部品をこの値ごとに作り直し、最初の状態に戻す */
  const [attempt, setAttempt] = useState(0);
  const solvedBefore = isSolved(d, id);
  const hasStamp = (solves = d.solves) => stamps(solves).some((s) => s.puzzleId === id);
  const stampedBefore = hasStamp();
  // 解き終える前に、ヒントなしで解いたことがあったか（問題一覧の消印はヒントなしで解いたときだけ）
  const [unaidedBefore, setUnaidedBefore] = useState(false);
  // 解き終える前に、この問題のスタンプがあったか（決まりができる前にヒントを使って解いた問題にもある）
  const [hadStamp, setHadStamp] = useState(false);

  const onSolved = (r: SolvedResult) => {
    const had = hasStamp(getData().solves);
    const stamped = !had && r.hintsUsed === 0;
    setHadStamp(had);
    setUnaidedBefore(getData().solves.some((s) => s.puzzleId === id && s.hintsUsed === 0));
    recordSolve({ puzzleId: id, genre: genre.id, roast: meta.roast, hintsUsed: r.hintsUsed, daily });
    setDone({ ...r, stamped });
    saveMemo(id, []); // 解き終えたら、その問題のメモ帳は消す（容量を使わないように）
    playCup();
  };

  const { all, card, coll } = useProgress();
  const latest = all[all.length - 1];
  const filledNow = done?.stamped && card.current.length === 0 && card.completed > 0;
  // 旅のノートに新しく加わったカード（街は行き先を選んだときに見ているので除く）。答え合わせ画面に 1 行ずつ出す
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (!done) return;
    const ids = [...coll.menus, ...coll.beans].map((o) => o.id).filter((cid) => !getData().seenCards.includes(cid));
    setFresh(ids);
    markSeen(ids);
    if (!ids.length) return;
    const t = setTimeout(() => playPage(), 450);
    return () => clearTimeout(t);
  }, [done]);

  const next = () => {
    const nid = nextPuzzleId(genre.id, meta.roast, new Set(getData().solves.map((s) => s.puzzleId)), id);
    navigate(nid ? `play/${nid}` : `menu/${genre.id}`);
  };

  const retry = () => {
    clearProgress(id);
    setDone(null);
    setFresh([]);
    setMemo(false);
    setAttempt((n) => n + 1);
    window.scrollTo({ top: 0 });
  };

  return (
    <div class="page">
      <Back to={daily ? '' : `menu/${genre.id}`}>{daily ? 'トップに戻る' : `${genre.name}の問題一覧へ`}</Back>
      <header class="play-head">
        <span class="lead with-icon">
          <GenreIcon genre={genre.id} />
          {daily ? `本日のおすすめの問題・${genre.name}` : genre.name}
        </span>
        <h1>{meta.title}</h1>
        <div class="row">
          <RoastBadge roast={meta.roast} />
          {solvedBefore && !done && (
            <span class="status solved">
              {stampedBefore ? '解いたことがある問題です（スタンプは初回のみ）' : 'ヒントで解いた問題です（ヒントなしで解くとスタンプ）'}
            </span>
          )}
          <button class="memo-toggle" aria-expanded={memo} onClick={() => setMemo((m) => !m)}>
            <MemoIcon /> メモ帳
          </button>
        </div>
      </header>

      <genre.Play
        key={`${id}:${attempt}`}
        id={id}
        saved={d.inProgress[id]}
        solved={done !== null}
        onSave={(s) => saveProgress(id, s)}
        onSolved={onSolved}
      />

      {done && (
        <section class="card solved" aria-live="polite">
          <div class="solved-head">
            <SteamCup />
            <h2>お見事です</h2>
          </div>
          {done.explanation && <p class="explain">{done.explanation}</p>}
          {done.explanationFigure && <div class="explain-figure">{done.explanationFigure}</div>}
          {done.stamped && latest ? (
            <div class="stamp-line">
              <StampSlot stamp={latest} fresh />
              <span>
                スタンプを押しました。
                {filledNow
                  ? `スタンプカード ${card.completed} 枚目が埋まりました。`
                  : `スタンプカード ${card.completed + 1} 枚目：${card.current.length} / ${STAMPS_PER_CARD}`}
              </span>
            </div>
          ) : done.hintsUsed > 0 && !hadStamp ? (
            <p class="lead">ヒントを使ったので、スタンプと問題一覧の消印はまだです。「もう一度解く」でヒントなしで解くと押されます。</p>
          ) : done.hintsUsed > 0 && !unaidedBefore ? (
            <p class="lead">解き直しのため、スタンプはありません。ヒントなしで解くと、問題一覧に消印が押されます。</p>
          ) : (
            <p class="lead">解き直しのため、スタンプはありません。</p>
          )}
          {fresh.map((cid) => {
            const series = seriesOf(cid);
            return (
              <p key={cid} class="got-card">
                <a href={link(`zukan/card/${cid}`)}>
                  旅のノート（{series ? SERIES_NAME[series] : ''}）に「{cardName(cid)}」が加わりました ›
                </a>
              </p>
            );
          })}
          {done.stamped && coll.tickets > 0 && (
            <p class="got-card">
              <a href={link('zukan/trip')}>スタンプカードが埋まりました。旅のきっぷで次の街を選べます ›</a>
            </p>
          )}
          <div class="row">
            {!daily && <button class="btn" onClick={next}>次の問題へ</button>}
            <button class="btn ghost" onClick={retry}>もう一度解く</button>
            <a class={`btn${daily ? '' : ' ghost'}`} href={link(daily ? '' : `menu/${genre.id}`)}>
              {daily ? 'トップに戻る' : '問題一覧に戻る'}
            </a>
          </div>
        </section>
      )}
      <MemoPad id={id} open={memo} solved={done !== null} onClose={() => setMemo(false)} />
    </div>
  );
}
