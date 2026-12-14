import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HintGate } from '../../components/Hints';
import { StartOver } from '../../components/parts';
import {
  ballCount, bestPlan, candsAfter, decided, generate, kindsOf, planToBalls, respond, validPlacement,
  initialCands, type BalancePuzzle, type Cand, type Kinds, type Plan, type Result, type Weighing,
} from './engine';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';
import './balance.css';

const EST: Record<Roast, number> = { light: 3, medium: 8, dark: 15 };

const NOTE: Record<Roast, string> = {
  light: '玉 3〜18 個、天秤 1〜2 回。重い玉と分かっている問題や、1 回目の結果がもう分かっている問題など、いろいろな形で出ます。',
  medium: '天秤 2〜3 回。重いか軽いか分からない玉を探します。1 回目の結果から考え始める問題も出ます。',
  dark: '天秤 3 回。違う玉と、それが重いか軽いかまで当てます。玉が 20 個近くになる問題も出ます。',
};

const ids = seededId('balance');

function meta(id: string): PuzzleMeta | undefined {
  const p = ids.parse(id);
  if (!p) return undefined;
  const pz = generate(p.roast, p.seed);
  return { id, genre: 'balance', title: `玉 ${pz.n} 個・${pz.pre.length ? 'あと ' : ''}${pz.k} 回 ${ids.no(p.seed)}`, roast: p.roast, estMinutes: EST[p.roast] };
}

/** 玉の置き場所：0 = 外、1 = 左の皿、2 = 右の皿 */
type Place = 0 | 1 | 2;
/** 玉の印：0 = なし、1 = 本物、2 = 重いかも、3 = 軽いかも */
type Mark = 0 | 1 | 2 | 3;
const MARK_GLYPH = ['', '○', '↑', '↓'];
const MARK_NAME = ['なし', '本物', '重いかも', '軽いかも'];

interface Wrong {
  ball: number;
  dir: 0 | 1 | -1;
  /** 決まっていたときの答え、または答えと合う別の候補 */
  other: Cand | null;
  wasDecided: boolean;
}

interface State {
  ws: Weighing[];
  place: Place[];
  marks: Mark[];
  wrong: Wrong | null;
  hints: number;
}

const isInt = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;

function readState(v: unknown, p: BalancePuzzle): State | null {
  const s = v as State | null;
  const N = ballCount(p);
  if (!s || typeof s !== 'object' || !Array.isArray(s.ws) || s.ws.length > p.k) return null;
  if (!Array.isArray(s.place) || s.place.length !== N || !s.place.every((x) => isInt(x, 0, 2))) return null;
  if (!Array.isArray(s.marks) || s.marks.length !== N || !s.marks.every((x) => isInt(x, 0, 3))) return null;
  if (!isInt(s.hints, 0, 1e6)) return null;
  for (let i = 0; i < s.ws.length; i++) {
    const w = s.ws[i];
    if (!w || !Array.isArray(w.l) || !Array.isArray(w.r) || !validPlacement(p, w.l, w.r) || !isInt(w.res, -1, 1)) return null;
    if (!candsAfter(p, s.ws.slice(0, i + 1)).length) return null;
  }
  if (s.wrong !== null) {
    const w = s.wrong;
    const okCand = (c: unknown) => {
      const x = c as Cand | null;
      return !!x && typeof x === 'object' && isInt(x.ball, 0, p.n - 1) && (x.dir === 1 || x.dir === -1);
    };
    if (!w || typeof w !== 'object' || !isInt(w.ball, 0, p.n - 1) || !isInt(w.dir, -1, 1) || typeof w.wasDecided !== 'boolean') return null;
    if (w.other !== null && !okCand(w.other)) return null;
    if (p.mode === 'both' && w.dir === 0) return null;
  }
  return s;
}

const RES_TEXT: Record<Result, string> = { 1: '左が重い', 0: 'つり合う', [-1]: '右が重い' } as Record<Result, string>;
const no = (b: number, p: BalancePuzzle) => (p.ref && b === p.n ? '本物の玉' : `${b + 1} 番`);
const list = (bs: number[], p: BalancePuzzle) => bs.map((b) => (p.ref && b === p.n ? '本物' : b + 1)).join('・');
const candText = (c: Cand) => `${c.ball + 1} 番が${c.dir === 1 ? '重い' : '軽い'}`;

const KIND_NAME: Record<keyof Kinds, string> = { u: 'まだ何も分からない玉', h: '重いかもしれない玉', l: '軽いかもしれない玉', g: '本物と分かった玉' };
function planText(plan: Plan): string {
  const side = (k: Kinds) =>
    (['u', 'h', 'l', 'g'] as const).filter((t) => k[t] > 0).map((t) => `${KIND_NAME[t]} ${k[t]} 個`).join('と');
  const per = plan.L.u + plan.L.h + plan.L.l + plan.L.g;
  return `左右の皿に ${per} 個ずつのせます。左には${side(plan.L)}、右には${side(plan.R)}。`;
}

function explain(p: BalancePuzzle, used: number): string {
  const start = initialCands(p).length;
  const cap = 3 ** p.k;
  const head = `${used} 回量って、答えにたどり着きました。天秤は 1 回で「左が重い・つり合う・右が重い」の 3 通りに分かれるので、${p.k} 回なら ${cap} 通りまで見分けられます。`;
  const from = p.pre.length
    ? `最初に分かっていた結果から、候補は ${start} 通りに絞れていました。`
    : p.mode === 'heavy'
      ? `はじめの候補は ${start} 通り（どの玉が重いか）です。`
      : `重いか軽いか分からないので、はじめの候補は「どの玉か × 重いか軽いか」の ${start} 通りです。`;
  const tip =
    p.mode === 'heavy'
      ? '候補の玉を 3 つの組に分け、2 組を量ると、どの結果でも候補が 3 分の 1 に減ります。'
      : 'つり合った玉は本物と分かり、次の量りで「重さの基準」に使えます。「重いかも」の玉と「軽いかも」の玉を同じ皿に混ぜると、どちらに傾いても候補を分けられます。';
  return head + from + tip;
}

interface Hint {
  stage: 1 | 2;
  text: string;
  plan: Plan | null;
}

// ---------- 天秤の絵 ----------
const SW = 340;
const PX = SW / 2;
const PY = 46;
const ARM = 118;

function Scale({ p, l, r, tilt }: { p: BalancePuzzle; l: number[]; r: number[]; tilt: Result | null }) {
  const deg = tilt === null ? 0 : tilt * 9;
  const dy = ARM * Math.sin((deg * Math.PI) / 180);
  const dx = ARM * Math.cos((deg * Math.PI) / 180);
  const balls = (bs: number[]) =>
    bs.map((b, i) => {
      const row = i < 4 ? 0 : 1;
      const inRow = row === 0 ? Math.min(bs.length, 4) : bs.length - 4;
      const col = row === 0 ? i : i - 4;
      const x = (col - (inRow - 1) / 2) * 19;
      const y = -10 - row * 17;
      return (
        <g key={b} transform={`translate(${x} ${y})`}>
          <circle class={`bal-ball${p.ref && b === p.n ? ' ref' : ''}`} r="9" />
          <text class="bal-ball-no" y="4">{p.ref && b === p.n ? '本' : b + 1}</text>
        </g>
      );
    });
  const pan = (side: -1 | 1, bs: number[]) => {
    const x = PX + side * dx;
    const y = PY + (side === -1 ? dy : -dy);
    return (
      <g class="bal-pan" style={{ transform: `translate(${x}px, ${y}px)` }}>
        <path class="bal-string" d="M0 0L-40 62M0 0L40 62" />
        <path class="bal-dish" d="M-48 62Q0 80 48 62Z" />
        <g transform="translate(0 64)">{balls(bs)}</g>
      </g>
    );
  };
  return (
    <svg class="bal-scale" viewBox={`0 0 ${SW} 190`} aria-hidden="true">
      <path class="bal-post" d={`M${PX} ${PY}V172M${PX - 46} 176H${PX + 46}`} />
      <g class="bal-beam" style={{ transform: `rotate(${-deg}deg)`, transformOrigin: `${PX}px ${PY}px` }}>
        <path d={`M${PX - ARM} ${PY}H${PX + ARM}`} />
      </g>
      <circle class="bal-pivot" cx={PX} cy={PY} r="5" />
      {pan(-1, l)}
      {pan(1, r)}
    </svg>
  );
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const sp = ids.parse(id)!;
  const p = useMemo(() => generate(sp.roast, sp.seed), [id]);
  const N = ballCount(p);
  const empty = (hints = 0): State => ({
    ws: [],
    place: new Array<Place>(N).fill(0),
    marks: new Array<Mark>(N).fill(0).map((_, b) => (p.ref && b === p.n ? 1 : 0)) as Mark[],
    wrong: null,
    hints,
  });
  const [st, setSt] = useState<State>(() => readState(saved, p) ?? empty());
  const [tool, setTool] = useState<'place' | 'mark' | 'answer'>('place');
  const [pick, setPick] = useState<number | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const wrongRef = useRef<HTMLDivElement>(null);

  const cands = useMemo(() => candsAfter(p, st.ws), [st.ws]);
  const left = p.k - st.ws.length;
  const L = st.place.flatMap((x, b) => (x === 1 ? [b] : []));
  const R = st.place.flatMap((x, b) => (x === 2 ? [b] : []));
  const last = st.ws[st.ws.length - 1];
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const tilt = last && same(last.l, L) && same(last.r, R) ? last.res : null;
  const locked = solved || st.wrong !== null;

  const commit = (next: State) => {
    setSt(next);
    setHint(null);
    setNotice('');
    onSave(next);
  };

  const tap = (b: number) => {
    if (locked) return;
    if (tool === 'answer') {
      if (p.ref && b === p.n) return;
      setPick(b);
      setSaid(`${b + 1} 番を選びました`);
      return;
    }
    if (tool === 'mark') {
      if (p.ref && b === p.n) return;
      const marks = st.marks.slice() as Mark[];
      marks[b] = ((marks[b] + 1) % 4) as Mark;
      commit({ ...st, marks });
      setSaid(`${b + 1} 番の印：${MARK_NAME[marks[b]]}`);
      return;
    }
    const place = st.place.slice() as Place[];
    place[b] = ((place[b] + 1) % 3) as Place;
    commit({ ...st, place });
    setSaid(`${no(b, p)}を${['外に出しました', '左の皿にのせました', '右の皿にのせました'][place[b]]}`);
  };

  const weigh = () => {
    if (locked || left <= 0) return;
    if (!validPlacement(p, L, R)) {
      setNotice('左右の皿に、同じ数の玉をのせてください。');
      return;
    }
    const res = respond(p, sp.seed, st.ws, L, R);
    const next = { ...st, ws: [...st.ws, { l: L, r: R, res }] };
    commit(next);
    setPick(null);
    setSaid(`${next.ws.length} 回目：${RES_TEXT[res]}`);
  };

  const clearPans = () => {
    if (locked || (!L.length && !R.length)) return;
    commit({ ...st, place: new Array<Place>(N).fill(0) });
    setSaid('皿を空にしました');
  };

  const answer = (dir: 0 | 1 | -1) => {
    if (locked || pick === null) return;
    const d = decided(p, cands);
    const ok = d !== null && d.ball === pick && (p.mode !== 'both' || d.dir === dir);
    if (ok) {
      commit({ ...st, wrong: null });
      onSolved({ hintsUsed: st.hints, explanation: explain(p, st.ws.length) });
      return;
    }
    const other = d ?? cands.find((c) => c.ball !== pick || (p.mode === 'both' && c.dir !== dir)) ?? null;
    commit({ ...st, wrong: { ball: pick, dir, other, wasDecided: d !== null } });
    setSaid('答えは違いました');
  };

  // ---------- ヒント ----------
  const askHint = () => {
    if (locked) return;
    // 答えが決まった・もう決めきれないときの一言は、出ているあいだ押しても同じなので、数えない
    if (hint && !hint.plan) return;
    if (hint && hint.stage === 1 && hint.plan) {
      setHint({ ...hint, stage: 2 });
      return;
    }
    if (hint && hint.stage === 2 && hint.plan) {
      const { l, r } = planToBalls(p, cands, hint.plan);
      const place = new Array<Place>(N).fill(0);
      l.forEach((b) => (place[b] = 1));
      r.forEach((b) => (place[b] = 2));
      commit({ ...st, place });
      setTool('place');
      return;
    }
    const ks = kindsOf(p, cands);
    const k: Kinds = { u: 0, h: 0, l: 0, g: 0 };
    ks.forEach((t) => k[t]++);
    const plan = bestPlan(p.mode, k, left);
    const first =
      st.hints === 0
        ? '天秤は 1 回で「左が重い・つり合う・右が重い」の 3 通りに分かれます。3 通りのどれが出ても、候補が同じくらいに減るように量るのがこつです。'
        : '';
    const balls = new Set(cands.map((c) => c.ball)).size;
    const now = p.mode === 'heavy' ? `いまの候補は ${balls} 個です。` : `いまの候補は ${cands.length} 通り（玉 ${balls} 個）です。`;
    let text: string;
    if (plan === 'done') text = `${now}これまでの結果で、答えは一つに決まっています。「答える」に切り替えて玉を選びましょう。`;
    else if (plan === null) text = `${now}残り ${left} 回では、もう一つに決めきれません。「最初から」で量り直しましょう。`;
    else text = `${first}${now}残り ${left} 回で、必ず見分けられます。`;
    setHint({ stage: 1, text, plan: plan === 'done' ? null : plan });
    const next = { ...st, hints: st.hints + 1 };
    setSt(next);
    onSave(next);
  };

  // 不正解で玉のボタンが押せなくなったら、キーボードの位置を「最初から」へ移す
  // （開いた直後に保存された不正解を表示するときは、位置を動かさない）
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current && st.wrong) wrongRef.current?.querySelector('button')?.focus();
    mounted.current = true;
  }, [st.wrong !== null]);

  const hl = useMemo(() => (hint?.stage === 2 && hint.plan ? planToBalls(p, cands, hint.plan) : null), [hint, cands]);

  const wrongText = (w: Wrong) => {
    const yours = `${w.ball + 1} 番${p.mode === 'both' ? (w.dir === 1 ? 'が重い' : 'が軽い') : ''}`;
    if (!w.other) return `${yours}、は答えではありませんでした。`;
    return w.wasDecided
      ? `${yours}、ではありません。これまでの結果から考えると、${p.mode === 'both' ? candText(w.other) : `${w.other.ball + 1} 番`}でした。「最初から」でもう一度量ってみましょう。`
      : `まだ一つに決めきれていませんでした。たとえば「${p.mode === 'heavy' ? `${w.other.ball + 1} 番が重い` : candText(w.other)}」場合も、これまでの結果と合います。「最初から」でもう一度量ってみましょう。`;
  };

  return (
    <div>
      <p class="bal-goal">
        {p.mode === 'heavy' ? '重い玉が 1 つ混じっています' : '重さの違う玉が 1 つ混じっています（重いか軽いかは分かりません）'}
        <span class="bal-left">天秤はあと <b>{left}</b> 回</span>
      </p>
      {p.pre.length > 0 && (
        <div class="bal-pre">
          <p class="bal-pre-head">はじめに一度、量ってあります</p>
          {p.pre.map((w, i) => (
            <p key={i} class="bal-pre-row">
              左 {list(w.l, p)} ／ 右 {list(w.r, p)} → <b>{RES_TEXT[w.res]}</b>
            </p>
          ))}
        </div>
      )}
      <Scale p={p} l={L} r={R} tilt={tilt} />
      {tilt !== null && <p class="bal-result" role="status">{RES_TEXT[tilt]}</p>}

      <div class="bal-balls" role="group" aria-label="玉">
        {Array.from({ length: N }, (_, b) => {
          const isRef = p.ref && b === p.n;
          const pos = st.place[b];
          const cls = [
            'bal-chip',
            pos === 1 ? 'on-l' : pos === 2 ? 'on-r' : '',
            isRef ? 'ref' : '',
            tool === 'answer' && pick === b ? 'chosen' : '',
            hl && (hl.l.includes(b) || hl.r.includes(b)) ? 'hint' : '',
          ].filter(Boolean).join(' ');
          const label = `${no(b, p)}、${['外', '左の皿', '右の皿'][pos]}${!isRef && st.marks[b] ? `、印：${MARK_NAME[st.marks[b]]}` : ''}`;
          return (
            <button key={b} class={cls} onClick={() => tap(b)} disabled={locked || (isRef && tool !== 'place')} aria-label={label} aria-pressed={tool === 'answer' && !isRef ? pick === b : undefined}>
              <span class="bal-chip-no">{isRef ? '本物' : b + 1}</span>
              {!isRef && st.marks[b] ? <span class={`bal-chip-mark m${st.marks[b]}`}>{MARK_GLYPH[st.marks[b]]}</span> : null}
              {pos ? <span class="bal-chip-pos">{pos === 1 ? '左' : '右'}</span> : null}
            </button>
          );
        })}
      </div>
      <p class="sr-only" aria-live="polite">{said}</p>

      {st.wrong && (
        <div class="bal-wrong" role="status" ref={wrongRef}>
          <p class="notice">{wrongText(st.wrong)}</p>
          <div class="row" style={{ justifyContent: 'center' }}>
            <StartOver disabled={false} onConfirm={() => { commit(empty(st.hints)); setPick(null); setTool('place'); }} />
          </div>
        </div>
      )}

      {!locked && (
        <div class="pad">
          <div class="tools bal-tools">
            <button aria-pressed={tool === 'place'} onClick={() => setTool('place')}>のせる</button>
            <button aria-pressed={tool === 'mark'} onClick={() => setTool('mark')}>印</button>
            <button aria-pressed={tool === 'answer'} onClick={() => setTool('answer')}>答える</button>
          </div>
          {tool === 'place' && (
            <>
              <p class="bal-help">玉をタップするたびに、左の皿 → 右の皿 → 外 と移ります。</p>
              <div class="row" style={{ justifyContent: 'center' }}>
                <button class="btn" onClick={weigh} disabled={left <= 0 || !L.length || !R.length}>量る</button>
                <button class="btn ghost" onClick={clearPans} disabled={!L.length && !R.length}>皿を空にする</button>
              </div>
            </>
          )}
          {tool === 'mark' && <p class="bal-help">玉をタップするたびに、○ 本物 → ↑ 重いかも → ↓ 軽いかも → なし と変わります（答えには影響しません）。</p>}
          {tool === 'answer' && (
            <>
              <p class="bal-help">{pick === null ? '答えの玉をタップしてください。' : `${pick + 1} 番を選んでいます。`}</p>
              <div class="row" style={{ justifyContent: 'center' }}>
                {p.mode === 'both' ? (
                  <>
                    <button class="btn" disabled={pick === null} onClick={() => answer(1)}>{pick === null ? '重い' : `${pick + 1} 番は重い`}</button>
                    <button class="btn" disabled={pick === null} onClick={() => answer(-1)}>{pick === null ? '軽い' : `${pick + 1} 番は軽い`}</button>
                  </>
                ) : (
                  <button class="btn" disabled={pick === null} onClick={() => answer(0)}>{pick === null ? 'この玉に決める' : `${pick + 1} 番に決める`}</button>
                )}
              </div>
            </>
          )}
          {notice && <p class="notice" role="status">{notice}</p>}
          <div class="row" style={{ justifyContent: 'center' }}>
            <HintGate used={st.hints} onClick={askHint} disabled={!!hint && !hint.plan}>
              {hint?.stage === 1 && hint.plan ? '量り方を教えて' : hint?.stage === 2 ? 'その置き方にする' : 'ヒント'}
            </HintGate>
            <StartOver
              disabled={!st.ws.length && !L.length && !R.length && st.marks.every((m, b) => m === 0 || (p.ref && b === p.n))}
              onConfirm={() => { commit(empty(st.hints)); setPick(null); }}
            />
          </div>
          {hint && (
            <p class="hint" role="status">
              <b>ヒント</b>
              {hint.stage === 1 || !hint.plan ? hint.text : `${planText(hint.plan)}光っている玉が、その一例です。`}
            </p>
          )}
        </div>
      )}

      {st.ws.length > 0 && (
        <ol class="bal-log" aria-label="量った記録">
          {st.ws.map((w, i) => (
            <li key={i}>
              <span class="bal-log-n">{i + 1} 回目</span>
              左 {list(w.l, p)} ／ 右 {list(w.r, p)}
              <b>{RES_TEXT[w.res]}</b>
            </li>
          ))}
        </ol>
      )}

      {!solved && (
        <details class="rules">
          <summary>ルール</summary>
          <ul class="plain">
            {p.pre.length > 0 && <li>この問題は、はじめに一度量った結果が分かっています。その結果から考え始めます（量れる回数には数えません）。</li>}
            <li>見た目が同じ玉の中に、重さの違う玉が 1 つだけあります。{p.mode === 'heavy' ? 'その玉はほかより重いと分かっています。' : 'ほかより重いか軽いかは分かりません。'}</li>
            <li>玉を左右の皿に同じ数ずつのせて「量る」を押すと、どちらが重いか（またはつり合うか）が分かります。量れるのは {p.k} 回までです。</li>
            {p.ref && <li>「本物」の玉は、重さが正しいと分かっている玉です。基準として皿にのせられます。</li>}
            <li>「答える」に切り替えて玉を選ぶと、答え合わせをします。{p.mode === 'both' ? '重いか軽いかも答えます。' : ''}これまでの結果だけで一つに決まっていないと、正解になりません。</li>
            <li>「印」に切り替えると、玉に ○（本物）・↑（重いかも）・↓（軽いかも）の印をつけられます。</li>
          </ul>
        </details>
      )}
    </div>
  );
}

export const balanceGenre: Genre = {
  id: 'balance',
  name: '天秤',
  short: '重さの違う玉を探す',
  description: '見た目が同じ玉の中に、重さの違う玉が 1 つだけあります。限られた回数だけ天秤を使って、その玉を見つけます。',
  meta,
  Play,
  generator: {
    title: 'むずかしさを選ぶ',
    note: NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
