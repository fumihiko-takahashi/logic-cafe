import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import { numText } from '../expr';
import { keyIsForBoard } from '../keys';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import { cellsOf, generate, inRect, rectFrom, rectKey, rectsFor, sumOf, type Rect } from './engine';
import './rect.css';

const EST: Record<Roast, number> = { light: 3, medium: 6, dark: 10 };

const NOTE: Record<Roast, string> = {
  light: '4×4。答えは 2〜3 個。',
  medium: '5×5。答えは 3〜4 個。',
  dark: '6×6。マイナスの数も入ります。答えは 4〜5 個。',
};

const ids = seededId('rect');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  return p ? { id, genre: 'rect', title: `長方形の和 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] } : undefined;
}

interface State {
  /** 見つけた長方形（見つけた順） */
  found: Rect[];
  hints: number;
}

const isRect = (v: unknown, n: number): v is Rect => {
  const x = v as Rect | null;
  return !!x && typeof x === 'object'
    && [x.r0, x.c0, x.r1, x.c1].every((k) => Number.isInteger(k) && k >= 0 && k < n)
    && x.r0 <= x.r1 && x.c0 <= x.c1;
};

function isState(v: unknown, n: number): v is State {
  const s = v as State | null;
  return !!s && typeof s === 'object' && Array.isArray(s.found) && s.found.length <= 50 && s.found.every((x) => isRect(x, n))
    && Number.isInteger(s.hints) && s.hints >= 0;
}

const rectText = (x: Rect) => `上から ${x.r0 + 1}〜${x.r1 + 1} 行、左から ${x.c0 + 1}〜${x.c1 + 1} 列`;

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = ids.parse(id)!;
  const { n, nums, target } = useMemo(() => generate(p.roast, p.seed), [id]);
  const answers = useMemo(() => rectsFor(n, nums, target), [n, nums, target]);
  // 保存データは、目標になる長方形だけを、重ならないように残す
  const [st, setSt] = useState<State>(() => {
    if (!isState(saved, n)) return { found: [], hints: 0 };
    const keys = new Set<string>();
    const found = saved.found.filter((x) => {
      const k = rectKey(x);
      if (cellsOf(x) < 2 || sumOf(n, nums, x) !== target || keys.has(k)) return false;
      keys.add(k);
      return true;
    });
    // 全部見つけてあるのに解けた記録がない（保存の途中で閉じたなど）ときは、最後の 1 つを外して見つけ直せるようにする
    if (!solved && found.length >= answers.length) found.splice(answers.length - 1);
    return { ...saved, found };
  });
  const stRef = useRef(st);
  /** 1 つ目の角（選んでいるマス） */
  const [corner, setCorner] = useState<number | null>(null);
  /** なぞっている間の長方形 */
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  /** 最後に確かめた長方形（違ったとき、枠を残す） */
  const [tried, setTried] = useState<Rect | null>(null);
  const [hint, setHint] = useState<{ stage: 1 | 2; rect: Rect } | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);

  const persist = (next: State) => { stRef.current = next; setSt(next); onSave(next); };
  const S = () => stRef.current;
  const foundKeys = new Set(st.found.map(rectKey));
  const left = answers.filter((x) => !foundKeys.has(rectKey(x)));

  const finish = (hints: number) => {
    onSolved({
      hintsUsed: hints,
      explanation: `合計が ${target} になる長方形は、全部で ${answers.length} 個でした。${answers.map((x) => `${rectText(x)}（${cellsOf(x)} マス）`).join('、')}。`,
    });
  };

  const record = (x: Rect, hintsUsed: number) => {
    const found = [...S().found, x];
    persist({ ...S(), found, hints: hintsUsed });
    setHint(null);
    setTried(null);
    if (found.length >= answers.length) { setSaid('すべて見つけました'); finish(hintsUsed); }
    else setSaid(`見つけました。あと ${answers.length - found.length} 個`);
  };

  const check = (x: Rect) => {
    setCorner(null);
    if (cellsOf(x) < 2) return;
    const s = sumOf(n, nums, x);
    if (s !== target) {
      setTried(x);
      setNotice(`${cellsOf(x)} マスの合計は ${numText(s)}。目標は ${target} です。`);
      setSaid(`合計 ${s}。目標は ${target} です`);
      return;
    }
    if (foundKeys.has(rectKey(x))) {
      setTried(null);
      setNotice('この長方形は、もう見つけています。');
      setSaid('もう見つけています');
      return;
    }
    setNotice('');
    record(x, S().hints);
  };

  /** マスを押す：1 回目は角を選ぶ、2 回目で長方形にする（同じマスなら選ぶのをやめる） */
  const tapCell = (i: number) => {
    if (solved) return;
    setNotice('');
    setTried(null);
    if (corner === null) { setCorner(i); setSaid(`${nums[i]} のマスを角に選びました`); return; }
    if (corner === i) { setCorner(null); setSaid('選ぶのをやめました'); return; }
    check(rectFrom(n, corner, i));
  };

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const v = el?.closest<HTMLElement>('[data-cell]')?.dataset.cell;
    return v === undefined ? null : Number(v);
  };

  const onDown = (e: PointerEvent) => {
    if (solved || e.button > 0) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    gridRef.current?.setPointerCapture(e.pointerId);
    setDrag({ from: i, to: i });
    e.preventDefault();
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i !== null && i !== drag.to) setDrag({ ...drag, to: i });
  };
  const onUp = () => {
    if (!drag) return;
    const { from, to } = drag;
    setDrag(null);
    // 動かさずに離したら、押したのと同じ
    if (from === to) tapCell(from);
    else { setNotice(''); check(rectFrom(n, from, to)); }
  };

  const startOver = () => {
    setHint(null); setNotice(''); setTried(null); setCorner(null);
    setSaid('最初からにしました');
    persist({ found: [], hints: S().hints });
  };

  const askHint = () => {
    if (solved || !left.length) return;
    const same = hint && left.some((x) => rectKey(x) === rectKey(hint.rect));
    const rect = same ? hint!.rect : left[0];
    if (same && hint!.stage === 2) { setNotice(''); record(rect, S().hints + 1); return; }
    setNotice(''); setCorner(null); setTried(null);
    setHint({ stage: same ? 2 : 1, rect });
    persist({ ...S(), hints: S().hints + 1 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || !keyIsForBoard(e)) return;
      if (e.key === 'Escape' && corner !== null) { setCorner(null); setSaid('選ぶのをやめました'); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const preview = drag && drag.from !== drag.to ? rectFrom(n, drag.from, drag.to) : null;
  const shown = solved ? answers : st.found;
  const box = (x: Rect, cls: string, k: string | number) => (
    <span key={k} class={`rc-box ${cls}`} aria-hidden="true" style={{
      left: `${(x.c0 / n) * 100}%`, top: `${(x.r0 / n) * 100}%`,
      width: `${((x.c1 - x.c0 + 1) / n) * 100}%`, height: `${((x.r1 - x.r0 + 1) / n) * 100}%`,
    }} />
  );

  return (
    <div class="rc">
      <p class="rc-target">
        目標 <b>{target}</b>
        <span class="rc-count">{solved ? `${answers.length} 個すべて見つけました` : `${st.found.length} / ${answers.length} 個`}</span>
      </p>

      <div class="rc-wrap">
        <div ref={gridRef} class="rc-grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} role="grid" aria-label="数のマス目"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
          {Array.from({ length: n }, (_, r) => (
            <div role="row" key={r} class="rc-row">
              {Array.from({ length: n }, (_, c) => {
                const i = r * n + c;
                const inFound = shown.some((x) => inRect(x, r, c));
                const isHint = hint && (hint.stage === 2 ? inRect(hint.rect, r, c) : hint.rect.r0 === r && hint.rect.c0 === c);
                return (
                  <button key={i} role="gridcell" data-cell={i} disabled={solved}
                    class={`rc-cell${corner === i ? ' sel' : ''}${preview && inRect(preview, r, c) ? ' pre' : ''}${inFound ? ' got' : ''}${isHint ? ' hint-cell' : ''}`}
                    onClick={(e) => { if (e.detail === 0) tapCell(i); }}
                    aria-pressed={corner === i}
                    aria-label={`${r + 1} 行 ${c + 1} 列、${numText(nums[i])}${inFound ? '、見つけた長方形' : ''}${isHint ? '、ヒント' : ''}${corner === i ? '、角に選んでいます' : ''}`}>
                    {numText(nums[i])}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {shown.map((x, k) => box(x, 'got', k))}
        {tried && box(tried, 'miss', 'miss')}
        {preview && box(preview, 'pre', 'pre')}
      </div>
      {preview && <p class="rc-sum" aria-hidden="true">{cellsOf(preview)} マス、合計 {numText(sumOf(n, nums, preview))}</p>}

      {!solved && (
        <div class="pad">
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={S().hints} onClick={askHint}>
              {hint?.stage === 1 ? '長方形を教えて' : hint?.stage === 2 ? 'この長方形を入れる' : 'ヒント'}
            </HintGate>
            <StartOver disabled={!st.found.length} onConfirm={startOver} />
          </div>
          {hint && (
            <p class="hint" role="status"><b>ヒント</b>
              {hint.stage === 1
                ? `光っているマス（${hint.rect.r0 + 1} 行 ${hint.rect.c0 + 1} 列）を左上の角にした長方形が、まだ見つかっていません。`
                : `光っている長方形（${rectText(hint.rect)}）の合計が ${target} です。`}
            </p>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
        </div>
      )}

      <details class="rules">
        <summary>ルール</summary>
        <ul>
          <li>マス目の数から、合計が目標の数になる長方形を、すべて見つけます。長方形は 2 マス以上で、正方形や 1 列のものも含みます。</li>
          <li>角から向かいの角までなぞると、その長方形の合計を確かめます。角のマスを 1 つずつ押してもかまいません（同じマスをもう一度押すと、選ぶのをやめます）。</li>
          <li>同じ合計になる長方形が重なっていてもかまいません。見つけた長方形には枠が付きます。</li>
          <li>キーボードでは Tab でマスを移り、Enter か Space で角を選びます。Esc で選ぶのをやめます。</li>
        </ul>
      </details>
      <p class="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}

export const rectGenre: Genre = {
  id: 'rect',
  name: '長方形の和',
  short: '合計の合う長方形',
  description: '数の並んだマス目から、合計が目標の数になる長方形を、すべて探します。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
