import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { numText } from '../expr';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { CELLS, CELL_COUNT, SPEC, generate, lineKey, lineOf, linesFor, sumOf } from './engine';
import './hexsum.css';

const EST: Record<Roast, number> = { light: 3, medium: 6, dark: 10 };

const NOTE: Record<Roast, string> = {
  light: '1〜9 の数。目標は 1 つ。',
  medium: '1〜15 の数。目標は 2 つ。',
  dark: 'マイナスの数も入ります。目標は 3 つ。',
};

const ids = seededId('hexsum');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'hexsum', title: `六角形の和 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State {
  /** 目標ごとに、見つけた並び（端・真ん中・端の順） */
  found: number[][][];
  sel: number[];
  hints: number;
}

const emptyState = (rounds: number): State => ({ found: Array.from({ length: rounds }, () => []), sel: [], hints: 0 });

const isCells = (v: unknown, max: number): v is number[] =>
  Array.isArray(v) && v.length <= max && v.every((i) => Number.isInteger(i) && i >= 0 && i < CELL_COUNT) && new Set(v).size === v.length;

function isState(v: unknown, rounds: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object'
    && Array.isArray(s.found) && s.found.length === rounds
    && s.found.every((r) => Array.isArray(r) && r.length <= 27 && r.every((l) => isCells(l, 3) && lineOf(l) !== null))
    && isCells(s.sel, 3)
    && Number.isInteger(s.hints) && s.hints >= 0;
}

/** マスの中心（とがった方が上の六角形） */
const R = 30;
const center = (i: number) => {
  const { q, r } = CELLS[i];
  return { x: R * Math.sqrt(3) * (q + r / 2), y: R * 1.5 * r };
};
const hexPath = (i: number) => {
  const { x, y } = center(i);
  const r = R - 2;
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k - Math.PI / 2;
    return `${k ? 'L' : 'M'}${(x + r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)}`;
  }).join('') + 'Z';
};
/** 読み上げ用の場所「上から 2 段目、左から 3 番目」 */
const where = (i: number) => {
  const { q, r } = CELLS[i];
  return `上から ${r + 3} 段目、左から ${q - Math.max(-2, -2 - r) + 1} 番目`;
};
const W = R * Math.sqrt(3) * 5 + 8, H = R * 1.5 * 4 + R * 2 + 8;

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const { nums, targets } = useMemo(() => generate(p.roast, p.seed), [id]);
  const rounds = SPEC[p.roast].rounds;
  const all = useMemo(() => targets.map((t) => linesFor(nums, t)), [nums, targets]);
  // 保存データは、その目標の答えになる並びだけを、重ならないように残す
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, rounds)) return emptyState(rounds);
    const found = saved.found.map((f, r) => {
      const keys = new Set<string>();
      return f.filter((l) => {
        const k = lineKey(l);
        if (sumOf(nums, l) !== targets[r] || keys.has(k)) return false;
        keys.add(k);
        return true;
      });
    });
    return { ...saved, found };
  });
  const stRef = useRef(st);
  const [hint, setHint] = useState<{ stage: 1 | 2; line: number[] } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;

  const roundOf = (s: State) => {
    const k = s.found.findIndex((f, r) => f.length < all[r].length);
    return k < 0 ? rounds : k;
  };
  const round = solved ? rounds - 1 : Math.min(roundOf(st), rounds - 1);
  const target = targets[round];
  const foundKeys = new Set(st.found[round].map(lineKey));
  const left = all[round].filter((l) => !foundKeys.has(lineKey(l)));

  const finish = (hints: number) => {
    onSolved({
      hintsUsed: hints,
      explanation: targets.map((t, r) => `目標 ${t}：${all[r].map((l) => l.map((i) => numText(nums[i])).join(' + ')).join('、')}`).join('。') + '。',
    });
  };

  /** 並びを見つけたことにする */
  const record = (line: number[], hintsUsed: number) => {
    const r = roundOf(S());
    const found = S().found.map((f, k) => (k === r ? [...f, line] : f));
    const next: State = { ...S(), found, sel: [], hints: hintsUsed };
    persist(next);
    setHint(null);
    const nr = roundOf(next);
    if (nr >= rounds) {
      setSaid('すべて見つけました');
      finish(hintsUsed);
    } else if (nr > r) {
      setNotice(`目標 ${targets[r]} の並びを、すべて見つけました。次の目標は ${targets[nr]} です。`);
      setSaid(`見つけました。次の目標は ${targets[nr]}`);
    } else {
      setSaid(`見つけました。あと ${all[r].length - found[r].length} 本`);
    }
  };

  const check = (sel: number[]) => {
    const line = lineOf(sel);
    if (!line) {
      setNotice('一直線に隣り合う 3 マスを選んでください。');
      setSaid('一直線に並んでいません');
      persist({ ...S(), sel });
      return;
    }
    const s = sumOf(nums, line);
    if (s !== target) {
      setNotice(`${line.map((i) => numText(nums[i])).join(' + ')} = ${numText(s)}。目標は ${target} です。`);
      setSaid(`合計 ${s}。目標は ${target} です`);
      persist({ ...S(), sel });
      return;
    }
    if (foundKeys.has(lineKey(line))) {
      setNotice('この並びは、もう見つけています。');
      setSaid('もう見つけています');
      persist({ ...S(), sel });
      return;
    }
    setNotice('');
    record(line, S().hints);
  };

  const tap = (i: number) => {
    if (solved) return;
    setNotice('');
    const sel = S().sel;
    if (sel.length === 3) { persist({ ...S(), sel: [i] }); setSaid(`${nums[i]} を選びました`); return; }
    if (sel.includes(i)) { persist({ ...S(), sel: sel.filter((x) => x !== i) }); setSaid('選ぶのをやめました'); return; }
    const next = [...sel, i];
    if (next.length === 3) check(next);
    else { persist({ ...S(), sel: next }); setSaid(`${nums[i]} を選びました`); }
  };

  const clearSel = () => {
    if (!S().sel.length) return;
    setNotice('');
    setSaid('選び直します');
    persist({ ...S(), sel: [] });
  };

  const startOver = () => {
    setHint(null); setNotice('');
    setSaid('最初からにしました');
    persist({ ...emptyState(rounds), hints: S().hints });
  };

  const askHint = () => {
    if (solved || !left.length) return;
    const same = hint && left.some((l) => lineKey(l) === lineKey(hint.line));
    const line = same ? hint!.line : left[0];
    if (same && hint!.stage === 2) { setNotice(''); record(line, S().hints + 1); return; }
    setNotice('');
    setHint({ stage: same ? 2 : 1, line });
    persist({ ...S(), sel: [], hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      if (e.key === 'Escape' || e.key === 'Backspace') { clearSel(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hintCells = !hint ? [] : hint.stage === 1 ? [hint.line[1]] : hint.line;
  const shownLines = solved ? all[rounds - 1] : st.found[round];
  const onLine = new Set(shownLines.flat());

  return (
    <div class="hx">
      <p class="hx-target">
        目標 <b>{numText(target)}</b>
        {rounds > 1 && <span class="hx-round">{round + 1} つ目（全 {rounds} つ）</span>}
        <span class="hx-count">{solved ? 'すべて見つけました' : `${st.found[round].length} / ${all[round].length} 本`}</span>
      </p>

      <svg class="hx-board" viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} role="group" aria-label="六角形の盤面">
        {CELLS.map((_, i) => {
          const s = st.sel.indexOf(i);
          return (
            <g key={i} class={`hx-cell${s >= 0 ? ' sel' : ''}${hintCells.includes(i) ? ' hint-cell' : ''}${onLine.has(i) ? ' got' : ''}`}
              role="button" tabIndex={solved ? -1 : 0} aria-pressed={s >= 0}
              aria-label={`${where(i)}、${numText(nums[i])}${onLine.has(i) ? '、見つけた並び' : ''}${hintCells.includes(i) ? '、ヒント' : ''}${s >= 0 ? '、選んでいます' : ''}`}
              onClick={() => tap(i)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(i); } }}>
              <path d={hexPath(i)} />
            </g>
          );
        })}
        {shownLines.map((l) => {
          const a = center(l[0]), b = center(l[2]);
          return <line key={lineKey(l)} class="hx-line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
        {CELLS.map((_, i) => {
          const { x, y } = center(i);
          return <text key={i} class="hx-num" x={x} y={y} dy="0.35em" text-anchor="middle" aria-hidden="true">{numText(nums[i])}</text>;
        })}
      </svg>

      {!solved && (
        <div class="pad">
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={clearSel} disabled={!st.sel.length}>選び直す</button>
            <HintGate used={S().hints} onClick={askHint}>
              {hint?.stage === 1 ? '3 マスを教えて' : hint?.stage === 2 ? 'この並びを入れる' : 'ヒント'}
            </HintGate>
            <StartOver disabled={!st.found.some((f) => f.length) && !st.sel.length} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status"><b>ヒント</b>
              {hint.stage === 1
                ? `光っている ${numText(nums[hint.line[1]])} のマス（${where(hint.line[1])}）を真ん中にした並びが、まだ見つかっていません。`
                : `光っている 3 マス（${hint.line.map((i) => numText(nums[i])).join(' + ')}）の合計が ${target} です。`}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>六角形に並んだ 19 マスの数から、一直線に隣り合う 3 マスで、合計が目標の数になる並びを探します。</li>
          <li>まっすぐな向きは、横・右下がり・右上がりの 3 通りです。マスを 3 つ選ぶと、合計を確かめます。</li>
          <li>目標の数になる並びをすべて見つけると、次の目標に進みます（ふつうは 2 つ、むずかしいは 3 つ）。最後の目標まで終えると完成です。</li>
          <li>選んだマスをもう一度押すと、選ぶのをやめます。キーボードでは Tab でマスを移り、Enter か Space で選びます。Esc か Backspace で選び直します。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const hexsumGenre: Genre = {
  id: 'hexsum',
  name: '六角形の和',
  short: '並ぶ三つの和',
  description: '六角形に並んだ数から、まっすぐ並んだ 3 つで合計が目標の数になるところを、すべて探します。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
