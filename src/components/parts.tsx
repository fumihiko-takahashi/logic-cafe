import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROASTS, ROAST_LABEL, type Roast } from '../puzzles/types';
import { BackIcon, Bean, StampMark } from './icons';
import { PostmarkLogo } from './Postmark';
import { link } from '../app/router';
import { STAMPS_PER_CARD, seasonOf, type Stamp } from '../progress/rules';

export function RoastBadge({ roast }: { roast: Roast }) {
  const n = ROASTS.indexOf(roast) + 1;
  return (
    <span class="roast">
      <span class="beans">
        {[1, 2, 3].map((i) => <Bean key={i} filled={i <= n} />)}
      </span>
      {ROAST_LABEL[roast]}
    </span>
  );
}

export function Back({ to = '', children }: { to?: string; children: ComponentChildren }) {
  return (
    <a class="back" href={link(to)}>
      <BackIcon />
      {children}
    </a>
  );
}

/** 消印ごとの傾き（-14〜14°）。問題 ID から決めるので、開くたびに変わらない */
export function tiltOf(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (Math.abs(h) % 29) - 14;
}

export function StampSlot({ stamp, fresh = false, half = false }: { stamp?: Stamp; fresh?: boolean; half?: boolean }) {
  return (
    <div class={`slot${stamp ? ' on' : ''}${half && !stamp ? ' half' : ''}`}>
      {stamp && (
        <span class={`stamp${stamp.daily ? ' gold' : ''}${fresh ? ' fresh' : ''}`}>
          <span class="stamp-ink" style={{ transform: `rotate(${tiltOf(stamp.puzzleId)}deg)` }}>
            <StampMark genre={stamp.genre} date={stamp.date} />
          </span>
        </span>
      )}
    </div>
  );
}

export function StampCardView({ stamps, number, freshId }: { stamps: Stamp[]; number: number; freshId?: string }) {
  const season = seasonOf(stamps[0]?.date);
  return (
    <div class={`stampcard season-${season}`}>
      <header>
        <span class="brand">
          <PostmarkLogo mono />
          スタンプカード
        </span>
        <span class="no">{number} 枚目</span>
      </header>
      <div class="slots">
        {Array.from({ length: STAMPS_PER_CARD }, (_, i) => (
          <StampSlot key={i} stamp={stamps[i]} half={i === 4} fresh={stamps[i]?.puzzleId === freshId} />
        ))}
      </div>
      <footer>
        <span>5 個目でメニュー、10 個で旅のきっぷ</span>
        <span class="count">{stamps.length} / {STAMPS_PER_CARD}</span>
      </footer>
    </div>
  );
}

/** 盤面を最初の状態に戻すボタン。押すと、本当に消してよいかを先に尋ねる */
export function StartOver({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [ask, setAsk] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ask) cancelRef.current?.focus();
  }, [ask]);
  const close = () => {
    setAsk(false);
    requestAnimationFrame(() => openRef.current?.focus());
  };
  return (
    <>
      <button ref={openRef} class="btn ghost" onClick={() => setAsk(true)} disabled={disabled || ask} aria-expanded={ask}>
        最初から
      </button>
      {ask && (
        <div class="confirm" role="alertdialog" aria-labelledby="start-over-q" onKeyDown={(ev) => ev.key === 'Escape' && close()}>
          <p id="start-over-q">書きこんだものをすべて消して、最初からにしますか？</p>
          <div class="row" style={{ justifyContent: 'center' }}>
            <button class="btn" onClick={() => { setAsk(false); onConfirm(); }}>消す</button>
            <button ref={cancelRef} class="btn ghost" onClick={close}>やめる</button>
          </div>
        </div>
      )}
    </>
  );
}
