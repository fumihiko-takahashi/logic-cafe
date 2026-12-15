import type { JSX } from 'preact';
import { HintGate } from '../../components/Hints';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cluesOf, generate, keepFixed, lineOk, nextStep, SIZE, solveLine, validFixed, type Step } from './engine';
import { pictures, type Picture } from './pictures';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './nonogram.css';

const EST: Record<Roast, number> = { light: 2, medium: 8, dark: 15 };

const NOTE: Record<Roast, string> = {
  light: '5×5。数字を手がかりに、小さな模様を塗ります。',
  medium: '10×10。長い列から順に、確実に塗れるところを探します。',
  dark: '12×12。行と列を行き来しながら、じっくり進めます。',
};

const ids = seededId('nonogram');

const toSolution = (p: Picture) => p.rows.join('').split('').map((c) => (c === '#' ? 1 : 0));
const pictureById = (id: string) => pictures.find((p) => p.id === id);

function meta(id: string): PuzzleMeta | undefined {
  const g = ids.parse(id);
  if (g) {
    const n = SIZE[g.roast];
    return { id, genre: 'nonogram', title: `${n}×${n} ${ids.no(g.seed)}`, roast: g.roast, estMinutes: EST[g.roast] };
  }
  const p = pictureById(id);
  if (!p) return undefined;
  const n = p.rows.length;
  const k = pictures.filter((q) => q.roast === p.roast).indexOf(p) + 1;
  return { id, genre: 'nonogram', title: `${n}×${n} 絵 ${k}`, roast: p.roast, estMinutes: EST[p.roast] };
}

function list(roast?: Roast): PuzzleMeta[] {
  return pictures.filter((p) => !roast || p.roast === roast).map((p) => meta(p.id)!);
}

/** marks：マスごとに -1 = 何もなし、0 = ×、1 = 塗る */
interface State {
  marks: number[];
  hints: number;
  /** ヒントで確定したマス（変えられない） */
  fixed: number[];
}

const isState = (v: unknown, cells: number): boolean => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.marks) && s.marks.length === cells && s.marks.every((x) => x === -1 || x === 0 || x === 1) && Number.isInteger(s.hints);
};

const FIXED_NOTICE = 'ヒントで確定したところは変えられません。';

interface Hint {
  stage: 1 | 2;
  cell: number;
  value: 0 | 1;
  text: string;
}

type Tool = 'fill' | 'cross';

// 盤面の大きさ（px）。1 マスは画面の幅に合わせて決める
const MAX_CELL: Record<Roast, number> = { light: 52, medium: 38, dark: 32 };
const FONT: Record<Roast, number> = { light: 14, medium: 13, dark: 12 };

/** 盤面のうち、数字の欄と升目の寸法を求める */
function measure(n: number, roast: Roast, rows: number[][], cols: number[][], avail: number) {
  const font = FONT[roast];
  // 数字どうしの間は半文字ぶん空けて、「12」と「1 2」を見分けやすくする
  const numW = (x: number) => String(x).length * font * 0.6 + font * 0.5;
  const slotH = Math.round(font * 1.2) + 1;
  const rowW = Math.max(numW(0), ...rows.map((c) => c.reduce((t, x) => t + numW(x), 0)));
  const maxCol = Math.max(1, ...cols.map((c) => c.length));
  const left = Math.ceil(rowW) + 5;
  const top = maxCol * slotH + 6;
  const cell = Math.max(14, Math.min(MAX_CELL[roast], Math.floor((avail - left - 3) / n)));
  return { font, numW, slotH, left, top, cell, W: left + n * cell + 3, H: top + n * cell + 3 };
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const gen = ids.parse(id);
  const picture = gen ? undefined : pictureById(id);
  const puzzle = useMemo(() => {
    if (gen) return generate(gen.roast, gen.seed);
    const rowsOf = picture!.rows;
    const n = rowsOf.length;
    const solution = toSolution(picture!);
    return { n, solution, clues: cluesOf(n, solution) };
  }, [id]);
  const roast: Roast = gen ? gen.roast : picture!.roast;
  const { n, clues, solution } = puzzle;
  const cells = n * n;

  const empty: State = { marks: new Array<number>(cells).fill(-1), hints: 0, fixed: [] };
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, cells)) return empty;
    const s = saved as State;
    // 古い保存（fixed なし）は空として読む。正しくない fixed は捨てる
    return { ...s, fixed: validFixed(s.fixed ?? [], s.marks, solution) ? (s.fixed ?? []) : [] };
  });
  const isFixed = (c: number) => st.fixed.includes(c);
  /** 別の履歴の状態へ移るとき、確定したマスとヒント回数は今のまま残す */
  const keep = (s: State): State => ({ ...s, marks: keepFixed(s.marks, st.fixed, solution), fixed: st.fixed, hints: st.hints });
  const [notice, setNotice] = useState('');
  const [tool, setTool] = useState<Tool>('fill');
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const [avail, setAvail] = useState(288);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // なぞって塗っている最中の情報
  const drag = useRef<{ from: State; start: number; mode: number; axis: 'row' | 'col' | null; marks: number[] } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const read = () => setAvail(el.clientWidth || 288);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dims = measure(n, roast, clues.rows, clues.cols, avail);
  const { cell: U, left, top } = dims;

  const finish = (next: State) => {
    onSave(next);
    setNotice('');
    if (next.marks.every((x, c) => (x === 1 ? 1 : 0) === solution[c])) {
      onSolved({
        hintsUsed: next.hints,
        explanation: picture ? `できあがった絵は「${picture.name}」でした。${picture.note}` : undefined,
      });
    }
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

  /** 道具ごとの「塗る／消す」の向き。最初のマスで決める。戻り値は塗る値（-1 なら消す） */
  const modeFor = (c: number, t: Tool = tool): number => (t === 'fill' ? (st.marks[c] === 1 ? -1 : 1) : st.marks[c] === 0 ? -1 : 0);
  /** 1 マスに mode を当てる。消すときは、同じ種類の印だけ消す */
  const paint = (marks: number[], c: number, mode: number, t: Tool = tool) => {
    if (isFixed(c)) return;
    const cur = marks[c];
    if (mode === -1) {
      if (cur === (t === 'fill' ? 1 : 0)) marks[c] = -1;
    } else if (t === 'fill') marks[c] = 1;
    else if (cur === -1) marks[c] = 0;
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
  const cellAt = (ev: PointerEvent): { r: number; c: number } | null => {
    const b = svgRef.current!.getBoundingClientRect();
    const c = Math.floor((ev.clientX - b.left - left) / U);
    const r = Math.floor((ev.clientY - b.top - top) / U);
    if (r < 0 || r >= n || c < 0 || c >= n) return null;
    return { r, c };
  };

  const onDown = (ev: PointerEvent) => {
    if (solved || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const at = cellAt(ev);
    if (!at) return;
    svgRef.current!.setPointerCapture(ev.pointerId);
    const start = at.r * n + at.c;
    // 確定したマスから始めたときは、道具の通りに塗る向きにする（確定したマスは変わらない）
    const mode = isFixed(start) ? (tool === 'fill' ? 1 : 0) : modeFor(start);
    const marks = st.marks.slice();
    paint(marks, start, mode);
    drag.current = { from: st, start, mode, axis: null, marks };
    setSt({ ...st, marks });
    setCursor(start);
  };
  const onMove = (ev: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const at = cellAt(ev);
    if (!at) return;
    const sr = Math.floor(d.start / n), sc = d.start % n;
    // 最初に動いた向き（縦か横）に固定する
    if (!d.axis) {
      if (at.r === sr && at.c === sc) return;
      d.axis = Math.abs(at.c - sc) >= Math.abs(at.r - sr) ? 'row' : 'col';
    }
    const end = d.axis === 'row' ? at.c : at.r;
    const from = d.axis === 'row' ? sc : sr;
    const marks = d.from.marks.slice();
    const lo = Math.min(from, end), hi = Math.max(from, end);
    for (let k = lo; k <= hi; k++) paint(marks, d.axis === 'row' ? sr * n + k : k * n + sc, d.mode);
    d.marks = marks;
    setSt({ ...d.from, marks });
    setCursor(d.axis === 'row' ? sr * n + end : end * n + sc);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.marks.every((x, i) => x === d.from.marks[i])) {
      setSt(d.from);
      if (!d.axis && isFixed(d.start)) setNotice(FIXED_NOTICE);
    } else commit({ ...d.from, marks: d.marks }, d.from);
  };
  const onCancel = () => {
    const d = drag.current;
    drag.current = null;
    if (d) setSt(d.from);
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
      marks[hint.cell] = hint.value;
      commit({ ...st, marks, hints: st.hints + 1, fixed: isFixed(hint.cell) ? st.fixed : [...st.fixed, hint.cell] }, st);
      return;
    }
    const wrong = st.marks.findIndex((m, c) => m >= 0 && m !== solution[c]);
    if (wrong >= 0) {
      const value = solution[wrong] as 0 | 1;
      setHint({ stage: 1, cell: wrong, value, text: st.marks[wrong] === 1 ? '塗らないマスに色がついているようです。もう一度押すと場所を示します。' : '× をつけたマスに、塗るマスがあるようです。もう一度押すと場所を示します。' });
      countHint();
      return;
    }
    const step = nextStep(n, clues, st.marks);
    if (!step) return;
    setHint({ stage: 1, cell: step.cell, value: step.value, text: describe(step) });
    countHint();
  };

  const describe = (step: Step): string => {
    const line = step.axis === 'row' ? `上から ${step.index + 1} 行目` : `左から ${step.index + 1} 列目`;
    return step.value === 1 ? `${line}で、確実に塗れるマスがあります。` : `${line}で、確実に空きと分かるマスがあります。`;
  };

  // ---------- キーボード：矢印でマスを動かし、Space か Enter で今の道具を使う ----------
  const describeCell = (c: number) => {
    const m = st.marks[c];
    return `${Math.floor(c / n) + 1} 行 ${(c % n) + 1} 列、${m === 1 ? '塗りました' : m === 0 ? '×' : '何もなし'}${isFixed(c) ? '（ヒントで確定）' : ''}`;
  };
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const r = Math.floor(cursor / n), c = cursor % n;
    if (ev.key.startsWith('Arrow')) {
      const nr = Math.min(n - 1, Math.max(0, r + (ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0)));
      const nc = Math.min(n - 1, Math.max(0, c + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0)));
      setCursor(nr * n + nc);
      setSaid(describeCell(nr * n + nc));
    } else if ((ev.key === ' ' || ev.key === 'Enter') && isFixed(cursor)) {
      setNotice(FIXED_NOTICE);
      setSaid(`${r + 1} 行 ${c + 1} 列は、ヒントで確定したので変えられません`);
    } else if (ev.key === ' ' || ev.key === 'Enter') {
      const marks = st.marks.slice();
      paint(marks, cursor, modeFor(cursor));
      commit({ ...st, marks });
      setSaid(`${r + 1} 行 ${c + 1} 列、${marks[cursor] === 1 ? '塗りました' : marks[cursor] === 0 ? '× をつけました' : '消しました'}`);
    } else if (ev.key === 'x' || ev.key === 'X') {
      setTool((t) => (t === 'fill' ? 'cross' : 'fill'));
    } else if (ev.key === 'z' || ev.key === 'Z') undo();
    else return;
    ev.preventDefault();
  };

  // ---------- 描画 ----------
  const shown = solved ? solution : st.marks;
  const rowLine = (r: number) => Array.from({ length: n }, (_, c) => (shown[r * n + c] === 1 ? 1 : 0));
  const colLine = (c: number) => Array.from({ length: n }, (_, r) => (shown[r * n + c] === 1 ? 1 : 0));
  const rowDone = clues.rows.map((cl, r) => lineOk(cl, rowLine(r)));
  const colDone = clues.cols.map((cl, c) => lineOk(cl, colLine(c)));
  // 塗ったマスと × が、もうその行・列の数字に合わせられないときは、数字を赤く示す
  const rowBad = clues.rows.map((cl, r) => !solved && solveLine(cl, st.marks.slice(r * n, r * n + n)) === null);
  const colBad = clues.cols.map((cl, c) => !solved && solveLine(cl, Array.from({ length: n }, (_, r) => st.marks[r * n + c])) === null);
  const hintCell = hint?.stage === 2 ? hint.cell : -1;
  const px = (c: number) => left + c * U;
  const py = (r: number) => top + r * U;
  const grid: string[] = [];
  const guide: string[] = [];
  for (let i = 0; i <= n; i++) {
    (i % 5 === 0 ? guide : grid).push(`M${px(i)} ${top}V${top + n * U}M${left} ${py(i)}H${left + n * U}`);
  }

  return (
    <div>
      <div class="nono-wrap" ref={wrapRef}>
        <svg
          ref={svgRef}
          class={`nono-board${tool === 'cross' ? ' cross-mode' : ''}`}
          width={dims.W}
          height={dims.H}
          viewBox={`0 0 ${dims.W} ${dims.H}`}
          role="group"
          aria-label={`ノノグラムの盤面（${n}×${n}）`}
          aria-describedby="nono-keys"
          tabIndex={0}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
          onKeyDown={onKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        >
          <rect class="nono-paper" x={left} y={top} width={n * U} height={n * U} />
          {focused && !solved && <rect class="nono-cursor" x={px(cursor % n) + 1} y={py(Math.floor(cursor / n)) + 1} width={U - 2} height={U - 2} />}
          <path class="nono-grid" d={grid.join('')} />
          <path class="nono-guide" d={guide.join('')} />
          {shown.map((m, c) => {
            const x = px(c % n), y = py(Math.floor(c / n));
            const fx = !solved && isFixed(c);
            const pos = `${Math.floor(c / n) + 1} 行 ${(c % n) + 1} 列`;
            if (m === 1) {
              if (fx) {
                return (
                  <g key={c} role="img" aria-label={`${pos}：塗る（ヒントで確定）`}>
                    <rect class="nono-fill" x={x + 0.5} y={y + 0.5} width={U - 1} height={U - 1} rx="2" />
                    <rect x={x + 5} y={y + 5} width={U - 10} height={U - 10} rx="1.5" fill="none" stroke="var(--surface)" stroke-width="1.4" />
                  </g>
                );
              }
              return <rect key={c} class="nono-fill" x={x + 1.5} y={y + 1.5} width={U - 3} height={U - 3} rx="2" />;
            }
            if (m === 0 && !solved) {
              const s = U * 0.22, mx = x + U / 2, my = y + U / 2;
              return <path key={c} class="nono-cross" role={fx ? 'img' : undefined} aria-label={fx ? `${pos}：×（ヒントで確定）` : undefined} style={fx ? { stroke: 'var(--ink)', strokeWidth: 2.6 } : undefined} d={`M${mx - s} ${my - s}L${mx + s} ${my + s}M${mx + s} ${my - s}L${mx - s} ${my + s}`} />;
            }
            return null;
          })}
          {rowBad.map((b, r) => b && <rect key={`br${r}`} class="nono-badline" x={left + 1} y={py(r) + 1} width={n * U - 2} height={U - 2} rx="2" />)}
          {colBad.map((b, c) => b && <rect key={`bc${c}`} class="nono-badline" x={px(c) + 1} y={top + 1} width={U - 2} height={n * U - 2} rx="2" />)}
          {hintCell >= 0 && <rect class="nono-hint" x={px(hintCell % n) + 1} y={py(Math.floor(hintCell / n)) + 1} width={U - 2} height={U - 2} rx="2" />}
          {clues.rows.map((cl, r) => (
            <g key={`r${r}`} class={`nono-clue${rowBad[r] ? ' bad' : rowDone[r] ? ' ok' : ''}`} style={{ fontSize: `${dims.font}px` }}>
              {(() => {
                let x = left - 5;
                const out: JSX.Element[] = [];
                const list = cl.length ? cl : [0];
                for (let k = list.length - 1; k >= 0; k--) {
                  const w = dims.numW(list[k]);
                  out.unshift(<text key={k} x={x - w / 2 + 1} y={py(r) + U / 2}>{list[k]}</text>);
                  x -= w;
                }
                return out;
              })()}
            </g>
          ))}
          {clues.cols.map((cl, c) => (
            <g key={`c${c}`} class={`nono-clue${colBad[c] ? ' bad' : colDone[c] ? ' ok' : ''}`} style={{ fontSize: `${dims.font}px` }}>
              {(cl.length ? cl : [0]).map((x, k, a) => (
                <text key={k} x={px(c) + U / 2} y={top - 6 - (a.length - 1 - k) * dims.slotH - dims.slotH / 2 + 1}>
                  {x}
                </text>
              ))}
            </g>
          ))}
        </svg>
      </div>
      <p id="nono-keys" class="sr-only">
        矢印キーでマスを移動し、スペースキーかエンターキーで、今の道具でそのマスに印をつけます。X キーで塗ると × を切り替え、Z キーで元に戻します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="tools">
            <button aria-pressed={tool === 'fill'} onClick={() => setTool('fill')}>塗る</button>
            <button aria-pressed={tool === 'cross'} onClick={() => setTool('cross')}>×</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value ? '塗る' : '× をつける') : 'ヒント'}
            </HintGate>
            <StartOver disabled={!st.marks.some((m, c) => m >= 0 && !isFixed(c))} onConfirm={() => commit({ ...st, marks: keepFixed(empty.marks, st.fixed, solution) })} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value ? '光っているマスは塗るマスです。' : '光っているマスは空きのマスです。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>行の左と列の上の数字は、その並びで続けて塗るマスの数です。「3 1」なら、3 つ続けて塗り、1 つ以上あけて、1 つ塗ります。</li>
              <li>数字の順に、上から下、左から右へ並びます。数字の間は、かならず 1 マス以上あきます。「0」はその行や列を塗らないことを表します。</li>
              <li>数字が合うと、その数字が薄くなります。塗ったマスや × が数字に合わせられなくなると、その数字と行・列が赤くなります。塗らないと分かったマスには × をつけておくと便利です。</li>
              <li>ヒントで入れたところは確定し、あとから変えられません。</li>
              <li>マスをタップで塗る、もう一度で消えます。指をすべらせると、まっすぐ続けて塗れます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const nonogramGenre: Genre = {
  id: 'nonogram',
  name: 'ノノグラム',
  short: '塗って絵を出す',
  description: '列と行の数字を手がかりにマスを塗ると、絵が浮かび上がります。',
  meta,
  Play,
  list,
  listTitle: '絵が出る問題',
  generator: {
    title: '模様の問題',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};

