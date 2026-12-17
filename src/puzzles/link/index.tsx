import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { linkClashes, adjacent, generate, isSolved } from './engine';
import './link.css';

const EST: Record<Roast, number> = { light: 3, medium: 6, dark: 12 };

const NOTE: Record<Roast, string> = {
  light: '5×5。',
  medium: '6×6。',
  dark: '8×8。長い線を見通します。',
};

const ids = seededId('link');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'link', title: `線つなぎ ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

/** 各ペアの線（点から順にマスの番号。空なら線なし） */
type Lines = number[][];
interface State { lines: Lines; hints: number }

function isState(v: unknown, n: number, k: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.lines) && s.lines.length === k
    && s.lines.every((l) => Array.isArray(l) && l.length <= n * n && l.every((i) => Number.isInteger(i) && i >= 0 && i < n * n))
    && Number.isInteger(s.hints) && s.hints >= 0;
}

/** 線の色（昼夜どちらでも見分けやすい中間の色。番号も添えるので色だけに頼らない） */
const COLORS = ['#C0614F', '#4F7FA8', '#6E9A4F', '#B88A2E', '#8B5FA6', '#3E9A92', '#C27A9A', '#7A6A5E'];

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { n, ends } = puzzle;
  const K = ends.length;
  const endOf = useMemo(() => {
    const m = new Map<number, number>();
    ends.forEach(([a, b], k) => { m.set(a, k); m.set(b, k); });
    return m;
  }, [ends]);
  const empty = (): Lines => ends.map(() => []);
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, n, K)) return { lines: empty(), hints: 0 };
    // 壊れた線（点から始まらない、とびとび、重なる）は消す
    const seen = new Set<number>();
    const lines = saved.lines.map((l, k) => {
      const ok = l.length > 0 && (l[0] === ends[k][0] || l[0] === ends[k][1])
        && l.every((x, i) => !seen.has(x) && (i === 0 || adjacent(n, l[i - 1], x)) && (endOf.get(x) === undefined || endOf.get(x) === k))
        && new Set(l).size === l.length;
      if (!ok) return [];
      l.forEach((x) => seen.add(x));
      return l;
    });
    return { ...saved, lines };
  });
  const stRef = useRef(st);
  const [past, setPast] = useState<Lines[]>([]);
  const [future, setFuture] = useState<Lines[]>([]);
  /** 伸ばしている線（ペアの番号） */
  const [active, setActive] = useState<number | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hint, setHint] = useState<{ stage: 1 | 2; k: number } | null>(null);
  const [said, setSaid] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);
  /** なぞり始める前の線（戻すの単位にする） */
  const before = useRef<Lines | null>(null);

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;
  const ownerOf = (lines: Lines) => {
    const m = new Int16Array(n * n).fill(-1);
    lines.forEach((l, k) => l.forEach((i) => { m[i] = k; }));
    return m;
  };
  const owner = useMemo(() => ownerOf(st.lines), [st.lines]);
  const complete = (l: readonly number[], k: number) => l.length >= 2 && endOf.get(l[l.length - 1]) === k && l[l.length - 1] !== l[0];

  const commit = (from: Lines, lines: Lines, hints = S().hints) => {
    if (JSON.stringify(from) !== JSON.stringify(lines)) {
      setPast((h) => [...h.slice(-200), from]);
      setFuture([]);
    }
    persist({ lines, hints });
    if (isSolved(puzzle, lines)) {
      setActive(null);
      setSaid('すべてつながりました');
      onSolved({ hintsUsed: hints, explanation: `${K} 本の線で、${n * n} マスすべてを通りました。答えは一つに決まります。` });
    }
  };

  /** マスを押した（なぞり始めた）：点なら線を引き直す、線の途中ならそこまで戻す */
  const begin = (i: number): boolean => {
    const lines = S().lines.map((l) => l.slice());
    // 伸ばしている線の先の隣（相手の点も含む）なら、まず伸ばす（押して引く遊び方）
    if (active !== null) {
      const l = lines[active];
      if (l.length && !l.includes(i) && adjacent(n, l[l.length - 1], i) && extend(i)) return true;
    }
    const e = endOf.get(i);
    if (e !== undefined) {
      lines[e] = [i];
      setActive(e);
      persist({ ...S(), lines });
      setSaid(`${e + 1} の線を引きます`);
      return true;
    }
    const k = owner[i];
    if (k >= 0) {
      lines[k] = lines[k].slice(0, lines[k].indexOf(i) + 1);
      setActive(k);
      persist({ ...S(), lines });
      setSaid(`${k + 1} の線の続きを引きます`);
      return true;
    }
    // 伸ばしている線の先の隣なら、そこへ伸ばす（押して引く遊び方）
    if (active !== null) return extend(i);
    return false;
  };

  /** 伸ばしている線を、隣のマス i へ伸ばす */
  const extend = (i: number): boolean => {
    if (active === null) return false;
    const k = active;
    const lines = S().lines.map((l) => l.slice());
    const l = lines[k];
    if (!l.length) return false;
    const last = l[l.length - 1];
    if (i === last) return false;
    const at = l.indexOf(i);
    if (at >= 0) { lines[k] = l.slice(0, at + 1); persist({ ...S(), lines }); return true; }
    if (!adjacent(n, last, i) || complete(l, k)) return false;
    const e = endOf.get(i);
    if (e !== undefined && e !== k) return false;
    // ほかの線を横切ったら、その線をそこで切る
    const o = ownerOf(lines)[i];
    if (o >= 0 && o !== k) lines[o] = lines[o].slice(0, lines[o].indexOf(i));
    lines[k] = [...l, i];
    persist({ ...S(), lines });
    if (e === k) setSaid(`${k + 1} がつながりました`);
    return true;
  };

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const v = el?.closest<HTMLElement>('[data-cell]')?.dataset.cell;
    return v === undefined ? null : Number(v);
  };
  const onDown = (e: PointerEvent) => {
    if (solved || e.button > 0) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    before.current = S().lines.map((l) => l.slice());
    if (begin(i)) {
      setDrawing(true);
      gridRef.current?.setPointerCapture(e.pointerId);
      e.preventDefault();
    } else before.current = null;
  };
  const onMove = (e: PointerEvent) => {
    if (!drawing) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i !== null) extendToward(i);
  };
  /** 速くなぞってマスを飛ばしたときは、間のマスを 1 つずつたどる */
  const extendToward = (i: number) => {
    if (active === null) return;
    for (let guard = 0; guard < 2 * n; guard++) {
      const l = S().lines[active];
      if (!l.length) return;
      const last = l[l.length - 1];
      if (last === i || l.includes(i) || adjacent(n, last, i)) { extend(i); return; }
      const [r, c, ri, ci] = [Math.floor(last / n), last % n, Math.floor(i / n), i % n];
      const step = Math.abs(ri - r) >= Math.abs(ci - c) ? last + Math.sign(ri - r) * n : last + Math.sign(ci - c);
      if (!extend(step)) return;
    }
  };
  const onUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (before.current) commit(before.current, S().lines);
    before.current = null;
  };

  /** キーボード・読み上げ用：マスのボタンを押した */
  const press = (i: number) => {
    if (solved) return;
    const from = S().lines.map((l) => l.slice());
    if (begin(i)) commit(from, S().lines);
  };

  const undo = () => {
    if (!past.length || solved) return;
    setFuture((f) => [S().lines, ...f]);
    persist({ ...S(), lines: past[past.length - 1] });
    setPast((h) => h.slice(0, -1));
    setSaid('戻しました');
  };
  const redo = () => {
    if (!future.length || solved) return;
    const [next, ...rest] = future;
    setPast((h) => [...h, S().lines]);
    setFuture(rest);
    persist({ ...S(), lines: next });
    setSaid('進めました');
  };
  const startOver = () => {
    setHint(null); setActive(null);
    commit(S().lines, empty());
    setSaid('最初からにしました');
  };

  /** 答えと違う線（なければ、まだつながっていない線） */
  const wrongLine = () => {
    for (let k = 0; k < K; k++) {
      const l = S().lines[k], ans = puzzle.paths[k];
      const fwd = l[0] === ans[0] ? ans : ans.slice().reverse();
      if (l.length && l.some((x, i) => fwd[i] !== x)) return k;
    }
    return S().lines.findIndex((l, k) => !complete(l, k));
  };
  const askHint = () => {
    if (solved) return;
    const k = hint && hint.stage === 1 ? hint.k : wrongLine();
    if (k < 0) return;
    if (hint?.stage === 1 && hint.k === k) {
      const lines = S().lines.map((l) => l.slice());
      const ans = puzzle.paths[k];
      // ほかの線とぶつかるところは、ほかの線を切る
      const set = new Set(ans);
      lines.forEach((l, j) => {
        if (j === k) return;
        const cut = l.findIndex((x) => set.has(x));
        if (cut >= 0) lines[j] = l.slice(0, cut);
      });
      lines[k] = ans.slice();
      setHint(null);
      commit(S().lines, lines, S().hints + 1);
      setSaid(`${k + 1} の線を入れました`);
      return;
    }
    setHint({ stage: 1, k });
    persist({ ...S(), hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      const k = e.key;
      if ((k === 'z' || k === 'Z')) undo();
      else if ((k === 'y' || k === 'Y')) redo();
      else if (k.startsWith('Arrow') && active !== null) {
        const l = S().lines[active];
        if (!l.length) return;
        const last = l[l.length - 1], r = Math.floor(last / n), c = last % n;
        const to = k === 'ArrowUp' ? (r > 0 ? last - n : -1) : k === 'ArrowDown' ? (r < n - 1 ? last + n : -1)
          : k === 'ArrowLeft' ? (c > 0 ? last - 1 : -1) : (c < n - 1 ? last + 1 : -1);
        if (to < 0) return;
        const from = S().lines.map((x) => x.slice());
        if (extend(to)) commit(from, S().lines);
        (gridRef.current?.querySelector(`[data-cell="${to}"]`) as HTMLElement | null)?.focus();
      } else if (k === 'Escape') setActive(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lines = solved ? puzzle.paths : st.lines;
  const filled = lines.reduce((s, l) => s + l.length, 0);
  const pt = (i: number) => `${((i % n) + 0.5) * 10} ${(Math.floor(i / n) + 0.5) * 10}`;
  const hintSet = hint ? new Set(puzzle.paths[hint.k]) : null;
  // 相手の点までたどり着けなくなったペアと、すべてつながったのに残った空きマスは赤く示す
  const bad = solved ? { pairs: [], cells: [] } : linkClashes(puzzle, st.lines);
  const badPair = new Set(bad.pairs), badCell = new Set(bad.cells);

  return (
    <div class="ln">
      <p class="ln-status">{solved ? 'すべてつながりました' : `つながった線 ${lines.filter((l, k) => complete(l, k)).length} / ${K}　・　埋まったマス ${filled} / ${n * n}`}</p>
      <div class="ln-wrap" style={{ '--n': n } as never}>
        <svg class="ln-lines" viewBox={`0 0 ${n * 10} ${n * 10}`} aria-hidden="true">
          {hintSet && <polyline class="ln-hint" points={puzzle.paths[hint!.k].map(pt).join(' ')} />}
          {lines.map((l, k) => l.length >= 2 && (
            <polyline key={k} points={l.map(pt).join(' ')} stroke={COLORS[k % COLORS.length]} class={complete(l, k) ? 'done' : ''} />
          ))}
        </svg>
        <div ref={gridRef} class="ln-grid" role="grid" aria-label="線つなぎの盤面" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {Array.from({ length: n }, (_, r) => (
            <div role="row" key={r} class="ln-row">
              {Array.from({ length: n }, (_, c) => {
                const i = r * n + c;
                const e = endOf.get(i);
                const o = solved ? puzzle.paths.findIndex((l) => l.includes(i)) : owner[i];
                return (
                  <button key={i} role="gridcell" data-cell={i} disabled={solved}
                    class={`ln-cell${e !== undefined ? ' end' : ''}${o >= 0 ? ' on' : ''}${active !== null && o === active ? ' act' : ''}${badCell.has(i) || (e !== undefined && badPair.has(e)) ? ' bad' : ''}`}
                    style={o >= 0 ? { '--c': COLORS[o % COLORS.length] } as never : undefined}
                    onClick={(ev) => { if (ev.detail === 0) press(i); }}
                    aria-label={`${r + 1} 行 ${c + 1} 列、${e !== undefined ? `点 ${e + 1}` : o >= 0 ? `${o + 1} の線` : '空き'}${hintSet?.has(i) ? '、ヒントの線' : ''}${badCell.has(i) ? '、すべての線がつながったのに空いています' : e !== undefined && badPair.has(e) ? '、相手の点までつなげません' : ''}`}>
                    {e !== undefined && <span class="ln-dot" style={{ background: COLORS[e % COLORS.length] }}>{e + 1}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {!solved && (
        <div class="pad">
          <div class="tools ln-tools">
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={S().hints} onClick={askHint}>{hint ? 'この線を入れる' : 'ヒント'}</HintGate>
            <StartOver disabled={!st.lines.some((l) => l.length > 1)} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status"><b>ヒント</b>
              {`${hint.k + 1} の線は、薄く示した道を通ります。もう一度押すと、その線を入れます。`}
            </p>
          )}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>同じ番号の 2 つの点を、縦か横に進む線でつなぎます。線どうしは交わったり重なったりしません。</li>
          <li>すべてのマスを、どれかの線が通ると完成です。答えは一つに決まります。</li>
          <li>点からなぞると線を引けます。線の途中からなぞると、そこから引き直せます。ほかの線を横切ると、その線はそこで切れます。</li>
          <li>なぞらずに、点や線の端を押してから、隣のマスを順に押して伸ばすこともできます。</li>
          <li>相手の点までたどり着けなくなった点は、赤く示します。すべての線がつながったのに空いているマスも、赤く示します。</li>
          <li>キーボードでは Tab でマスを移り、点か線の上で Enter か Space を押してから、矢印キーで伸ばします。Z で戻す、Y で進む。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const linkGenre: Genre = {
  id: 'link',
  name: '線つなぎ',
  short: '同じ数を線で結ぶ',
  description: '同じ番号の点どうしを、交わらない線でつなぎます。すべてのマスを線で埋めると完成です。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};

