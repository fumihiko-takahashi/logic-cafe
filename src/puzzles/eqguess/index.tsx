import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { inputClashes, LENGTH, SYMBOLS, answers, candidates, feedback, isEquation, pickFact, secretFor, suggest, symSpeech, symText, type Fact, type Row } from './engine';
import './eqguess.css';

const EST: Record<Roast, number> = { light: 4, medium: 8, dark: 12 };

const NOTE: Record<Roast, string> = {
  light: '6 文字の式。',
  medium: '7 文字の式。',
  dark: '8 文字の式。かけ算かわり算が必ず入ります。',
};

const ids = seededId('eqguess');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'eqguess', title: `式の色当て ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State { guesses: string[]; input: string; hints: number }

const SYM_SET = new Set<string>(SYMBOLS);
const isSyms = (s: unknown, max: number): s is string => typeof s === 'string' && [...s].length <= max && [...s].every((c) => SYM_SET.has(c));

function isState(v: unknown, n: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object'
    && Array.isArray(s.guesses) && s.guesses.length <= 200 && s.guesses.every((g) => isSyms(g, n) && [...g].length === n && isEquation(g, n))
    && isSyms(s.input, n)
    && Number.isInteger(s.hints) && s.hints >= 0;
}

const EXAMPLE: Record<number, string> = { 6: '4×3=12', 7: '12+5=17', 8: '18÷3+1=7' };
const MARK_LABEL = ['なし', '位置ちがい', '位置も合う'];
const chars = (s: string) => [...s];

function describe(f: Fact): string {
  switch (f.kind) {
    case 'at': return `左から ${f.pos + 1} 文字目は「${symText(f.sym)}」です。`;
    case 'used': return `「${symText(f.sym)}」は、式のどこかに必ず使われています。`;
    case 'unused': return `「${symText(f.sym)}」は、式に使われていません。`;
    case 'mulDiv': return '「×」か「÷」の少なくともどちらかが、式に使われています。';
    case 'count': return `まだ決め手はありません。手がかりに合う式は ${f.total} 通りです。`;
  }
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const n = LENGTH[p.roast];
  const secret = useMemo(() => secretFor(p.roast, p.seed), [id]);
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, n)) return { guesses: [], input: '', hints: 0 };
    // 当たっているのに解けた記録がない（保存の途中で閉じたなど）ときは、当たりの予想を外してもう一度決められるようにする
    return solved ? saved : { ...saved, guesses: saved.guesses.filter((g) => g !== secret) };
  });
  const stRef = useRef(st);
  const [hint, setHint] = useState<{ stage: 1 | 2; fact?: Fact } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');

  const rows: Row[] = useMemo(() => st.guesses.map((g) => ({ guess: g, marks: feedback(secret, g) })), [st.guesses, secret]);
  const cands = useMemo(() => candidates(p.roast, rows), [rows, p.roast]);
  /** 文字ごとの、いちばん良い手がかり（-1 = まだ試していない） */
  const best = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) chars(r.guess).forEach((c, i) => m.set(c, Math.max(m.get(c) ?? -1, r.marks[i])));
    return m;
  }, [rows]);

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;

  const type = (c: string) => {
    if (solved) return;
    if (chars(S().input).length >= n) { setNotice(`${n} 文字そろっています。「決める」を押してください。`); return; }
    setNotice('');
    setSaid(symSpeech(c));
    persist({ ...S(), input: S().input + c });
  };
  const erase = () => {
    if (solved || !S().input) return;
    setNotice('');
    setSaid('一文字消しました');
    persist({ ...S(), input: chars(S().input).slice(0, -1).join('') });
  };
  const submit = () => {
    const g = S().input;
    if (solved || chars(g).length !== n) return;
    if (!g.includes('=')) { setNotice('「=」を入れてください。'); setSaid('イコールがありません'); return; }
    if (!isEquation(g, n)) {
      setNotice('正しい式ではありません。左辺を計算した値と、右辺が等しくなるようにしてください（数は 0 から始めない、左辺の数は 2 桁まで）。');
      setSaid('正しい式ではありません');
      return;
    }
    if (S().guesses.includes(g)) { setNotice('その式は、もう試しています。'); return; }
    const marks = feedback(secret, g);
    const next: State = { ...S(), guesses: [...S().guesses, g], input: '' };
    setHint(null); setNotice('');
    setSaid(`${next.guesses.length} 回目。位置も合う ${marks.filter((m) => m === 2).length}、位置ちがい ${marks.filter((m) => m === 1).length}`);
    persist(next);
    if (g === secret) {
      onSolved({
        hintsUsed: next.hints,
        explanation: `${next.guesses.length} 回で当たりました。答えは ${chars(secret).map(symText).join('')} です。${n} 文字の${p.roast === 'dark' ? '、×か÷を含む' : ''}正しい式は、全部で ${answers(p.roast).length} 通りありました。`,
      });
    }
  };

  const startOver = () => {
    setHint(null); setNotice('');
    setSaid('最初からにしました');
    persist({ guesses: [], input: '', hints: S().hints });
  };

  const askHint = () => {
    if (solved) return;
    if (hint?.stage === 1) {
      const known = Array.from({ length: n }, (_, i) => rows.some((r) => r.marks[i] === 2));
      setHint({ stage: 2, fact: pickFact(cands, known, new Set(best.keys())) });
      persist({ ...S(), hints: S().hints + 1 });
      return;
    }
    if (hint?.stage === 2) {
      const c = suggest(cands);
      if (!c) return;
      setHint(null);
      setNotice('入力欄に、手がかりに合う式を入れました。確かめて「決める」を押してください。');
      persist({ ...S(), input: c, hints: S().hints + 1 });
      return;
    }
    setNotice('');
    setHint({ stage: 1 });
    persist({ ...S(), hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      const onButton = !!(e.target as HTMLElement | null)?.closest('button, summary');
      const k = e.key;
      const map: Record<string, string> = { '+': '+', '-': '-', '*': '×', x: '×', X: '×', '/': '÷', '=': '=' };
      if (/^[0-9]$/.test(k)) type(k);
      else if (map[k]) type(map[k]);
      else if (k === 'Backspace' || k === 'Delete') erase();
      else if (k === 'Enter' && !onButton) submit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cls = (m: number) => (m === 2 ? ' g' : m === 1 ? ' y' : ' x');
  const inChars = chars(st.input);
  // これまでの手がかりに合わない文字と、そろったのに正しい式でない入力は赤く示す
  const badPos = new Set(solved ? [] : inputClashes(rows, st.input));
  const notEq = !solved && inChars.length === n && !isEquation(st.input, n);
  const hintPos = hint?.stage === 2 && hint.fact?.kind === 'at' ? hint.fact.pos : -1;
  const hintSym = hint?.stage === 2 && hint.fact && 'sym' in hint.fact ? hint.fact.sym : '';

  return (
    <div class="eg">
      <p class="eg-legend" aria-hidden="true">
        <span><i class="eg-key g">●</i> 位置も合う</span>
        <span><i class="eg-key y">○</i> 式にあるが位置ちがい</span>
        <span><i class="eg-key x" /> 式にない</span>
      </p>
      {rows.length === 0 ? (
        <p class="eg-empty">{n} 文字の正しい式を当てます。まず、正しい式を一つ入れてみましょう（例：{EXAMPLE[n]}）。</p>
      ) : (
        <ol class="eg-rows" aria-label="これまでの予想">
          {rows.map((r, i) => (
            <li key={i} class="eg-row" aria-label={`${i + 1} 回目、${chars(r.guess).map((c, k) => `${symSpeech(c)} ${MARK_LABEL[r.marks[k]]}`).join('、')}`}>
              {chars(r.guess).map((c, k) => (
                <span key={k} class={`eg-t${cls(r.marks[k])}`} aria-hidden="true">
                  {symText(c)}
                  {r.marks[k] > 0 && <i class="eg-m">{r.marks[k] === 2 ? '●' : '○'}</i>}
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}

      {!solved && (
        <>
          <div class={`eg-input${notEq ? ' bad' : ''}`} role="group" aria-label={`入力中の式、${n} 文字中 ${inChars.length} 文字`}>
            {Array.from({ length: n }, (_, i) => (
              <span key={i} class={`eg-t slot${i === inChars.length ? ' cur' : ''}${hintPos === i ? ' hint-cell' : ''}${badPos.has(i) ? ' bad' : ''}`} role="img"
                aria-label={inChars[i] !== undefined ? `${i + 1} 文字目 ${symSpeech(inChars[i])}${badPos.has(i) ? '（手がかりに合いません）' : ''}` : `${i + 1} 文字目 空`}>
                {inChars[i] !== undefined ? symText(inChars[i]) : ''}
              </span>
            ))}
          </div>

          {notEq && <p class="eg-bad" role="status">{st.input.includes('=') ? '正しい式になっていません（左辺の計算と右辺が等しくない、0 から始まる数がある など）。' : '「=」が入っていません。'}</p>}
          <div class="pad">
            <div class="eg-keys" role="group" aria-label="文字">
              {SYMBOLS.map((c) => {
                const m = best.get(c);
                return (
                  <button key={c} class={`eg-k${m === undefined ? '' : cls(m)}${hintSym === c ? ' hint-cell' : ''}`} onClick={() => type(c)}
                    aria-label={`${symSpeech(c)}${m === undefined ? '' : `、${MARK_LABEL[m]}`}`}>
                    {symText(c)}
                  </button>
                );
              })}
            </div>
            <div class="tools eg-tools">
              <button onClick={erase} disabled={!st.input}>消す</button>
              <button class="go" onClick={submit} disabled={inChars.length !== n}>決める</button>
            </div>
            <div class="row" style={{ justifyContent: 'center' }}>
              <HintGate used={S().hints} onClick={askHint}>
                {hint?.stage === 1 ? '確実なことを教えて' : hint?.stage === 2 ? '合う式を一つ入れる' : 'ヒント'}
              </HintGate>
              <StartOver disabled={!st.guesses.length} onConfirm={startOver} />
            </div>
            {hint && <p class="hint" role="status"><b>ヒント</b>{hint.stage === 1 ? `ここまでの手がかりに合う式は、あと ${cands.length} 通りです。もう一度押すと、確実なことを一つ伝えます。` : describe(hint.fact!)}</p>}
            {notice && <p class="notice" role="status">{notice}</p>}
          </div>
        </>
      )}
      {solved && <p class="eg-solved">{rows.length} 回で当たりました。</p>}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>隠れた「正しい式」を当てます。文字数は、やさしい 6、ふつう 7、むずかしい 8 です。むずかしいの答えには、× か ÷ が必ず入ります。</li>
          <li>式は「左辺 = 右辺」の形です。左辺は数と記号（+ − × ÷）を交互に並べ、右辺は 0 以上の整数 1 つです。かけ算・わり算を先に計算します。数は 0 から始めません。左辺の数は 2 桁までです。</li>
          <li>正しい式を予想して「決める」を押すと、1 文字ごとに手がかりが返ります。●（緑）は位置も合う、○（黄）は式にあるが位置が違う、色なしは式にない（または、もう数え終わった）文字です。</li>
          <li>同じ文字を 2 つ入れたとき、答えにその文字が 1 つしかなければ、色が付くのは 1 つだけです。</li>
          <li>入力中の式で、これまでの手がかり（色）に合わない文字は赤く示します。文字がそろっても正しい式でなければ、入力欄が赤くなります。</li>
          <li>キーボードでは、数字と + − * / = で入力し、Backspace で消し、Enter で決めます。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const eqguessGenre: Genre = {
  id: 'eqguess',
  name: '式の色当て',
  short: '隠れた式を当てる',
  description: '隠れた正しい式を予想して、文字ごとに返る色の手がかりから絞りこみます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
