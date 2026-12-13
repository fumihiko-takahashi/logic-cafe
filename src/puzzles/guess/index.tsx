import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { LENGTH, TYPICAL, candidates, feedback, isValidGuess, memoMistake, pickFact, secretFor, suggest, type Fact, type Row } from './engine';
import { seededId } from '../seeded';
import { StartOver } from '../../components/parts';
import { StepIcon } from '../../components/icons';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './guess.css';

const EST: Record<Roast, number> = { light: 3, medium: 6, dark: 12 };

const NOTE: Record<Roast, string> = {
  light: '3 桁。結果から数字を絞る、はじめの一歩に。',
  medium: '4 桁。使う数字と置く位置を、順に確かめていきます。',
  dark: '5 桁。10 個の数字から 5 つ。手がかりを突き合わせる推理です。',
};

const ids = seededId('guess');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'guess', title: `${LENGTH[p.roast]} 桁 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State {
  guesses: number[][];
  input: number[];
  /** 0 未定 / 1 使う / 2 使わない */
  memo: number[];
  hints: number;
}
interface IM { input: number[]; memo: number[] }

const emptyState = (): State => ({ guesses: [], input: [], memo: new Array(10).fill(0), hints: 0 });

const isDigits = (v: unknown, n: number, exact: boolean): v is number[] =>
  Array.isArray(v) && (exact ? v.length === n : v.length <= n) && v.every((d) => Number.isInteger(d) && d >= 0 && d <= 9) && new Set(v).size === v.length;

function isState(v: unknown, n: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object'
    && Array.isArray(s.guesses) && s.guesses.length <= 1000 && s.guesses.every((g) => isDigits(g, n, true))
    && isDigits(s.input, n, false)
    && Array.isArray(s.memo) && s.memo.length === 10 && s.memo.every((m) => m === 0 || m === 1 || m === 2)
    && Number.isInteger(s.hints) && s.hints >= 0;
}

const MEMO_LABEL = ['未定', '使う', '使わない'];
const MEMO_MARK = ['', '○', '×'];

function describe(f: Fact, n: number): string {
  switch (f.kind) {
    case 'used': return `${f.digit} は、答えに必ず使われています。`;
    case 'unused': return `${f.digit} は、答えに使われていません。`;
    case 'at': return `${f.digit} は、左から ${f.pos + 1} 桁目に入ります。`;
    case 'count': return `まだ決め手はありません。合う ${f.total} 通りのうち、${f.with} 通りが ${f.digit} を使っています。${n} 桁のうち ${f.digit} を使うかどうかが、次の手がかりです。`;
  }
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const n = LENGTH[p.roast];
  const secret = useMemo(() => secretFor(p.roast, p.seed), [id]);
  const [st, setSt] = useState<State>(isState(saved, n) ? saved : emptyState());
  const stRef = useRef(st);
  const [past, setPast] = useState<IM[]>([]);
  const [future, setFuture] = useState<IM[]>([]);
  const [hint, setHint] = useState<{ stage: 1 | 2; fact?: Fact } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');

  const rows: Row[] = useMemo(() => st.guesses.map((g) => ({ guess: g, ...feedback(secret, g) })), [st.guesses, secret]);
  const cands = useMemo(() => candidates(n, rows), [rows, n]);

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;

  /** 入力・メモの変更（戻す・進むの対象） */
  const change = (im: Partial<IM>, extra: Partial<State> = {}, say = '') => {
    setPast((h) => [...h.slice(-200), { input: S().input, memo: S().memo }]);
    setFuture([]);
    setHint(null);
    setNotice('');
    setSaid(say);
    persist({ ...S(), ...im, ...extra });
  };

  const type = (d: number) => {
    if (solved) return;
    if (S().input.includes(d)) { setNotice('同じ数字は、一度しか使えません。'); setSaid('同じ数字は、一度しか使えません'); return; }
    if (S().input.length >= n) { setNotice(`${n} 桁そろっています。「決める」を押してください。`); return; }
    change({ input: [...S().input, d] }, {}, `${d} を入れました`);
  };
  const erase = () => {
    if (solved || !S().input.length) return;
    change({ input: S().input.slice(0, -1) }, {}, '一つ消しました');
  };
  const cycle = (d: number) => {
    if (solved) return;
    const memo = S().memo.slice();
    memo[d] = (memo[d] + 1) % 3;
    change({ memo }, {}, `${d} は ${MEMO_LABEL[memo[d]]}`);
  };

  const submit = () => {
    if (solved || S().input.length !== n || !isValidGuess(S().input, n)) return;
    if (S().guesses.some((g) => g.every((x, i) => x === S().input[i]))) {
      setNotice('その数は、もう試しています。'); setSaid('その数は、もう試しています'); return;
    }
    const f = feedback(secret, S().input);
    const next: State = { ...S(), guesses: [...S().guesses, S().input], input: [] };
    setPast([]); setFuture([]); setHint(null); setNotice('');
    setSaid(`${next.guesses.length} 回目。位置も合う ${f.hit}、数だけ合う ${f.blow}`);
    persist(next);
    if (f.hit === n) {
      const k = next.guesses.length;
      onSolved({
        hintsUsed: next.hints,
        explanation: `${k} 回で当たりました。${n} 桁では、手がかりに合う数を毎回選んで打つと、平均でおよそ ${TYPICAL[p.roast]} 回かかります（無作為な選び方でのシミュレーション）。うまく絞りこめた回数が、そのまま腕前です。`,
      });
    }
  };

  const undo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setFuture((f) => [{ input: S().input, memo: S().memo }, ...f]);
    setPast((h) => h.slice(0, -1));
    setHint(null);
    persist({ ...S(), ...prev });
  };
  const redo = () => {
    if (!future.length) return;
    const [next, ...rest] = future;
    setPast((h) => [...h, { input: S().input, memo: S().memo }]);
    setFuture(rest);
    setHint(null);
    persist({ ...S(), ...next });
  };

  const startOver = () => {
    setPast([]); setFuture([]); setHint(null); setNotice('');
    setSaid('最初からにしました');
    persist({ ...emptyState(), hints: S().hints });
  };

  const askHint = () => {
    if (solved) return;
    if (hint?.stage === 1) {
      setHint({ stage: 2, fact: pickFact(cands, S().memo) });
      persist({ ...S(), hints: S().hints + 1 });
      return;
    }
    if (hint?.stage === 2) {
      const c = suggest(cands);
      if (!c) return;
      setPast((h) => [...h.slice(-200), { input: S().input, memo: S().memo }]);
      setFuture([]);
      setHint(null);
      setNotice('入力欄に入れました。内容を確かめて「決める」を押してください。');
      persist({ ...S(), input: c, hints: S().hints + 1 });
      return;
    }
    setNotice('');
    setHint({ stage: 1 });
    persist({ ...S(), hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const onButton = !!t?.closest('button, summary');
      const k = e.key;
      if (/^[0-9]$/.test(k)) type(Number(k));
      else if (k === 'Backspace' || k === 'Delete') erase();
      else if (k === 'Enter' && !onButton) submit();
      else if (k === 'z' || k === 'Z') undo();
      else if (k === 'y' || k === 'Y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const mistake = hint?.stage === 1 ? memoMistake(cands, st.memo) : -1;
  const hintText = !hint ? '' : hint.stage === 1
    ? (mistake >= 0
      ? `メモに、結果と合わないものがあります。${mistake} の印を見直してみましょう。もう一度押すと、確実なことを一つ伝えます。`
      : `ここまでの結果に合う数は、あと ${cands.length} 通りです。もう一度押すと、確実なことを一つ伝えます。`)
    : describe(hint.fact!, n);
  const hintDigit = hint?.stage === 2 && hint.fact ? hint.fact.digit : mistake;
  const hintSlot = hint?.stage === 2 && hint.fact?.kind === 'at' ? hint.fact.pos : -1;
  const lastWin = solved && rows.length > 0 && rows[rows.length - 1].hit === n;

  return (
    <div class="gs">
      <p class="gs-legend" aria-hidden="true">
        <span><i class="gs-dot h" /> 位置も合う</span>
        <span><i class="gs-dot n" /> 数だけ合う</span>
      </p>
      {rows.length === 0 ? (
        <p class="gs-empty">{n} 桁の数を当てます。数字はすべて違います（0 から始まることもあります）。</p>
      ) : (
        <ol class="gs-history" aria-label="これまでの予想">
          {rows.map((r, i) => {
            const last = i === rows.length - 1;
            return (
              <li key={i} class={`gs-row${last ? ' last' : ''}${lastWin && last ? ' win' : ''}`}
                aria-label={`${i + 1} 回目、${r.guess.join('')}、位置も合う ${r.hit}、数だけ合う ${r.blow}`}>
                <span class="gs-no" aria-hidden="true">{i + 1}</span>
                <span class="gs-boxes" aria-hidden="true">
                  {r.guess.map((d, k) => <span key={k} class={`gs-box${r.hit === n ? ' hit' : ''}`}>{d}</span>)}
                </span>
                <span class="gs-fb" aria-hidden="true">
                  <span class="gs-dots">
                    {Array.from({ length: r.hit }, (_, k) => <i key={`h${k}`} class="gs-dot h" />)}
                    {Array.from({ length: r.blow }, (_, k) => <i key={`b${k}`} class="gs-dot n" />)}
                    {r.hit + r.blow === 0 && <i class="gs-dot m" />}
                  </span>
                  <span class="gs-txt">位置 {r.hit}・数 {r.blow}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {solved && <p class="gs-solved">{rows.length} 回で当たりました。</p>}

      {!solved && (
        <>
          <div class="gs-input" role="group" aria-label={`入力中の数、${n} 桁中 ${st.input.length} 桁`}>
            {Array.from({ length: n }, (_, i) => (
              <span key={i} class={`gs-slot${i === st.input.length ? ' cur' : ''}${hintSlot === i ? ' hint-cell' : ''}`} role="img" aria-label={st.input[i] !== undefined ? `${i + 1} 桁目 ${st.input[i]}` : `${i + 1} 桁目 空`}>
                {st.input[i] ?? ''}
              </span>
            ))}
          </div>

          <div class="pad">
            <div class="nums gs-nums" role="group" aria-label="数字">
              {Array.from({ length: 10 }, (_, d) => (
                <button key={d} class={st.memo[d] === 2 ? 'dim' : ''} onClick={() => type(d)} disabled={st.input.includes(d)}
                  aria-label={`${d} を入れる${st.memo[d] === 2 ? '（使わないと印）' : ''}`}>
                  {d}
                </button>
              ))}
            </div>
            <div class="tools gs-tools">
              <button onClick={erase} disabled={!st.input.length}>消す</button>
              <button onClick={undo} disabled={!past.length}><StepIcon /> 戻す</button>
              <button onClick={redo} disabled={!future.length}>進む <StepIcon flip /></button>
              <button class="go" onClick={submit} disabled={st.input.length !== n}>決める</button>
            </div>

            <p class="gs-label" id="gs-memo-label">数字のメモ（押すと 未定 → ○使う → ×使わない）</p>
            <div class="gs-memo" role="group" aria-labelledby="gs-memo-label">
              {Array.from({ length: 10 }, (_, d) => (
                <button key={d} class={`${st.memo[d] === 1 ? 'use' : st.memo[d] === 2 ? 'no' : ''}${hintDigit === d ? ' hint-cell' : ''}`}
                  onClick={() => cycle(d)} aria-label={`数字 ${d}、${MEMO_LABEL[st.memo[d]]}`}>
                  <span class="d">{d}</span><span class="mk" aria-hidden="true">{MEMO_MARK[st.memo[d]] || ' '}</span>
                </button>
              ))}
            </div>

            <div class="row" style={{ justifyContent: 'center' }}>
              <HintGate used={S().hints} onClick={askHint}>
                {hint?.stage === 1 ? '確実なことを教えて' : hint?.stage === 2 ? '候補を一つ入れる' : 'ヒント'}
              </HintGate>
              <StartOver disabled={!st.guesses.length} onConfirm={startOver} />
            </div>
            {hint && <p class="hint" role="status"><b>ヒント</b>{hintText}</p>}
            {notice && <p class="notice" role="status">{notice}</p>}
          </div>
        </>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>隠れた数を当てます。桁数はやさしい 3、ふつう 4、むずかしい 5。0 から 9 の数字が、同じものを重ねずに並んでいます。0 から始まることもあります。</li>
          <li>同じ桁数で、数字がすべて違う数を予想して「決める」を押すと、手がかりが返ります。
            「位置も合う」は、数字も位置も合っている数。「数だけ合う」は、答えに使われているが位置が違う数です。</li>
          <li>手がかりを重ねて、すべての桁が「位置も合う」になれば完成です。少ない回数を目指しましょう。</li>
          <li>数字のメモは、押すたびに 未定、○（使う）、×（使わない）と変わります。×の数字は、上の数字ボタンで薄く表示されます。</li>
          <li>「戻す」「進む」は、入力中の数とメモが対象です。決めた予想は取り消せません。「最初から」は、同じ答えのまま予想をすべて消します。</li>
          <li>キーボードでは、0 から 9 で入力、Backspace で一つ消す、Enter で決める、Z で戻す、Y で進む。メモは Tab で移動して Enter か Space で切り替えます。</li>
        </ul>
      </details>
      <p id="gs-keys" class="sr-only">
        数字キーで入力し、Backspace で一つ消し、Enter で決めます。Z で戻し、Y で進みます。メモの数字には Tab で移動して、Enter か Space で未定、使う、使わないを切り替えます。
      </p>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const guessGenre: Genre = {
  id: 'guess',
  name: '数当て',
  short: '隠れた数を当てる',
  description: '隠れた数を予想して、返ってくる手がかりから絞りこみます。少ない回数で当てられるでしょうか。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
