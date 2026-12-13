import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import './flip.css';
import { generate, isClear, minSolution, press, SIZE } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const EST: Record<Roast, number> = { light: 3, medium: 8, dark: 15 };

const NOTE: Record<Roast, string> = {
  light: '4×4。最少 4〜6 回。押す順番は関係ないので、押すマスの組み合わせを考えます。',
  medium: '5×5。最少 8〜12 回。上の段から順にそろえていく考え方が役に立ちます。',
  dark: '6×6。最少 12〜18 回。どのマスを押すかを、一つずつ絞り込みます。',
};

const ids = seededId('flip');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'flip', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

/** board：1 = 暗い面。marks：押す予定の印 */
interface State {
  board: number[];
  marks: number[];
  presses: number;
  hints: number;
}

const isBits = (v: unknown, N: number) => Array.isArray(v) && v.length === N && v.every((x) => x === 0 || x === 1);
const isState = (v: unknown, n: number): v is State => {
  const s = v as State | null;
  return (
    !!s && typeof s === 'object' && isBits(s.board, n * n) && isBits(s.marks, n * n) &&
    Number.isInteger(s.presses) && s.presses >= 0 && Number.isInteger(s.hints) && s.hints >= 0 &&
    minSolution(n, s.board) !== null
  );
};

interface Hint { stage: 1 | 2; cell: number; text: string }
type Tool = 'press' | 'mark';
type Snap = Pick<State, 'board' | 'marks' | 'presses'>;

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n, start, min } = puzzle;
  const N = n * n;

  const empty: State = { board: start, marks: new Array<number>(N).fill(0), presses: 0, hints: 0 };
  const [st, setSt] = useState<State>(isState(saved, n) ? saved : empty);
  const [tool, setTool] = useState<Tool>('press');
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);

  const snap = (s: State): Snap => ({ board: s.board, marks: s.marks, presses: s.presses });
  const at = (c: number) => `${Math.floor(c / n) + 1} 行 ${(c % n) + 1} 列`;

  const finish = (next: State) => {
    onSave(next);
    if (isClear(next.board)) {
      const used = next.presses;
      onSolved({
        hintsUsed: next.hints,
        explanation:
          `${used} 回で、すべてのマスが無地になりました。この盤面の最少は ${min} 回です` +
          (used === min ? '。最少の回数でそろえられました。' : '。') +
          '同じマスを 2 回押すと元に戻り、押す順番も結果に影響しません。そのため、答えは「どのマスを奇数回押すか」の組み合わせだけで決まります。',
      });
    }
  };

  const commit = (next: State, from: State = st) => {
    setPast((h) => [...h.slice(-300), snap(from)]);
    setFuture([]);
    setSt(next);
    setHint(null);
    finish(next);
  };

  const act = (c: number, t: Tool = tool) => {
    if (solved || c < 0 || c >= N) return;
    if (t === 'mark') {
      const marks = st.marks.slice();
      marks[c] ^= 1;
      commit({ ...st, marks });
      setSaid(`${at(c)}の印を${marks[c] ? 'つけました' : '外しました'}`);
      return;
    }
    const board = press(n, st.board, c);
    const marks = st.marks.slice();
    marks[c] = 0;
    commit({ ...st, board, marks, presses: st.presses + 1 });
    setSaid(`${at(c)}を押しました。色つきの面は残り ${board.reduce((a, b) => a + b, 0)} マスです`);
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [snap(st), ...f]);
    const prev = { ...st, ...past[past.length - 1] };
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setHint(null);
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, snap(st)]);
    const next = { ...st, ...future[0] };
    setFuture(future.slice(1));
    setSt(next);
    setHint(null);
    finish(next);
  };

  const onClick = (ev: MouseEvent) => {
    const el = (ev.target as Element).closest('[data-i]');
    if (!el) return;
    const c = Number(el.getAttribute('data-i'));
    setCursor(c);
    setFocused(false);
    act(c);
  };

  // ---------- ヒント ----------
  const remaining = useMemo(() => minSolution(n, st.board) ?? [], [st.board]);
  const askHint = () => {
    if (solved || !remaining.length) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2) {
      const board = press(n, st.board, hint.cell);
      const marks = st.marks.slice();
      marks[hint.cell] = 0;
      commit({ ...st, board, marks, presses: st.presses + 1 }, st);
      return;
    }
    const m = remaining.length;
    const first = st.hints === 0 ? '押す順番は関係ありません。同じマスを 2 回押すと元に戻ります。したがって、押すマスの組み合わせだけを考えれば大丈夫です。' : '';
    const text = `${first}いまの盤面からは、最少であと ${m} 回でそろえられます。`;
    setHint({ stage: 1, cell: remaining[0], text });
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  // ---------- キーボード ----------
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    setFocused(true);
    const r = Math.floor(cursor / n), c = cursor % n;
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (ev.key in d) {
      const nr = Math.min(n - 1, Math.max(0, r + d[ev.key][0]));
      const nc = Math.min(n - 1, Math.max(0, c + d[ev.key][1]));
      const next = nr * n + nc;
      setCursor(next);
      setSaid(`${at(next)}、${st.board[next] ? '色つきの面' : '無地の面'}${st.marks[next] ? '、印あり' : ''}`);
    } else if (ev.key === ' ' || ev.key === 'Enter') act(cursor);
    else if (ev.key === 'm' || ev.key === 'M') setTool((t) => (t === 'press' ? 'mark' : 'press'));
    else if (ev.key === 'z' || ev.key === 'Z') undo();
    else return;
    ev.preventDefault();
  };

  const dark = st.board.reduce((a, b) => a + b, 0);

  return (
    <div>
      <p class="flip-count">
        押した <b>{st.presses}</b> 回 ・ 色つき <b>{dark}</b> マス
      </p>
      <div
        ref={boardRef}
        class={`flip-board${focused ? ' kbd' : ''}${solved ? ' solved' : ''}`}
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        role="group"
        aria-label={`裏返しの盤面（${n}×${n}）`}
        aria-describedby="flip-keys"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        {st.board.map((v, c) => (
          <div key={c} data-i={c} class={`flip-tile${v ? ' dark' : ''}${hint?.stage === 2 && hint.cell === c ? ' hint' : ''}${c === cursor ? ' cursor' : ''}`}>
            <div class="flip-card">
              <div class="flip-face front" />
              <div class="flip-face back" />
            </div>
            {st.marks[c] ? <span class="flip-mark" /> : null}
          </div>
        ))}
      </div>
      <p id="flip-keys" class="sr-only">
        矢印キーでマスを移動し、スペースキーまたはエンターキーで押します。M キーで「押す」と「印」を切り替え、Z キーで元に戻します。色つきの面と無地の面があり、すべて無地の面にすると完成です。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="tools">
            <button aria-pressed={tool === 'press'} onClick={() => setTool('press')}>押す</button>
            <button aria-pressed={tool === 'mark'} onClick={() => setTool('mark')}>印</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? 'そのマスを押す' : 'ヒント'}
            </HintGate>
            <StartOver
              disabled={!past.length && st.presses === 0 && !st.marks.some(Boolean)}
              onConfirm={() => commit({ ...empty, hints: st.hints }, st)}
            />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : `光っているマスは、最少の押し方に含まれます（${at(hint.cell)}）。`}
            </p>
          )}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>マスを押すと、そのマスと上下左右のマスが、無地の面と色つきの面で入れ替わります。</li>
              <li>すべてのマスを無地の面にすると完成です。</li>
              <li>押す順番は関係なく、同じマスを 2 回押すと元に戻ります。押すマスの組み合わせを考えましょう。</li>
              <li>「印」に切り替えてタップすると、押す予定のマスに小さな丸をつけられます（答えには影響しません）。</li>
              <li>キーボードでは、矢印キーで移動、スペースかエンターで押します。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const flipGenre: Genre = {
  id: 'flip',
  name: '裏返し',
  short: '色をそろえる',
  description: 'マスを押すと、そのマスと上下左右のマスが裏返ります。すべてのマスを無地の面にそろえます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
