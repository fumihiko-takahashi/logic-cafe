import type { ComponentChildren } from 'preact';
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
function tiltOf(id: string): number {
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
