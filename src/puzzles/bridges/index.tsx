import { useMemo, useRef, useState } from 'preact/hooks';
import { generate, isValid, nextStep, SIZE, type Bridges, type Step } from './engine';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './bridges.css';

const EST: Record<Roast, number> = { light: 4, medium: 9, dark: 16 };

const NOTE: Record<Roast, string> = {
  light: '7×7。島の数字から、橋を一本ずつ確実に決めていけます。',
  medium: '9×9。「ここでつなぐと島が孤立する」と気づく一手が必要です。',
  dark: '9×9。橋の数を仮定して、矛盾を確かめる場面があります。',
};

const ids = seededId('bridges');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const n = SIZE[p.roast];
  return { id, genre: 'bridges', title: `${n}×${n} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

/** counts：link ごとの橋の数（0〜2） */
interface State {
  counts: number[];
  hints: number;
}

const isState = (v: unknown, n: number): v is State => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.counts) && s.counts.length === n && s.counts.every((x) => x === 0 || x === 1 || x === 2) && Number.isInteger(s.hints);
};

interface Hint {
  stage: 1 | 2;
  link: number;
  value: number;
  wrong: boolean;
  text: string;
}

// 盤面の SVG の寸法（1 マス = U）
const U = 40;
const PAD = 14;
const R = 15;

const DIR_NAME = ['上', '下', '左', '右'];

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle: Bridges = useMemo(() => generate(p.roast, p.seed), [id]);
  const { rows, cols, islands, links, inc, solution } = puzzle;

  const empty: State = { counts: new Array<number>(links.length).fill(0), hints: 0 };
  const [st, setSt] = useState<State>(isState(saved, links.length) ? saved : empty);
  const [past, setPast] = useState<State[]>([]);
  const [future, setFuture] = useState<State[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [picked, setPicked] = useState(-1);
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ island: number; x: number; y: number; moved: boolean } | null>(null);

  const W = cols * U + PAD * 2;
  const Hh = rows * U + PAD * 2;
  const cx = (c: number) => PAD + c * U + U / 2;
  const cy = (r: number) => PAD + r * U + U / 2;

  const total = (counts: number[], i: number) => inc[i].reduce((t, l) => t + counts[l], 0);
  const blocked = (counts: number[], l: number) => links[l].cross.some((x) => counts[x] > 0);

  const finish = (next: State) => {
    onSave(next);
    if (next.counts.every((x, l) => x === solution[l])) {
      onSolved({ hintsUsed: next.hints });
      return;
    }
    const full = islands.every((s, i) => total(next.counts, i) === s.n);
    setNotice(full && !isValid(puzzle, next.counts) ? 'どの島の数字も合っていますが、つながっていない島があるようです。' : '');
  };

  const commit = (next: State) => {
    setPast((h) => [...h.slice(-300), st]);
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

  const setCount = (l: number, v: number, base: State = st) => {
    const counts = base.counts.slice();
    counts[l] = v;
    commit({ ...base, counts });
  };

  /** 0 → 1 → 2 → 0 と切り替える。ほかの橋と交わるときは何もしない */
  const cycle = (l: number): number | null => {
    if (solved || l < 0) return null;
    if (blocked(st.counts, l)) {
      setNotice('ほかの橋と交わるので、ここには橋をかけられません。');
      return null;
    }
    const v = (st.counts[l] + 1) % 3;
    setNotice('');
    setCount(l, v);
    return v;
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [st, ...f]);
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setSt(prev);
    setHint(null);
    setNotice('');
    onSave(prev);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((h) => [...h, st]);
    const [next, ...rest] = future;
    setFuture(rest);
    setSt(next);
    setHint(null);
    finish(next);
  };
  const reset = () => {
    if (st.counts.some((x) => x > 0)) {
      setPicked(-1);
      commit({ ...st, counts: empty.counts });
    }
  };

  // ---------- 指やマウスの位置から、島・橋を求める ----------
  const toGrid = (ev: PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const scale = W / r.width;
    return { x: ((ev.clientX - r.left) * scale - PAD) / U - 0.5, y: ((ev.clientY - r.top) * scale - PAD) / U - 0.5 };
  };
  /** (x, y) は島の中心を整数とした座標 */
  const islandAt = (x: number, y: number): number => {
    let best = -1, bd = 0.62;
    islands.forEach((s, i) => {
      const d = Math.hypot(s.c - x, s.r - y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };
  const linkAt = (x: number, y: number): number => {
    let best = -1, bs = Infinity;
    links.forEach((l, i) => {
      const A = islands[l.a], B = islands[l.b];
      const along = l.horizontal ? x : y, across = l.horizontal ? y : x;
      const a0 = l.horizontal ? A.c : A.r, a1 = l.horizontal ? B.c : B.r;
      const line = l.horizontal ? A.r : A.c;
      if (along <= a0 + 0.2 || along >= a1 - 0.2) return;
      const d = Math.abs(across - line);
      if (d > 0.45) return;
      // 既に橋がある所を優先（消せるように）、交わって使えない所は後回し
      const score = d + (blocked(st.counts, i) ? 10 : 0) - (st.counts[i] > 0 ? 0.3 : 0);
      if (score < bs) { bs = score; best = i; }
    });
    return best;
  };
  const linkBetween = (a: number, b: number) => links.findIndex((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));

  const tapIsland = (i: number) => {
    if (picked >= 0 && picked !== i) {
      const l = linkBetween(picked, i);
      if (l >= 0) {
        cycle(l);
        setPicked(i);
        return;
      }
    }
    setPicked(picked === i ? -1 : i);
  };

  const onDown = (ev: PointerEvent) => {
    setFocused(false); // 指やマウスで触ったら、キーボード用の枠は隠す
    if (solved || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const { x, y } = toGrid(ev);
    svgRef.current!.setPointerCapture(ev.pointerId);
    drag.current = { island: islandAt(x, y), x, y, moved: false };
  };
  const onMove = (ev: PointerEvent) => {
    const d = drag.current;
    if (!d || d.island < 0) return;
    const { x, y } = toGrid(ev);
    if (Math.hypot(x - d.x, y - d.y) > 0.4) d.moved = true;
  };
  const onUp = (ev: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const { x, y } = toGrid(ev);
    if (d.island >= 0 && d.moved) {
      // 島から隣の島へなぞる：橋を 1 本足す（2 本あるときはそのまま）
      const s = islands[d.island];
      const target = islandAt(x, y);
      let l = target >= 0 && target !== d.island ? linkBetween(d.island, target) : -1;
      if (l < 0) {
        const dx = x - s.c, dy = y - s.r;
        const horizontal = Math.abs(dx) >= Math.abs(dy);
        l = inc[d.island].find((k) => {
          const o = islands[links[k].a === d.island ? links[k].b : links[k].a];
          return horizontal ? o.r === s.r && Math.sign(o.c - s.c) === Math.sign(dx) : o.c === s.c && Math.sign(o.r - s.r) === Math.sign(dy);
        }) ?? -1;
        if (l >= 0) {
          const o = islands[links[l].a === d.island ? links[l].b : links[l].a];
          if (Math.abs(horizontal ? x - s.c : y - s.r) < Math.abs(horizontal ? o.c - s.c : o.r - s.r) * 0.45) l = -1;
        }
      }
      if (l >= 0 && !solved) {
        if (blocked(st.counts, l)) setNotice('ほかの橋と交わるので、ここには橋をかけられません。');
        else if (st.counts[l] < 2) { setNotice(''); setCount(l, st.counts[l] + 1); }
      }
      return;
    }
    if (d.island >= 0) {
      tapIsland(d.island);
      return;
    }
    const l = linkAt(x, y);
    if (l >= 0) cycle(l);
    else setPicked(-1);
  };

  // ---------- ヒント ----------
  const at = (i: number) => `${islands[i].r + 1} 行 ${islands[i].c + 1} 列の島「${islands[i].n}」`;
  const describe = (step: Step): string => {
    switch (step.reason) {
      case 'island':
        return `${at(step.island)}から出る橋が決まります。`;
      case 'connect':
        return `橋をかけると、島のグループがほかの島から離れてしまう所があります。${at(step.island)}のあたりを見てみましょう。`;
      case 'trial':
        return `橋の数を仮に決めて進めると、矛盾が出る所があります。${at(step.island)}のあたりで試してみましょう。`;
    }
  };

  const askHint = () => {
    if (solved) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2) {
      setCount(hint.link, hint.value, { ...st });
      return;
    }
    const wrong = st.counts.findIndex((m, l) => m > solution[l]);
    if (wrong >= 0) {
      setHint({ stage: 1, link: wrong, value: solution[wrong], wrong: true, text: '橋をかけすぎている所があるようです。もう一度押すと場所を示します。' });
      countHint();
      return;
    }
    const step = nextStep(puzzle, st.counts);
    if (!step) return;
    setHint({ stage: 1, link: step.link, value: step.value, wrong: false, text: describe(step) });
    countHint();
  };

  // ---------- キーボード：矢印で島を動き、Shift ＋ 矢印でその向きの橋を切り替える ----------
  const dirs: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const describeIsland = (i: number) => {
    const s = islands[i];
    const parts = inc[i].filter((l) => st.counts[l] > 0).map((l) => {
      const o = islands[links[l].a === i ? links[l].b : links[l].a];
      const k = o.r < s.r ? 0 : o.r > s.r ? 1 : o.c < s.c ? 2 : 3;
      return `${DIR_NAME[k]}に${st.counts[l]}本`;
    });
    return `${s.r + 1} 行 ${s.c + 1} 列、島の数字 ${s.n}。橋は${parts.length ? parts.join('、') : 'まだありません'}。`;
  };
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    setFocused(true);
    if (ev.key in dirs) {
      const [dr, dc] = dirs[ev.key];
      const s = islands[cursor];
      if (ev.shiftKey) {
        const l = inc[cursor].find((k) => {
          const o = islands[links[k].a === cursor ? links[k].b : links[k].a];
          return dr ? o.c === s.c && Math.sign(o.r - s.r) === dr : o.r === s.r && Math.sign(o.c - s.c) === dc;
        });
        if (l === undefined) setSaid(`${DIR_NAME[dr ? (dr < 0 ? 0 : 1) : dc < 0 ? 2 : 3]}には島がありません。`);
        else {
          const v = cycle(l);
          setSaid(v === null ? 'ほかの橋と交わるので、かけられません。' : `橋は ${v} 本`);
        }
      } else {
        let best = -1, bs = Infinity;
        islands.forEach((o, i) => {
          const main = (o.r - s.r) * dr + (o.c - s.c) * dc;
          const side = Math.abs(dr ? o.c - s.c : o.r - s.r);
          if (main <= 0) return;
          const score = main + side * 2;
          if (score < bs) { bs = score; best = i; }
        });
        if (best >= 0) {
          setCursor(best);
          setSaid(describeIsland(best));
        }
      }
    } else if (ev.key === 'z' || ev.key === 'Z') undo();
    else return;
    ev.preventDefault();
  };

  // ---------- 描画 ----------
  const hintLink = hint?.stage === 2 ? hint.link : -1;
  const end = (i: number, o: number) => {
    const A = islands[i], B = islands[o];
    return [cx(A.c) + Math.sign(B.c - A.c) * R, cy(A.r) + Math.sign(B.r - A.r) * R] as const;
  };

  return (
    <div>
      <svg
        ref={svgRef}
        class="bridges-board"
        viewBox={`0 0 ${W} ${Hh}`}
        role="group"
        aria-label={`橋の盤面（${rows}×${cols}、島 ${islands.length} 個）`}
        aria-describedby="bridges-keys"
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        <rect class="bridges-paper" x="1" y="1" width={W - 2} height={Hh - 2} rx="4" />
        {links.map((l, i) => {
          // まだ橋のない、かけられる所に点線を引いて、どこをタップすればよいかを示す
          if (st.counts[i] > 0 || blocked(st.counts, i)) return null;
          const [x1, y1] = end(l.a, l.b);
          const [x2, y2] = end(l.b, l.a);
          const near = picked >= 0 && (l.a === picked || l.b === picked);
          return <line key={`p${i}`} class={`bridges-path${near ? ' near' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
        {hintLink >= 0 && (() => {
          const [x1, y1] = end(links[hintLink].a, links[hintLink].b);
          const [x2, y2] = end(links[hintLink].b, links[hintLink].a);
          return <line class="bridges-hint" x1={x1} y1={y1} x2={x2} y2={y2} />;
        })()}
        {links.map((l, i) => {
          const k = st.counts[i];
          if (!k) return null;
          const [x1, y1] = end(l.a, l.b);
          const [x2, y2] = end(l.b, l.a);
          const offs = k === 2 ? [-3.6, 3.6] : [0];
          return offs.map((o, j) => (
            <line key={`${i}-${j}`} class="bridges-bridge" x1={x1 + (l.horizontal ? 0 : o)} x2={x2 + (l.horizontal ? 0 : o)} y1={y1 + (l.horizontal ? o : 0)} y2={y2 + (l.horizontal ? o : 0)} />
          ));
        })}
        {focused && <rect class="bridges-cursor" x={cx(islands[cursor].c) - R - 6} y={cy(islands[cursor].r) - R - 6} width={(R + 6) * 2} height={(R + 6) * 2} rx="6" />}
        {islands.map((s, i) => {
          const k = total(st.counts, i);
          return (
            <g key={i} class={`bridges-island${k === s.n ? ' ok' : k > s.n ? ' over' : ''}${picked === i ? ' picked' : ''}`}>
              <circle class="bridges-ring" cx={cx(s.c)} cy={cy(s.r)} r={R + 3.2} />
              <circle class="bridges-isle" cx={cx(s.c)} cy={cy(s.r)} r={R} />
              <text class="bridges-num" x={cx(s.c)} y={cy(s.r)}>{s.n}</text>
            </g>
          );
        })}
      </svg>
      <p id="bridges-keys" class="sr-only">
        矢印キーで島から島へ移動し、Shift キーと矢印キーで、その向きの橋を 0 本、1 本、2 本と切り替えます。Z キーで元に戻します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <p class="bridges-guide" aria-hidden="true">
          {picked >= 0
            ? 'つなぎたい島をタップしてください。'
            : '点線をタップすると橋がかかります。もう一度で 2 本、さらにもう一度で外れます。'}
        </p>
      )}

      {!solved && (
        <div class="pad">
          <div class="tools" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <button onClick={undo} disabled={!past.length}>元に戻す</button>
            <button onClick={redo} disabled={!future.length}>やり直す</button>
            <button onClick={reset} disabled={!st.counts.some((x) => x > 0)}>全部外す</button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.wrong ? '橋を直す' : '橋をかける') : 'ヒント'}
            </button>
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : hint.value ? `光っている所の橋は ${hint.value} 本です。` : '光っている所に橋はかかりません。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>島を縦か横の橋でつなぎ、すべての島を 1 つにつなげます。</li>
              <li>島と島の間にかける橋は、1 本か 2 本です。</li>
              <li>橋どうしは交わらず、島の上も通りません。</li>
              <li>島の数字は、その島につながる橋の数です。</li>
              <li>点線は、橋をかけられる所です。点線をタップすると橋が 1 本かかり、もう一度で 2 本、さらにもう一度で外れます。</li>
              <li>島から島へ指でなぞっても、橋をかけられます。島をタップしてから、つなぎたい島をタップする方法もあります。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const bridgesGenre: Genre = {
  id: 'bridges',
  name: '橋',
  short: '島を橋でつなぐ',
  description: '島どうしを縦か横の橋でつなぎ、すべての島を一つにします。島の数字は、そこから架かる橋の数。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
