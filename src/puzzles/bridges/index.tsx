import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { bridgesClashes, generate, isValid, keepFixed, nextStep, readFixed, SIZE, type Bridges, type Step } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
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
  /** ヒントで確定した link（橋の数が答えと同じで、変えられない） */
  fixed: number[];
}

/** 保存データを読む。古い保存（fixed なし）は fixed を空として読む。fixed がおかしければ捨てる */
const readState = (v: unknown, solution: ArrayLike<number>): State | null => {
  const s = v as Partial<State> | null;
  const n = solution.length;
  if (!s || typeof s !== 'object' || !Array.isArray(s.counts) || s.counts.length !== n || !s.counts.every((x) => x === 0 || x === 1 || x === 2) || !Number.isInteger(s.hints)) return null;
  const fixed = readFixed(s.fixed, s.counts, solution) ?? [];
  return { counts: s.counts, hints: s.hints as number, fixed };
};

const FIXED_NOTICE = 'ヒントで確定したところは変えられません。';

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

  const empty: State = { counts: new Array<number>(links.length).fill(0), hints: 0, fixed: [] };
  const [st, setSt] = useState<State>(() => readState(saved, solution) ?? empty);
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
  /** なぞっている途中の線（島 from から、指のある所まで） */
  const [pull, setPull] = useState<{ from: number; x: number; y: number; link: number; reach: boolean } | null>(null);

  const W = cols * U + PAD * 2;
  const Hh = rows * U + PAD * 2;
  const cx = (c: number) => PAD + c * U + U / 2;
  const cy = (r: number) => PAD + r * U + U / 2;

  const total = (counts: number[], i: number) => inc[i].reduce((t, l) => t + counts[l], 0);
  const blocked = (counts: number[], l: number) => links[l].cross.some((x) => counts[x] > 0);
  // 数字に合わせられなくなった島（多すぎる、足りなくなる、満たした島だけで閉じた）は赤く示す
  const badIsle = new Set(solved ? [] : bridgesClashes(puzzle, st.counts));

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

  /** 別の履歴に移るとき、いまの確定とヒントの回数を引き継ぎ、確定した橋は答えにそろえる */
  const keep = (s: State): State => ({ ...s, counts: keepFixed(s.counts, st.fixed, solution), fixed: st.fixed, hints: st.hints });
  const isFixed = (l: number) => st.fixed.includes(l);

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
    if (isFixed(l)) {
      setNotice(FIXED_NOTICE);
      return null;
    }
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
  const canReset = st.counts.some((x, l) => x > 0 && !st.fixed.includes(l));
  const reset = () => {
    if (canReset) {
      setPicked(-1);
      commit({ ...st, counts: keepFixed(empty.counts, st.fixed, solution) });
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
  /** 島 i から (x, y) の向きにある隣の島への link と、そこまで届いたか */
  const aim = (i: number, x: number, y: number) => {
    const s0 = islands[i];
    const dx = x - s0.c, dy = y - s0.r;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const link = inc[i].find((k) => {
      const o = islands[links[k].a === i ? links[k].b : links[k].a];
      return horizontal ? o.r === s0.r && Math.sign(o.c - s0.c) === Math.sign(dx) : o.c === s0.c && Math.sign(o.r - s0.r) === Math.sign(dy);
    }) ?? -1;
    if (link < 0) return { link, reach: false, horizontal };
    const o = islands[links[link].a === i ? links[link].b : links[link].a];
    const far = Math.abs(horizontal ? o.c - s0.c : o.r - s0.r);
    const got = Math.abs(horizontal ? dx : dy);
    return { link, reach: got >= far - 0.5, horizontal };
  };

  const onMove = (ev: PointerEvent) => {
    const d = drag.current;
    if (!d || d.island < 0) return;
    const { x, y } = toGrid(ev);
    if (Math.hypot(x - d.x, y - d.y) > 0.3) d.moved = true;
    if (!d.moved) return;
    const a = aim(d.island, x, y);
    const s0 = islands[d.island];
    // 線は縦か横にだけ伸ばす
    setPull({ from: d.island, x: a.horizontal ? x : s0.c, y: a.horizontal ? s0.r : y, link: a.link, reach: a.reach });
  };
  const onUp = (ev: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setPull(null);
    if (!d) return;
    const { x, y } = toGrid(ev);
    if (d.island >= 0 && d.moved) {
      // 島から隣の島までなぞる：橋が 1 本 → 2 本 → なし と変わる
      const a = aim(d.island, x, y);
      if (a.link >= 0 && a.reach) {
        cycle(a.link);
        setPicked(-1);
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
      setCount(hint.link, hint.value, { ...st, fixed: st.fixed.includes(hint.link) ? st.fixed : [...st.fixed, hint.link] });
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
    const parts = inc[i].filter((l) => st.counts[l] > 0 || isFixed(l)).map((l) => {
      const o = islands[links[l].a === i ? links[l].b : links[l].a];
      const k = o.r < s.r ? 0 : o.r > s.r ? 1 : o.c < s.c ? 2 : 3;
      return `${DIR_NAME[k]}に${st.counts[l] ? `${st.counts[l]}本` : '橋なし'}${isFixed(l) ? '（ヒントで確定）' : ''}`;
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
        tabindex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { drag.current = null; setPull(null); }}
        onKeyDown={onKey}
        onFocus={(ev) => setFocused((ev.currentTarget as Element).matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
      >
        <rect class="bridges-paper" x="1" y="1" width={W - 2} height={Hh - 2} rx="4" />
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
            <line key={`${i}-${j}`} class={`bridges-bridge${st.fixed.includes(i) ? ' fixed' : ''}`} x1={x1 + (l.horizontal ? 0 : o)} x2={x2 + (l.horizontal ? 0 : o)} y1={y1 + (l.horizontal ? o : 0)} y2={y2 + (l.horizontal ? o : 0)} />
          ));
        })}
        {pull && (() => {
          const s0 = islands[pull.from];
          const ok = pull.link >= 0 && !blocked(st.counts, pull.link);
          let tx = cx(0) + (pull.x) * U, ty = cy(0) + (pull.y) * U;
          if (pull.link >= 0 && pull.reach) {
            const o = links[pull.link].a === pull.from ? links[pull.link].b : links[pull.link].a;
            [tx, ty] = end(o, pull.from);
          }
          return <line class={`bridges-pull${ok ? '' : ' no'}`} x1={cx(s0.c)} y1={cy(s0.r)} x2={tx} y2={ty} />;
        })()}
        {focused && <rect class="bridges-cursor" x={cx(islands[cursor].c) - R - 6} y={cy(islands[cursor].r) - R - 6} width={(R + 6) * 2} height={(R + 6) * 2} rx="6" />}
        {islands.map((s, i) => {
          const k = total(st.counts, i);
          const over = badIsle.has(i);
          return (
            <g key={i} class={`bridges-island${over ? ' over' : k === s.n ? ' ok' : ''}${picked === i || pull?.from === i || (pull?.reach && pull.link >= 0 && (links[pull.link].a === i || links[pull.link].b === i)) ? ' picked' : ''}`}>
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
          {picked >= 0 ? 'つなぎたい島をタップしてください。' : '島から島へなぞると、橋がかかります。'}
        </p>
      )}

      {!solved && (
        <div class="pad">
          <div class="tools" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.wrong ? '橋を直す' : '橋をかける') : 'ヒント'}
            </HintGate>
            <StartOver disabled={!canReset} onConfirm={reset} />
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
              <li>島から隣の島へなぞると、橋が 1 本かかります。もう一度なぞると 2 本、さらにもう一度で外れます。</li>
              <li>橋が多すぎる島、もう数字まで橋をかけられない島、数字を満たした島だけで閉じてしまったまとまりは、赤く示します。</li>
              <li>ヒントで入れたところは確定し、あとから変えられません。</li>
              <li>かかっている橋をタップしても、本数が変わります。島をタップしてから、つなぎたい島をタップする方法もあります。</li>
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
