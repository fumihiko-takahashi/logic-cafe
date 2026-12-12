import { useMemo, useState } from 'preact/hooks';
import data from '../../data/puzzles/alphametic.json';
import { solveAlphametic, symbolsOf, type Alphametic } from './alphametic';
import { checkAnswer, generateMushikui, hiddenCells, type Mushikui } from './mushikui';
import { DigitPad } from '../../components/DigitPad';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

export const alphametics = data as Alphametic[];

const MUSHI_NOTE: Record<Roast, string> = {
  light: '3 桁どうしの足し算。はじめての方に。',
  medium: '2 桁 × 2 桁の掛け算。途中の式も虫に食われています。',
  dark: '3 桁 × 2 桁の掛け算。手がかりはわずかです。',
};
const MUSHI_EST: Record<Roast, number> = { light: 4, medium: 10, dark: 20 };

export const mushikuiId = (roast: Roast, seed: number) => `masked-m-${roast}-${seed >>> 0}`;

function parseMushikui(id: string): { roast: Roast; seed: number } | null {
  const m = /^masked-m-(light|medium|dark)-(\d+)$/.exec(id);
  return m ? { roast: m[1] as Roast, seed: Number(m[2]) } : null;
}

function alphaMeta(p: Alphametic): PuzzleMeta {
  return { id: p.id, genre: 'masked', title: p.title, roast: p.roast, estMinutes: p.estMinutes };
}

function meta(id: string): PuzzleMeta | undefined {
  const m = parseMushikui(id);
  if (m) {
    return { id, genre: 'masked', title: `虫食い算 No.${String(m.seed % 10000).padStart(4, '0')}`, roast: m.roast, estMinutes: MUSHI_EST[m.roast] };
  }
  const p = alphametics.find((x) => x.id === id);
  return p && alphaMeta(p);
}

export function alphameticList(roast?: Roast): PuzzleMeta[] {
  return alphametics.filter((p) => !roast || p.roast === roast).map(alphaMeta);
}

/* ---------- 覆面算 ---------- */

interface AlphaState {
  assign: Record<string, number>;
  hints: number;
}

function AlphaPlay({ p, saved, solved, onSave, onSolved }: { p: Alphametic } & Omit<PlayProps, 'id'>) {
  const syms = useMemo(() => symbolsOf(p.addends, p.result), [p.id]);
  const answer = useMemo(() => solveAlphametic(p.addends, p.result, 1)[0], [p.id]);
  const [st, setSt] = useState<AlphaState>((saved as AlphaState | undefined) ?? { assign: {}, hints: 0 });
  const [sel, setSel] = useState<string>(syms[0]);
  const [notice, setNotice] = useState('');
  const width = p.result.length;

  const commit = (next: AlphaState) => {
    setSt(next);
    setNotice('');
    onSave(next);
    if (syms.every((s) => next.assign[s] !== undefined)) {
      if (syms.every((s) => next.assign[s] === answer[s])) {
        const num = (w: string) => [...w].map((c) => answer[c]).join('');
        onSolved({
          hintsUsed: next.hints,
          explanation: `${p.explanation}\n\n${p.addends.map(num).join(' + ')} = ${num(p.result)}`,
        });
      } else setNotice('すべての文字に数字が入りましたが、計算が合わないようです。');
    }
  };

  const setDigit = (d: number) => {
    if (solved) return;
    const assign = { ...st.assign };
    for (const s of syms) if (assign[s] === d) delete assign[s];
    assign[sel] = d;
    commit({ ...st, assign });
    const nextEmpty = syms.find((s) => assign[s] === undefined);
    if (nextEmpty) setSel(nextEmpty);
  };
  const erase = () => {
    const assign = { ...st.assign };
    delete assign[sel];
    commit({ ...st, assign });
  };

  const hint = () => {
    if (st.hints === 0) return commit({ ...st, hints: 1 });
    // 2・3 段階目：まだ正しく入っていない文字を一つ明かす（答えの先頭から）
    const order = [...new Set([...p.result, ...p.addends.join('')])];
    const target = order.find((s) => st.assign[s] !== answer[s]);
    if (!target) return;
    const assign = { ...st.assign };
    for (const s of syms) if (assign[s] === answer[target]) delete assign[s];
    assign[target] = answer[target];
    setSel(target);
    commit({ ...st, assign, hints: st.hints + 1 });
  };

  const row = (w: string, op?: string, rule = false) => (
    <div class={`calc-row${rule ? ' rule' : ''}`} style={{ gridTemplateColumns: `repeat(${width + 1}, minmax(0, 1fr))` }}>
      <span class="op">{op ?? ''}</span>
      {Array.from({ length: width - w.length }, (_, i) => <span key={`p${i}`} />)}
      {[...w].map((ch, i) => (
        <button key={i} class={`kana${ch === sel ? ' on' : ''}`} onClick={() => setSel(ch)} aria-label={`${ch}（${st.assign[ch] ?? '未定'}）`}>
          <span class="k">{ch}</span>
          <span class="d">{st.assign[ch] ?? '・'}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <p class="story">同じ文字には同じ数字、違う文字には違う数字が入ります。いちばん上の桁に 0 は入りません。</p>
      <div class="calc" role="group" aria-label="覆面算の式">
        {p.addends.map((w, i) => <div key={i}>{row(w, i === p.addends.length - 1 ? '+' : undefined)}</div>)}
        {row(p.result, undefined, true)}
      </div>

      <div class="chips" role="group" aria-label="文字を選ぶ">
        {syms.map((s) => (
          <button key={s} class="chip" aria-pressed={s === sel} onClick={() => setSel(s)}>
            {s} = {st.assign[s] ?? '?'}
          </button>
        ))}
      </div>

      {!solved && (
        <>
          <DigitPad onDigit={setDigit} onErase={erase} />
          <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
            <button class="btn ghost" onClick={hint} disabled={st.hints >= 3}>
              {st.hints === 0 ? 'ヒント' : st.hints < 3 ? '一文字教えて' : 'ヒントは以上です'}
            </button>
          </div>
        </>
      )}
      {st.hints > 0 && (
        <p class="hint" style={{ marginTop: '12px' }}>
          <b>ヒント</b>
          {p.note}
          {st.hints > 1 && `（${st.hints - 1} 文字を明かしました）`}
        </p>
      )}
      {notice && <p class="notice" role="status">{notice}</p>}
    </div>
  );
}

/* ---------- 虫食い算 ---------- */

interface MushiState {
  vals: number[];
  hints: number;
}

function MushiPlay({ p, saved, solved, onSave, onSolved }: { p: Mushikui } & Omit<PlayProps, 'id'>) {
  const holes = useMemo(() => hiddenCells(p), [p]);
  const [st, setSt] = useState<MushiState>((saved as MushiState | undefined) ?? { vals: holes.map(() => -1), hints: 0 });
  const [sel, setSel] = useState(0);
  const [notice, setNotice] = useState('');
  const truth = holes.map((h) => p.lines[h.line].cells[h.index].digit);

  const commit = (next: MushiState) => {
    setSt(next);
    setNotice('');
    onSave(next);
    if (next.vals.every((v) => v >= 0)) {
      if (checkAnswer(p, next.vals)) {
        const text =
          p.kind === 'add'
            ? `${p.a} + ${p.b} = ${p.a + p.b}`
            : `${p.a} × ${p.b} = ${p.a * p.b}（${p.a} × ${p.b % 10} = ${p.a * (p.b % 10)}、${p.a} × ${Math.floor(p.b / 10)} = ${p.a * Math.floor(p.b / 10)}）`;
        onSolved({ hintsUsed: next.hints, explanation: text });
      } else setNotice('すべて埋まりましたが、計算が合わないところがあるようです。');
    }
  };

  const setDigit = (d: number) => {
    if (solved) return;
    const vals = st.vals.slice();
    vals[sel] = d;
    commit({ ...st, vals });
    const next = vals.findIndex((v, i) => v < 0 && i > sel);
    if (next >= 0) setSel(next);
  };
  const erase = () => {
    const vals = st.vals.slice();
    vals[sel] = -1;
    commit({ ...st, vals });
  };
  const hint = () => {
    if (st.hints === 0) return commit({ ...st, hints: 1 });
    const i = st.vals.findIndex((v, k) => v !== truth[k]);
    if (i < 0) return;
    const vals = st.vals.slice();
    vals[i] = truth[i];
    setSel(i);
    commit({ ...st, vals, hints: st.hints + 1 });
  };

  const cols = p.width + 1;
  return (
    <div>
      <p class="story">筆算の一部が虫に食われて読めなくなりました。空いているマスに数字を入れて、計算を元に戻してください。</p>
      <div class="calc" role="group" aria-label="虫食い算">
        {p.lines.map((line, li) => {
          const start = cols - line.shift - line.cells.length;
          return (
            <div key={li} class={`calc-row${line.ruleAbove ? ' rule' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              <span class="op" style={{ gridColumn: 1 }}>{line.op ?? ''}</span>
              {line.cells.map((c, ci) => {
                const hi = holes.findIndex((h) => h.line === li && h.index === ci);
                const col = start + ci + 1;
                return hi < 0 ? (
                  <span key={ci} class="digit" style={{ gridColumn: col }}>{c.digit}</span>
                ) : (
                  <button
                    key={ci}
                    class={`hole${hi === sel ? ' on' : ''}`}
                    style={{ gridColumn: col }}
                    onClick={() => setSel(hi)}
                    aria-label={`空欄 ${hi + 1}：${st.vals[hi] >= 0 ? st.vals[hi] : '未記入'}`}
                  >
                    {st.vals[hi] >= 0 ? st.vals[hi] : ''}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      {!solved && (
        <>
          <DigitPad onDigit={setDigit} onErase={erase} />
          <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
            <button class="btn ghost" onClick={hint} disabled={st.hints >= 3}>
              {st.hints === 0 ? 'ヒント' : st.hints < 3 ? '一マス教えて' : 'ヒントは以上です'}
            </button>
          </div>
        </>
      )}
      {st.hints > 0 && (
        <p class="hint" style={{ marginTop: '12px' }}>
          <b>ヒント</b>
          {p.kind === 'add'
            ? '一の位から順に、繰り上がりがあるかどうかを確かめていきましょう。'
            : '掛ける数の一の位・十の位と、それぞれの途中の答えの「一の位」の関係から手をつけると決まりやすくなります。'}
          {st.hints > 1 && `（${st.hints - 1} マスを明かしました）`}
        </p>
      )}
      {notice && <p class="notice" role="status">{notice}</p>}
    </div>
  );
}

function Play(props: PlayProps) {
  const m = parseMushikui(props.id);
  const mushi = useMemo(() => (m ? generateMushikui(m.roast, m.seed) : null), [props.id]);
  if (mushi) return <MushiPlay p={mushi} {...props} />;
  const p = alphametics.find((x) => x.id === props.id);
  return p ? <AlphaPlay p={p} {...props} /> : <p>この問題は見つかりませんでした。</p>;
}

export const maskedGenre: Genre = {
  id: 'masked',
  name: '覆面算・虫食い算',
  description: '文字や空欄に数字を当てはめて、筆算を元に戻します。繰り上がりがいちばんの手がかり。',
  meta,
  Play,
  list: alphameticList,
  listTitle: '覆面算',
  generator: {
    title: '虫食い算（新しい問題を作る）',
    note: MUSHI_NOTE,
    newId: mushikuiId,
    isGenerated: (id) => parseMushikui(id) !== null,
  },
};
