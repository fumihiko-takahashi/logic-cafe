import { useState } from 'preact/hooks';
import data from '../../data/puzzles/deduction.json';
import { answerKey, uniqueAnswer, solveWorlds, type DeductionPuzzle } from './engine';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

export const deductionPuzzles = data as DeductionPuzzle[];

export function findDeduction(id: string): DeductionPuzzle | undefined {
  return deductionPuzzles.find((p) => p.id === id);
}

function meta(id: string): PuzzleMeta | undefined {
  const p = findDeduction(id);
  return p && { id: p.id, genre: 'deduction', title: p.title, roast: p.roast, estMinutes: p.estMinutes };
}

export function deductionList(roast?: Roast): PuzzleMeta[] {
  return deductionPuzzles.filter((p) => !roast || p.roast === roast).map((p) => meta(p.id)!);
}

type Mark = 'honest' | 'liar';
interface State {
  marks: Record<string, Mark>;
  choice: string | null;
  hints: number;
}

function correctKey(p: DeductionPuzzle): string {
  // データはテストで一意解を確認済み。念のため実行時にも求める
  return uniqueAnswer(p) ?? answerKey(p, solveWorlds(p)[0]);
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = findDeduction(id);
  const init = (saved as State | undefined) ?? { marks: {}, choice: null, hints: 0 };
  const [st, setSt] = useState<State>(init);
  const [wrong, setWrong] = useState(false);
  if (!p) return <p>この問題は見つかりませんでした。</p>;

  const name = (pid: string) => p.people.find((x) => x.id === pid)?.name ?? pid;
  const set = (next: State) => {
    setSt(next);
    setWrong(false);
    onSave(next);
  };

  const ready = p.ask === 'culprit' ? st.choice !== null : p.people.every((x) => st.marks[x.id]);

  const check = () => {
    const given =
      p.ask === 'culprit'
        ? st.choice ?? ''
        : p.people.filter((x) => st.marks[x.id] === 'liar').map((x) => x.id).join(',');
    if (given === correctKey(p)) onSolved({ hintsUsed: st.hints, explanation: p.explanation });
    else setWrong(true);
  };

  return (
    <div>
      <p class="story">{p.story}</p>

      <div class="says">
        {p.statements.map((s, i) => (
          <div class="say" key={i}>
            <span class="avatar">{name(s.who)}</span>
            <div class="bubble">{s.text}</div>
          </div>
        ))}
      </div>

      <p class="question">{p.question}</p>

      {p.ask === 'culprit' ? (
        <div class="choices" role="group" aria-label="犯人を選ぶ">
          {p.people.map((x) => (
            <button
              key={x.id}
              class="pick"
              aria-pressed={st.choice === x.id}
              disabled={solved}
              onClick={() => set({ ...st, choice: x.id })}
            >
              <span class="avatar">{x.name}</span>
              {st.choice === x.id ? 'この人だと思う' : ''}
            </button>
          ))}
        </div>
      ) : (
        <div class="choices">
          {p.people.map((x) => (
            <div class="person-row" key={x.id}>
              <span class="avatar">{x.name}</span>
              <span class="seg" role="group" aria-label={`${x.name} は`}>
                {(['honest', 'liar'] as Mark[]).map((m) => (
                  <button
                    key={m}
                    aria-pressed={st.marks[x.id] === m}
                    disabled={solved}
                    onClick={() => set({ ...st, marks: { ...st.marks, [x.id]: m } })}
                  >
                    {m === 'honest' ? '正直者' : '嘘つき'}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </div>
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
          <button class="btn" disabled={!ready} onClick={check}>答え合わせ</button>
          <button class="btn ghost" disabled={st.hints >= 3} onClick={() => set({ ...st, hints: st.hints + 1 })}>
            {st.hints === 0 ? 'ヒントを見る' : st.hints < 3 ? 'もう少しヒントを' : 'ヒントは以上です'}
          </button>
        </div>
      )}
      {wrong && <p class="notice" role="status" style={{ marginTop: '12px' }}>惜しいところです。もう一度、証言を順に確かめてみましょう。</p>}
    </div>
  );
}

export const deductionGenre: Genre = {
  id: 'deduction',
  name: '推理パズル',
  description: '正直者と嘘つき、そして犯人。証言を手がかりに、真実をひとつに絞り込みます。',
  meta,
  Play,
  list: deductionList,
};
