import { useMemo, useRef, useState } from 'preact/hooks';
import './magic.css';
import { generate, isMagic, layout, lineName, nextStep, SIZE, type Magic, type Step } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const EST: Record<Roast, number> = { light: 4, medium: 10, dark: 20 };

const NOTE: Record<Roast, string> = {
  light: '4×4 で、数字が 10 個入っています。一つだけ空いた列を探して足し引きするだけで解けます。',
  medium: '5×5 で、数字が 12 個入っています。合計と使った数字から、入る数を絞り込みます。',
  dark: '5×5 で、入っている数字は 10 個ほど。候補が二つ三つに絞れた場所で、場合分けをします。',
};

const ids = seededId('magic');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'magic', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

interface State {
  values: number[];
  hints: number;
}

function isState(v: unknown, pz: Magic): v is State {
  const s = v as State | null;
  const cells = pz.n * pz.n;
  return (
    !!s && typeof s === 'object' && Array.isArray(s.values) && s.values.length === cells &&
    s.values.every((x, i) => Number.isInteger(x) && x >= 0 && x <= cells && (!pz.givens[i] || x === 0)) &&
    new Set(s.values.filter(Boolean)).size === s.values.filter(Boolean).length &&
    Number.isInteger(s.hints) && s.hints >= 0
  );
}

interface Hint {
  stage: 1 | 2;
  step: Step | null;
  cell: number;
  value: number;
  /** 光らせる線（layout.lines の添字） */
  lines: number[];
  text: string;
}

function describe(step: Step, n: number): { text: string; lines: number[] } {
  const L = layout(n);
  const cl = L.cellLines[step.cell];
  switch (step.reason) {
    case 'line': {
      const l = L.lines[step.line!];
      return { text: `${lineName(l)}は、空いているマスが 1 つだけです。合計との差を考えてみましょう。`, lines: [step.line!] };
    }
    case 'cand':
      return { text: '使われていない数字と、各列の合計を見比べると、入る数が 1 つに絞れるマスがあります。', lines: cl };
    case 'hidden':
      return { text: 'ある数字が、盤面のどこにも入れそうにない中で、1 か所だけ入れるマスがあります。', lines: cl };
    default:
      return { text: '入る数が 2、3 個に絞れるマスがあります。それぞれ仮に入れてみて、合計が合わなくなる方を消してみましょう。', lines: cl };
  }
}

type SumState = '' | 'ok' | 'over';

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const pz: Magic = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n, total, givens, solution } = pz;
  const L = useMemo(() => layout(n), [n]);
  const cells = n * n;

  const empty: State = { values: givens.map(() => 0), hints: 0 };
  const [st, setSt] = useState<State>(isState(saved, pz) ? saved : empty);
  const [sel, setSel] = useState<number>(Math.max(0, givens.findIndex((v) => v === 0)));
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const typed = useRef({ at: 0, buf: '' });

  const grid = givens.map((g, i) => g || st.values[i]);
  const usedBy = new Set(grid.filter(Boolean));

  const commit = (next: State, say = '') => {
    setPast((h) => [...h.slice(-200), st]);
    setFuture([]);
    setSt(next);
    setHint(null);
    setNotice('');
    setSaid(say);
    onSave(next);
    const g = givens.map((v, i) => v || next.values[i]);
    if (g.every(Boolean)) {
      if (isMagic(n, g)) onSolved({ hintsUsed: next.hints, explanation: explain(pz) });
      else setNotice('すべて埋まりましたが、合計がそろっていない列があります。赤くなっている合計を手がかりに見直してみましょう。');
    }
  };

  const setCell = (i: number, v: number) => {
    if (solved || givens[i]) return;
    const values = st.values.slice();
    values[i] = v;
    const r = Math.floor(i / n) + 1, c = (i % n) + 1;
    commit({ ...st, values }, v ? `${r} 行 ${c} 列に ${v} を入れました` : `${r} 行 ${c} 列を空にしました`);
  };

  const input = (v: number) => {
    if (solved || sel < 0 || givens[sel]) return;
    if (st.values[sel] === v) return setCell(sel, 0);
    if (usedBy.has(v)) return;
    setCell(sel, v);
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setHint(null);
    setSaid('一つ戻しました');
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [next, ...rest] = future;
    setFuture(rest);
    setSt(next);
    setHint(null);
    setSaid('一つ進めました');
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
      setSel(hint.cell);
      const values = st.values.slice();
      values[hint.cell] = hint.value;
      commit({ ...st, values }, `ヒントで ${hint.value} を入れました`);
      return;
    }
    const wrong = st.values.findIndex((v, i) => v && v !== solution[i]);
    const count = () => {
      const next = { ...st, hints: st.hints + 1 };
      setSt(next);
      onSave(next);
    };
    if (wrong >= 0) {
      setHint({ stage: 1, step: null, cell: wrong, value: solution[wrong], lines: L.cellLines[wrong], text: '違う数字が入っているマスがあります。赤くなっている合計の線を手がかりに探してみましょう。もう一度押すと場所を示します。' });
      count();
      return;
    }
    const step = nextStep(n, grid);
    const cell = step ? step.cell : grid.findIndex((v) => !v);
    if (cell < 0) return;
    const d = step ? describe(step, n) : { text: '空いているマスから、もう一度見直してみましょう。', lines: L.cellLines[cell] };
    setHint({ stage: 1, step, cell, value: solution[cell], lines: d.lines, text: d.text });
    count();
  };

  const focusCell = (i: number) => {
    setSel(i);
    cellRefs.current[i]?.focus();
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    const r = Math.floor(i / n), c = i % n;
    if (k.startsWith('Arrow')) {
      const nr = k === 'ArrowUp' ? (r + n - 1) % n : k === 'ArrowDown' ? (r + 1) % n : r;
      const nc = k === 'ArrowLeft' ? (c + n - 1) % n : k === 'ArrowRight' ? (c + 1) % n : c;
      focusCell(nr * n + nc);
      e.preventDefault();
    } else if (/^[0-9]$/.test(k)) {
      if (solved || givens[i]) return;
      const now = Date.now();
      const t = typed.current;
      let buf = now - t.at < 900 ? t.buf + k : k;
      if (Number(buf) > cells) buf = k;
      t.at = now;
      t.buf = buf;
      const v = Number(buf);
      if (v >= 1 && v <= cells && st.values[i] !== v && (!usedBy.has(v) || st.values[i] === v)) setCell(i, v);
      e.preventDefault();
    } else if (k === 'Backspace' || k === 'Delete') {
      if (st.values[i]) setCell(i, 0);
      e.preventDefault();
    } else if (k === 'z' || k === 'Z') {
      undo();
      e.preventDefault();
    } else if (k === 'y' || k === 'Y') {
      redo();
      e.preventDefault();
    }
  };

  const sums = L.lines.map((l) => {
    let s = 0, k = 0;
    for (const c of l.cells) { if (grid[c]) s += grid[c]; else k++; }
    const state: SumState = k === 0 ? (s === total ? 'ok' : 'over') : s > total ? 'over' : '';
    return { s, state };
  });
  const sumCell = (li: number, style: Record<string, string | number>, arrow = '') => (
    <div
      class={`mg-sum${sums[li].state ? ' ' + sums[li].state : ''}`}
      style={style}
      aria-label={`${lineName(L.lines[li])}の合計 ${sums[li].s}${sums[li].state === 'ok' ? '、そろいました' : sums[li].state === 'over' ? '、合っていません' : ''}`}
      role="img"
    >
      {arrow && <span class="arr" aria-hidden="true">{arrow}</span>}
      <span>{sums[li].s}</span>
    </div>
  );

  const hlLines = hint && hint.stage === 2 ? hint.lines : [];
  const hlCells = new Set<number>(hlLines.flatMap((li) => L.lines[li].cells));
  const selVal = sel >= 0 ? grid[sel] : 0;
  const padCols = n;

  return (
    <div class="magic">
      <p class="mg-total">どの行・列・斜めも合計 <b>{total}</b></p>
      <div class="mg-wrap" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr)) minmax(0, 0.85fr)` }}>
        {sumCell(n * 2 + 1, { gridRow: 1, gridColumn: n + 1 }, '↙')}
        {grid.map((v, i) => {
          const r = Math.floor(i / n), c = i % n;
          const bad = !givens[i] && v && v !== solution[i] && sums.some((s, li) => s.state === 'over' && L.cellLines[i].includes(li));
          const cls = [
            'mg-cell',
            givens[i] ? 'given' : '',
            i === sel ? 'sel' : '',
            v && v === selVal && i !== sel ? 'same' : '',
            hlCells.has(i) ? 'hl' : '',
            hint && hint.stage === 2 && hint.cell === i ? 'hint-cell' : '',
            bad ? 'bad' : '',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={i}
              ref={(el) => { cellRefs.current[i] = el; }}
              class={cls}
              style={{ gridRow: r + 2, gridColumn: c + 1 }}
              tabIndex={i === sel ? 0 : -1}
              aria-label={`${r + 1} 行 ${c + 1} 列、${v ? v : '空欄'}${givens[i] ? '（最初から）' : ''}`}
              aria-describedby="mg-keys"
              onClick={() => setSel(i)}
              onFocus={() => setSel(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {v || ''}
            </button>
          );
        })}
        <div class="mg-frame" style={{ gridRow: `2 / span ${n}`, gridColumn: `1 / span ${n}` }} aria-hidden="true" />
        {Array.from({ length: n }, (_, r) => sumCell(r, { gridRow: r + 2, gridColumn: n + 1 }))}
        {Array.from({ length: n }, (_, c) => sumCell(n + c, { gridRow: n + 2, gridColumn: c + 1 }))}
        {sumCell(n * 2, { gridRow: n + 2, gridColumn: n + 1 }, '↘')}
      </div>
      <p id="mg-keys" class="sr-only">
        矢印キーでマスを移動し、数字キーで数を入れます（2 けたの数は続けて押します）。Backspace キーで消し、Z キーで戻し、Y キーで進めます。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="nums mg-nums" style={{ gridTemplateColumns: `repeat(${padCols}, minmax(0, 1fr))` }} role="group" aria-label="数字">
            {Array.from({ length: cells }, (_, k) => {
              const v = k + 1;
              const used = usedBy.has(v) && !(sel >= 0 && st.values[sel] === v);
              return (
                <button
                  key={v}
                  class={givens.includes(v) ? 'is-given' : ''}
                  onClick={() => input(v)}
                  disabled={used || sel < 0 || !!givens[sel]}
                  aria-label={used ? `${v}（使用ずみ）` : `${v} を入れる`}
                >
                  {v}
                </button>
              );
            })}
          </div>
          <div class="tools mg-tools">
            <button onClick={() => sel >= 0 && st.values[sel] && setCell(sel, 0)} disabled={sel < 0 || !st.values[sel]}>消す</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? '答えを入れる' : 'ヒント'}
            </button>
            <StartOver disabled={!st.values.some((v) => v)} onConfirm={() => commit({ ...st, values: empty.values }, 'すべて消しました')} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : `光っているマスと線に注目してみましょう。`}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>1 から {cells} までの数字を、{n}×{n} のマスに 1 つずつ使います。同じ数字は 2 回使えません。</li>
          <li>どの行も、どの列も、2 本の斜めも、合計がすべて {total} になるようにします。</li>
          <li>最初から入っている数字（地色のついたマス）は変えられません。</li>
          <li>マスを押して選び、下の数字を押して入れます。使いきった数字はうすくなります。もう一度同じ数字を押すか「消す」で空に戻せます。</li>
          <li>各行の右、各列の下、斜めの端に、今の合計が出ます。{total} ちょうどなら色が変わり、超えると赤くなります。</li>
          <li>キーボードでは矢印キーで移動し、数字キーで入力できます。</li>
        </ul>
      </details>
    </div>
  );
}

function explain(pz: Magic): string {
  const { n, total } = pz;
  return [
    `どの行・列・斜めも合計 ${total} の ${n}×${n} の魔方陣です。`,
    `空いたマスが 1 つだけの線を見つけたら、合計 ${total} から今ある数を引けば、入る数が決まります。`,
    pz.n === 5 ? '使った数字をはぶいて、入れる数を絞り込むのが、5×5 でのこつです。' : '',
  ].filter(Boolean).join('\n');
}

export const magicGenre: Genre = {
  id: 'magic',
  name: '魔方陣',
  short: '合計をそろえる',
  description: '縦・横・斜めのどの列も合計が同じになるように、空いたマスに 1 から順の数字を入れます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
