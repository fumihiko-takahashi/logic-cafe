import type { ComponentChildren } from 'preact';
import { MAX_HINTS } from '../puzzles/types';

/** 使ったヒントの数だけ、ヒント文を並べる */
export function HintList({ hints, used }: { hints: string[]; used: number }) {
  if (used <= 0) return null;
  return (
    <div class="hints">
      {hints.slice(0, used).map((h, i) => (
        <p class="hint" key={i}>
          <b>ヒント {i + 1}</b>
          {h}
        </p>
      ))}
    </div>
  );
}

/** ヒントを一段階進めるボタン。first = 最初のラベル、more = 2 回目以降のラベル */
export function HintButton({ used, onClick, first, more }: { used: number; onClick: () => void; first: string; more: string }) {
  return (
    <button class="btn ghost" onClick={onClick} disabled={used >= MAX_HINTS}>
      {used === 0 ? first : used < MAX_HINTS ? more : 'ヒントは以上です'}
    </button>
  );
}

/** 「答え合わせ」ボタン（children）とヒントボタンを並べた操作欄 */
export function HintActions({ used, onHint, children }: { used: number; onHint: () => void; children: ComponentChildren }) {
  return (
    <div class="actions">
      {children}
      <HintButton used={used} onClick={onHint} first="ヒントを見る" more="もう少しヒントを" />
    </div>
  );
}
