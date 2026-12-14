import { useState } from 'preact/hooks';
import data from '../../data/puzzles/deduction.json';
import { answerKey, uniqueAnswer, solveWorlds, type DeductionPuzzle } from './engine';
import { HintActions, HintList } from '../../components/Hints';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const deductionPuzzles = data as DeductionPuzzle[];

function findDeduction(id: string): DeductionPuzzle | undefined {
  return deductionPuzzles.find((p) => p.id === id);
}

function meta(id: string): PuzzleMeta | undefined {
  const p = findDeduction(id);
  return p && { id: p.id, genre: 'deduction', title: p.title, roast: p.roast, estMinutes: p.estMinutes };
}

function deductionList(roast?: Roast): PuzzleMeta[] {
  return deductionPuzzles.filter((p) => !roast || p.roast === roast).map((p) => meta(p.id)!);
}

type Mark = 'honest' | 'liar';
interface State {
  marks: Record<string, Mark>;
  choice: string | null;
  hints: number;
}

const isState = (v: unknown): v is State => {
  const s = v as State | null;
  return !!s && typeof s === 'object' && !!s.marks && typeof s.marks === 'object' && (s.choice === null || typeof s.choice === 'string') && Number.isInteger(s.hints);
};

function correctKey(p: DeductionPuzzle): string {
  // データはテストで一意解を確認済み。念のため実行時にも求める
  return uniqueAnswer(p) ?? answerKey(p, solveWorlds(p)[0]);
}

function Play({ id, saved, solved, onSave, onSolved }: PlayProps) {
  const p = findDeduction(id);
  const init = (isState(saved) ? saved : { marks: {}, choice: null, hints: 0 });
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
              onClick={() => set({ ...st, choice: st.choice === x.id ? null : x.id })}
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
                    onClick={() => {
                      // 選んである方をもう一度押すと、未定に戻す
                      const marks = { ...st.marks };
                      if (marks[x.id] === m) delete marks[x.id];
                      else marks[x.id] = m;
                      set({ ...st, marks });
                    }}
                  >
                    {m === 'honest' ? '正直者' : '嘘つき'}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}

      <HintList hints={p.hints} used={st.hints} />

      {!solved && (
        <HintActions used={st.hints} onHint={() => set({ ...st, hints: st.hints + 1 })}>
          <button class="btn" disabled={!ready} onClick={check}>答え合わせ</button>
        </HintActions>
      )}
      {wrong && <p class="notice" role="status" style={{ marginTop: '12px' }}>惜しいところです。もう一度、証言を順に確かめてみましょう。</p>}
    </div>
  );
}

export const deductionGenre: Genre = {
  id: 'deduction',
  name: '推理パズル',
  short: '証言から真実を',
  description: '正直者と嘘つき、そして犯人。証言を手がかりに、真実をひとつに絞り込みます。',
  meta,
  Play,
  list: deductionList,
};
