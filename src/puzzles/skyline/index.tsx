import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import { useData } from '../../store/store';
import { clashes, generate, nextStep, SIZE, type Skyline, type Step } from './engine';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './skyline.css';

const EST: Record<Roast, number> = { light: 4, medium: 9, dark: 18 };

const NOTE: Record<Roast, string> = {
  light: '4×4。外の数字と、同じ行・列の高さから決めていけば解けます。',
  medium: '5×5。行や列の並び方を書き出して考える一手が要ります。',
  dark: '6×6。外の数字が少なめ。並び方を何度も書き出して絞り込みます。',
};

const ids = seededId('skyline');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'skyline', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

interface State {
  values: number[];
  /** メモ（高さ v を bit v で持つ） */
  notes: number[];
  hints: number;
  /** ヒントで確定したマス（変えられない） */
  fixed: number[];
}

function readState(v: unknown, pz: Skyline): State | null {
  const s = v as State | null;
  const N = pz.n * pz.n;
  const okInt = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
  if (!s || typeof s !== 'object') return null;
  if (!Array.isArray(s.values) || s.values.length !== N || !s.values.every((x) => okInt(x, 0, pz.n))) return null;
  if (!Array.isArray(s.notes) || s.notes.length !== N || !s.notes.every((x) => okInt(x, 0, (1 << (pz.n + 1)) - 1))) return null;
  if (!okInt(s.hints, 0, 1e6) || !Array.isArray(s.fixed)) return null;
  // ヒントで確定したマスは、正しい高さが入っているものだけ
  if (!s.fixed.every((i) => okInt(i, 0, N - 1) && s.values[i] === pz.solution[i])) return null;
  // 最初から入っているマスに書きこんだ記録は受け付けない
  if (s.values.some((x, i) => x && pz.givens[i])) return null;
  // 埋まりきって正しい盤面（解けた後の記録）は受け付けない（操作も結果も出なくなるため）
  if (s.values.every((x, i) => (pz.givens[i] || x) === pz.solution[i])) return null;
  return s;
}

const FIXED_NOTICE = 'ヒントで確定したところは変えられません。';

interface Hint {
  stage: 1 | 2;
  cell: number;
  value: number;
  text: string;
  line?: Step['line'];
}

function describe(step: Step, n: number): string {
  const r = Math.floor(step.cell / n) + 1;
  const c = (step.cell % n) + 1;
  switch (step.reason) {
    case 'naked': return `入る高さが 1 つに絞れるマスがあります。${r} 行目を見てみましょう。外の数字と、同じ行・列の高さから考えます。`;
    case 'hidden-row': return `${r} 行目に、入る場所が 1 か所しかない高さがあります。`;
    case 'hidden-col': return `${c} 列目に、入る場所が 1 か所しかない高さがあります。`;
    case 'line': {
      const L = step.line!;
      const name = L.kind === 'row' ? `${L.index + 1} 行目` : `${L.index + 1} 列目`;
      return `${name}の並び方を、外の数字に合うように書き出してみましょう。どの並び方でも入らない高さを除くと、決まるマスが見えてきます。`;
    }
  }
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const pz = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n, clues, givens, solution } = pz;
  const N = n * n;
  const settings = useData().settings;

  const empty: State = { values: new Array(N).fill(0), notes: new Array(N).fill(0), hints: 0, fixed: [] };
  const [st, setSt] = useState<State>(() => readState(saved, pz) ?? empty);
  const [sel, setSel] = useState<number>(() => givens.findIndex((v) => v === 0));
  const [memo, setMemo] = useState(false);
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');

  const isFixed = (i: number) => st.fixed.includes(i);
  const value = (i: number) => givens[i] || st.values[i];
  const grid = Array.from({ length: N }, (_, i) => value(i));

  /** 別の履歴の状態へ移るとき、確定したマスとヒント回数は今のまま残す */
  const keep = (s: State): State => {
    const values = s.values.slice();
    const notes = s.notes.slice();
    for (const i of st.fixed) { values[i] = solution[i]; notes[i] = 0; }
    return { ...s, values, notes, fixed: st.fixed, hints: st.hints };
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
      if (ok) onSolved({ hintsUsed: next.hints, explanation: '外の数字 1 の先には、いちばん高いビルがあります。外の数字が n なら、低い順に並びます。こうした端の手がかりから始めて、行や列の並び方を書き出していくと、高さが一つずつ決まっていきます。'.replace('n なら', `${n} なら`) });
      else setNotice('すべて埋まりましたが、どこかに違う高さがあるようです。');
    }
  };

  const peers = (a: number, b: number) => Math.floor(a / n) === Math.floor(b / n) || a % n === b % n;

  const input = (v: number) => {
    if (solved || sel < 0 || givens[sel]) return;
    if (isFixed(sel)) { setNotice(FIXED_NOTICE); return; }
    if (memo) {
      if (st.values[sel]) return;
      const notes = st.notes.slice();
      notes[sel] ^= 1 << v;
      commit({ ...st, notes });
      return;
    }
    const values = st.values.slice();
    values[sel] = values[sel] === v ? 0 : v;
    const notes = st.notes.slice();
    if (values[sel]) {
      notes[sel] = 0;
      // 同じ行・列のメモから、その高さを消す
      for (let i = 0; i < N; i++) if (i !== sel && peers(i, sel)) notes[i] &= ~(1 << v);
    }
    commit({ ...st, values, notes });
  };

  const erase = () => {
    if (solved || sel < 0 || givens[sel]) return;
    if (isFixed(sel)) { setNotice(FIXED_NOTICE); return; }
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
    setHint(null);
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
    onSave(next);
  };

  const countHint = () => {
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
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
      setSel(hint.cell);
      commit({ ...st, values, notes, fixed: hint.value && !isFixed(hint.cell) ? [...st.fixed, hint.cell] : st.fixed });
      return;
    }
    const wrong = st.values.findIndex((v, i) => v && v !== solution[i]);
    if (wrong >= 0) {
      setHint({ stage: 1, cell: wrong, value: 0, text: '違う高さが入っているマスがあります。もう一度押すと場所を示します。' });
      countHint();
      return;
    }
    const step = nextStep(n, clues, grid);
    const cell = step?.cell ?? grid.findIndex((v) => v === 0);
    if (cell < 0) return;
    const first = st.hints === 0 ? `外の数字が 1 なら、すぐ隣は ${n}（いちばん高いビル）です。外の数字が大きいほど、手前には低いビルが並びます。` : '';
    setHint({ stage: 1, cell, value: solution[cell], text: first + (step ? describe(step, n) : '空いているマスから、もう一度見直してみましょう。'), line: step?.line });
    countHint();
  };

  // キーの処理は、いつも最新の選択と盤面で行う（描き直しの直後にすぐ押されても、前の選択に入らないように）
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as Element | null;
      if (t && t.closest('input, textarea, select, [contenteditable="true"], .memo-pad')) return;
      const k = e.key;
      if (/^[1-9]$/.test(k) && Number(k) <= n) input(Number(k));
      else if (k === 'Backspace' || k === 'Delete' || k === '0') erase();
      else if (k === 'm' || k === 'M') setMemo((m) => !m);
      else if (k.startsWith('Arrow')) {
        const cur = sel < 0 ? 0 : sel;
        const r = Math.floor(cur / n), c = cur % n;
        const nr = k === 'ArrowUp' ? (r + n - 1) % n : k === 'ArrowDown' ? (r + 1) % n : r;
        const nc = k === 'ArrowLeft' ? (c + n - 1) % n : k === 'ArrowRight' ? (c + 1) % n : c;
        setSel(nr * n + nc);
      } else return;
      e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selVal = sel >= 0 ? value(sel) : 0;
  const counts = Array.from({ length: n + 1 }, (_, v) => grid.filter((x) => x === v).length);
  // ルールに合わないところ（同じ行・列の同じ高さ、もう合わせられない外の数字）は、書きこむたびに赤く示す
  const bad = solved ? null : clashes(n, clues, grid);
  const badCells = new Set(bad?.cells ?? []);
  const lineOn = (kind: 'row' | 'col', k: number) => hint?.stage === 2 && hint.line?.kind === kind && hint.line.index === k;
  const clue = (v: number, kind: 'row' | 'col', k: number, where: string, broken = false) => (
    <span class={`sky-clue${v ? '' : ' none'}${lineOn(kind, k) ? ' on' : ''}${broken ? ' broken' : ''}`} {...(v ? { role: 'img', 'aria-label': `${where}から見えるビル ${v}${broken ? '（今の高さでは合いません）' : ''}` } : { 'aria-hidden': 'true' })}>
      {v || ''}
    </span>
  );

  return (
    <div>
      <div class="sky-frame" style={{ '--n': n } as Record<string, string | number>}>
        <div class="sky-top">{clues.top.map((v, c) => clue(v, 'col', c, `${c + 1} 列目の上`, bad?.clues.top[c]))}</div>
        <div class="sky-left">{clues.left.map((v, r) => clue(v, 'row', r, `${r + 1} 行目の左`, bad?.clues.left[r]))}</div>
        <div class="board sky-board" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} role="group" aria-label={`見えるビルの盤面（${n}×${n}）`}>
          {grid.map((v, i) => {
            const r = Math.floor(i / n), c = i % n;
            const cls = [
              'cell',
              givens[i] ? 'given' : '',
              i === sel ? 'sel' : sel >= 0 && peers(i, sel) ? 'peer' : '',
              v && v === selVal && i !== sel ? 'same' : '',
              settings.nanpureMistakeHighlight && !givens[i] && v && v !== solution[i] ? 'wrong' : '',
              badCells.has(i) ? 'clash' : '',
              hint && hint.stage === 2 && hint.cell === i ? 'hint-cell' : '',
              (lineOn('row', r) || lineOn('col', c)) && !(hint?.cell === i) ? 'sky-line' : '',
            ].filter(Boolean).join(' ');
            return (
              <button
                key={i}
                class={cls}
                aria-label={`${r + 1} 行 ${c + 1} 列、${v ? `高さ ${v}` : '空欄'}${givens[i] ? '（最初から入っている高さ）' : ''}${isFixed(i) ? '（ヒントで確定）' : ''}${badCells.has(i) ? '（同じ行か列に同じ高さがあります）' : ''}`}
                style={isFixed(i) && !badCells.has(i) ? { color: 'var(--ink)', fontWeight: 700 } : undefined}
                onClick={() => setSel(i)}
              >
                {v ? (
                  v
                ) : st.notes[i] ? (
                  <span class="notes" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                    {Array.from({ length: n }, (_, k) => <span key={k}>{st.notes[i] & (1 << (k + 1)) ? k + 1 : ''}</span>)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div class="sky-right">{clues.right.map((v, r) => clue(v, 'row', r, `${r + 1} 行目の右`, bad?.clues.right[r]))}</div>
        <div class="sky-bottom">{clues.bottom.map((v, c) => clue(v, 'col', c, `${c + 1} 列目の下`, bad?.clues.bottom[c]))}</div>
      </div>

      {!solved && (
        <div class="pad">
          <div class="nums" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {Array.from({ length: n }, (_, k) => (
              <button key={k} onClick={() => input(k + 1)} disabled={!memo && counts[k + 1] >= n} aria-label={`高さ ${k + 1} を入れる`}>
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
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.value ? '答えを入れる' : 'そのマスを消す') : 'ヒント'}
            </HintGate>
            <StartOver
              disabled={!(st.values.some((v, i) => v && !isFixed(i)) || st.notes.some((v) => v))}
              onConfirm={() => {
                const values = new Array(N).fill(0);
                for (const i of st.fixed) values[i] = solution[i];
                commit({ ...st, values, notes: new Array(N).fill(0) });
              }}
            />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value ? `光っているマスに注目してみましょう${hint.line ? '（薄く色のついた行・列の並び方から決まります）' : ''}。` : '光っているマスの高さを見直してみましょう。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>マスに高さ 1 から {n} のビルを建てます。数字がビルの高さです。</li>
              <li>同じ行・同じ列に、同じ高さのビルは建ちません。</li>
              <li>盤面の外の数字は、その位置から行（列）を見たときに見えるビルの数です。手前に高いビルがあると、その後ろの低いビルは隠れて見えません。</li>
              <li>例：左から 2・4・1・3 と並ぶと、左からは 2 と 4 の 2 つ、右からは 3 と 4 の 2 つが見えます。</li>
              <li>同じ行・列に同じ高さが入ったマスや、今の高さではもう合わせられない外の数字は、赤く示します。</li>
              <li>ヒントで入れたところは確定し、あとから変えられません。</li>
              <li>キーボードでは、矢印キーで移動、数字キーで入力、Backspace で消す、M キーでメモに切り替えます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const skylineGenre: Genre = {
  id: 'skyline',
  name: '見えるビル',
  short: '見える数から高さを決める',
  description: 'マスに高さの違うビルを建てます。同じ行・列に同じ高さは建ちません。盤面の外の数字は、そこから見えるビルの数です。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
