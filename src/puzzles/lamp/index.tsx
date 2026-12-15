import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { conflicts, generate, lampClashes, isSolved, keepFixed, litCells, nextStep, readFixed, SIZE, topoOf, type Step } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './lamp.css';

const EST: Record<Roast, number> = { light: 4, medium: 10, dark: 18 };

const NOTE: Record<Roast, string> = {
  light: '7×7。数字のまわりから、置ける場所を一つずつ確かめていけます。',
  medium: '10×10。数字が少なめ。「このマスを照らせるのはここだけ」を見つけていきます。',
  dark: '10×10。「ここに置くとしたら？」と仮定して、矛盾を探す一手が必要です。',
};

const ids = seededId('lamp');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'lamp', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

/** marks：マスごとに 0 = 何もなし、1 = 照明、2 = ・（置かない） */
interface State {
  marks: number[];
  hints: number;
  /** ヒントで確定したマス（印が答えと同じで、変えられない） */
  fixed: number[];
}

/** 保存データを読む。古い保存（fixed なし）は fixed を空として読む。fixed がおかしければ捨てる */
const readState = (v: unknown, wall: boolean[], solution: ArrayLike<number>): State | null => {
  const s = v as Partial<State> | null;
  if (
    !s || typeof s !== 'object' || !Array.isArray(s.marks) || s.marks.length !== wall.length ||
    !s.marks.every((x, i) => (x === 0 || x === 1 || x === 2) && !(wall[i] && x !== 0)) || !Number.isInteger(s.hints) || (s.hints as number) < 0
  ) return null;
  return { marks: s.marks, hints: s.hints as number, fixed: readFixed(s.fixed, s.marks, solution) ?? [] };
};

const FIXED_NOTICE = 'ヒントで確定したところは変えられません。';

interface Hint {
  stage: 1 | 2;
  cell: number;
  /** 0 = 印を消す */
  value: 0 | 1 | 2;
  text: string;
  wall?: number;
  target?: number;
}

type Tool = 'light' | 'dot';

const U = 40;
const PAD = 6;

export function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n, wall, clues, solution } = puzzle;
  const T = useMemo(() => topoOf(puzzle), [puzzle]);

  const empty: State = { marks: new Array<number>(n * n).fill(0), hints: 0, fixed: [] };
  const [st, setSt] = useState<State>(() => readState(saved, wall, solution) ?? empty);
  const [tool, setTool] = useState<Tool>('light');
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ from: State; marks: number[]; mode: 'add' | 'remove'; tool: Tool; moved: boolean; last: number } | null>(null);

  const at = (c: number) => `${Math.floor(c / n) + 1} 行 ${(c % n) + 1} 列`;

  const finish = (next: State) => {
    onSave(next);
    if (isSolved(puzzle, next.marks)) {
      onSolved({ hintsUsed: next.hints, explanation: explain() });
      return;
    }
    const lit = litCells(T, next.marks);
    if (conflicts(T, next.marks).length) setNotice('照らし合っている照明があります（色が変わっています）。');
    else if (T.whites.every((c) => lit[c])) setNotice('すべて照らされましたが、数字と合わないところがあるようです。');
    else setNotice('');
  };

  const explain = (): string => {
    const first = nextStep(puzzle, new Array<number>(n * n).fill(0));
    const lead = first ? `たとえば、${describe(first)}` : '';
    const trial = p.roast === 'dark' ? 'それでも決まらないところは、「仮にここへ置くと、どこかで行きづまる」と確かめて絞り込みます。' : '';
    return `${lead}数字の壁のまわりと、「この暗いマスを照らせる場所は 1 か所だけ」というマスから、置く場所を一つずつ決めていきます。${trial}こうして、答えは 1 通りに決まります。`;
  };

  const commit = (next: State, from: State = st) => {
    setPast((h) => [...h.slice(-300), from]);
    setFuture([]);
    setSt(next);
    setHint(null);
    finish(next);
  };

  /** 別の履歴に移るとき、いまの確定とヒントの回数を引き継ぎ、確定したマスは答えにそろえる */
  const keep = (s: State): State => ({ ...s, marks: keepFixed(s.marks, st.fixed, solution), fixed: st.fixed, hints: st.hints });
  const isFixed = (c: number) => st.fixed.includes(c);

  const countHint = () => {
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  /** 道具に合わせて 1 マスの印を切り替える（新しい値を返す） */
  const apply = (marks: number[], c: number, t: Tool, mode: 'add' | 'remove'): boolean => {
    if (wall[c] || isFixed(c)) return false;
    const m = marks[c];
    const want = t === 'light' ? 1 : 2;
    if (mode === 'add') {
      if (m === want || (t === 'dot' && m === 1)) return false;
      marks[c] = want;
      return true;
    }
    if (m !== want) return false;
    marks[c] = 0;
    return true;
  };

  const toggle = (c: number, t: Tool = tool) => {
    if (solved || wall[c]) return;
    if (isFixed(c)) {
      setNotice(FIXED_NOTICE);
      return;
    }
    const marks = st.marks.slice();
    const mode = marks[c] === (t === 'light' ? 1 : 2) ? 'remove' : 'add';
    if (t === 'dot' && marks[c] === 1) marks[c] = 2;
    else apply(marks, c, t, mode);
    commit({ ...st, marks });
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = keep(past[past.length - 1]);
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setHint(null);
    setNotice('');
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [first, ...rest] = future;
    const next = keep(first);
    setFuture(rest);
    setSt(next);
    setHint(null);
    finish(next);
  };

  // ---------- 指やマウスの位置から、マスを求める ----------
  const cellAt = (ev: PointerEvent): number => {
    const r = svgRef.current!.getBoundingClientRect();
    const scale = (n * U + PAD * 2) / r.width;
    const x = Math.floor(((ev.clientX - r.left) * scale - PAD) / U);
    const y = Math.floor(((ev.clientY - r.top) * scale - PAD) / U);
    return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
  };

  const onDown = (ev: PointerEvent) => {
    setFocused(false);
    if (solved || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const c = cellAt(ev);
    if (c < 0 || wall[c]) return;
    if (isFixed(c)) {
      setNotice(FIXED_NOTICE);
      return;
    }
    svgRef.current!.setPointerCapture(ev.pointerId);
    const marks = st.marks.slice();
    const want = tool === 'light' ? 1 : 2;
    const mode = marks[c] === want ? 'remove' : 'add';
    // ・の道具で照明のマスを押したときは、照明を ・に置きかえる
    if (tool === 'dot' && marks[c] === 1) marks[c] = 2;
    else apply(marks, c, tool, mode);
    drag.current = { from: st, marks, mode, tool, moved: false, last: c };
    setSt({ ...st, marks });
  };
  const onMove = (ev: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const c = cellAt(ev);
    if (c < 0 || c === d.last) return;
    d.last = c;
    d.moved = true;
    if (apply(d.marks, c, d.tool, d.mode)) setSt({ ...st, marks: d.marks.slice() });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const next = { ...d.from, marks: d.marks.slice() };
    if (next.marks.some((m, i) => m !== d.from.marks[i])) commit(next, d.from);
    else setSt(d.from);
  };
  /** なぞりが途中で打ち切られたら（電話がかかってきた、など）、なぞる前に戻す */
  const onCancel = () => {
    const d = drag.current;
    drag.current = null;
    if (d) setSt(d.from);
  };

  // ---------- ヒント ----------
  const describe = (s: Step): string => {
    const k = s.wall != null ? clues[s.wall] : 0;
    switch (s.reason) {
      case 'wall-fill':
        return `${at(s.wall!)}の「${k}」は、まわりに置ける場所の数と、必要な照明の数がちょうど同じです。`;
      case 'wall-full':
        return k === 0
          ? `${at(s.wall!)}の「0」のまわりには、照明を置けません。`
          : `${at(s.wall!)}の「${k}」のまわりには、もう照明がそろっています。残りの場所には置けません。`;
      case 'only':
        return `${at(s.target!)}のマスを照らせる場所が、1 か所しか残っていません。`;
      case 'trial':
        return s.value === 2
          ? `${at(s.cell)}のマスに照明を置くと仮定して進めると、どこかで矛盾が出ます。`
          : `${at(s.cell)}のマスに照明を置かないと仮定して進めると、どこかで矛盾が出ます。`;
    }
  };

  const askHint = () => {
    if (solved) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2) {
      const marks = st.marks.slice();
      marks[hint.cell] = hint.value;
      // 答えの印を入れたときだけ確定する（誤りの印を消すだけのときは確定しない）
      const fixed = hint.value !== 0 && !st.fixed.includes(hint.cell) ? [...st.fixed, hint.cell] : st.fixed;
      commit({ ...st, marks, fixed });
      return;
    }
    const wrongLight = st.marks.findIndex((m, c) => m === 1 && !solution[c]);
    const wrongDot = st.marks.findIndex((m, c) => m === 2 && solution[c] === 1);
    if (wrongLight >= 0 || wrongDot >= 0) {
      const c = wrongLight >= 0 ? wrongLight : wrongDot;
      setHint({
        stage: 1, cell: c, value: 0,
        text: wrongLight >= 0
          ? '置いた照明の中に、正しくないものがあるようです。もう一度押すと場所を示します。'
          : '・をつけたマスの中に、本当は照明が入るところがあるようです。もう一度押すと場所を示します。',
      });
      countHint();
      return;
    }
    const step = nextStep(puzzle, st.marks);
    if (!step) return;
    setHint({ stage: 1, cell: step.cell, value: step.value, text: describe(step), wall: step.wall, target: step.target });
    countHint();
  };

  // ---------- キーボード：矢印でマスを動かし、Space で道具の操作、L と D で直接 ----------
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    setFocused(true);
    const r = Math.floor(cursor / n), c = cursor % n;
    const describeCell = (cell: number, marks: number[]) => {
      if (wall[cell]) return `${at(cell)}、壁${clues[cell] != null ? `、数字${clues[cell]}` : ''}`;
      return `${at(cell)}、${marks[cell] === 1 ? '照明あり' : marks[cell] === 2 ? '・' : litCells(T, marks)[cell] ? '照らされています' : '暗いマス'}${st.fixed.includes(cell) ? '（ヒントで確定）' : ''}`;
    };
    if (ev.key.startsWith('Arrow')) {
      const nr = Math.min(n - 1, Math.max(0, r + (ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0)));
      const nc = Math.min(n - 1, Math.max(0, c + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0)));
      setCursor(nr * n + nc);
      setSaid(describeCell(nr * n + nc, st.marks));
    } else if (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'l' || ev.key === 'L' || ev.key === 'd' || ev.key === 'D') {
      if (wall[cursor]) setSaid('壁には置けません');
      else {
        const t: Tool = ev.key === 'l' || ev.key === 'L' ? 'light' : ev.key === 'd' || ev.key === 'D' ? 'dot' : tool;
        toggle(cursor, t);
        const after = [...st.marks];
        const was = after[cursor];
        const want = t === 'light' ? 1 : 2;
        after[cursor] = was === want ? 0 : want;
        setSaid(isFixed(cursor) ? `${describeCell(cursor, st.marks)}。${FIXED_NOTICE}` : describeCell(cursor, after));
      }
    } else if (ev.key === 't' || ev.key === 'T') {
      setTool((x) => (x === 'light' ? 'dot' : 'light'));
      setSaid(tool === 'light' ? '道具：・' : '道具：照明');
    } else if (ev.key === 'z' || ev.key === 'Z') undo();
    else return;
    ev.preventDefault();
  };

  // ---------- 描画 ----------
  const canReset = st.marks.some((m, c) => m > 0 && !st.fixed.includes(c));
  const lit = litCells(T, st.marks);
  const clash = new Set(conflicts(T, st.marks));
  // 数字に届かない壁、もう照らせない・のマスも赤く示す
  const bad = solved ? { walls: [], dots: [] } : lampClashes(T, clues, st.marks);
  const badWall = new Set(bad.walls), badDot = new Set(bad.dots);
  const count = (w: number) => T.nbr[w].filter((v) => st.marks[v] === 1).length;
  const placed = st.marks.filter((m) => m === 1).length;
  const dark = T.whites.filter((c) => !lit[c]).length;
  const S = n * U + PAD * 2;
  const xy = (c: number) => [PAD + (c % n) * U, PAD + Math.floor(c / n) * U] as const;
  const box = (c: number, inset: number, cls: string) => {
    const [x, y] = xy(c);
    return <rect class={cls} x={x + inset} y={y + inset} width={U - inset * 2} height={U - inset * 2} rx="3" />;
  };

  return (
    <div>
      <svg
        ref={svgRef}
        class="lamp-board"
        viewBox={`0 0 ${S} ${S}`}
        role="group"
        aria-label={`照明の盤面（${n}×${n}）`}
        aria-describedby="lamp-keys"
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        <rect class="lamp-paper" x="1" y="1" width={S - 2} height={S - 2} rx="4" />
        {wall.map((w, c) => {
          const [x, y] = xy(c);
          if (w) {
            const k = clues[c];
            const cnt = count(c);
            const over = badWall.has(c);
            return (
              <g key={c}>
                <rect class={`lamp-wall${over ? ' over' : ''}`} x={x} y={y} width={U} height={U} />
                {k != null && <text class={`lamp-num${k === cnt ? ' ok' : ''}`} x={x + U / 2} y={y + U / 2}>{k}</text>}
              </g>
            );
          }
          return (
            <g key={c}>
              <rect class="lamp-cell" x={x} y={y} width={U} height={U} />
              {lit[c] ? <rect class="lamp-lit" x={x} y={y} width={U} height={U} /> : null}
              {badDot.has(c) && <rect class="lamp-baddot" x={x + 2} y={y + 2} width={U - 4} height={U - 4} rx="3" />}
              {st.fixed.includes(c) && <rect class="lamp-fixed" x={x + 2.5} y={y + 2.5} width={U - 5} height={U - 5} rx="3" />}
              {st.marks[c] === 2 && <circle class={`lamp-dot${isFixed(c) ? ' fixed' : ''}${badDot.has(c) ? ' bad' : ''}`} cx={x + U / 2} cy={y + U / 2} r="3.4" />}
              {st.marks[c] === 1 && (
                <g class={`${clash.has(c) ? 'lamp-clash' : ''}${isFixed(c) ? ' lamp-fixedbulb' : ''}`}>
                  <circle class="lamp-bulb" cx={x + U / 2} cy={y + U / 2 - 1.5} r="11" />
                  <path class="lamp-gleam" d={`M${x + U / 2 - 6} ${y + U / 2 - 3}a6.5 6.5 0 0 1 5-5`} />
                  <rect class="lamp-cap" x={x + U / 2 - 5} y={y + U / 2 + 9.5} width="10" height="4" rx="1.5" />
                </g>
              )}
            </g>
          );
        })}
        {hint?.stage === 2 && (
          <>
            {hint.wall != null && box(hint.wall, 2, 'lamp-hint-soft')}
            {hint.target != null && hint.target !== hint.cell && box(hint.target, 2, 'lamp-hint-soft')}
            {box(hint.cell, 2, 'lamp-hint')}
          </>
        )}
        {focused && box(cursor, 3, 'lamp-cursor')}
      </svg>
      <p id="lamp-keys" class="sr-only">
        矢印キーでマスを移動し、スペースキーで選んだ道具の操作をします。L キーで照明、D キーで ・、T キーで道具の切り替え、Z キーで元に戻します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <p class="lamp-count">照明 {placed} 個　暗いマス {dark} 個</p>
          <div class="tools">
            <button aria-pressed={tool === 'light'} onClick={() => setTool('light')} aria-label="照明を置く道具">照明</button>
            <button aria-pressed={tool === 'dot'} onClick={() => setTool('dot')} aria-label="置かない印の道具">・</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value === 1 ? '照明を置く' : hint.value === 2 ? '・をつける' : '印を消す') : 'ヒント'}
            </HintGate>
            <StartOver disabled={!canReset} onConfirm={() => commit({ ...st, marks: keepFixed(empty.marks, st.fixed, solution) })} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value === 1 ? '枠の場所に照明を置きます。' : hint.value === 2 ? '枠の場所には照明を置けません。' : '枠の場所の印が正しくありません。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>白いマスに照明を置いて、白いマスをすべて照らします。照明は上下左右にまっすぐ、黒い壁まで照らします。</li>
              <li>照明どうしは、照らし合ってはいけません（同じ列・行で、間に壁がなければ NG）。</li>
              <li>壁の数字は、その壁の上下左右に接する照明の数です。数字のない壁は、いくつでもかまいません。</li>
              <li>照らし合う照明、照明が多すぎる・置ける場所が足りなくなった壁、もう照らせなくなった「・」のマスは、赤く示します。</li>
              <li>ヒントで入れたところは確定し、あとから変えられません。</li>
              <li>マスをタップすると照明を置いたり外したりできます。「・」の道具では、照明を置けないと分かったマスに印をつけられます。なぞると、同じ操作を続けて行えます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const lampGenre: Genre = {
  id: 'lamp',
  name: '照明',
  short: '部屋を照らす',
  description: '黒いマスの数字を手がかりに照明を置き、すべての白いマスを照らします。照明どうしは照らし合えません。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
