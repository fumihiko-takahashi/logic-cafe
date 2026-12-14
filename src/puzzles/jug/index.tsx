import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import { applyMove, generate, isGoal, JUGS, MIN_RANGE, shortest, type Move } from './engine';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './jug.css';

const EST: Record<Roast, number> = { light: 3, medium: 7, dark: 12 };

const NOTE: Record<Roast, string> = {
  light: `容器 2 つ。蛇口と流しを使えます。最少 ${MIN_RANGE.light[0]}〜${MIN_RANGE.light[1]} 手。`,
  medium: `容器 3 つ。蛇口と流しを使えます。最少 ${MIN_RANGE.medium[0]}〜${MIN_RANGE.medium[1]} 手。`,
  dark: `容器 3 つ。蛇口も流しもなく、最初に入っている水だけを注ぎ分けます。最少 ${MIN_RANGE.dark[0]}〜${MIN_RANGE.dark[1]} 手。`,
};

const ids = seededId('jug');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'jug', title: `容器 ${JUGS[p.roast]} つ${p.roast === 'dark' ? '・蛇口なし' : ''} ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

const NAME = ['A', 'B', 'C', 'D'];

/** 手を言葉にする（例：「A から B へ注ぐ」） */
export function describe([from, to]: Move): string {
  if (from === -1) return `${NAME[to]} を蛇口で満たす`;
  if (to === -1) return `${NAME[from]} を流しに空ける`;
  return `${NAME[from]} から ${NAME[to]} へ注ぐ`;
}

// ---------- 保存する状態：打った手の記録と、そのうち何手目まで進めているか ----------
interface State {
  log: Move[];
  pos: number;
  hints: number;
}

function replay(caps: number[], start: number[], tap: boolean, log: Move[], pos: number): number[] | null {
  let a = start;
  for (let i = 0; i < pos; i++) {
    const next = applyMove(caps, a, log[i], tap);
    if (!next) return null;
    a = next;
  }
  return a;
}

function readState(v: unknown, caps: number[], start: number[], tap: boolean, target: number): State | null {
  const s = v as State | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.log) || !Number.isInteger(s.pos) || !Number.isInteger(s.hints) || s.hints < 0) return null;
  if (s.pos < 0 || s.pos > s.log.length || s.log.length > 10000) return null;
  const okMove = (m: unknown) => Array.isArray(m) && m.length === 2 && m.every((x) => Number.isInteger(x));
  if (!s.log.every(okMove)) return null;
  // 途中で一度でもはかれた記録は受け付けない（解けた後の状態が残っていると、操作も結果も出なくなるため）
  let a = start;
  for (const m of s.log) {
    const next = applyMove(caps, a, m, tap);
    if (!next || isGoal(next, target)) return null;
    a = next;
  }
  return s;
}

// ---------- 容器の絵の寸法 ----------
const COL = 104;
const JW = 64;
const TOP = 14;
const MAXH = 168;
const BASE = TOP + MAXH;
const H = BASE + 10;

interface Hint {
  stage: 1 | 2;
  move: Move;
  text: string;
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { caps, start, target, tap, min } = puzzle;
  const n = caps.length;
  const maxCap = Math.max(...caps);

  const [st, setSt] = useState<State>(() => readState(saved, caps, start, tap, target) ?? { log: [], pos: 0, hints: 0 });
  const [sel, setSel] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [hint, setHint] = useState<Hint | null>(null);
  const [said, setSaid] = useState('');
  /** ドラッグで注ぐ。from は持ち上げた容器、over は指の下の容器、x・y は盤面の座標 */
  const [pour, setPour] = useState<{ from: number; over: number | null; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<{ id: number; from: number; cx: number; cy: number; moving: boolean; prevSel: number | null } | null>(null);
  /** ドラッグのあとに続いて来る click では、選び直さない */
  const dragged = useRef(false);

  const amounts = useMemo(() => replay(caps, start, tap, st.log, st.pos)!, [st.log, st.pos]);
  const done = solved || isGoal(amounts, target);

  const describeAll = (a: number[]) => a.map((x, i) => `${NAME[i]} は ${x} dL`).join('、');

  const save = (next: State) => {
    setSt(next);
    setHint(null);
    onSave(next);
    const a = replay(caps, start, tap, next.log, next.pos)!;
    if (isGoal(a, target)) {
      const used = next.pos;
      const sol = puzzle.solution.map(describe).join(' → ');
      onSolved({
        hintsUsed: next.hints,
        explanation:
          `${used} 手で ${target} dL をはかれました。この問題の最少は ${min} 手です` +
          (used === min ? '。最少の手数ではかれました。' : '。') +
          `最少の手順の一つは「${sol}」です。` +
          (tap
            ? '注ぐ量を途中で止められないので、はかれるのは「容器の大きさを足したり引いたりしてできる量」だけです。'
            : '蛇口も流しもないので、水の合計はずっと変わりません。小さな容器を「何度も満たして戻す」ことで、少しずつ量をずらしていきます。'),
      });
    }
  };

  const play = (m: Move) => {
    if (done) return;
    const next = applyMove(caps, amounts, m, tap);
    if (!next) {
      setSaid(m[0] >= 0 && m[1] >= 0 ? `${NAME[m[0]]} から ${NAME[m[1]]} へは注げません` : 'その操作はできません');
      return;
    }
    save({ ...st, log: [...st.log.slice(0, st.pos), m], pos: st.pos + 1 });
    setSel(null);
    setSaid(`${describe(m)}。${describeAll(next)}`);
  };

  const pick = (i: number) => {
    if (done) return;
    setCursor(i);
    if (sel === null) {
      setSel(i);
      setSaid(`${NAME[i]} を選びました。注ぐ先の容器を選んでください`);
    } else if (sel === i) {
      setSel(null);
      setSaid('選ぶのをやめました');
    } else play([sel, i]);
  };

  const undo = () => {
    if (st.pos === 0) return;
    const next = { ...st, pos: st.pos - 1 };
    setSt(next);
    setHint(null);
    setSel(null);
    onSave(next);
    setSaid(`1 手戻しました。${describeAll(replay(caps, start, tap, next.log, next.pos)!)}`);
  };
  const redo = () => {
    if (st.pos >= st.log.length) return;
    const next = { ...st, pos: st.pos + 1 };
    save(next);
    setSel(null);
    setSaid(`${describe(st.log[st.pos])}。${describeAll(replay(caps, start, tap, next.log, next.pos)!)}`);
  };

  // ---------- ヒント ----------
  const remaining = useMemo(() => shortest(caps, amounts, target, tap) ?? [], [amounts]);
  const askHint = () => {
    if (done || !remaining.length) return;
    if (hint && hint.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2) {
      play(hint.move);
      return;
    }
    const first =
      st.hints === 0
        ? tap
          ? '注ぐときは、注ぐ側が空になるか、受ける側がいっぱいになるまで注ぎます。小さい容器を満たして大きい容器に移すと、大きい容器の「残りの空き」が分かります。'
          : '水の合計は変わりません。いっぱいの容器と空の容器を作ると、量がはっきり分かります。'
        : '';
    setHint({ stage: 1, move: remaining[0], text: `${first}いまの状態からは、最少であと ${remaining.length} 手ではかれます。` });
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  // ---------- ドラッグで注ぐ ----------
  const toBoard = (ev: PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = W / r.width;
    return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k };
  };
  const colAt = (x: number) => (x < 0 || x >= W ? null : Math.floor(x / COL));
  const onDown = (ev: PointerEvent) => {
    dragged.current = false;
    if (done || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const from = colAt(toBoard(ev).x);
    if (from === null) return;
    press.current = { id: ev.pointerId, from, cx: ev.clientX, cy: ev.clientY, moving: false, prevSel: sel };
  };
  const onMove = (ev: PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== ev.pointerId) return;
    if (!p.moving) {
      // 少し動いてから、ドラッグとして扱う（タップのぶれは無視する）
      if (Math.hypot(ev.clientX - p.cx, ev.clientY - p.cy) < 8) return;
      p.moving = true;
      svgRef.current!.setPointerCapture(ev.pointerId);
      setSel(p.from);
      setCursor(p.from);
    }
    const { x, y } = toBoard(ev);
    const c = colAt(x);
    setPour({ from: p.from, over: c === p.from ? null : c, x, y });
  };
  const endDrag = (ev: PointerEvent, drop: boolean) => {
    const p = press.current;
    if (!p || p.id !== ev.pointerId) return;
    press.current = null;
    if (!p.moving) return; // タップは click で扱う
    dragged.current = true;
    setPour(null);
    // 落とす先は、指を離した位置で決める
    const c = colAt(toBoard(ev).x);
    const over = c === p.from ? null : c;
    if (!drop) setSaid('注ぐのを取りやめました');
    if (drop && over !== null && applyMove(caps, amounts, [p.from, over], tap)) play([p.from, over]);
    else {
      if (drop && over !== null) setSaid(`${NAME[p.from]} から ${NAME[over]} へは注げません`);
      setSel(p.prevSel);
    }
  };

  // ---------- キーボード ----------
  const onKey = (ev: KeyboardEvent) => {
    if (done || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      const c = Math.min(n - 1, Math.max(0, cursor + (ev.key === 'ArrowLeft' ? -1 : 1)));
      setCursor(c);
      setSaid(`${NAME[c]}、${caps[c]} dL の容器に ${amounts[c]} dL${sel === c ? '、選択中' : ''}`);
    } else if (ev.key === ' ' || ev.key === 'Enter') pick(cursor);
    else if (tap && (ev.key === 'f' || ev.key === 'F')) play([-1, cursor]);
    else if (tap && (ev.key === 'e' || ev.key === 'E')) play([cursor, -1]);
    else if (ev.key === 'Escape') setSel(null);
    else if (ev.key === 'z' || ev.key === 'Z') undo();
    else if (ev.key === 'y' || ev.key === 'Y') redo();
    else return;
    ev.preventDefault();
  };

  const hl = hint?.stage === 2 ? hint.move : null;
  const W = n * COL;

  return (
    <div>
      <p class="jug-goal">
        どれかの容器に、ちょうど <b>{target}</b> dL
        <span class="jug-moves">手数 <b>{st.pos}</b></span>
      </p>
      <svg
        ref={svgRef}
        class={`jug-board${done ? ' solved' : ''}${pour ? ' pouring' : ''}`}
        viewBox={`0 0 ${W} ${H + 40}`}
        role="group"
        aria-label={`水差し。${describeAll(amounts)}`}
        aria-describedby="jug-keys"
        tabindex={0}
        onKeyDown={onKey}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(ev) => endDrag(ev, true)}
        onPointerCancel={(ev) => endDrag(ev, false)}
      >
        {caps.map((cap, i) => {
          const h = (MAXH * cap) / maxCap;
          const x = i * COL + (COL - JW) / 2;
          const top = BASE - h;
          const wh = (h * amounts[i]) / cap;
          const goal = amounts[i] === target;
          const cls = [
            'jug',
            sel === i ? 'sel' : '',
            i === cursor ? 'cursor' : '',
            sel !== null && sel !== i && applyMove(caps, amounts, [sel, i], tap) ? 'can' : '',
            pour?.over === i ? (applyMove(caps, amounts, [pour.from, i], tap) ? 'over' : 'over no') : '',
            hl && (hl[0] === i || hl[1] === i) ? 'hint' : '',
            goal ? 'goal' : '',
          ].filter(Boolean).join(' ');
          return (
            <g key={i} class={cls} onClick={() => (dragged.current ? (dragged.current = false) : pick(i))}>
              <rect class="jug-hit" x={i * COL} y={0} width={COL} height={H + 40} />
              <rect class="jug-water" x={x + 2} y={BASE - wh} width={JW - 4} height={wh} />
              {Array.from({ length: cap - 1 }, (_, k) => {
                const y = BASE - (h * (k + 1)) / cap;
                return <path key={k} class="jug-tick" d={`M${x} ${y}h${(k + 1) % 5 === 0 ? 14 : 8}`} />;
              })}
              <path class="jug-glass" d={`M${x} ${top}V${BASE - 6}q0 6 6 6h${JW - 12}q6 0 6 -6V${top}`} />
              <path class="jug-lip" d={`M${x - 4} ${top}h${JW + 8}`} />
              <text class={`jug-amount${wh > 28 ? ' in' : ''}`} x={i * COL + COL / 2} y={wh > 28 ? BASE - wh + 21 : BASE - wh - 6}>{amounts[i]}</text>
              <text class="jug-name" x={i * COL + COL / 2} y={H + 16}>{NAME[i]}</text>
              <text class="jug-cap" x={i * COL + COL / 2} y={H + 34}>{cap} dL</text>
            </g>
          );
        })}
        {pour && (
          <path class="jug-pour" d={`M${pour.from * COL + COL / 2} ${TOP - 4}L${pour.x} ${pour.y}`} />
        )}
      </svg>
      <p id="jug-keys" class="sr-only">
        左右の矢印キーで容器を移り、スペースキーまたはエンターキーで注ぐ側を選び、もう一度注ぐ先で押します。
        {tap ? 'F キーで蛇口から満たし、E キーで流しに空けます。' : ''}Z キーで戻し、Y キーで進めます。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>

      {!done && (
        <div class="pad">
          {tap && (
            <div class="jug-taps">
              <button class="btn ghost" disabled={sel === null || amounts[sel] === caps[sel]} onClick={() => sel !== null && play([-1, sel])}>
                {sel === null ? '蛇口で満たす' : `${NAME[sel]} を満たす`}
              </button>
              <button class="btn ghost" disabled={sel === null || amounts[sel] === 0} onClick={() => sel !== null && play([sel, -1])}>
                {sel === null ? '流しに空ける' : `${NAME[sel]} を空ける`}
              </button>
            </div>
          )}
          <p class="jug-help">
            {pour
              ? `${NAME[pour.from]} を、注ぐ先の容器の上で離してください`
              : sel === null
              ? tap
                ? '容器を別の容器へドラッグすると注ぎます。タップで選んで、満たしたり空けたりもできます'
                : '容器を別の容器へドラッグするか、注ぐ側・注ぐ先の順にタップしてください'
              : tap
                ? `${NAME[sel]} から注ぐ先の容器をタップするか、上のボタンで満たす・空けるを選んでください`
                : `${NAME[sel]} から注ぐ先の容器をタップしてください`}
          </p>
          <div class="tools jug-tools">
            <button onClick={undo} disabled={st.pos === 0}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={st.pos >= st.log.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint}>
              {hint?.stage === 1 ? '次の手を教えて' : hint?.stage === 2 ? 'その手を打つ' : 'ヒント'}
            </HintGate>
            <StartOver disabled={st.log.length === 0} onConfirm={() => { save({ log: [], pos: 0, hints: st.hints }); setSel(null); }} />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 ? hint.text : `次の手は「${describe(hint.move)}」です（光っている容器）。`}
            </p>
          )}
          <details class="rules">
            <summary>ルール</summary>
            <ul class="plain">
              <li>どれかの容器に、決められた量の水をちょうど入れると完成です。</li>
              <li>容器を別の容器へドラッグすると注ぎます（注ぐ側、注ぐ先の順にタップしても同じです）。注ぐ側が空になるか、受ける側がいっぱいになるまで注ぎます。選んだ容器は、もう一度タップすると選ぶのをやめます。</li>
              {tap ? (
                <li>選んだ容器は、蛇口でいっぱいにしたり、流しで空にしたりできます。</li>
              ) : (
                <li>この問題には蛇口も流しもありません。最初に入っている水だけを注ぎ分けます。</li>
              )}
              <li>キーボードでは、左右の矢印キーで移動、スペースかエンターで選んで注ぎます。</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

export const jugGenre: Genre = {
  id: 'jug',
  name: '水差し',
  short: '水をはかる',
  description: '大きさの違う容器で水を注ぎ分け、決められた量をちょうどはかります。注ぐときは、途中で止められません。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
