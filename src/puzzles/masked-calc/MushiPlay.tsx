import { useMemo, useState } from 'preact/hooks';
import { mushiClashes, checkAnswer, hiddenCells, type Mushikui } from './mushikui';
import { DigitPad } from '../../components/DigitPad';
import { HintButton } from '../../components/Hints';
import type { PlayProps } from '../types';

interface MushiState {
  vals: number[];
  hints: number;
}

const isState = (v: unknown, n: number): v is MushiState => {
  const s = v as MushiState | null;
  return !!s && typeof s === 'object' && Array.isArray(s.vals) && s.vals.length === n && Number.isInteger(s.hints);
};

export function MushiPlay({ p, saved, solved, onSave, onSolved }: { p: Mushikui } & Omit<PlayProps, 'id'>) {
  const holes = useMemo(() => hiddenCells(p), [p]);
  const [st, setSt] = useState<MushiState>(isState(saved, holes.length) ? saved : { vals: holes.map(() => -1), hints: 0 });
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
    if (solved) return;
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
  // 先頭の 0 や、一の位から確かめて計算が合わない空欄は赤く示す
  const bad = new Set(solved ? [] : mushiClashes(p, st.vals));
  return (
    <div>
      <p class="story">筆算の一部が虫に食われて読めなくなりました。空いているマスに数字を入れて、計算を元に戻してください。計算が合わなくなったマスは赤く示します。</p>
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
                    class={`hole${hi === sel ? ' on' : ''}${bad.has(hi) ? ' bad' : ''}`}
                    style={{ gridColumn: col }}
                    onClick={() => setSel(hi)}
                    aria-label={`空欄 ${hi + 1}：${st.vals[hi] >= 0 ? st.vals[hi] : '未記入'}${bad.has(hi) ? '（計算が合いません）' : ''}`}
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
            <HintButton used={st.hints} onClick={hint} first="ヒント" more="一マス教えて" />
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
