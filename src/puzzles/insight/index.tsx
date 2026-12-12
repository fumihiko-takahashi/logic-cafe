import { useState } from 'preact/hooks';
import data from '../../data/puzzles/insight.json';
import { FigureView, type Figure } from './Figures';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

interface Insight {
  id: string;
  title: string;
  roast: Roast;
  estMinutes: number;
  question: string;
  figure?: Figure;
  answerType: 'number' | 'choice';
  choices?: string[];
  answer: string;
  hints: [string, string, string];
  explanation: string;
}

const insights = data as Insight[];

function toMeta(p: Insight): PuzzleMeta {
  return { id: p.id, genre: 'insight', title: p.title, roast: p.roast, estMinutes: p.estMinutes };
}
const meta = (id: string) => {
  const p = insights.find((x) => x.id === id);
  return p && toMeta(p);
};
export const insightList = (roast?: Roast) => insights.filter((p) => !roast || p.roast === roast).map(toMeta);

interface State {
  input: string;
  hints: number;
}

/** 全角数字や空白をならしてから比べる */
const norm = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s/g, '');

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = insights.find((x) => x.id === id);
  const [st, setSt] = useState<State>((saved as State | undefined) ?? { input: '', hints: 0 });
  const [wrong, setWrong] = useState(false);
  if (!p) return <p>この問題は見つかりませんでした。</p>;

  const set = (next: State) => {
    setSt(next);
    setWrong(false);
    onSave(next);
  };
  const check = () => {
    if (norm(st.input) === norm(p.answer)) onSolved({ hintsUsed: st.hints, explanation: p.explanation });
    else setWrong(true);
  };

  return (
    <div>
      {p.question.split('\n\n').map((para, i) => (
        <p class="story" key={i} style={{ marginTop: i ? '12px' : 0, fontSize: i ? '1.2rem' : undefined }}>{para}</p>
      ))}
      {p.figure && (
        <div class="figure-box">
          <FigureView f={p.figure} />
        </div>
      )}

      {p.answerType === 'choice' ? (
        <div class="choices" role="group" aria-label="答えを選ぶ" style={{ marginTop: '18px' }}>
          {p.choices!.map((c) => (
            <button key={c} class="pick" aria-pressed={st.input === c} disabled={solved} onClick={() => set({ ...st, input: c })}>
              {c}
            </button>
          ))}
        </div>
      ) : (
        <label class="answer-input" style={{ marginTop: '18px' }}>
          <span>答え</span>
          <input
            id={`answer-${p.id}`}
            inputMode="numeric"
            autoComplete="off"
            value={st.input}
            disabled={solved}
            onInput={(e) => set({ ...st, input: (e.target as HTMLInputElement).value })}
            onKeyDown={(e) => e.key === 'Enter' && st.input && check()}
          />
        </label>
      )}

      {st.hints > 0 && (
        <div class="hints">
          {p.hints.slice(0, st.hints).map((h, i) => (
            <p class="hint" key={i}>
              <b>ヒント {i + 1}</b>
              {h}
            </p>
          ))}
        </div>
      )}

      {!solved && (
        <div class="actions">
          <button class="btn" disabled={!st.input.trim()} onClick={check}>答え合わせ</button>
          <button class="btn ghost" disabled={st.hints >= 3} onClick={() => set({ ...st, hints: st.hints + 1 })}>
            {st.hints === 0 ? 'ヒントを見る' : st.hints < 3 ? 'もう少しヒントを' : 'ヒントは以上です'}
          </button>
        </div>
      )}
      {wrong && <p class="notice" role="status" style={{ marginTop: '12px' }}>惜しいところです。もう一度、別の角度から考えてみましょう。</p>}
    </div>
  );
}

export const insightGenre: Genre = {
  id: 'insight',
  name: 'ひらめき問題',
  description: '数列、図形、マッチ棒、時計。見方を少し変えると、答えがふっと見えてきます。',
  meta,
  Play,
  list: insightList,
};
