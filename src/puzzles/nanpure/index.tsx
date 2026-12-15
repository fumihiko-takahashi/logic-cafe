import { useEffect, useMemo, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { boxDims, fillNotes, generate, keepFixed, nextStep, sizeForRoast, validFixed, type Nanpure, type Step } from './engine';
import { useData } from '../../store/store';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const EST: Record<Roast, number> = { light: 5, medium: 12, dark: 25 };

const NANPURE_ROAST_NOTE: Record<Roast, string> = {
  light: '6×6 の小さな盤面。はじめての方に。',
  medium: '9×9。一つずつ確実に決めていけば解けます。',
  dark: '9×9。候補を書き出して絞り込む一手が必要です。',
};

const ids = seededId('nanpure');
const parseId = ids.parse;

function meta(id: string): PuzzleMeta | undefined {
  const p = parseId(id);
  if (!p) return undefined;
  const n = sizeForRoast(p.roast);
  return {
    id,
    genre: 'nanpure',
    title: `${n}×${n} ${ids.no(p.seed)}`,
    roast: p.roast,
    estMinutes: EST[p.roast],
  };
}

interface State {
  values: number[];
  notes: number[];
  hints: number;
  /** ヒントで確定したマス（変えられない） */
  fixed: number[];
  /** 候補の書き出し（最初のヒント）を済ませたか。古い保存にはない */
  noted?: boolean;
}

const isState = (v: unknown, n: number): boolean => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.values) && s.values.length === n && Array.isArray(s.notes) && s.notes.length === n && Number.isInteger(s.hints);
};

const FIXED_NOTICE = 'ヒントで確定したところは変えられません。';

interface Hint {
  /** notes: 候補を書き出しただけ。次に押すと、ふつうのヒントから始まる */
  kind?: 'notes';
  stage: 1 | 2;
  cell: number;
  value: number;
  text: string;
}

function describe(step: Step, size: number): string {
  const { rows, cols } = boxDims(size as 6 | 9);
  const r = Math.floor(step.cell / size) + 1;
  const c = (step.cell % size) + 1;
  const box = Math.floor((r - 1) / rows) * (size / cols) + Math.floor((c - 1) / cols) + 1;
  switch (step.reason) {
    case 'naked': return `候補が 1 つに絞れるマスがあります。${r} 行目を見てみましょう。`;
    case 'hidden-row': return `${r} 行目に、入る場所が 1 か所しかない数字があります。`;
    case 'hidden-col': return `${c} 列目に、入る場所が 1 か所しかない数字があります。`;
    case 'hidden-box': return `左上から数えて ${box} 番目のブロックに、入る場所が 1 か所しかない数字があります。`;
    case 'advanced': return `候補を書き出して絞り込むと、決まるマスが見えてきます。${r} 行目のあたりに注目してみましょう。`;
  }
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = parseId(id)!;
  const puzzle: Nanpure = useMemo(() => generate(p.roast, p.seed), [id]);
  const { size, givens, solution } = puzzle;
  const { rows: bRows, cols: bCols } = boxDims(size);
  const settings = useData().settings;

  const empty: State = { values: givens.map(() => 0), notes: givens.map(() => 0), hints: 0, fixed: [] };
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, givens.length)) return empty;
    const s = saved as State;
    // 古い保存（fixed なし）は空として読む。正しくない fixed は捨てる
    return { ...s, fixed: validFixed(s.fixed ?? [], s.values, solution, givens) ? (s.fixed ?? []) : [] };
  });
  const isFixed = (i: number) => st.fixed.includes(i);
  /** 別の履歴の状態へ移るとき、確定したマスとヒント回数は今のまま残す */
  const keep = (s: State): State => {
    const values = keepFixed(s.values, st.fixed, solution);
    const notes = s.notes.slice();
    for (const i of st.fixed) notes[i] = 0;
    return { ...s, values, notes, fixed: st.fixed, hints: st.hints, noted: st.noted };
  };
  const [sel, setSel] = useState<number>(givens.findIndex((v) => v === 0));
  const [memo, setMemo] = useState(false);
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');

  const value = (i: number) => givens[i] || st.values[i];
  const grid = givens.map((_, i) => value(i));

  /** ヒントの回数だけ増やして保存する（盤面は変えないので、元に戻す履歴には積まない） */
  const countHint = () => {
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  const commit = (next: State) => {
    setPast((h) => [...h.slice(-200), st]);
    setFuture([]);
    setSt(next);
    setHint(null);
    setNotice('');
    onSave(next);
    const full = next.values.every((v, i) => givens[i] || v);
    if (full) {
      const ok = next.values.every((v, i) => givens[i] || v === solution[i]);
      if (ok) onSolved({ hintsUsed: next.hints });
      else setNotice('すべて埋まりましたが、どこかに違う数字があるようです。');
    }
  };

  const peers = (a: number, b: number) =>
    Math.floor(a / size) === Math.floor(b / size) ||
    a % size === b % size ||
    (Math.floor(a / size / bRows) === Math.floor(b / size / bRows) && Math.floor((a % size) / bCols) === Math.floor((b % size) / bCols));

  const input = (n: number) => {
    if (solved || sel < 0 || givens[sel]) return;
    if (isFixed(sel)) {
      setNotice(FIXED_NOTICE);
      return;
    }
    if (memo) {
      if (st.values[sel]) return;
      const notes = st.notes.slice();
      notes[sel] ^= 1 << n;
      commit({ ...st, notes });
      return;
    }
    const values = st.values.slice();
    values[sel] = values[sel] === n ? 0 : n;
    const notes = st.notes.slice();
    if (values[sel]) {
      notes[sel] = 0;
      // 同じ行・列・ブロックのメモから、その数字を消す
      for (let i = 0; i < size * size; i++) if (i !== sel && peers(i, sel)) notes[i] &= ~(1 << n);
    }
    commit({ ...st, values, notes });
  };

  const erase = () => {
    if (solved || sel < 0 || givens[sel]) return;
    if (isFixed(sel)) {
      setNotice(FIXED_NOTICE);
      return;
    }
    const values = st.values.slice();
    const notes = st.notes.slice();
    values[sel] = 0;
    notes[sel] = 0;
    commit({ ...st, values, notes });
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = keep(past[past.length - 1]);
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [first, ...rest] = future;
    const next = keep(first);
    setFuture(rest);
    setSt(next);
    onSave(next);
  };

  const askHint = () => {
    if (solved) return;
    if (hint && !hint.kind && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      setSel(hint.cell);
      return;
    }
    if (hint && hint.stage === 2) {
      // 3 段階目：答えを入れる
      const values = st.values.slice();
      values[hint.cell] = hint.value;
      const notes = st.notes.slice();
      notes[hint.cell] = 0;
      if (hint.value) for (let i = 0; i < size * size; i++) if (i !== hint.cell && peers(i, hint.cell)) notes[i] &= ~(1 << hint.value);
      setSel(hint.cell);
      commit({ ...st, values, notes, hints: st.hints + 1, fixed: hint.value && !isFixed(hint.cell) ? [...st.fixed, hint.cell] : st.fixed });
      return;
    }
    const wrong = st.values.findIndex((v, i) => v && v !== solution[i]);
    if (wrong >= 0) {
      setHint({ stage: 1, cell: wrong, value: 0, text: '違う数字が入っているマスがあります。もう一度押すと場所を示します。' });
      countHint();
      return;
    }
    // 最初のヒント：空いているマスに、機械的に集めた候補を書き出す
    // 書き出しは 1 回だけ。そのあとは、ふつうのヒントに進む
    const filled = st.noted ? null : fillNotes(grid, st.notes, size);
    if (filled) {
      commit({ ...st, notes: filled, hints: st.hints + 1, noted: true });
      setHint({ kind: 'notes', stage: 1, cell: -1, value: 0, text: '空いているマスに、入りうる数字を候補として書き出しました。候補が 1 つだけのマスや、行・列・ブロックで 1 か所にしか入らない数字を探してみましょう。' });
      return;
    }
    const step = nextStep(grid, size);
    const cell = step?.cell ?? grid.findIndex((v) => v === 0);
    if (cell < 0) return;
    setHint({ stage: 1, cell, value: solution[cell], text: step ? describe(step, size) : '空いているマスから、もう一度見直してみましょう。' });
    countHint();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (/^[1-9]$/.test(k) && Number(k) <= size) input(Number(k));
      else if (k === 'Backspace' || k === 'Delete' || k === '0') erase();
      else if (k === 'm' || k === 'M') setMemo((m) => !m);
      else if (k.startsWith('Arrow')) {
        const cur = sel < 0 ? 0 : sel;
        const r = Math.floor(cur / size), c = cur % size;
        const nr = k === 'ArrowUp' ? (r + size - 1) % size : k === 'ArrowDown' ? (r + 1) % size : r;
        const nc = k === 'ArrowLeft' ? (c + size - 1) % size : k === 'ArrowRight' ? (c + 1) % size : c;
        setSel(nr * size + nc);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 同じ行・列・ブロックに同じ数字が入ったマスは、書きこむたびに赤く示す
  const clash = new Set<number>();
  if (!solved) grid.forEach((v, i) => { if (v && grid.some((w, j) => j !== i && w === v && peers(i, j))) clash.add(i); });
  const selVal = sel >= 0 ? value(sel) : 0;
  const counts = Array.from({ length: size + 1 }, (_, n) => grid.filter((v) => v === n).length);
  const noteCols = 3;

  return (
    <div>
      <div class="board" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }} role="group" aria-label="ナンプレの盤面">
        {grid.map((v, i) => {
          const r = Math.floor(i / size), c = i % size;
          const cls = [
            'cell',
            givens[i] ? 'given' : '',
            i === sel ? 'sel' : sel >= 0 && peers(i, sel) ? 'peer' : '',
            v && v === selVal && i !== sel ? 'same' : '',
            (c + 1) % bCols === 0 && c < size - 1 ? 'br' : '',
            (r + 1) % bRows === 0 && r < size - 1 ? 'bb' : '',
            settings.nanpureMistakeHighlight && !givens[i] && v && v !== solution[i] ? 'wrong' : '',
            clash.has(i) ? 'clash' : '',
            hint && hint.stage === 2 && hint.cell === i ? 'hint-cell' : '',
            isFixed(i) ? 'locked' : '',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={i}
              class={cls}
              aria-label={`${r + 1} 行 ${c + 1} 列、${v ? v : '空欄'}${givens[i] ? '（問題の数字）' : ''}${isFixed(i) ? '（ヒントで確定）' : ''}${clash.has(i) ? '（同じ行・列・ブロックに同じ数字があります）' : ''}`}
              style={isFixed(i) && !clash.has(i) ? { color: 'var(--ink)', fontWeight: 700 } : undefined}
              onClick={() => setSel(i)}
            >
              {v ? (
                v
              ) : st.notes[i] ? (
                <span class="notes" style={{ gridTemplateColumns: `repeat(${noteCols}, 1fr)` }}>
                  {Array.from({ length: size }, (_, k) => <span key={k}>{st.notes[i] & (1 << (k + 1)) ? k + 1 : ''}</span>)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {!solved && (
        <div class="pad">
          <div class="nums" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
            {Array.from({ length: size }, (_, k) => (
              <button key={k} onClick={() => input(k + 1)} disabled={!memo && counts[k + 1] >= size} aria-label={`${k + 1} を入れる`}>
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
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.kind ? 'つぎのヒント' : hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value ? '答えを入れる' : 'そのマスを消す') : 'ヒント'}
            </HintGate>
            <StartOver disabled={!(st.values.some((v, i) => v && !isFixed(i)) || st.notes.some((v) => v))} onConfirm={() => commit({ ...st, values: keepFixed(empty.values, st.fixed, solution), notes: empty.notes })} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value ? '光っているマスに注目してみましょう。' : '光っているマスの数字を見直してみましょう。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>空いているマスに 1 から {size} の数字を入れます。</li>
              <li>同じ行・同じ列・太線で囲まれたブロックに、同じ数字は入りません。</li>
              <li>最初のヒントでは、空いているマスに入りうる数字を候補として書き出します。</li>
              <li>同じ行・列・ブロックに同じ数字が入ると、そのマスを赤く示します。</li>
              <li>ヒントで入れたところは確定し、あとから変えられません。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const nanpureGenre: Genre = {
  id: 'nanpure',
  name: 'ナンプレ',
  short: '数字を埋める',
  description: '縦・横・ブロックに同じ数字が並ばないように。数字を一つずつ確かめながら埋めていきます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NANPURE_ROAST_NOTE,
    newId: ids.make,
    isGenerated: (id) => parseId(id) !== null,
  },
};
