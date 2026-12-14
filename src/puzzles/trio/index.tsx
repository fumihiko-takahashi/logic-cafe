import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { exprSpeech, fracText, numText, opText } from '../expr';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { ROW_SIZES, TILE_COUNT, exprOf, generate, setKey, textOf, valueOf, type Answer } from './engine';
import './trio.css';

const EST: Record<Roast, number> = { light: 3, medium: 6, dark: 10 };

const NOTE: Record<Roast, string> = {
  light: 'たし算とひき算だけ。答えは 2〜3 組。',
  medium: 'かけ算が入ります。答えは 3〜4 組。',
  dark: 'わり算も入ります。答えは 4〜5 組。',
};

const ids = seededId('trio');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'trio', title: `三枚の式 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State {
  /** 見つけた組の並べ方（見つけた順） */
  found: number[][];
  /** 選んでいるタイル（選んだ順） */
  sel: number[];
  hints: number;
}

const emptyState = (): State => ({ found: [], sel: [], hints: 0 });

const isOrder = (v: unknown, max: number): v is number[] =>
  Array.isArray(v) && v.length <= max && v.every((i) => Number.isInteger(i) && i >= 0 && i < TILE_COUNT) && new Set(v).size === v.length;

function isState(v: unknown): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object'
    && Array.isArray(s.found) && s.found.length <= 50 && s.found.every((o) => isOrder(o, 3) && o.length === 3)
    && isOrder(s.sel, 3)
    && Number.isInteger(s.hints) && s.hints >= 0;
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const puzzle = useMemo(() => generate(p.roast, p.seed), [id]);
  const { tiles, target, answers } = puzzle;
  // 保存データは、目標になる組だけを、重ならないように残す（壊れたデータで完成できなくならないように）
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved)) return emptyState();
    const keys = new Set<string>();
    const found = saved.found.filter((o) => {
      const v = valueOf(tiles, o), k = setKey(o);
      if (!v || v.d !== 1 || v.n !== target || keys.has(k)) return false;
      keys.add(k);
      return true;
    });
    return { ...saved, found };
  });
  const stRef = useRef(st);
  /** ヒント：1 = 1 枚を光らせる、2 = 3 枚と順番を光らせる */
  const [hint, setHint] = useState<{ stage: 1 | 2; answer: Answer } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;

  const foundKeys = useMemo(() => new Set(st.found.map(setKey)), [st.found]);
  const answerKeys = useMemo(() => new Set(answers.map((a) => setKey(a.set))), [answers]);
  const left = answers.filter((a) => !foundKeys.has(setKey(a.set)));

  const finish = (found: number[][], hints: number) => {
    onSolved({
      hintsUsed: hints,
      explanation: `目標の ${target} になる組は、全部で ${answers.length} 組でした。${answers.map((a) => `${textOf(tiles, found.find((o) => setKey(o) === setKey(a.set)) ?? a.order)} = ${target}`).join('、')}。`,
    });
  };

  const check = (sel: number[]) => {
    const v = valueOf(tiles, sel);
    const text = textOf(tiles, sel);
    const key = setKey(sel);
    if (v && v.d === 1 && v.n === target) {
      if (foundKeys.has(key)) {
        setNotice(`${text} = ${target}。この 3 枚の組は、もう見つけています。`);
        setSaid('この組は、もう見つけています');
        persist({ ...S(), sel });
        return;
      }
      if (!answerKeys.has(key)) return; // 起こらない（答えは全組を数えている）
      const found = [...S().found, sel];
      setHint(null);
      setNotice('');
      const e = exprOf(tiles, sel);
      setSaid(`${exprSpeech(e.nums, e.ops)} は ${target}。見つけました。あと ${answers.length - found.length} 組`);
      persist({ ...S(), found, sel: [] });
      if (found.length === answers.length) finish(found, S().hints);
      return;
    }
    const shown = v ? fracText(v) : '計算できません';
    setNotice(`${text} = ${shown}。目標は ${target} です。`);
    setSaid(`${shown}。目標は ${target} です`);
    persist({ ...S(), sel });
  };

  const tap = (i: number) => {
    if (solved) return;
    setNotice('');
    const sel = S().sel;
    if (sel.length === 3) {
      persist({ ...S(), sel: [i] });
      setSaid(`${i + 1} 番を 1 枚目に選びました`);
      return;
    }
    if (sel.includes(i)) {
      const next = sel.filter((x) => x !== i);
      persist({ ...S(), sel: next });
      setSaid('選ぶのをやめました');
      return;
    }
    const next = [...sel, i];
    if (next.length === 3) check(next);
    else {
      persist({ ...S(), sel: next });
      setSaid(`${next.length} 枚目に選びました`);
    }
  };

  const clearSel = () => {
    if (!S().sel.length) return;
    setNotice('');
    setSaid('選び直します');
    persist({ ...S(), sel: [] });
  };

  const startOver = () => {
    setHint(null); setNotice('');
    setSaid('最初からにしました');
    persist({ ...emptyState(), hints: S().hints });
  };

  const askHint = () => {
    if (solved || !left.length) return;
    const answer = hint && !foundKeys.has(setKey(hint.answer.set)) ? hint.answer : left[0];
    if (hint?.stage === 2 && hint.answer === answer) {
      // 3 回目：その組を入れる
      const found = [...S().found, answer.order];
      setHint(null);
      setNotice(`${textOf(tiles, answer.order)} = ${target} を入れました。`);
      persist({ ...S(), found, sel: [], hints: S().hints + 1 });
      if (found.length === answers.length) finish(found, S().hints);
      return;
    }
    const stage = hint?.stage === 1 && hint.answer === answer ? 2 : 1;
    setNotice('');
    setHint({ stage, answer });
    persist({ ...S(), sel: [], hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      if (e.key === 'Escape' || e.key === 'Backspace') { clearSel(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hintTiles = !hint ? [] : hint.stage === 1 ? [hint.answer.order[0]] : hint.answer.order;
  const preview = st.sel.length ? exprOf(tiles, st.sel) : null;
  const value = st.sel.length ? valueOf(tiles, st.sel) : null;
  let row0 = 0;

  return (
    <div class="tr">
      <p class="tr-target">
        目標 <b>{target}</b>
        <span class="tr-count">{solved ? `${answers.length} 組すべて見つけました` : `${st.found.length} / ${answers.length} 組`}</span>
      </p>

      <div class="tr-pyramid" role="group" aria-label="タイル">
        {ROW_SIZES.map((k) => {
          const start = row0;
          row0 += k;
          return (
            <div class="tr-row" key={start}>
              {Array.from({ length: k }, (_, c) => {
                const i = start + c;
                const t = tiles[i];
                const pos = st.sel.indexOf(i);
                const h = hintTiles.indexOf(i);
                return (
                  <button key={i} class={`tr-tile${pos >= 0 ? ' sel' : ''}${h >= 0 ? ' hint-cell' : ''}`} onClick={() => tap(i)} disabled={solved}
                    aria-pressed={pos >= 0} aria-label={`${i + 1} 番、${opText(t.op)} ${t.n}${pos >= 0 ? `、${pos + 1} 枚目` : ''}`}>
                    <span class="op" aria-hidden="true">{opText(t.op)}</span>
                    <span class="n" aria-hidden="true">{t.n}</span>
                    <span class="no" aria-hidden="true">{i + 1}</span>
                    {pos >= 0 && <span class="ord" aria-hidden="true">{pos + 1}</span>}
                    {hint?.stage === 2 && h >= 0 && <span class="ord hint" aria-hidden="true">{h + 1}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {!solved && (
        <p class="tr-expr" aria-hidden="true">
          {preview ? (
            <>
              {preview.nums.map((n, k) => (
                <span key={k}>{k > 0 && <span class="o">{opText(preview.ops[k - 1])}</span>}{numText(n)}</span>
              ))}
              {st.sel.length === 3 && <span class="eq">= {value ? fracText(value) : '?'}</span>}
            </>
          ) : <span class="ph">タイルを 3 枚、順に選びます</span>}
        </p>
      )}

      <div class="tr-found" role="group" aria-label="見つけた組">
        {answers.map((_, k) => {
          const o = st.found[k];
          return <span key={k} class={`tr-slot${o ? ' got' : ''}`}>{o ? `${textOf(tiles, o)} = ${target}` : '？'}</span>;
        })}
      </div>

      {!solved && (
        <div class="pad">
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn ghost" onClick={clearSel} disabled={!st.sel.length}>選び直す</button>
            <HintGate used={S().hints} onClick={askHint}>
              {hint?.stage === 1 ? '3 枚を教えて' : hint?.stage === 2 ? 'この組を入れる' : 'ヒント'}
            </HintGate>
            <StartOver disabled={!st.found.length && !st.sel.length} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status"><b>ヒント</b>
              {hint.stage === 1
                ? `まだ見つけていない組の一つは、光っている ${hint.answer.order[0] + 1} 番のタイルから始まります。`
                : `光っている 3 枚を、小さな数字の順（${hint.answer.order.map((i) => `${i + 1} 番`).join('、')}）に選ぶと ${target} になります。`}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>ピラミッドに並んだ 10 枚のタイルには、記号と数が書いてあります。</li>
          <li>タイルを 3 枚、順に選ぶと式になります。式は「1 枚目の数」「2 枚目の記号と数」「3 枚目の記号と数」を並べたものです。1 枚目の記号は使いません。</li>
          <li>かけ算とわり算を先に計算します。たとえば 2 + 3 × 4 は 14 です。途中で分数になってもかまいません。</li>
          <li>式が目標の数になる 3 枚の組を、すべて見つけると完成です。同じ 3 枚なら、選ぶ順が違っても 1 組と数えます。</li>
          <li>選んだタイルをもう一度押すと、選ぶのをやめます。3 枚選んだあとにタイルを押すと、そのタイルから選び直します。キーボードでは Esc か Backspace で選び直します。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const trioGenre: Genre = {
  id: 'trio',
  name: '三枚の式',
  short: '三枚で数を作る',
  description: 'ピラミッドに並んだタイルから 3 枚を選んで式を作ります。目標の数になる組を、すべて見つけましょう。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
