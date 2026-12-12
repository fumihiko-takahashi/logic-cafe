import type { ComponentChildren } from 'preact';
import { ROAST_LABEL, type Roast } from '../puzzles/types';
import { BackIcon, Bean, StampMark } from './icons';
import { link } from '../app/router';
import { STAMPS_PER_CARD, seasonOf, type Stamp } from '../progress/rules';

export function RoastBadge({ roast }: { roast: Roast }) {
  const n = roast === 'light' ? 1 : roast === 'medium' ? 2 : 3;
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

export function StampSlot({ stamp, fresh = false, half = false }: { stamp?: Stamp; fresh?: boolean; half?: boolean }) {
  return (
    <div class={`slot${stamp ? ' on' : ''}${half && !stamp ? ' half' : ''}`}>
      {stamp && (
        <span class={`stamp${stamp.daily ? ' gold' : ''}${fresh ? ' fresh' : ''}`}>
          <StampMark genre={stamp.genre} />
        </span>
      )}
    </div>
  );
}

export function StampCardView({ stamps, number, freshId }: { stamps: Stamp[]; number: number; freshId?: string }) {
  const season = seasonOf(stamps[0]?.date);
  return (
    <div class={`card stampcard season-${season}`}>
      <header>
        <h3>スタンプカード No.{number}</h3>
        <span>{stamps.length} / {STAMPS_PER_CARD}</span>
      </header>
      <div class="slots">
        {Array.from({ length: STAMPS_PER_CARD }, (_, i) => (
          <StampSlot key={i} stamp={stamps[i]} half={i === 4} fresh={stamps[i]?.puzzleId === freshId} />
        ))}
      </div>
    </div>
  );
}
