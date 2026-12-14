import { useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { MAX, MIN, bestTest, consistent, generate, ruleById, separating, type Triple } from './engine';
import './rule.css';

const EST: Record<Roast, number> = { light: 3, medium: 5, dark: 8 };

const NOTE: Record<Roast, string> = {
  light: '選択肢は 4 つ。',
  medium: '選択肢は 5 つ。',
  dark: '選択肢は 6 つ。よく似た規則がまぎれています。',
};

const ids = seededId('rule');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'rule', title: `規則当て ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface Test { t: Triple; ok: boolean }
interface State {
  tests: Test[];
  /** 選んでまちがえた選択肢 */
  wrong: string[];
  input: string[];
  hints: number;
}

const isTriple = (v: unknown): v is Triple => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isInteger(x) && x >= MIN && x <= MAX);

function isState(v: unknown): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object'
    && Array.isArray(s.tests) && s.tests.length <= 500 && s.tests.every((x) => x && isTriple(x.t))
    && Array.isArray(s.wrong) && s.wrong.every((w) => typeof w === 'string')
    && Array.isArray(s.input) && s.input.length === 3 && s.input.every((x) => typeof x === 'string' && x.length <= 4)
    && Number.isInteger(s.hints) && s.hints >= 0;
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const answer = ruleById(puzzle.answer);
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved)) return { tests: [], wrong: [], input: ['', '', ''], hints: 0 };
    // ○× は答えの規則から付け直す。まちがえた選択肢は、この問題の選択肢だけ残す
    return {
      ...saved,
      tests: saved.tests.map((x) => ({ t: x.t, ok: answer.test(x.t) })),
      wrong: saved.wrong.filter((w) => w !== puzzle.answer && puzzle.options.includes(w)),
    };
  });
  const stRef = useRef(st);
  const [hint, setHint] = useState<{ stage: 1 | 2 } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;

  const all: Test[] = useMemo(() => [...puzzle.examples.map((t) => ({ t, ok: true })), ...st.tests], [puzzle, st.tests]);
  const left = useMemo(() => consistent(puzzle, all), [puzzle, all]);

  /** 全角数字・空白をならす */
  const norm = (x: string) => x.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s/g, '');
  const setInput = (k: number, v: string) => {
    const input = S().input.slice();
    // 打ったままを持ち、試すときに全角数字をならす（変換中の文字を書きかえない）
    input[k] = v.slice(0, 4);
    persist({ ...S(), input });
  };

  const tryIt = () => {
    if (solved) return;
    const raw = S().input.map(norm);
    const nums = raw.map((x) => Number(x));
    if (raw.some((x) => !/^[0-9]+$/.test(x)) || nums.some((x) => !Number.isInteger(x) || x < MIN || x > MAX)) {
      setNotice(`${MIN} から ${MAX} までの数を 3 つ入れてください。`);
      return;
    }
    const t = nums as Triple;
    if (all.some((x) => x.t.join() === t.join())) { setNotice('その並びは、もう試しています。'); return; }
    const ok = answer.test(t);
    setNotice(''); setHint(null);
    setSaid(`${t.join('、')} は ${ok ? '規則に合います' : '規則に合いません'}`);
    persist({ ...S(), tests: [...S().tests, { t, ok }], input: ['', '', ''] });
  };

  const choose = (rid: string) => {
    if (solved || S().wrong.includes(rid)) return;
    setHint(null);
    if (rid === puzzle.answer) {
      setNotice('');
      setSaid('正解です');
      onSolved({
        // まちがえた選択は、ヒントを見たのと同じに数える（全部押して当てられないように）
        hintsUsed: S().hints + S().wrong.length,
        explanation: `隠れた規則は「${answer.text}」でした。試した並びは ${S().tests.length} 個${S().wrong.length ? `、まちがえた選択は ${S().wrong.length} 回` : ''}です。`,
      });
      return;
    }
    // まちがえたら、選んだ規則と答えで結果が分かれる並びを、試した結果に加える
    const t = separating(rid, puzzle.answer);
    const extra = all.some((x) => x.t.join() === t.join()) ? [] : [{ t, ok: answer.test(t) }];
    persist({ ...S(), wrong: [...S().wrong, rid], tests: [...S().tests, ...extra] });
    setNotice(`「${ruleById(rid).text}」ではありません。${t.join('、')} は${answer.test(t) ? '規則に合います' : '規則に合いません'}（結果に加えました）。`);
    setSaid('ちがいます');
  };

  const startOver = () => {
    setHint(null); setNotice('');
    persist({ tests: [], wrong: S().wrong, input: ['', '', ''], hints: S().hints });
    setSaid('試した結果を消しました');
  };

  const askHint = () => {
    if (solved) return;
    if (hint?.stage === 1) {
      const t = bestTest(left, new Set(all.map((x) => x.t.join(','))));
      setHint({ stage: 2 });
      if (t) persist({ ...S(), input: t.map(String), hints: S().hints + 1 });
      else persist({ ...S(), hints: S().hints + 1 });
      return;
    }
    setNotice('');
    setHint({ stage: 1 });
    persist({ ...S(), hints: S().hints + 1 });
  };

  const showCross = hint !== null;

  return (
    <div class="ru">
      <p class="ru-lead">3 つの数の並びに、隠れた規則があります。並びを試して、規則を当てましょう。</p>

      <ol class="ru-tests" aria-label="試した並び">
        {all.map((x, k) => (
          <li key={k} class={`ru-test${x.ok ? ' ok' : ' ng'}`} aria-label={`${x.t.join('、')}、${x.ok ? '合う' : '合わない'}${k < puzzle.examples.length ? '（はじめの例）' : ''}`}>
            <span class="t" aria-hidden="true">{x.t.map((v, i) => <span key={i}>{v}</span>)}</span>
            <span class="m" aria-hidden="true">{x.ok ? '○' : '×'}</span>
            {k < puzzle.examples.length && <span class="ex" aria-hidden="true">例</span>}
          </li>
        ))}
      </ol>

      {!solved && (
        <div class="ru-input" role="group" aria-label="試す並び">
          {[0, 1, 2].map((k) => (
            <input key={k} type="text" inputMode="numeric" maxLength={4} value={st.input[k]}
              aria-label={`${k + 1} つ目の数（${MIN}〜${MAX}）`}
              onInput={(e) => setInput(k, (e.target as HTMLInputElement).value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tryIt(); } }} />
          ))}
          <button class="btn" onClick={tryIt}>試す</button>
        </div>
      )}

      <h3 class="ru-h">隠れた規則はどれ？</h3>
      <div class="ru-options" role="group" aria-label="規則の選択肢">
        {puzzle.options.map((rid) => {
          const out = st.wrong.includes(rid);
          const crossed = showCross && !left.includes(rid);
          const isAns = solved && rid === puzzle.answer;
          return (
            <button key={rid} class={`ru-opt${out ? ' wrong' : ''}${crossed ? ' crossed' : ''}${isAns ? ' ans' : ''}`} onClick={() => choose(rid)} disabled={solved || out}
              aria-label={`${ruleById(rid).text}${out ? '、ちがいました' : crossed ? '、結果と合わない' : ''}`}>
              {ruleById(rid).text}
            </button>
          );
        })}
      </div>

      {!solved && (
        <div class="pad">
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={S().hints} onClick={askHint}>{hint?.stage === 1 ? '試すとよい並びを入れる' : 'ヒント'}</HintGate>
            <StartOver disabled={!st.tests.length} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status"><b>ヒント</b>
              {hint.stage === 1
                ? `ここまでの結果と合う規則は、${left.length} つです。合わないものに線を引きました。`
                : left.length < 2 ? '結果と合う規則は、一つだけです。' : '入力欄に、合う規則を半分くらいずつに分けられる並びを入れました。「試す」を押してみましょう。'}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>{MIN} から {MAX} までの数を 3 つ並べて「試す」を押すと、隠れた規則に合うか（○）合わないか（×）が返ります。同じ数を並べてもかまいません。</li>
          <li>はじめの 2 つの例は、規則に合う並びです。どの選択肢にも合うので、例だけでは決められません。</li>
          <li>規則がわかったら、選択肢から選びます。まちがえると、その規則と答えの結果が分かれる並びを一つ教えます。まちがえて選んだときは、ヒントを見たのと同じ扱いになります。</li>
          <li>同じ数を含む並びでは、「小さい順」「いちばん大きい」などは合いません（同じ数は、大きくも小さくもないため）。</li>
          <li>試す回数に決まりはありません。少ない回数で当てられるでしょうか。「最初から」は、試した結果を消します。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const ruleGenre: Genre = {
  id: 'rule',
  name: '規則当て',
  short: '隠れた規則を探る',
  description: '3 つの数の並びを試して、合う・合わないの結果から、隠れた規則を当てます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
