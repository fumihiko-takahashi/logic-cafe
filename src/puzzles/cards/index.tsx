import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintButton } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import { evaluate, fracText, opSpeech, opText, type Op } from '../expr';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import { MAX_HINTS, type Genre, type PlayProps, type PuzzleMeta, type Roast } from '../types';
import { closestSolution, generate, textOf } from './engine';
import './cards.css';

const EST: Record<Roast, number> = { light: 2, medium: 5, dark: 10 };

const NOTE: Record<Roast, string> = {
  light: '数のカード 3 枚と、記号のカード 2 枚。',
  medium: '数のカード 4 枚。わり算が入ります。',
  dark: '数のカード 5 枚。並べ方はほとんど一つに決まります。',
};

const ids = seededId('cards');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'cards', title: `数式づくり ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface Slots {
  /** 数の場所に置いたカードの番号（空きは -1） */
  nums: number[];
  /** 記号の場所に置いたカードの番号（空きは -1） */
  ops: number[];
}
interface State extends Slots { hints: number }

const emptySlots = (n: number): Slots => ({ nums: new Array(n).fill(-1), ops: new Array(n - 1).fill(-1) });

const isSlots = (v: unknown, len: number): v is number[] => {
  if (!Array.isArray(v) || v.length !== len) return false;
  const placed = v.filter((i) => i !== -1);
  return v.every((i) => Number.isInteger(i) && i >= -1 && i < len) && new Set(placed).size === placed.length;
};

function isState(v: unknown, n: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object' && isSlots(s.nums, n) && isSlots(s.ops, n - 1) && Number.isInteger(s.hints) && s.hints >= 0;
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { nums, ops, target } = puzzle;
  const n = nums.length;
  const [st, setSt] = useState<State>(isState(saved, n) ? saved : { ...emptySlots(n), hints: 0 });
  const stRef = useRef(st);
  const [past, setPast] = useState<Slots[]>([]);
  const [future, setFuture] = useState<Slots[]>([]);
  const [hintText, setHintText] = useState('');
  const [said, setSaid] = useState('');

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;
  const slotsOf = (s: State): Slots => ({ nums: s.nums, ops: s.ops });

  const full = st.nums.every((i) => i >= 0) && st.ops.every((i) => i >= 0);
  const value = full ? evaluate(st.nums.map((i) => nums[i]), st.ops.map((i) => ops[i])) : null;

  /** 置き方を変える（戻す・進むの対象）。全部置いて目標になれば完成 */
  const change = (slots: Slots, say: string, hints = S().hints) => {
    setPast((h) => [...h.slice(-200), slotsOf(S())]);
    setFuture([]);
    const next = { ...slots, hints };
    persist(next);
    const done = next.nums.every((i) => i >= 0) && next.ops.every((i) => i >= 0);
    const v = done ? evaluate(next.nums.map((i) => nums[i]), next.ops.map((i) => ops[i])) : null;
    if (v && v.d === 1 && v.n === target) {
      setSaid(`${target} になりました`);
      onSolved({
        hintsUsed: hints,
        explanation: puzzle.solutions.length === 1
          ? `${textOf(puzzle, puzzle.solutions[0])} = ${target}。答えの並べ方は、この 1 通りだけです。`
          : `答えの並べ方は ${puzzle.solutions.length} 通りあります。${puzzle.solutions.map((a) => `${textOf(puzzle, a)} = ${target}`).join('、')}。`,
      });
    } else setSaid(done && v ? `${say}。全部置きました。${fracText(v)} です` : say);
  };

  const placeNum = (card: number) => {
    if (solved || S().nums.includes(card)) return;
    const k = S().nums.indexOf(-1);
    if (k < 0) return;
    change({ nums: S().nums.map((x, i) => (i === k ? card : x)), ops: S().ops }, `${nums[card]} を置きました`);
  };
  const placeOp = (card: number) => {
    if (solved || S().ops.includes(card)) return;
    const k = S().ops.indexOf(-1);
    if (k < 0) return;
    change({ nums: S().nums, ops: S().ops.map((x, i) => (i === k ? card : x)) }, `${opSpeech(ops[card])} を置きました`);
  };
  const takeNum = (slot: number) => {
    if (solved || S().nums[slot] < 0) return;
    change({ nums: S().nums.map((x, i) => (i === slot ? -1 : x)), ops: S().ops }, 'カードを戻しました');
  };
  const takeOp = (slot: number) => {
    if (solved || S().ops[slot] < 0) return;
    change({ nums: S().nums, ops: S().ops.map((x, i) => (i === slot ? -1 : x)) }, 'カードを戻しました');
  };
  /** 一番右に置いたカードを戻す */
  const takeLast = () => {
    for (let t = 2 * n - 2; t >= 0; t--) {
      if (t % 2 === 0 && S().nums[t / 2] >= 0) return takeNum(t / 2);
      if (t % 2 === 1 && S().ops[(t - 1) / 2] >= 0) return takeOp((t - 1) / 2);
    }
  };

  const undo = () => {
    if (!past.length || solved) return;
    setFuture((f) => [slotsOf(S()), ...f]);
    persist({ ...past[past.length - 1], hints: S().hints });
    setPast((h) => h.slice(0, -1));
    setSaid('戻しました');
  };
  const redo = () => {
    if (!future.length || solved) return;
    const [next, ...rest] = future;
    setPast((h) => [...h, slotsOf(S())]);
    setFuture(rest);
    persist({ ...next, hints: S().hints });
    setSaid('進めました');
  };

  const startOver = () => {
    setHintText('');
    change(emptySlots(n), '最初からにしました');
  };

  const askHint = () => {
    if (solved || S().hints >= MAX_HINTS) return;
    const used = S().hints + 1;
    const sol = closestSolution(puzzle, S().nums, S().ops);
    const tokens = 2 * n - 1;
    const len = used >= MAX_HINTS ? tokens : Math.max(1, Math.round((tokens * used) / MAX_HINTS));
    const slots = emptySlots(n);
    for (let t = 0; t < len; t++) {
      if (t % 2 === 0) slots.nums[t / 2] = sol.nums[t / 2];
      else slots.ops[(t - 1) / 2] = sol.ops[(t - 1) / 2];
    }
    setHintText(len >= tokens
      ? 'すべてのカードを、答えの並べ方に置きました。'
      : `左から ${len} 枚を、答えの並べ方に置きました。残りのカードの置き場所を考えてみましょう。`);
    change(slots, 'ヒントでカードを置きました', used);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      const k = e.key;
      const opKey: Record<string, Op> = { '+': '+', '-': '-', '*': '×', x: '×', '/': '÷' };
      if (/^[0-9]$/.test(k)) {
        const card = nums.findIndex((v, i) => v === Number(k) && !S().nums.includes(i));
        if (card >= 0) placeNum(card);
      } else if (opKey[k]) {
        const card = ops.findIndex((v, i) => v === opKey[k] && !S().ops.includes(i));
        if (card >= 0) placeOp(card);
      } else if (k === 'Backspace' || k === 'Delete') takeLast();
      else if (k === 'z' || k === 'Z') undo();
      else if (k === 'y' || k === 'Y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div class="cd">
      <p class="cd-target">目標 <b>{target}</b></p>

      <div class="cd-line" role="group" aria-label="式" style={{ gridTemplateColumns: `repeat(${n - 1}, minmax(0, 46px) minmax(0, 34px)) minmax(0, 46px)` }}>
        {st.nums.map((c, k) => (
          <Fragment key={k}>
            <button class={`cd-slot num${c >= 0 ? ' on' : ''}`} onClick={() => takeNum(k)} disabled={solved || c < 0}
              aria-label={c >= 0 ? `数の場所 ${k + 1}、${nums[c]}。押すと戻す` : `数の場所 ${k + 1}、空き`}>
              {c >= 0 ? nums[c] : ''}
            </button>
            {k < n - 1 && (
              <button class={`cd-slot op${st.ops[k] >= 0 ? ' on' : ''}`} onClick={() => takeOp(k)} disabled={solved || st.ops[k] < 0}
                aria-label={st.ops[k] >= 0 ? `記号の場所 ${k + 1}、${opSpeech(ops[st.ops[k]])}。押すと戻す` : `記号の場所 ${k + 1}、空き`}>
                {st.ops[k] >= 0 ? opText(ops[st.ops[k]]) : ''}
              </button>
            )}
          </Fragment>
        ))}
      </div>
      <p class={`cd-value${value && value.d === 1 && value.n === target ? ' ok' : ''}`} aria-hidden="true">
        {full ? `= ${value ? fracText(value) : '?'}` : ' '}
      </p>

      {!solved && (
        <div class="pad">
          <div class="cd-hand" role="group" aria-label="数のカード">
            {nums.map((v, i) => (
              <button key={i} class="cd-card num" onClick={() => placeNum(i)} disabled={st.nums.includes(i)} aria-label={`${v} を置く`}>{v}</button>
            ))}
          </div>
          <div class="cd-hand" role="group" aria-label="記号のカード">
            {ops.map((o, i) => (
              <button key={i} class="cd-card op" onClick={() => placeOp(i)} disabled={st.ops.includes(i)} aria-label={`${opSpeech(o)} を置く`}>{opText(o)}</button>
            ))}
          </div>
          <div class="tools cd-tools">
            <button onClick={takeLast} disabled={st.nums.every((i) => i < 0) && st.ops.every((i) => i < 0)}>一枚戻す</button>
            <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
            <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
          </div>
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintButton used={st.hints} onClick={askHint} first="ヒント" more="もう少しヒントを" />
            <StartOver disabled={st.nums.every((i) => i < 0) && st.ops.every((i) => i < 0)} onConfirm={startOver} />
          </div>
          {hintText && <p class="hint" role="status"><b>ヒント</b>{hintText}</p>}
          {full && value && !(value.d === 1 && value.n === target) && (
            <p class="notice" role="status">{fracText(value)} になりました。目標は {target} です。置いたカードを押すと、手元に戻せます。</p>
          )}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>数のカードと記号のカードを、すべて 1 回ずつ使って式を作り、目標の数にします。</li>
          <li>式は 数・記号・数・記号・数… の順に並びます。カードを押すと、左の空いている場所から置かれます。置いたカードを押すと、手元に戻ります。</li>
          <li>かけ算とわり算を先に計算します。たとえば 2 + 3 × 4 は 14 です。かっこは使いません。途中で分数になってもかまいません。</li>
          <li>ヒントは 3 回まで。押すたびに、左から答えの並べ方にカードを置いていきます。</li>
          <li>キーボードでは、数字キーで数のカード、+ − * / で記号のカードを置きます。Backspace で一枚戻す、Z で戻す、Y で進む。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const cardsGenre: Genre = {
  id: 'cards',
  name: '数式づくり',
  short: '並べて数を作る',
  description: '数と記号のカードをすべて並べて式を作り、目標の数にします。かけ算・わり算が先、の順番がかぎです。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
