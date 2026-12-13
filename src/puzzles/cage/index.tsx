import { useMemo, useRef, useState } from 'preact/hooks';
import './cage.css';
import { cageHolds, cageLabel, generate, nextStep, sizeForRoast, startGrid, type Cagepuzzle, type Step } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const ids = seededId('cage');
const EST: Record<Roast, number> = { light: 4, medium: 10, dark: 20 };
const NOTE: Record<Roast, string> = {
  light: '4×4。足し算が中心で、数字も多めに見えています。',
  medium: '5×5。引き算・かけ算・割り算も出てきます。枠の組み合わせを考えます。',
  dark: '6×6。大きな枠が多く、枠と行・列を組み合わせて絞り込みます。',
};

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = sizeForRoast(p.roast);
  return { id, genre: 'cage', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

interface State {
  /** 入れた数字（0 = 空き）。1 マスの枠は最初から決まっているので使わない */
  values: number[];
  /** メモ（ビット） */
  notes: number[];
  hints: number;
}

const isState = (v: unknown, n: number): v is State => {
  const s = v as State | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.values) || !Array.isArray(s.notes) || !Number.isInteger(s.hints) || s.hints < 0) return false;
  const nn = n * n;
  return (
    s.values.length === nn && s.notes.length === nn &&
    s.values.every((x) => Number.isInteger(x) && x >= 0 && x <= n) &&
    s.notes.every((x) => Number.isInteger(x) && x >= 0 && x < 1 << (n + 1))
  );
};

interface Hint {
  stage: 1 | 2;
  cell: number;
  /** 入れる数字（0 = 間違いを消す） */
  value: number;
  text: string;
  text2: string;
  /** 段階 2 で光らせる範囲 */
  area: number[];
}

const U = 64;
const PAD = 4;

function posText(i: number, n: number) {
  return `${Math.floor(i / n) + 1} 行 ${(i % n) + 1} 列`;
}

function describe(p: Cagepuzzle, s: Step): { text: string; text2: string; area: number[] } {
  const n = p.size;
  const r = Math.floor(s.cell / n), c = s.cell % n;
  const row = Array.from({ length: n }, (_, k) => r * n + k);
  const col = Array.from({ length: n }, (_, k) => k * n + c);
  switch (s.reason) {
    case 'rowcol':
      return {
        text: `同じ行と列にある数字を除くと、入る数字が 1 つだけになるマスがあります。${r + 1} 行目を見てみましょう。`,
        text2: '光っているマスには、同じ行と列にすでにある数字は入りません。',
        area: [...row, ...col],
      };
    case 'cage': {
      const cage = p.cages[s.cage!];
      return {
        text: `${posText(cage.cells[0], n)}を含む「${cageLabel(cage)}」の枠に注目。この計算になる数字の組み合わせを書き出すと、ひとつのマスが決まります。`,
        text2: `光っている枠の計算が「${cageLabel(cage)}」になる組み合わせは、行と列の数字を考えると 1 通りに絞れます。`,
        area: cage.cells,
      };
    }
    case 'hidden-row':
      return { text: `${r + 1} 行目に、入る場所が 1 か所しかない数字があります。枠の計算で入れない場所を消していきましょう。`, text2: '光っている行のなかで、その数字が入れるのはこの 1 マスだけです。', area: row };
    case 'hidden-col':
      return { text: `${c + 1} 列目に、入る場所が 1 か所しかない数字があります。枠の計算で入れない場所を消していきましょう。`, text2: '光っている列のなかで、その数字が入れるのはこの 1 マスだけです。', area: col };
    case 'deep':
      return {
        text: `枠の計算と、行・列の条件を組み合わせて考えると決まるマスがあります。${r + 1} 行目のあたりに注目してみましょう。`,
        text2: '光っているマスに入れられる数字は、枠の組み合わせと行・列を合わせると 1 つに絞れます。',
        area: [s.cell],
      };
  }
}

/** 解き終わったあとの解説：この問題の最初の糸口 */
function explain(p: Cagepuzzle): string {
  const s = nextStep(p, startGrid(p));
  if (!s) return '枠の計算と、行・列に同じ数字が入らない決まりを組み合わせて、1 マスずつ決めていきます。';
  const n = p.size;
  const base = '枠の計算と、行・列に同じ数字が入らない決まりを組み合わせて決めていきます。';
  switch (s.reason) {
    case 'cage': {
      const cage = p.cages[s.cage!];
      return `${base}この問題は、${posText(cage.cells[0], n)}を含む「${cageLabel(cage)}」の枠のように、組み合わせが少ない枠から手がつけられました。`;
    }
    case 'rowcol':
      return `${base}この問題は、最初から見えている数字と同じ行・列を除いていくところから始まりました。`;
    case 'hidden-row':
    case 'hidden-col':
      return `${base}この問題は、行や列の中で入る場所が 1 か所しかない数字を探すと進みました。`;
    default:
      return `${base}この問題は、枠の組み合わせと行・列の条件を重ねて考える一手が鍵でした。`;
  }
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { size: n, cages, cageOf, solution } = puzzle;
  const givens = useMemo(() => startGrid(puzzle), [puzzle]);
  const NN = n * n;

  const empty: State = { values: new Array<number>(NN).fill(0), notes: new Array<number>(NN).fill(0), hints: 0 };
  const [st, setSt] = useState<State>(isState(saved, n) ? saved : empty);
  const [sel, setSel] = useState<number>(Math.max(0, givens.findIndex((v) => v === 0)));
  const [memo, setMemo] = useState(false);
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const value = (i: number) => givens[i] || st.values[i];
  const grid = givens.map((_, i) => value(i));
  const W = n * U + PAD * 2;

  const countHint = () => {
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  const commit = (next: State, say = '') => {
    setPast((h) => [...h.slice(-200), st]);
    setFuture([]);
    setSt(next);
    setHint(null);
    setNotice('');
    setSaid(say);
    onSave(next);
    const full = next.values.every((v, i) => givens[i] || v);
    if (full) {
      const ok = next.values.every((v, i) => givens[i] || v === solution[i]);
      if (ok) onSolved({ hintsUsed: next.hints, explanation: explain(puzzle) });
      else setNotice('すべて埋まりましたが、どこかに違う数字があるようです。ヒントで確かめられます。');
    }
  };

  const peers = (a: number, b: number) => Math.floor(a / n) === Math.floor(b / n) || a % n === b % n;

  const input = (v: number) => {
    if (solved || givens[sel]) return;
    if (memo) {
      if (st.values[sel]) return;
      const notes = st.notes.slice();
      notes[sel] ^= 1 << v;
      commit({ ...st, notes }, `${posText(sel, n)}のメモ、${v} を${notes[sel] & (1 << v) ? '書きました' : '消しました'}`);
      return;
    }
    const values = st.values.slice();
    values[sel] = values[sel] === v ? 0 : v;
    const notes = st.notes.slice();
    if (values[sel]) {
      notes[sel] = 0;
      for (let i = 0; i < NN; i++) if (i !== sel && peers(i, sel)) notes[i] &= ~(1 << v);
    }
    commit({ ...st, values, notes }, values[sel] ? `${posText(sel, n)}に ${v} を入れました` : `${posText(sel, n)}を空けました`);
  };

  const erase = () => {
    if (solved || givens[sel] || (!st.values[sel] && !st.notes[sel])) return;
    const values = st.values.slice();
    const notes = st.notes.slice();
    values[sel] = 0;
    notes[sel] = 0;
    commit({ ...st, values, notes }, `${posText(sel, n)}を空けました`);
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setHint(null);
    onSave(prev);
    setSaid('1 つ戻しました');
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [next, ...rest] = future;
    setFuture(rest);
    setSt(next);
    setHint(null);
    onSave(next);
    setSaid('1 つ進めました');
  };

  const askHint = () => {
    if (solved) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      setSel(hint.cell);
      return;
    }
    if (hint && hint.stage === 2) {
      const values = st.values.slice();
      values[hint.cell] = hint.value;
      const notes = st.notes.slice();
      notes[hint.cell] = 0;
      if (hint.value) for (let i = 0; i < NN; i++) if (i !== hint.cell && peers(i, hint.cell)) notes[i] &= ~(1 << hint.value);
      setSel(hint.cell);
      commit({ ...st, values, notes }, hint.value ? `${posText(hint.cell, n)}に ${hint.value} を入れました` : `${posText(hint.cell, n)}を空けました`);
      return;
    }
    const wrong = st.values.findIndex((v, i) => v && v !== solution[i]);
    if (wrong >= 0) {
      setHint({
        stage: 1, cell: wrong, value: 0, area: [wrong],
        text: `違う数字が入っているマスがあります。${Math.floor(wrong / n) + 1} 行目を見直してみましょう。`,
        text2: '光っているマスの数字が違います。同じ行・列や枠の計算と見比べてみましょう。',
      });
      countHint();
      return;
    }
    const step = nextStep(puzzle, grid);
    if (step) {
      setHint({ stage: 1, cell: step.cell, value: step.value, ...describe(puzzle, step) });
    } else {
      const cell = grid.findIndex((v) => v === 0);
      if (cell < 0) return;
      setHint({ stage: 1, cell, value: solution[cell], area: [cell], text: '空いているマスから、もう一度見直してみましょう。', text2: '光っているマスから考えてみましょう。' });
    }
    countHint();
  };

  const cellAt = (e: PointerEvent): number => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W - PAD;
    const y = ((e.clientY - r.top) / r.height) * W - PAD;
    const c = Math.min(n - 1, Math.max(0, Math.floor(x / U)));
    const rr = Math.min(n - 1, Math.max(0, Math.floor(y / U)));
    return rr * n + c;
  };
  const onDown = (e: PointerEvent) => {
    dragging.current = true;
    setSel(cellAt(e));
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging.current || e.pointerType === 'mouse' && e.buttons === 0) return;
    const c = cellAt(e);
    if (c !== sel) setSel(c);
  };
  const onUp = () => { dragging.current = false; };

  const onKey = (e: KeyboardEvent) => {
    if (solved || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[1-9]$/.test(k)) { if (Number(k) <= n) input(Number(k)); }
    else if (k === 'Backspace' || k === 'Delete' || k === '0') erase();
    else if (k === 'm' || k === 'M') setMemo((m) => !m);
    else if (k === 'z' || k === 'Z') undo();
    else if (k === 'y' || k === 'Y') redo();
    else if (k.startsWith('Arrow')) {
      const r = Math.floor(sel / n), c = sel % n;
      const nr = k === 'ArrowUp' ? Math.max(0, r - 1) : k === 'ArrowDown' ? Math.min(n - 1, r + 1) : r;
      const nc = k === 'ArrowLeft' ? Math.max(0, c - 1) : k === 'ArrowRight' ? Math.min(n - 1, c + 1) : c;
      setSel(nr * n + nc);
      setSaid(`${posText(nr * n + nc, n)}、${grid[nr * n + nc] || '空き'}、枠は ${cageLabel(cages[cageOf[nr * n + nc]])}`);
    } else return;
    e.preventDefault();
  };

  const selVal = value(sel);
  const counts = Array.from({ length: n + 1 }, (_, v) => grid.filter((x) => x === v).length);
  const area = hint?.stage === 2 ? hint.area : [];
  const dup = (i: number) => {
    const v = grid[i];
    if (!v) return false;
    const r = Math.floor(i / n), c = i % n;
    for (let k = 0; k < n; k++) {
      if (k !== c && grid[r * n + k] === v) return true;
      if (k !== r && grid[k * n + c] === v) return true;
    }
    return false;
  };
  const x0 = (i: number) => PAD + (i % n) * U;
  const y0 = (i: number) => PAD + Math.floor(i / n) * U;
  const wrongCage = (k: number) => cages[k].cells.every((i) => grid[i]) && !cageHolds(cages[k], grid);

  // 枠のさかい目（太線）
  const walls: string[] = [];
  for (let i = 0; i < NN; i++) {
    const r = Math.floor(i / n), c = i % n;
    if (c < n - 1 && cageOf[i] !== cageOf[i + 1]) walls.push(`M${x0(i) + U} ${y0(i)}v${U}`);
    if (r < n - 1 && cageOf[i] !== cageOf[i + n]) walls.push(`M${x0(i)} ${y0(i) + U}h${U}`);
  }

  return (
    <div>
      <svg
        ref={svgRef}
        class="cage-board"
        viewBox={`0 0 ${W} ${W}`}
        role="group"
        aria-label={`計算ブロックの盤面（${n}×${n}）`}
        aria-describedby="cage-keys"
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        <rect class="cage-paper" x="0" y="0" width={W} height={W} />
        {grid.map((v, i) => {
          const cls = i === sel ? 'sel' : v && v === selVal ? 'same' : peers(i, sel) ? 'peer' : '';
          return cls ? <rect key={i} class={`cage-fill-${cls}`} x={x0(i)} y={y0(i)} width={U} height={U} /> : null;
        })}
        {area.map((i) => <rect key={`h${i}`} class="cage-fill-hint" x={x0(i)} y={y0(i)} width={U} height={U} />)}
        {Array.from({ length: n - 1 }, (_, k) => (
          <path key={k} class="cage-grid" d={`M${PAD + (k + 1) * U} ${PAD}v${n * U}M${PAD} ${PAD + (k + 1) * U}h${n * U}`} />
        ))}
        {grid.map((v, i) => {
          const x = x0(i), y = y0(i);
          const cage = cages[cageOf[i]];
          const first = cage.cells[0] === i && cage.op !== '=';
          return (
            <g key={i}>
              {first && <text class={`cage-label${wrongCage(cageOf[i]) ? ' bad' : ''}`} x={x + 5} y={y + 5}>{cageLabel(cage)}</text>}
              {v ? (
                <text class={`cage-val${givens[i] ? ' given' : dup(i) ? ' dup' : ''}`} x={x + U / 2} y={y + U / 2 + (cage.op === '=' ? 0 : 8)}>{v}</text>
              ) : st.notes[i] ? (
                Array.from({ length: n }, (_, k) =>
                  st.notes[i] & (1 << (k + 1)) ? <text key={k} class="cage-note" x={x + 14 + (k % 3) * 18} y={y + 34 + Math.floor(k / 3) * 17}>{k + 1}</text> : null,
                )
              ) : null}
            </g>
          );
        })}
        <path class="cage-wall" d={walls.join('')} />
        <rect class="cage-wall" x={PAD} y={PAD} width={n * U} height={n * U} />
        {hint?.stage === 2 && <rect class="cage-hintcell" x={x0(hint.cell) + 2} y={y0(hint.cell) + 2} width={U - 4} height={U - 4} />}
        {!solved && <rect class="cage-sel" x={x0(sel) + 3} y={y0(sel) + 3} width={U - 6} height={U - 6} rx="2" />}
        {focused && <rect class="cage-cursor" x={x0(sel) + 6} y={y0(sel) + 6} width={U - 12} height={U - 12} rx="2" />}
      </svg>
      <p id="cage-keys" class="sr-only">
        矢印キーでマスを移動し、数字キーで数字を入れます。同じ数字をもう一度押すと消えます。M キーでメモの切り替え、Backspace キーで消す、Z キーで元に戻す、Y キーでやり直します。各マスの枠の目標と計算は、移動すると読み上げられます。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="nums" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {Array.from({ length: n }, (_, k) => (
              <button key={k} onClick={() => input(k + 1)} disabled={!memo && counts[k + 1] >= n} aria-label={`${k + 1} を${memo ? 'メモする' : '入れる'}`}>
                {k + 1}
              </button>
            ))}
          </div>
          <div class="tools">
            <button aria-pressed={memo} onClick={() => setMemo((m) => !m)}>メモ</button>
            <button onClick={erase}>消す</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value ? '答えを入れる' : 'そのマスを消す') : 'ヒント'}
            </button>
            <StartOver disabled={!(st.values.some((v) => v) || st.notes.some((v) => v))} onConfirm={() => commit({ ...st, values: empty.values, notes: empty.notes })} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.text2}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>盤面のすべての行と列に、1 から {n} までの数字を 1 つずつ入れます。</li>
              <li>太いわくで囲まれた部分が「枠」です。左上の小さな表示が、その枠の目標と計算です。</li>
              <li>＋は枠の数字を全部足した答え、×は全部かけた答えです。同じ数字が枠の中に 2 回入ることもあります（別の行・列にあるとき）。</li>
              <li>−は 2 マスの枠で、大きい数から小さい数を引いた答え。÷も 2 マスの枠で、大きい数を小さい数で割った答えです。</li>
              <li>1 マスだけの枠は、数字そのものが最初から入っています。</li>
              <li>マスをタップして選び、下の数字ボタンで入れます。「メモ」をおすと、候補の書きこみになります。同じ数字をもう一度おすと消えます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const cageGenre: Genre = {
  id: 'cage',
  name: '計算ブロック',
  short: '計算で数字を埋める',
  description: '太わくの枠ごとに、示された計算の答えになるように数字を入れます。縦と横には同じ数字が入りません。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
