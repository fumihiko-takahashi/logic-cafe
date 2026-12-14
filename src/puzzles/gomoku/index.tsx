import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { BLACK, EMPTY, WHITE, generate, playBlack, shortestWin, winningMove, type Board } from './engine';
import './gomoku.css';

const EST: Record<Roast, number> = { light: 3, medium: 7, dark: 12 };

const NOTE: Record<Roast, string> = {
  light: '最短 2 手で勝てます。',
  medium: '最短 3〜4 手。',
  dark: '最短 5〜6 手。四を続ける順番が大切です。',
};

const ids = seededId('gomoku');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'gomoku', title: `詰め五目 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State { moves: number[]; hints: number }

/** 黒の手を順に打った局面（打てない手があれば、そこまで） */
function replay(start: Board, n: number, moves: readonly number[]) {
  let board = start;
  const blocks: number[] = [];
  const ok: number[] = [];
  let won = false;
  for (const m of moves) {
    if (won || board[m] !== EMPTY) break;
    const r = playBlack(board, n, m);
    if (r.kind === 'five') {
      board = board.slice() as Board;
      board[m] = BLACK;
      ok.push(m);
      won = true;
      break;
    }
    if (r.kind !== 'four') break;
    board = r.next;
    blocks.push(r.block);
    ok.push(m);
  }
  return { board, blocks, moves: ok, won };
}

const COLS = 'ABCDEFGHJ';
const pointName = (n: number, i: number) => `${COLS[i % n]}${n - Math.floor(i / n)}`;

/** 勝ち筋を探す手数の上限。四を打つたびに空きが 2 つ減るので、実際には盤の空きが尽きるまで探すのと同じ */
const HORIZON = 40;

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n } = puzzle;
  const [st, setSt] = useState<State>(() => {
    const s = saved as State | null;
    if (!s || typeof s !== 'object' || !Array.isArray(s.moves) || !Number.isInteger(s.hints) || s.hints < 0
      || !s.moves.every((m) => Number.isInteger(m) && m >= 0 && m < n * n)) return { moves: [], hints: 0 };
    // 打てない手のところで切る
    return { moves: replay(puzzle.board, n, s.moves.slice(0, 40)).moves, hints: s.hints };
  });
  const stRef = useRef(st);
  const [future, setFuture] = useState<number[]>([]);
  const [hint, setHint] = useState<{ stage: 1; at: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [bad, setBad] = useState<number | null>(null);
  const [said, setSaid] = useState('');

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;
  const cur = useMemo(() => replay(puzzle.board, n, st.moves), [puzzle, st.moves]);
  /** この局面から、まだ四を続けて勝てるか（勝てないときだけ知らせる） */
  const stuck = useMemo(() => !cur.won && st.moves.length > 0 && shortestWin(cur.board, n, HORIZON) < 0, [cur]);

  const play = (i: number, hintsUsed = S().hints) => {
    if (solved || cur.won) return;
    if (cur.board[i] !== EMPTY) return;
    const r = playBlack(cur.board, n, i);
    setHint(null);
    if (r.kind === 'notFour') {
      setBad(i);
      setNotice(`${pointName(n, i)} では四になりません。黒は、次に五がそろう形（四）を作る手だけを打てます。`);
      setSaid('四になりません');
      return;
    }
    if (r.kind === 'whiteWins') {
      setBad(r.at);
      setNotice(`その手では、白が先に ${pointName(n, r.at)} に打って五をそろえます。白の四を止めながら、四を作りましょう。`);
      setSaid('白に五を作られます');
      return;
    }
    setBad(null);
    setNotice('');
    setFuture([]);
    const moves = [...S().moves, i];
    persist({ moves, hints: hintsUsed });
    if (r.kind === 'five') {
      setSaid('五がそろいました');
      onSolved({
        hintsUsed: hintsUsed,
        explanation: `${moves.length} 手で五がそろいました（最短は ${puzzle.moves} 手）。黒の手：${moves.map((m) => pointName(n, m)).join(' → ')}。`,
      });
    } else {
      setSaid(`${pointName(n, i)} に打ちました。白は ${pointName(n, r.block)} で止めました${r.doubled ? '。止めどころが 2 つあるので、次で五がそろいます' : ''}`);
    }
  };

  const undo = () => {
    if (solved || !S().moves.length) return;
    const last = S().moves[S().moves.length - 1];
    setFuture((f) => [last, ...f]);
    setHint(null); setNotice(''); setBad(null);
    persist({ ...S(), moves: S().moves.slice(0, -1) });
    setSaid('一手戻しました');
  };
  const redo = () => {
    if (solved || !future.length) return;
    const [m, ...rest] = future;
    const k = playBlack(cur.board, n, m).kind;
    if (k !== 'four' && k !== 'five') return;
    setFuture(rest);
    persist({ ...S(), moves: [...S().moves, m] });
    setSaid('一手進めました');
  };
  const startOver = () => {
    setFuture([]); setHint(null); setNotice(''); setBad(null);
    persist({ moves: [], hints: S().hints });
    setSaid('最初からにしました');
  };

  const askHint = () => {
    if (solved || cur.won) return;
    if (stuck) { setNotice('この局面からは、もう勝てません。「戻す」で手を戻してから、ヒントを押してください。'); return; }
    const left = shortestWin(cur.board, n, HORIZON);
    const at = winningMove(cur.board, n, left);
    if (at < 0) return;
    if (hint && hint.at === at) { play(at, S().hints + 1); return; }
    setNotice('');
    setHint({ stage: 1, at });
    persist({ ...S(), hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      if (e.key === 'z' || e.key === 'Z') undo();
      else if (e.key === 'y' || e.key === 'Y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const C = 10; // 1 マスの幅
  const at = (i: number) => ({ x: (i % n) * C + C, y: Math.floor(i / n) * C + C });
  const size = (n + 1) * C;
  const lastBlock = cur.blocks[cur.blocks.length - 1];

  return (
    <div class="gm">
      <p class="gm-status">
        黒の番　・　最短 <b>{puzzle.moves}</b> 手で勝てます　・　打った手 {st.moves.length}
      </p>
      <svg class="gm-board" viewBox={`0 0 ${size} ${size}`} role="group" aria-label="碁盤">
        <rect x="0" y="0" width={size} height={size} class="gm-bg" />
        {Array.from({ length: n }, (_, k) => (
          <g key={k} class="gm-line">
            <line x1={C} y1={C * (k + 1)} x2={C * n} y2={C * (k + 1)} />
            <line x1={C * (k + 1)} y1={C} x2={C * (k + 1)} y2={C * n} />
          </g>
        ))}
        <circle cx={C * ((n + 1) / 2)} cy={C * ((n + 1) / 2)} r="0.9" class="gm-star" />
        {Array.from({ length: n }, (_, k) => (
          <g key={`l${k}`} class="gm-coord" aria-hidden="true">
            <text x={C * (k + 1)} y={C * 0.42} text-anchor="middle">{COLS[k]}</text>
            <text x={C * 0.42} y={C * (k + 1)} dy="0.35em" text-anchor="middle">{n - k}</text>
          </g>
        ))}
        {Array.from({ length: n * n }, (_, i) => {
          const { x, y } = at(i);
          const v = cur.board[i];
          const k = st.moves.indexOf(i);
          return (
            <g key={i} class={`gm-pt${v === EMPTY && !solved ? ' open' : ''}`} role="button" tabIndex={v === EMPTY && !solved ? 0 : -1}
              aria-label={`${pointName(n, i)}、${v === BLACK ? '黒' : v === WHITE ? '白' : '空き'}${hint?.at === i ? '、ヒント' : ''}`}
              onClick={() => v === EMPTY && play(i)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (v === EMPTY) play(i); } }}>
              <rect x={x - C / 2} y={y - C / 2} width={C} height={C} class="gm-hit" />
              {v !== EMPTY && <circle cx={x} cy={y} r={C * 0.44} class={v === BLACK ? 'gm-b' : 'gm-w'} />}
              {k >= 0 && <text x={x} y={y} dy="0.35em" text-anchor="middle" class="gm-no">{k + 1}</text>}
              {i === lastBlock && v === WHITE && <circle cx={x} cy={y} r={C * 0.16} class="gm-last" />}
              {hint?.at === i && <circle cx={x} cy={y} r={C * 0.4} class="gm-hint" />}
              {bad === i && v === EMPTY && <circle cx={x} cy={y} r={C * 0.3} class="gm-bad" />}
            </g>
          );
        })}
      </svg>

      {!solved && (
        <div class="pad">
          <div class="tools gm-tools">
            <button onClick={undo} disabled={!st.moves.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={S().hints} onClick={askHint}>{hint ? 'この手を打つ' : 'ヒント'}</HintGate>
            <StartOver disabled={!st.moves.length} onConfirm={startOver} />
          </div>
          {hint && <p class="hint" role="status"><b>ヒント</b>{`光っている ${pointName(n, hint.at)} に打つと、四を続けて勝てます。もう一度押すと、そこに打ちます。`}</p>}
          {stuck && !notice && <p class="notice" role="status">この局面からは、四を続けても勝てません。「戻す」で手を戻してみましょう。</p>}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>黒の番です。縦・横・斜めのどれかに、黒を 5 つ（以上）並べると勝ちです。</li>
          <li>黒は毎回「四」（次に打てば五がそろう形）を作る手だけを打てます。白は、その四を止める点に打ちます（自動で打ちます）。</li>
          <li>四の止めどころが 2 つできれば（四が 2 つ同時にできる、両端が空いた四など）、白は片方しか止められないので、次の手で勝てます。</li>
          <li>白が止めた石で、白に四ができることがあります。そのときは、白の五を止めながら四を作る手を打たないと、白に先に五をそろえられます。</li>
          <li>最短の手数より多くかかってもかまいません。数字は黒の打った順、白の小さな丸は最後に止めた石です。</li>
          <li>キーボードでは Tab で点を移り、Enter か Space で打ちます。Z で戻す、Y で進む。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const gomokuGenre: Genre = {
  id: 'gomoku',
  name: '詰め五目',
  short: '四を続けて五に',
  description: '黒は毎回「四」を作り、白はそれを止めるだけ。四を続けて、五つ並べる道すじを探します。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
