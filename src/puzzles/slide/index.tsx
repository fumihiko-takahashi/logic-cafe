import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import {
  analyze, applyMove, bestMove, COLS, DIMS, DIR_NAME, DIRS, distOf, generate, GOAL_C, GOAL_R, isGoalPieces,
  rooms as roomsOf, ROWS, type Analysis, type Kind, type Move, type Piece,
} from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './slide.css';

const EST: Record<Roast, number> = { light: 4, medium: 9, dark: 18 };

const NOTE: Record<Roast, string> = {
  light: '4×5 の箱。最短 10〜20 手。空きの動かし方がつかめます。',
  medium: '4×5 の箱。最短 25〜45 手。数手先を見て、駒を順にずらします。',
  dark: '4×5 の箱。最短 60 手以上。遠回りに見える手が必要になります。',
};

const ids = seededId('slide');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'slide', title: `4×5 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

// ---------- 保存する状態：動かした記録（駒の番号と動き）と、そのうち何手目まで進めているか ----------
interface State {
  log: Move[];
  pos: number;
  hints: number;
}

function replay(start: Piece[], log: Move[], pos: number): Piece[] | null {
  let ps = start;
  for (let i = 0; i < pos; i++) {
    const next = applyMove(ps, log[i]);
    if (!next) return null;
    ps = next;
  }
  return ps;
}

function readState(v: unknown, start: Piece[]): State | null {
  const s = v as State | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.log) || !Number.isInteger(s.pos) || !Number.isInteger(s.hints) || s.hints < 0) return null;
  if (s.pos < 0 || s.pos > s.log.length || s.log.length > 100000) return null;
  const okMove = (m: unknown) => Array.isArray(m) && m.length === 3 && m.every((x) => Number.isInteger(x));
  if (!s.log.every(okMove)) return null;
  return replay(start, s.log, s.log.length) ? s : null;
}

// ---------- 盤の寸法（1 マス = U） ----------
const U = 64;
const F = 10;
const W = COLS * U + F * 2;
const H = ROWS * U + F * 2 + 22;
const INS = 3;

const KIND_NAME: Record<Kind, string> = { s: '小さな駒', h: '横長の駒', v: '縦長の駒', m: '大きな駒' };

interface Hint {
  stage: 1 | 2;
  move: Move;
  text: string;
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const start = puzzle.pieces;
  const [st, setSt] = useState<State>(() => readState(saved, start) ?? { log: [], pos: 0, hints: 0 });
  const [cleared, setCleared] = useState<State | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [said, setSaid] = useState('');
  const [drag, setDrag] = useState<{ id: number; dx: number; dy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const els = useRef<Record<number, SVGGElement | null>>({});
  const gesture = useRef<{ pointer: number; id: number; sx: number; sy: number; axis: 'x' | 'y' | null; dx: number; dy: number; rm: number[] } | null>(null);
  const analysis = useRef<Analysis | null>(null);

  const pieces = useMemo(() => replay(start, st.log, st.pos) ?? start, [start, st.log, st.pos]);
  const rm = useMemo(() => roomsOf(pieces), [pieces]);
  const mainId = pieces.find((q) => q.kind === 'm')!.id;
  const done = solved || isGoalPieces(pieces);
  const locked = done;

  const apply = (next: State) => {
    setSt(next);
    setHint(null);
    onSave(next);
    const ps = replay(start, next.log, next.pos);
    if (ps && isGoalPieces(ps) && !solved) {
      const n = next.pos;
      const diff = n - puzzle.optimal;
      onSolved({
        hintsUsed: next.hints,
        explanation:
          `大きな駒を出口まで運びました。使った手数は ${n} 手、最短は ${puzzle.optimal} 手です。` +
          (diff <= 0 ? '最短どおりの見事な運びでした。' : `最短より ${diff} 手ぶん、回り道をしました。空きを一か所に集めてから大きな駒の進路を作ると、手数を減らしやすくなります。`),
      });
    }
  };

  const commit = (mv: Move, keepSel = false) => {
    if (locked) return;
    if (!applyMove(pieces, mv)) return;
    const prev = st.pos > 0 ? st.log[st.pos - 1] : null;
    let log = st.log.slice(0, st.pos);
    // 同じ駒を続けて同じ向きへ動かしたときは、ひとつづきの 1 手とみなす
    if (prev && prev[0] === mv[0] && Math.sign(prev[1]) === Math.sign(mv[1]) && Math.sign(prev[2]) === Math.sign(mv[2])) {
      log = [...log.slice(0, -1), [mv[0], prev[1] + mv[1], prev[2] + mv[2]]];
    } else log = [...log, mv];
    setCleared(null);
    if (!keepSel) setSel(null);
    apply({ ...st, log, pos: log.length });
    const q = pieces[mv[0]];
    const d = mv[1] < 0 ? 0 : mv[1] > 0 ? 1 : mv[2] < 0 ? 2 : 3;
    setSaid(`${KIND_NAME[q.kind]}を${DIR_NAME[d]}へ ${Math.abs(mv[1] || mv[2])} マス動かしました。${log.length} 手目。`);
  };

  const undo = () => {
    if (locked) return;
    if (st.pos > 0) apply({ ...st, pos: st.pos - 1 });
    else if (cleared) { apply({ ...cleared, hints: st.hints }); setCleared(null); }
    setSel(null);
  };
  const redo = () => {
    if (locked || st.pos >= st.log.length) return;
    apply({ ...st, pos: st.pos + 1 });
    setSel(null);
  };
  const startOver = () => {
    setCleared(st);
    setSel(null);
    apply({ ...st, log: [], pos: 0 });
  };

  // ---------- 指やマウス ----------
  const toUnits = (px: number) => px * (W / svgRef.current!.getBoundingClientRect().width);

  const tap = (pid: number) => {
    const r = rm[pid];
    const open = [0, 1, 2, 3].filter((d) => r[d] > 0);
    if (open.length === 1) {
      const d = open[0];
      commit([pid, DIRS[d][0] * r[d], DIRS[d][1] * r[d]]);
    } else if (open.length === 0) {
      setSel(pid);
      setSaid(`${KIND_NAME[pieces[pid].kind]}は、いまは動かせません。`);
    } else setSel(sel === pid ? null : pid);
  };

  const onDown = (ev: PointerEvent) => {
    if (locked || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    if (gesture.current) return; // 2 本目の指は無視する
    const t = ev.target as Element;
    if (t.closest('[data-chev]')) return;
    const g = t.closest('[data-pid]');
    if (!g) { setSel(null); return; }
    const pid = Number(g.getAttribute('data-pid'));
    svgRef.current!.setPointerCapture(ev.pointerId);
    gesture.current = { pointer: ev.pointerId, id: pid, sx: ev.clientX, sy: ev.clientY, axis: null, dx: 0, dy: 0, rm: rm[pid] };
  };
  const onMove = (ev: PointerEvent) => {
    const g = gesture.current;
    if (!g || ev.pointerId !== g.pointer) return;
    let dx = toUnits(ev.clientX - g.sx), dy = toUnits(ev.clientY - g.sy);
    if (!g.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      const canX = g.rm[2] + g.rm[3] > 0, canY = g.rm[0] + g.rm[1] > 0;
      if (!canX && !canY) return;
      g.axis = canX && (!canY || Math.abs(dx) >= Math.abs(dy)) ? 'x' : 'y';
    }
    if (g.axis === 'x') { dx = Math.max(-g.rm[2] * U, Math.min(g.rm[3] * U, dx)); dy = 0; }
    else { dy = Math.max(-g.rm[0] * U, Math.min(g.rm[1] * U, dy)); dx = 0; }
    g.dx = dx; g.dy = dy;
    setDrag({ id: g.id, dx, dy });
  };
  const onUp = (ev: PointerEvent) => {
    const g = gesture.current;
    if (!g || ev.pointerId !== g.pointer) return;
    gesture.current = null;
    setDrag(null);
    if (ev.type === 'pointercancel') return;
    if (g.axis) {
      const k = Math.round((g.axis === 'x' ? g.dx : g.dy) / U);
      if (k !== 0) commit(g.axis === 'x' ? [g.id, 0, k] : [g.id, k, 0]);
    } else tap(g.id);
  };

  // ---------- ヒント ----------
  const askHint = () => {
    if (locked) return;
    if (hint?.stage === 1) { setHint({ ...hint, stage: 2 }); return; }
    if (hint?.stage === 2) {
      const mv = hint.move;
      setCleared(null);
      setSel(null);
      const log = [...st.log.slice(0, st.pos), mv];
      apply({ ...st, log, pos: log.length });
      return;
    }
    analysis.current ??= analyze(start);
    const a = analysis.current;
    if (!a) return;
    const now = distOf(a, pieces);
    const mv = bestMove(a, pieces);
    if (now === undefined || !mv) return;
    let worse = false;
    if (st.pos > 0) {
      const before = distOf(a, replay(start, st.log, st.pos - 1)!);
      worse = before !== undefined && now > before;
    }
    const q = pieces[mv[0]];
    const cy = q.r + DIMS[q.kind][1] / 2, cx = q.c + DIMS[q.kind][0] / 2;
    const v = cy < 2 ? '上段' : cy > 3 ? '下段' : '中段';
    const h = cx < 1.5 ? '左' : cx > 2.5 ? '右' : '中央';
    const text =
      (worse ? '直前の手で、出口が少し遠のいたようです。戻して考え直してもかまいません。' : '') +
      `ここからの最短は、あと ${now} 手です。` +
      (q.kind === 'm' ? '大きな駒そのものを動かせる場面です。' : `${v}の${h}あたりの${KIND_NAME[q.kind]}を動かすと、道が開けます。`);
    setHint({ stage: 1, move: mv, text });
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  // ---------- キーボード ----------
  const onKey = (ev: KeyboardEvent, pid: number) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const keys: Record<string, number> = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3 };
    if (ev.key in keys) {
      ev.preventDefault();
      const d = keys[ev.key];
      if (ev.shiftKey) {
        if (locked) return;
        if (rm[pid][d] > 0) commit([pid, DIRS[d][0], DIRS[d][1]], true);
        else setSaid(`${DIR_NAME[d]}には動かせません。`);
        return;
      }
      const me = pieces[pid];
      const mx = me.c + DIMS[me.kind][0] / 2, my = me.r + DIMS[me.kind][1] / 2;
      let best = -1, bestScore = Infinity;
      for (const q of pieces) {
        if (q.id === pid) continue;
        const dx = q.c + DIMS[q.kind][0] / 2 - mx, dy = q.r + DIMS[q.kind][1] / 2 - my;
        const along = d === 0 ? -dy : d === 1 ? dy : d === 2 ? -dx : dx;
        const across = d < 2 ? Math.abs(dx) : Math.abs(dy);
        if (along <= 0.2) continue;
        const score = along + across * 2;
        if (score < bestScore) { bestScore = score; best = q.id; }
      }
      if (best >= 0) {
        setSel(best);
        els.current[best]?.focus();
        setSaid(label(pieces[best]));
      }
    } else if (ev.key === 'z' || ev.key === 'Z') { undo(); ev.preventDefault(); }
    else if (ev.key === 'y' || ev.key === 'Y') { redo(); ev.preventDefault(); }
  };

  const label = (q: Piece) => {
    const ways = [0, 1, 2, 3].filter((d) => rm[q.id][d] > 0).map((d) => DIR_NAME[d]);
    return `${KIND_NAME[q.kind]}、${q.r + 1} 行 ${q.c + 1} 列。${ways.length ? `動かせる向き：${ways.join('、')}` : '動かせません'}`;
  };

  // ---------- 描画 ----------
  const ox = (c: number) => F + c * U;
  const oy = (r: number) => F + r * U;
  const focusId = sel ?? mainId;
  const selPiece = sel !== null ? pieces[sel] : null;

  const chevrons = () => {
    if (!selPiece || locked) return null;
    const out: preact.JSX.Element[] = [];
    const [w, h] = DIMS[selPiece.kind];
    for (let d = 0; d < 4; d++) {
      for (let k = 1; k <= rm[selPiece.id][d]; k++) {
        const [dr, dc] = DIRS[d];
        // 進んだ先の、進行方向の端のマス
        const cx = dc === 0 ? selPiece.c + w / 2 : dc > 0 ? selPiece.c + w - 1 + k + 0.5 : selPiece.c - k + 0.5;
        const cy = dr === 0 ? selPiece.r + h / 2 : dr > 0 ? selPiece.r + h - 1 + k + 0.5 : selPiece.r - k + 0.5;
        const x = ox(0) + cx * U, y = oy(0) + cy * U;
        const a = 9;
        const path = d === 0 ? `M${x - a} ${y + 4}L${x} ${y - 5}L${x + a} ${y + 4}` : d === 1 ? `M${x - a} ${y - 4}L${x} ${y + 5}L${x + a} ${y - 4}` : d === 2 ? `M${x + 4} ${y - a}L${x - 5} ${y}L${x + 4} ${y + a}` : `M${x - 4} ${y - a}L${x + 5} ${y}L${x - 4} ${y + a}`;
        out.push(
          <g key={`${d}-${k}`} class="slide-chev" data-chev="1" role="button" aria-label={`${DIR_NAME[d]}へ ${k} マス`}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => commit([selPiece.id, dr * k, dc * k])}>
            <rect x={x - U / 2} y={y - U / 2} width={U} height={U} />
            <circle cx={x} cy={y} r="17" />
            <path d={path} />
          </g>,
        );
      }
    }
    return out;
  };

  const hintPiece = hint?.stage === 2 ? pieces[hint.move[0]] : null;
  const hintGhost = () => {
    if (!hint || hint.stage !== 2 || !hintPiece) return null;
    const [, dr, dc] = hint.move;
    const [w, h] = DIMS[hintPiece.kind];
    const x = ox(hintPiece.c + dc), y = oy(hintPiece.r + dr);
    const cx = ox(hintPiece.c) + (w * U) / 2, cy = oy(hintPiece.r) + (h * U) / 2;
    const tx = cx + dc * U, ty = cy + dr * U;
    const ang = Math.atan2(ty - cy, tx - cx);
    const hx = tx - Math.cos(ang) * 4, hy = ty - Math.sin(ang) * 4;
    const b = 10;
    return (
      <g>
        <rect class="slide-ghost" x={x + INS} y={y + INS} width={w * U - INS * 2} height={h * U - INS * 2} rx="9" />
        <path class="slide-hint-arrow" d={`M${cx} ${cy}L${tx} ${ty}M${hx - Math.cos(ang - 0.6) * b} ${hy - Math.sin(ang - 0.6) * b}L${hx} ${hy}L${hx - Math.cos(ang + 0.6) * b} ${hy - Math.sin(ang + 0.6) * b}`} />
      </g>
    );
  };

  const hintLabel = hint?.stage === 1 ? '場所を教えて' : hint?.stage === 2 ? `${DIR_NAME[hint.move[1] < 0 ? 0 : hint.move[1] > 0 ? 1 : hint.move[2] < 0 ? 2 : 3]}へ動かす` : 'ヒント';

  return (
    <div>
      <p class="slide-stat">
        <span><b>{st.pos}</b>手</span>
        <span>最短 {puzzle.optimal} 手</span>
      </p>
      <svg
        ref={svgRef}
        class="slide-board"
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label="スライドの盤面（4 列 × 5 行）。大きな駒を下の出口へ運びます"
        aria-describedby="slide-keys"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <rect class="slide-well" x={F} y={F} width={COLS * U} height={ROWS * U} />
        {Array.from({ length: COLS - 1 }, (_, i) => <line key={`c${i}`} class="slide-grid" x1={ox(i + 1)} y1={F} x2={ox(i + 1)} y2={F + ROWS * U} />)}
        {Array.from({ length: ROWS - 1 }, (_, i) => <line key={`r${i}`} class="slide-grid" x1={F} y1={oy(i + 1)} x2={F + COLS * U} y2={oy(i + 1)} />)}
        <rect class="slide-goal" x={ox(GOAL_C) + 2} y={oy(GOAL_R) + 2} width={U * 2 - 4} height={U * 2 - 4} rx="8" />
        {/* 枠：下辺の中央 2 マスぶんが出口の切れ目 */}
        <rect class="slide-frame" x="0" y="0" width={W} height={F} rx="3" />
        <rect class="slide-frame" x="0" y="0" width={F} height={F * 2 + ROWS * U} rx="3" />
        <rect class="slide-frame" x={W - F} y="0" width={F} height={F * 2 + ROWS * U} rx="3" />
        <rect class="slide-frame" x="0" y={F + ROWS * U} width={F + U} height={F} rx="3" />
        <rect class="slide-frame" x={F + U * 3} y={F + ROWS * U} width={F + U} height={F} rx="3" />
        <text class="slide-exit" x={W / 2} y={F * 2 + ROWS * U + 15}>出口</text>
        <path class="slide-exit-arrow" d={`M${W / 2 - 45} ${F * 2 + ROWS * U + 6}l5 6l5 -6M${W / 2 + 35} ${F * 2 + ROWS * U + 6}l5 6l5 -6`} />

        {pieces.map((q) => {
          const [w, h] = DIMS[q.kind];
          const dragging = drag?.id === q.id;
          const x = ox(q.c) + (dragging ? drag!.dx : 0), y = oy(q.r) + (dragging ? drag!.dy : 0);
          const tw = w * U - INS * 2, th = h * U - INS * 2;
          const isHint = hintPiece?.id === q.id;
          return (
            <g
              key={q.id}
              ref={(el) => { els.current[q.id] = el; }}
              class={`slide-piece ${q.kind}${dragging ? ' dragging' : ''}${sel === q.id ? ' sel' : ''}${isHint ? ' hint' : ''}${locked ? ' locked' : ''}`}
              data-pid={q.id}
              style={{ transform: `translate(${x}px, ${y}px)` }}
              role="button"
              tabIndex={focusId === q.id ? 0 : -1}
              aria-label={label(q)}
              onKeyDown={(ev) => onKey(ev, q.id)}
              onFocus={() => { if (sel !== q.id && (els.current[q.id] as Element | null)?.matches(':focus-visible')) setSel(q.id); }}
            >
              <rect class="slide-tile" x={INS} y={INS} width={tw} height={th} rx="9" />
              <rect class="slide-bevel" x={INS + 4} y={INS + 4} width={tw - 8} height={th - 8} rx="6" />
              {q.kind === 'h' && [0.32, 0.5, 0.68].map((f) => <line key={f} class="slide-grain" x1={INS + 14} y1={INS + th * f} x2={INS + tw - 14} y2={INS + th * f} />)}
              {q.kind === 'v' && [0.32, 0.5, 0.68].map((f) => <line key={f} class="slide-grain" x1={INS + tw * f} y1={INS + 14} x2={INS + tw * f} y2={INS + th - 14} />)}
              {q.kind === 's' && <circle class="slide-grain" cx={INS + tw / 2} cy={INS + th / 2} r="9" fill="none" />}
              {q.kind === 'm' && <rect class="slide-mark" x={INS + tw / 2 - 20} y={INS + th / 2 - 20} width="40" height="40" rx="8" />}
            </g>
          );
        })}
        {hintGhost()}
        {chevrons()}
      </svg>
      <p id="slide-keys" class="sr-only">
        矢印キーで駒を選び、Shift キーを押しながら矢印キーで、選んだ駒を 1 マス動かします。同じ駒を同じ向きに続けて動かすと 1 手として数えます。Z キーで元に戻し、Y キーでやり直します。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!done && (
        <div class="pad">
          <div class="tools" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <button onClick={undo} disabled={!(st.pos > 0 || cleared)}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={st.pos >= st.log.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>{hintLabel}</HintGate>
            <StartOver disabled={st.pos === 0} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : '光っている駒を、矢印の向きへ動かします。点線の位置が行き先です。'}
            </p>
          )}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>箱の中の駒を、空いているところへすべらせます。駒は上下左右にだけ動き、持ち上げたり回したりはできません。</li>
              <li>1 つの駒を同じ向きに、空いている限り何マスでもすべらせて 1 手です。</li>
              <li>大きな駒（濃い色の 2×2）を、下の出口の位置（点線の枠）まで運べば完成です。</li>
              <li>駒をなぞると、指に合わせてすべります。動く向きが 1 つだけの駒は、タップするだけで動きます。向きが複数ある駒はタップすると矢印が出ます。同じ駒を同じ向きへ続けて動かしたときは、まとめて 1 手と数えます。</li>
              <li>キーボードでは、矢印キーで駒を選び、Shift ＋ 矢印キーで動かします。</li>
              <li>少ない手数を目指すと、画面上の「最短」に近づけます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const slideGenre: Genre = {
  id: 'slide',
  name: 'スライド',
  short: '駒を出口へ運ぶ',
  description: '箱の中の駒をすべらせて、大きな駒を下の出口まで運びます。少ない手数を目指しましょう。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
