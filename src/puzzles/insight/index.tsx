import { useState } from 'preact/hooks';
import data from '../../data/puzzles/insight.json';
import { FigureView, type Figure } from './Figures';
import { Sketch } from './Sketch';
import { HintActions, HintList } from '../../components/Hints';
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
const insightList = (roast?: Roast) => insights.filter((p) => !roast || p.roast === roast).map(toMeta);

interface State {
  input: string;
  hints: number;
  /** 図への書きこみ（Sketch.tsx） */
  memo?: string[];
}

const isState = (v: unknown): v is State => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && typeof s.input === 'string' && Number.isInteger(s.hints)
    && (s.memo === undefined || (Array.isArray(s.memo) && s.memo.every((d) => typeof d === 'string')));
};

/** 全角数字や空白をならしてから比べる */
const norm = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s/g, '');

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = insights.find((x) => x.id === id);
  const [st, setSt] = useState<State>(isState(saved) ? saved : { input: '', hints: 0 });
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
          <Sketch memo={st.memo ?? []} disabled={solved} onChange={(memo) => { setSt({ ...st, memo }); onSave({ ...st, memo }); }}>
            <FigureView f={p.figure} />
          </Sketch>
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
            onInput={(e) => set({ ...st, input: e.currentTarget.value })}
            onKeyDown={(e) => e.key === 'Enter' && st.input && check()}
          />
        </label>
      )}

      <HintList hints={p.hints} used={st.hints} />

      {!solved && (
        <HintActions used={st.hints} onHint={() => set({ ...st, hints: st.hints + 1 })}>
          <button class="btn" disabled={!st.input.trim()} onClick={check}>答え合わせ</button>
        </HintActions>
      )}
      {wrong && <p class="notice" role="status" style={{ marginTop: '12px' }}>惜しいところです。もう一度、別の角度から考えてみましょう。</p>}
    </div>
  );
}

export const insightGenre: Genre = {
  id: 'insight',
  name: 'ひらめき問題',
  short: '見方を変えて',
  description: '数列、図形、マッチ棒、時計。見方を少し変えると、答えがふっと見えてきます。',
  meta,
  Play,
  list: insightList,
};
