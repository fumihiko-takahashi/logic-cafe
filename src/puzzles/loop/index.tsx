import { useMemo, useRef, useState } from 'preact/hooks';
import { edgePos, generate, isLoopSolution, layout, nextStep, SIZE, type Step } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const EST: Record<Roast, number> = { light: 4, medium: 10, dark: 20 };

const NOTE: Record<Roast, string> = {
  light: '5×5。数字のまわりから、線を一本ずつ確実に決めていけます。',
  medium: '7×7。「ここに線を引いたら？」と試してみる一手が必要なことも。',
  dark: '9×9。試しては戻る、を重ねて 1 本の輪を見つけます。',
};

const ids = seededId('loop');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'loop', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

/** marks：辺ごとに -1 = 何もなし、0 = ×、1 = 線 */
interface State {
  marks: number[];
  hints: number;
  /** 手書きのメモ。1 本ずつ SVG の path（盤面の座標） */
  memo?: string[];
}

const MEMO_MAX = 400;

const isState = (v: unknown, n: number): v is State => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.marks) && s.marks.length === n && s.marks.every((x) => x === -1 || x === 0 || x === 1) && Number.isInteger(s.hints)
    && (s.memo === undefined || (Array.isArray(s.memo) && s.memo.every((d) => typeof d === 'string')));
};

interface Hint {
  stage: 1 | 2;
  edge: number;
  value: 0 | 1;
  text: string;
}

type Tool = 'line' | 'cross' | 'memo';

// 盤面の SVG の寸法（1 マス = U）
const U = 40;
const PAD = 14;

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { rows, cols, clues, solution } = puzzle;
  const L = layout(rows, cols);

  const empty: State = { marks: new Array<number>(L.edges).fill(-1), hints: 0 };
  const [st, setSt] = useState<State>(isState(saved, L.edges) ? saved : empty);
  const [tool, setTool] = useState<Tool>('line');
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  // なぞって線を引いている最中の情報
  const drag = useRef<{ from: State; vertex: number; mode: 1 | -1 | null; moved: boolean; x: number; y: number } | null>(null);
  // 手書きのメモを書いている最中の点（盤面の座標）
  const [ink, setInk] = useState<number[][] | null>(null);
  const memo = st.memo ?? [];

  const finish = (next: State) => {
    onSave(next);
    const lines = next.marks.map((x) => (x === 1 ? 1 : 0));
    if (lines.every((x, e) => x === solution[e])) {
      onSolved({ hintsUsed: next.hints });
      return;
    }
    // 輪が閉じたのに答えと違うときだけ、そっと知らせる
    const closed = isLoopSolution(rows, cols, clues.map(() => null), lines);
    setNotice(closed ? '輪は閉じましたが、数字と合わないところがあるようです。' : '');
  };

  const commit = (next: State, from: State = st) => {
    setPast((h) => [...h.slice(-300), from]);
    setFuture([]);
    setSt(next);
    setHint(null);
    finish(next);
  };

  const countHint = () => {
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  /** 道具に合わせて、辺の印を切り替える */
  const toggle = (e: number, t: Tool = tool) => {
    if (solved || e < 0) return;
    const marks = st.marks.slice();
    marks[e] = t === 'line' ? (marks[e] === 1 ? -1 : 1) : marks[e] === 0 ? -1 : 0;
    commit({ ...st, marks });
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setNotice('');
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [next, ...rest] = future;
    setFuture(rest);
    setSt(next);
    finish(next);
  };

  // ---------- 指やマウスの位置から、点・辺を求める ----------
  const toGrid = (ev: PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const scale = (cols * U + PAD * 2) / r.width;
    return { x: ((ev.clientX - r.left) * scale - PAD) / U, y: ((ev.clientY - r.top) * scale - PAD) / U };
  };
  const nearestEdge = (x: number, y: number): number => {
    const hr = Math.round(y), hc = Math.floor(x);
    const vc = Math.round(x), vr = Math.floor(y);
    const hOk = hr >= 0 && hr <= rows && hc >= 0 && hc < cols;
    const vOk = vc >= 0 && vc <= cols && vr >= 0 && vr < rows;
    const hd = hOk ? Math.abs(y - hr) : Infinity;
    const vd = vOk ? Math.abs(x - vc) : Infinity;
    if (Math.min(hd, vd) > 0.5) return -1;
    return hd <= vd ? hr * cols + hc : L.H + vr * (cols + 1) + vc;
  };
  const vertexAt = (x: number, y: number): number => {
    const r = Math.round(y), c = Math.round(x);
    if (r < 0 || r > rows || c < 0 || c > cols) return -1;
    return Math.hypot(x - c, y - r) < 0.36 ? r * (cols + 1) + c : -1;
  };
  const edgeBetween = (a: number, b: number) => L.vertEdges[a].find((e) => L.edgeVerts[e].includes(b)) ?? -1;

  /** 画面の位置を、SVG の座標（viewBox の単位）にする */
  const toBoard = (ev: PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const scale = (cols * U + PAD * 2) / r.width;
    return [Math.round((ev.clientX - r.left) * scale * 10) / 10, Math.round((ev.clientY - r.top) * scale * 10) / 10];
  };
  /** タップした所に一番近いメモ（10 単位以内）。なければ -1 */
  const memoAt = (x: number, y: number) => {
    let best = -1, bd = 10;
    memo.forEach((d, i) => {
      const nums = d.match(/-?[\d.]+/g)!.map(Number);
      for (let k = 0; k + 1 < nums.length; k += 2) {
        const dd = Math.hypot(nums[k] - x, nums[k + 1] - y);
        if (dd < bd) { bd = dd; best = i; }
      }
    });
    return best;
  };
  /** メモは答えに関係しないので、ヒントや答え合わせには触れずに保存する（戻す・進むは効く） */
  const setMemo = (next: string[]) => {
    const nextSt = { ...st, memo: next };
    setPast((h) => [...h.slice(-300), st]);
    setFuture([]);
    setSt(nextSt);
    onSave(nextSt);
  };

  const onDown = (ev: PointerEvent) => {
    if (solved || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    svgRef.current!.setPointerCapture(ev.pointerId);
    if (tool === 'memo') {
      setInk([toBoard(ev)]);
      return;
    }
    const { x, y } = toGrid(ev);
    drag.current = { from: st, vertex: vertexAt(x, y), mode: null, moved: false, x, y };
  };
  const onMove = (ev: PointerEvent) => {
    if (ink) {
      const pt = toBoard(ev);
      const last = ink[ink.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= 2.5) setInk([...ink, pt]);
      return;
    }
    const d = drag.current;
    if (!d || tool !== 'line') return;
    const { x, y } = toGrid(ev);
    const v = vertexAt(x, y);
    if (v < 0 || v === d.vertex) return;
    if (d.vertex >= 0) {
      const e = edgeBetween(d.vertex, v);
      if (e >= 0) {
        // なぞり始めの辺で、引くか消すかを決める
        d.mode ??= st.marks[e] === 1 ? -1 : 1;
        if (st.marks[e] !== d.mode) {
          const marks = st.marks.slice();
          marks[e] = d.mode;
          setSt({ ...st, marks });
        }
        d.moved = true;
      }
    }
    d.vertex = v;
  };
  const onUp = () => {
    if (ink) {
      const len = ink.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - ink[i - 1][0], p[1] - ink[i - 1][1]) : 0), 0);
      setInk(null);
      if (len < 5) {
        // ほとんど動かさずに離したら、そこにあるメモを消す
        const i = memoAt(ink[0][0], ink[0][1]);
        if (i >= 0) setMemo(memo.filter((_, k) => k !== i));
      } else if (memo.length < MEMO_MAX) {
        setMemo([...memo, 'M' + ink.map((p) => p.join(' ')).join('L')]);
      }
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) commit(st, d.from);
    else toggle(nearestEdge(d.x, d.y));
  };

  // ---------- ヒント ----------
  const askHint = () => {
    if (solved) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2) {
      const marks = st.marks.slice();
      marks[hint.edge] = hint.value;
      commit({ ...st, marks, hints: st.hints + 1 });
      return;
    }
    const wrong = st.marks.findIndex((m, e) => m >= 0 && m !== solution[e]);
    if (wrong >= 0) {
      const value = solution[wrong] as 0 | 1;
      setHint({ stage: 1, edge: wrong, value, text: st.marks[wrong] === 1 ? '引かない方がよい線があるようです。もう一度押すと場所を示します。' : '× をつけた辺に、線が通るところがあるようです。もう一度押すと場所を示します。' });
      countHint();
      return;
    }
    const step = nextStep(rows, cols, clues, st.marks);
    if (!step) return;
    setHint({ stage: 1, edge: step.edge, value: step.value, text: describe(step) });
    countHint();
  };

  const describe = (step: Step): string => {
    const at = (r: number, c: number) => `${r + 1} 行 ${c + 1} 列`;
    switch (step.reason) {
      case 'cell': {
        const c = step.cell!;
        return `${at(Math.floor(c / cols), c % cols)}の「${clues[c]}」のまわりで、決まる辺があります。`;
      }
      case 'vertex': {
        const r = Math.floor(step.vertex! / (cols + 1));
        return `線の行き先が一つに決まる点があります。上から ${r + 1} 本目の横の線のあたりを見てみましょう。`;
      }
      case 'loop':
        return 'そこに線を引くと、小さな輪が閉じてしまう辺があります。輪は全体で 1 本だけです。';
      case 'trial': {
        const pos = edgePos(L, step.edge);
        return `ある辺に線を引いたと仮定して進めると、どこかで矛盾が出ます。${pos.r + 1} 行目のあたりで試してみましょう。`;
      }
    }
  };

  // ---------- キーボード：矢印でマスを動かし、Shift ＋ 矢印でそのマスの辺に印をつける ----------
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    setFocused(true);
    const r = Math.floor(cursor / cols), c = cursor % cols;
    const side: Record<string, number> = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3 };
    if (ev.key in side) {
      if (ev.shiftKey) {
        const e = L.cellEdges[cursor][side[ev.key]];
        toggle(e);
        const after = tool === 'line' ? (st.marks[e] === 1 ? 'なし' : '線') : st.marks[e] === 0 ? 'なし' : '×';
        setSaid(`${r + 1} 行 ${c + 1} 列の${['上', '下', '左', '右'][side[ev.key]]}の辺：${after}`);
      } else {
        const nr = Math.min(rows - 1, Math.max(0, r + (ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0)));
        const nc = Math.min(cols - 1, Math.max(0, c + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0)));
        const next = nr * cols + nc;
        setCursor(next);
        const around = L.cellEdges[next].map((e, k) => `${['上', '下', '左', '右'][k]}${st.marks[e] === 1 ? '線' : st.marks[e] === 0 ? '×' : 'なし'}`).join('、');
        setSaid(`${nr + 1} 行 ${nc + 1} 列、数字${clues[next] ?? 'なし'}。${around}`);
      }
    } else if (ev.key === 'x' || ev.key === 'X') setTool((t) => (t === 'line' ? 'cross' : 'line'));
    else if (ev.key === 'z' || ev.key === 'Z') undo();
    else return;
    ev.preventDefault();
  };

  // ---------- 描画 ----------
  const W = cols * U + PAD * 2;
  const Hh = rows * U + PAD * 2;
  const ends = (e: number) => {
    const [a, b] = L.edgeVerts[e];
    const pt = (v: number) => [PAD + (v % (cols + 1)) * U, PAD + Math.floor(v / (cols + 1)) * U];
    return [...pt(a), ...pt(b)];
  };
  const onCount = (c: number) => L.cellEdges[c].filter((e) => st.marks[e] === 1).length;
  const hintEdge = hint?.stage === 2 ? hint.edge : -1;

  return (
    <div>
      <svg
        ref={svgRef}
        class={`loop-board${tool === 'cross' ? ' cross-mode' : ''}${tool === 'memo' ? ' memo-mode' : ''}`}
        viewBox={`0 0 ${W} ${Hh}`}
        role="group"
        aria-label={`ループの盤面（${rows}×${cols}）`}
        aria-describedby="loop-keys"
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { setInk(null); onUp(); }}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        <rect class="loop-paper" x="1" y="1" width={W - 2} height={Hh - 2} rx="4" />
        {!solved && memo.map((d, i) => <path key={`m${i}`} class="loop-memo" d={d} />)}
        {ink && <path class="loop-memo" d={'M' + ink.map((p) => p.join(' ')).join('L')} />}
        {focused && (
          <rect class="loop-cursor" x={PAD + (cursor % cols) * U + 3} y={PAD + Math.floor(cursor / cols) * U + 3} width={U - 6} height={U - 6} rx="3" />
        )}
        {hintEdge >= 0 && (() => {
          const [x1, y1, x2, y2] = ends(hintEdge);
          return <line class="loop-hint" x1={x1} y1={y1} x2={x2} y2={y2} />;
        })()}
        {clues.map((n, c) => {
          if (n == null) return null;
          const k = onCount(c);
          return (
            <text key={c} class={`loop-clue${n > 0 && k === n ? ' ok' : k > n ? ' over' : ''}`} x={PAD + (c % cols) * U + U / 2} y={PAD + Math.floor(c / cols) * U + U / 2}>
              {n}
            </text>
          );
        })}
        {st.marks.map((m, e) => {
          if (m < 0) return null;
          const [x1, y1, x2, y2] = ends(e);
          if (m === 1) return <line key={e} class="loop-line" x1={x1} y1={y1} x2={x2} y2={y2} />;
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, s = 4.5;
          return <path key={e} class="loop-cross" d={`M${mx - s} ${my - s}L${mx + s} ${my + s}M${mx + s} ${my - s}L${mx - s} ${my + s}`} />;
        })}
        {Array.from({ length: (rows + 1) * (cols + 1) }, (_, v) => (
          <circle key={v} class="loop-dot" cx={PAD + (v % (cols + 1)) * U} cy={PAD + Math.floor(v / (cols + 1)) * U} r="2.6" />
        ))}
      </svg>
      <p id="loop-keys" class="sr-only">
        矢印キーでマスを移動し、Shift キーと矢印キーで、そのマスの上下左右の辺に印をつけます。X キーで線と × を切り替え、Z キーで元に戻します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="tools" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <button aria-pressed={tool === 'line'} onClick={() => setTool('line')}>線</button>
            <button aria-pressed={tool === 'cross'} onClick={() => setTool('cross')}>×</button>
            <button aria-pressed={tool === 'memo'} onClick={() => setTool('memo')}>メモ</button>
          </div>
          {tool === 'memo' && (
            <p class="memo-guide">
              指でなぞると、盤面にメモを書けます。書いたメモをタップすると消えます。
              {memo.length > 0 && <button class="link-btn" onClick={() => setMemo([])}>メモを全部消す</button>}
            </p>
          )}
          <div class="tools" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value ? '線を引く' : '× をつける') : 'ヒント'}
            </button>
            <StartOver disabled={!(st.marks.some((m) => m >= 0) || memo.length > 0)} onConfirm={() => commit({ ...st, marks: empty.marks, memo: [] })} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value ? '光っている辺に線が通ります。' : '光っている辺には線が通りません。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>点と点を縦か横の線でつなぎ、全体で 1 本の輪を作ります。</li>
              <li>線は途中で枝分かれしたり、交差したりしません。</li>
              <li>マスの数字は、そのマスの 4 辺のうち線が通る数です。数字のないマスはいくつでもかまいません。</li>
              <li>辺をタップすると線、点から点へなぞると続けて引けます。線が通らないと分かった辺には × をつけておくと便利です。</li>
              <li>「メモ」を選ぶと、盤面に指で自由に書きこめます。メモは答え合わせには関係しません。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const loopGenre: Genre = {
  id: 'loop',
  name: 'ループ',
  short: '1 本の輪を描く',
  description: '点と点を線でつないで、1 本の輪を作ります。マスの数字は、そのマスのまわりを通る線の数。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
