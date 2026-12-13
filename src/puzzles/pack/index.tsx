import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import './pack.css';
import {
  dims, fitsAt, generate, initialStates, isSolved, occupancy, planHint, shapeOf, SIZE, validStates,
  type Cell, type HintPlan, type Pack, type PieceState,
} from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const EST: Record<Roast, number> = { light: 3, medium: 8, dark: 18 };

const NOTE: Record<Roast, string> = {
  light: '4×4〜4×5。3〜4 マスの板を 4〜6 枚。角から順に当てはめれば詰まります。',
  medium: '6×6。3〜5 マスの板を 7〜9 枚。細いすきまに入る板から決めるのがコツです。',
  dark: '8×8 前後。ほとんどが 5 マスの板で、枚数も多め。置ける場所を絞りながら進めます。',
};

const ids = seededId('pack');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  return { id, genre: 'pack', title: `${SIZE[p.roast]} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

// 盤の SVG の寸法（1 マス = U）
const U = 40;
const PAD = 8;

interface State {
  pcs: PieceState[];
  hints: number;
}

/** 保存の形：板ごとに [rot, flip, 行, 列]（トレイは行 = -1） */
const encode = (st: State) => ({ p: st.pcs.map((s) => [s.rot, s.flip, s.at ? s.at[0] : -1, s.at ? s.at[1] : -1]), hints: st.hints });
function decode(puz: Pack, v: unknown): State | null {
  const o = v as { p?: unknown; hints?: unknown } | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.p) || !Number.isInteger(o.hints)) return null;
  if (o.p.length !== puz.pieces.length) return null;
  const pcs: PieceState[] = [];
  for (const e of o.p as unknown[]) {
    if (!Array.isArray(e) || e.length !== 4 || !e.every((x) => Number.isInteger(x))) return null;
    const [rot, flip, r, c] = e as number[];
    pcs.push({ rot, flip, at: r < 0 ? null : [r, c] });
  }
  return validStates(puz, pcs) ? { pcs, hints: o.hints as number } : null;
}

interface Hint {
  stage: 1 | 2;
  plan: HintPlan;
  text: string;
}

interface Drag {
  i: number;
  x: number;
  y: number;
  gx: number;
  gy: number;
}

/** 板の形を描く（マスの塗りと、まわりの太い線） */
function Shape({ cells, x = 0, y = 0 }: { cells: Cell[]; x?: number; y?: number }) {
  const has = new Set(cells.map(([r, c]) => `${r},${c}`));
  let d = '';
  for (const [r, c] of cells) {
    const px = x + c * U, py = y + r * U;
    if (!has.has(`${r - 1},${c}`)) d += `M${px} ${py}h${U}`;
    if (!has.has(`${r + 1},${c}`)) d += `M${px} ${py + U}h${U}`;
    if (!has.has(`${r},${c - 1}`)) d += `M${px} ${py}v${U}`;
    if (!has.has(`${r},${c + 1}`)) d += `M${px + U} ${py}v${U}`;
  }
  return (
    <g>
      {cells.map(([r, c]) => (
        <rect key={`${r},${c}`} class="pack-fill" x={x + c * U} y={y + r * U} width={U} height={U} />
      ))}
      <path class="pack-edge" d={d} />
    </g>
  );
}

const tone = (i: number) => `tone-${i % 12}`;
const DIRS: Record<string, [number, number, string]> = {
  ArrowUp: [-1, 0, '上'], ArrowDown: [1, 0, '下'], ArrowLeft: [0, -1, '左'], ArrowRight: [0, 1, '右'],
};

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puz = useMemo(() => generate(p.roast, p.seed), [id]);
  const { rows, cols } = puz;
  const vbW = cols * U + PAD * 2;
  const vbH = rows * U + PAD * 2;

  const [st, setSt] = useState<State>(() => decode(puz, saved) ?? { pcs: initialStates(puz), hints: 0 });
  const [past, setPast] = useState<PieceState[][]>([]);
  const [future, setFuture] = useState<PieceState[][]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<number | null>(null);
  const lastTap = useRef<{ i: number; t: number } | null>(null);
  const dragInfo = useRef<{ i: number; sx: number; sy: number; started: boolean; touch: boolean; origin: 'tray' | 'board' } | null>(null);
  const live = useRef<{ move: (ev: PointerEvent) => void; up: (ev: PointerEvent) => void }>({ move: () => {}, up: () => {} });
  const onWinMove = useRef((ev: PointerEvent) => live.current.move(ev)).current;
  const onWinUp = useRef((ev: PointerEvent) => live.current.up(ev)).current;

  useLayoutEffect(() => {
    if (pendingFocus.current !== null) {
      const el = rootRef.current?.querySelector<HTMLElement>(`[data-piece="${pendingFocus.current}"]`);
      el?.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  });
  useEffect(() => () => {
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', onWinUp);
  }, []);

  const n = puz.pieces.length;
  const shapes = st.pcs.map((s, i) => shapeOf(puz, i, s));
  const trayIdx = st.pcs.map((s, i) => (s.at ? -1 : i)).filter((i) => i >= 0);
  const tc = n >= 11 ? 19 : n >= 8 ? 23 : 30;

  const say = (t: string) => setSaid(t);
  const where = (i: number) => {
    const s = st.pcs[i];
    return s.at ? `盤の ${s.at[0] + 1} 行 ${s.at[1] + 1} 列` : 'トレイ';
  };

  const finish = (next: State) => {
    onSave(encode(next));
    if (isSolved(puz, next.pcs)) {
      setSel(null);
      onSolved({
        hintsUsed: next.hints,
        explanation: '置ける場所がいちばん少ない板（角や細いすきまに入る形）から決めていくと、迷わずに詰められます。',
      });
    }
  };
  const commit = (pcs: PieceState[], from = st.pcs, hints = st.hints) => {
    const next = { pcs, hints };
    setPast((h) => [...h.slice(-200), from]);
    setFuture([]);
    setSt(next);
    setHint(null);
    setNotice('');
    finish(next);
  };
  const undo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setFuture((f) => [st.pcs, ...f]);
    setPast((h) => h.slice(0, -1));
    const next = { pcs: prev, hints: st.hints };
    setSt(next);
    setHint(null);
    setNotice('');
    onSave(encode(next));
    say('ひとつ戻しました。');
  };
  const redo = () => {
    if (!future.length) return;
    const [nx, ...rest] = future;
    setPast((h) => [...h, st.pcs]);
    setFuture(rest);
    const next = { pcs: nx, hints: st.hints };
    setSt(next);
    setHint(null);
    finish(next);
    say('ひとつ進めました。');
  };

  const setPiece = (i: number, s: PieceState, pcs = st.pcs) => pcs.map((x, k) => (k === i ? s : x));

  const lift = (i: number) => {
    if (!st.pcs[i].at) return;
    commit(setPiece(i, { ...st.pcs[i], at: null }));
    say('板をトレイに戻しました。');
  };

  /** 向きを変える。盤の上なら、中心をなるべく変えずに、入る位置を探す */
  const turn = (i: number, kind: 'rot' | 'flip') => {
    if (solved) return;
    const s = st.pcs[i];
    const ns: PieceState = kind === 'rot' ? { ...s, rot: (s.rot + (s.flip ? 3 : 1)) % 4 } : { ...s, flip: 1 - s.flip };
    if (!s.at) {
      commit(setPiece(i, ns));
      say(kind === 'rot' ? '板を 90 度回しました。' : '板を裏返しました。');
      return;
    }
    const a = dims(shapes[i]);
    const nsh = shapeOf(puz, i, ns);
    const b = dims(nsh);
    const occ = occupancy(puz, st.pcs, i);
    const r0 = s.at[0] + Math.round((a.h - b.h) / 2), c0 = s.at[1] + Math.round((a.w - b.w) / 2);
    const cand: [number, number][] = [];
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) cand.push([r0 + dr, c0 + dc]);
    cand.sort((x, y) => Math.hypot(x[0] - r0, x[1] - c0) - Math.hypot(y[0] - r0, y[1] - c0));
    const hit = cand.find(([r, c]) => fitsAt(puz, occ, nsh, r, c));
    if (!hit) {
      setNotice(kind === 'rot' ? 'そのまま回すと、わくや別の板にぶつかります。少しずらすか、トレイに戻してから回してみましょう。' : '裏返すと、わくや別の板にぶつかります。');
      return;
    }
    commit(setPiece(i, { ...ns, at: hit }));
    say(kind === 'rot' ? '板を 90 度回しました。' : '板を裏返しました。');
  };

  // ---------- ドラッグ ----------
  const metrics = () => {
    const rect = boardRef.current!.getBoundingClientRect();
    const scale = rect.width / vbW;
    return { rect, scale, cp: U * scale };
  };
  /** ドラッグ中の板がはまる場所（なければ、いちばん近い置けない場所） */
  const ghostFor = (d: Drag, states = st.pcs) => {
    const { rect, scale } = metrics();
    const shape = shapeOf(puz, d.i, states[d.i]);
    const fx = ((d.x - d.gx - rect.left) / scale - PAD) / U;
    const fy = ((d.y - d.gy - rect.top) / scale - PAD) / U;
    const occ = occupancy(puz, states, d.i);
    let best: { r: number; c: number; dist: number } | null = null;
    for (let r = Math.floor(fy); r <= Math.ceil(fy); r++) for (let c = Math.floor(fx); c <= Math.ceil(fx); c++) {
      const dist = Math.hypot(r - fy, c - fx);
      if (dist <= 1.15 && fitsAt(puz, occ, shape, r, c) && (!best || dist < best.dist)) best = { r, c, dist };
    }
    if (best) return { r: best.r, c: best.c, valid: true, shape };
    return { r: Math.round(fy), c: Math.round(fx), valid: false, shape };
  };
  const overBoard = (d: Drag) => {
    const { rect, cp } = metrics();
    return d.x > rect.left - cp / 2 && d.x < rect.right + cp / 2 && d.y > rect.top - cp / 2 && d.y < rect.bottom + cp / 2;
  };

  const onDown = (ev: PointerEvent) => {
    if (solved || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const el = (ev.target as Element).closest<HTMLElement>('[data-piece]');
    if (!el) {
      if ((ev.target as Element).closest('.pack-board')) setSel(null);
      return;
    }
    const i = Number(el.dataset.piece);
    dragInfo.current = { i, sx: ev.clientX, sy: ev.clientY, started: false, touch: ev.pointerType !== 'mouse', origin: st.pcs[i].at ? 'board' : 'tray' };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    if (ev.pointerType === 'mouse') ev.preventDefault();
  };
  live.current.move = (ev) => {
    const d = dragInfo.current;
    if (!d) return;
    if (!d.started) {
      if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 7) return;
      d.started = true;
      setSel(d.i);
      setHint(null);
      const { rect, scale, cp } = metrics();
      const sh = shapes[d.i];
      const { h, w } = dims(sh);
      let gx: number, gy: number;
      if (d.origin === 'tray') {
        gx = (w * cp) / 2;
        gy = (h * cp) / 2 + (d.touch ? 22 : 0);
      } else {
        const at = st.pcs[d.i].at!;
        gx = d.sx - (rect.left + (PAD + at[1] * U) * scale);
        gy = d.sy - (rect.top + (PAD + at[0] * U) * scale);
      }
      setDrag({ i: d.i, x: ev.clientX, y: ev.clientY, gx, gy });
      return;
    }
    setDrag((cur) => (cur ? { ...cur, x: ev.clientX, y: ev.clientY } : cur));
  };
  live.current.up = (ev) => {
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', onWinUp);
    const d = dragInfo.current;
    dragInfo.current = null;
    if (!d) return;
    if (!d.started) {
      // タップ：選ぶ。続けてもう一度タップで回す
      setSel(d.i);
      if (ev.type === 'pointercancel') return;
      const now = Date.now();
      const lt = lastTap.current;
      if (lt && lt.i === d.i && now - lt.t < 350) {
        lastTap.current = null;
        turn(d.i, 'rot');
      } else lastTap.current = { i: d.i, t: now };
      return;
    }
    const dd = { ...(drag ?? { i: d.i, gx: 0, gy: 0 }), x: ev.clientX, y: ev.clientY };
    setDrag(null);
    if (ev.type === 'pointercancel') return;
    const g = ghostFor(dd);
    if (g.valid) {
      const at = st.pcs[d.i].at;
      if (!at || at[0] !== g.r || at[1] !== g.c) {
        commit(setPiece(d.i, { ...st.pcs[d.i], at: [g.r, g.c] }));
        say(`板を盤の ${g.r + 1} 行 ${g.c + 1} 列に置きました。`);
      }
    } else if (d.origin === 'board') {
      if (overBoard(dd)) setNotice('そこには置けません。元の場所に戻しました。');
      else lift(d.i);
    } else {
      setNotice('そこには入りません。板はトレイに戻りました。');
    }
  };

  // ---------- キーボード ----------
  const onKey = (ev: KeyboardEvent) => {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const el = (ev.target as Element).closest<HTMLElement>('[data-piece]');
    if (!el) return;
    const i = Number(el.dataset.piece);
    const s = st.pcs[i];
    setSel(i);
    const k = ev.key;
    if (k in DIRS) {
      if (!s.at) return;
      const [dr, dc, name] = DIRS[k];
      const occ = occupancy(puz, st.pcs, i);
      if (fitsAt(puz, occ, shapes[i], s.at[0] + dr, s.at[1] + dc)) {
        pendingFocus.current = i;
        commit(setPiece(i, { ...s, at: [s.at[0] + dr, s.at[1] + dc] }));
        say(`${name}へ動かしました。${s.at[0] + dr + 1} 行 ${s.at[1] + dc + 1} 列。`);
      } else say(`${name}には動かせません。`);
    } else if (k === 'r' || k === 'R') {
      pendingFocus.current = i;
      turn(i, 'rot');
    } else if (k === 'f' || k === 'F') {
      pendingFocus.current = i;
      turn(i, 'flip');
    } else if (k === 'z' || k === 'Z') undo();
    else if (k === 'Enter' || k === ' ') {
      if (s.at) {
        pendingFocus.current = i;
        lift(i);
      } else {
        const occ = occupancy(puz, st.pcs, i);
        let hit: [number, number] | null = null;
        for (let r = 0; r < rows && !hit; r++) for (let c = 0; c < cols && !hit; c++) if (fitsAt(puz, occ, shapes[i], r, c)) hit = [r, c];
        if (hit) {
          pendingFocus.current = i;
          commit(setPiece(i, { ...s, at: hit }));
          say(`板を盤の ${hit[0] + 1} 行 ${hit[1] + 1} 列に置きました。矢印キーで動かせます。`);
        } else setNotice('いまの向きで入る場所がありません。R キーで回してみましょう。');
      }
    } else if (k === 'Delete' || k === 'Backspace') {
      pendingFocus.current = i;
      lift(i);
    } else return;
    ev.preventDefault();
  };

  // ---------- ヒント ----------
  const askHint = () => {
    if (solved) return;
    if (hint?.stage === 1) {
      if (hint.plan.kind === 'next') setSel(hint.plan.piece);
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint?.stage === 2) {
      const pl = hint.plan;
      if (pl.kind === 'blocked') {
        commit(setPiece(pl.piece, { ...st.pcs[pl.piece], at: null }));
      } else if (pl.kind === 'next') {
        commit(setPiece(pl.piece, { rot: pl.orient.rot, flip: pl.orient.flip, at: pl.at }));
      }
      return;
    }
    const plan = planHint(puz, st.pcs);
    const count = () => {
      const next = { ...st, hints: st.hints + 1 };
      setSt(next);
      onSave(encode(next));
    };
    if (plan.kind === 'blocked') {
      setHint({ stage: 1, plan, text: '置いた板のどれかが、答えへの道をふさいでいるようです。もう一度押すと、その板を示します。' });
      count();
    } else if (plan.kind === 'next') {
      const k = trayIdx.indexOf(plan.piece) + 1;
      setHint({
        stage: 1,
        plan,
        text: `いまの空きの中で置き場所がいちばん少ないのは、${puz.pieces[plan.piece].length} マスの板（トレイの ${k} 番目）です。置ける場所は ${plan.fits} か所。この板から決めてみましょう。`,
      });
      count();
    } else {
      setNotice('いまの置き方では、先に進めるかどうか調べきれませんでした。いくつかの板をトレイに戻して、もう一度試してみてください。');
    }
  };

  // ---------- 描画 ----------
  const g = drag ? ghostFor(drag) : null;
  const hintPiece = hint ? (hint.plan.kind === 'next' || hint.plan.kind === 'blocked' ? hint.plan.piece : -1) : -1;
  const hintCells = hint?.stage === 2 && hint.plan.kind === 'next' ? hint.plan.cells : [];
  const pieceLabel = (i: number) => `板 ${i + 1}、${puz.pieces[i].length} マス、${where(i)}`;

  return (
    <div class="pack" ref={rootRef} onPointerDown={onDown} onKeyDown={onKey}>
      <svg
        ref={boardRef}
        class="pack-board"
        viewBox={`0 0 ${vbW} ${vbH}`}
        role="group"
        aria-label={`敷き詰めの盤面（${rows}×${cols}）`}
        aria-describedby="pack-keys"
      >
        <rect class="pack-paper" x="1" y="1" width={vbW - 2} height={vbH - 2} rx="4" />
        {puz.frame.map((on, k) =>
          on ? <rect key={k} class="pack-cell" x={PAD + (k % cols) * U} y={PAD + Math.floor(k / cols) * U} width={U} height={U} /> : null,
        )}
        {st.pcs.map((s, i) => {
          if (!s.at) return null;
          const lifted = drag?.i === i;
          return (
            <g
              key={i}
              class={`pack-piece ${tone(i)}${sel === i ? ' sel' : ''}${hintPiece === i ? ' hinted' : ''}${lifted ? ' lifted' : ''}`}
              data-piece={i}
              tabindex={solved ? -1 : 0}
              role="button"
              aria-label={pieceLabel(i)}
              aria-pressed={sel === i}
              onFocus={() => setSel(i)}
            >
              <Shape cells={shapes[i]} x={PAD + s.at[1] * U} y={PAD + s.at[0] * U} />
            </g>
          );
        })}
        {hintCells.map((x) => (
          <rect key={`h${x}`} class="pack-hintcell" x={PAD + (x % cols) * U + 2} y={PAD + Math.floor(x / cols) * U + 2} width={U - 4} height={U - 4} rx="4" />
        ))}
        {g &&
          g.shape.map(([dr, dc]) => {
            const r = g.r + dr, c = g.c + dc;
            if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
            return (
              <rect key={`g${r},${c}`} class={`pack-ghost${g.valid ? '' : ' bad'}`} x={PAD + c * U + 1} y={PAD + r * U + 1} width={U - 2} height={U - 2} rx="3" />
            );
          })}
      </svg>
      <p id="pack-keys" class="sr-only">
        Tab キーで板を選びます。トレイの板は Enter キーで盤に置けます。盤の上の板は、矢印キーで動かし、R キーで回し、F キーで裏返し、Enter キーでトレイに戻します。Z キーでひとつ戻します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!solved && (
        <div class="pad">
          <div class="tools pack-tools">
            <button onClick={() => sel !== null && turn(sel, 'rot')} disabled={sel === null}>回す</button>
            <button onClick={() => sel !== null && turn(sel, 'flip')} disabled={sel === null}>裏返す</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="pack-tray" role="group" aria-label={`トレイ（残り ${trayIdx.length} 枚）`}>
            {trayIdx.length === 0 && <p class="pack-empty">すべての板を盤に置きました。</p>}
            {trayIdx.map((i) => {
              const { h, w } = dims(shapes[i]);
              const pw = (w * U + 4) / U * tc, ph = (h * U + 4) / U * tc;
              return (
                <div
                  key={i}
                  class={`pack-item ${tone(i)}${sel === i ? ' sel' : ''}${hintPiece === i ? ' hinted' : ''}${drag?.i === i ? ' lifted' : ''}`}
                  data-piece={i}
                  tabIndex={0}
                  role="button"
                  aria-label={pieceLabel(i)}
                  aria-pressed={sel === i}
                  onFocus={() => setSel(i)}
                >
                  <svg viewBox={`-2 -2 ${w * U + 4} ${h * U + 4}`} style={{ width: `${pw}px`, height: `${ph}px` }} aria-hidden="true">
                    <Shape cells={shapes[i]} />
                  </svg>
                </div>
              );
            })}
          </div>
          <p class="pack-guide">板をドラッグして盤へ。タップで選び、「回す」「裏返す」で向きを変えます。</p>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={askHint}>
              {hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? (hint.plan.kind === 'blocked' ? 'トレイに戻す' : '置く') : 'ヒント'}
            </button>
            <StartOver
              disabled={!st.pcs.some((s) => s.at)}
              onConfirm={() => commit(st.pcs.map((s) => ({ ...s, at: null })))}
            />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1
                ? hint.text
                : hint.plan.kind === 'blocked'
                  ? '光っている板が、ほかの板の入る場所をふさいでいます。いったん戻すと進めます。'
                  : '光っているマスに、選んだ板が入ります。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>トレイの板を全部、わくの中にすきまなく詰めます。板どうしは重ねられません。</li>
              <li>板は回したり裏返したりして使えます。どんな詰め方でも、全部入れば完成です。</li>
              <li>板をドラッグして盤に近づけると、はまる場所がうっすら表示されます。離すと置かれ、入らない場所ではトレイに戻ります。盤の上の板もドラッグで動かせて、盤の外へ出すとトレイに戻ります。</li>
              <li>板をタップして選び、「回す」「裏返す」で向きを変えます。板をすばやく 2 回タップしても回ります。</li>
              <li>キーボードでは、Tab で板を選び、Enter で置く・戻す、矢印で動かす、R で回す、F で裏返します。</li>
            </ul>
          </details>
        </div>
      )}

      {drag && g && (() => {
        const { cp } = metrics();
        const sh = g.shape;
        const { h, w } = dims(sh);
        return (
          <div class={`pack-float ${tone(drag.i)}`} style={{ left: `${drag.x - drag.gx}px`, top: `${drag.y - drag.gy}px` }} aria-hidden="true">
            <svg viewBox={`-2 -2 ${w * U + 4} ${h * U + 4}`} style={{ width: `${(w * U + 4) * cp / U}px`, height: `${(h * U + 4) * cp / U}px` }}>
              <Shape cells={sh} />
            </svg>
          </div>
        );
      })()}
    </div>
  );
}

export const packGenre: Genre = {
  id: 'pack',
  name: '敷き詰め',
  short: '板をすきまなく詰める',
  description: 'いろいろな形の板を、回したり裏返したりして、わくの中にすきまなく詰めます。どんな詰め方でも、全部入れば完成です。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
