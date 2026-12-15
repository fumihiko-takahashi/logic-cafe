import { useMemo, useState } from 'preact/hooks';
import { alphaClashes, solveAlphametic, symbolsOf, type Alphametic } from './alphametic';
import { DigitPad } from '../../components/DigitPad';
import { HintButton } from '../../components/Hints';
import type { PlayProps } from '../types';

interface AlphaState {
  assign: Record<string, number>;
  hints: number;
}

const isState = (v: unknown): v is AlphaState => {
  const s = v as AlphaState | null;
  return !!s && typeof s === 'object' && !!s.assign && typeof s.assign === 'object' && Number.isInteger(s.hints);
};

export function AlphaPlay({ p, saved, solved, onSave, onSolved }: { p: Alphametic } & Omit<PlayProps, 'id'>) {
  const syms = useMemo(() => symbolsOf(p.addends, p.result), [p.id]);
  const answer = useMemo(() => solveAlphametic(p.addends, p.result, 1)[0], [p.id]);
  const [st, setSt] = useState<AlphaState>(isState(saved) ? saved : { assign: {}, hints: 0 });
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
    if (solved) return;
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

  // 先頭の 0 や、一の位から確かめて計算が合わない文字は赤く示す
  const bad = new Set(solved ? [] : alphaClashes(p.addends, p.result, st.assign));
  const row = (w: string, op?: string, rule = false) => (
    <div class={`calc-row${rule ? ' rule' : ''}`} style={{ gridTemplateColumns: `repeat(${width + 1}, minmax(0, 1fr))` }}>
      <span class="op">{op ?? ''}</span>
      {Array.from({ length: width - w.length }, (_, i) => <span key={`p${i}`} />)}
      {[...w].map((ch, i) => (
        <button key={i} class={`kana${ch === sel ? ' on' : ''}${bad.has(ch) ? ' bad' : ''}`} onClick={() => setSel(ch)} aria-label={`${ch}（${st.assign[ch] ?? '未定'}）${bad.has(ch) ? '（計算が合いません）' : ''}`}>
          <span class="k">{ch}</span>
          <span class="d">{st.assign[ch] ?? '・'}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <p class="story">同じ文字には同じ数字、違う文字には違う数字が入ります。いちばん上の桁に 0 は入りません。計算が合わなくなった文字は赤く示します。</p>
      <div class="calc" role="group" aria-label="覆面算の式">
        {p.addends.map((w, i) => <div key={i}>{row(w, i === p.addends.length - 1 ? '+' : undefined)}</div>)}
        {row(p.result, undefined, true)}
      </div>

      <div class="chips" role="group" aria-label="文字を選ぶ">
        {syms.map((s) => (
          <button key={s} class={`chip${bad.has(s) ? ' bad' : ''}`} aria-pressed={s === sel} onClick={() => setSel(s)}>
            {s} = {st.assign[s] ?? '?'}
          </button>
        ))}
      </div>

      {!solved && (
        <>
          <DigitPad onDigit={setDigit} onErase={erase} />
          <div class="row" style={{ justifyContent: 'center', marginTop: '12px' }}>
            <HintButton used={st.hints} onClick={hint} first="ヒント" more="一文字教えて" />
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
