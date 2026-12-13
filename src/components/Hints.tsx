import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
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

/**
 * ヒントのボタン。ヒントを見るとクリアにならないので、その問題で最初に押したときだけ、本当に見るかを先に尋ねる
 * （押しまちがいでクリアを逃さないため）。used = その問題で使ったヒントの数
 */
export function HintGate({ used, onClick, disabled = false, children }: { used: number; onClick: () => void; disabled?: boolean; children: ComponentChildren }) {
  const [ask, setAsk] = useState(false);
  // 「見る」を選んだあとは尋ねない（ヒントの数がまだ 0 のまま、もう一度押すことがある）
  const [agreed, setAgreed] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ask) cancelRef.current?.focus();
  }, [ask]);
  const close = () => {
    setAsk(false);
    requestAnimationFrame(() => openRef.current?.focus());
  };
  const press = () => {
    if (used > 0 || agreed) onClick();
    else setAsk(true);
  };
  return (
    <>
      <button ref={openRef} class="btn ghost" onClick={press} disabled={disabled || ask} aria-expanded={used > 0 || agreed ? undefined : ask}>
        {children}
      </button>
      {ask && (
        <div class="confirm" role="alertdialog" aria-labelledby="hint-gate-q" onKeyDown={(ev) => ev.key === 'Escape' && close()}>
          <p id="hint-gate-q">ヒントを見ると、この問題はクリアになりません（スタンプと消印もありません）。ヒントを見ますか？</p>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn" onClick={() => { setAsk(false); setAgreed(true); onClick(); }}>ヒントを見る</button>
            <button ref={cancelRef} class="btn ghost" onClick={close}>やめる</button>
          </div>
        </div>
      )}
    </>
  );
}

/** ヒントを一段階進めるボタン。first = 最初のラベル、more = 2 回目以降のラベル */
export function HintButton({ used, onClick, first, more }: { used: number; onClick: () => void; first: string; more: string }) {
  return (
    <HintGate used={used} onClick={onClick} disabled={used >= MAX_HINTS}>
      {used === 0 ? first : used < MAX_HINTS ? more : 'ヒントは以上です'}
    </HintGate>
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
