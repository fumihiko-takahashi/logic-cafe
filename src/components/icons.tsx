import type { GenreId } from '../puzzles/types';

const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

export function CupLogo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M6 13h17v4c0 5.5-3.8 9-8.5 9S6 22.5 6 17z" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M23 15c4.5 0 4.5 7-.5 7" {...line} stroke="var(--ink)" />
      <path d="M11.5 10c-1.6-2 1.6-3 0-5.5M16.5 10c-1.6-2 1.6-3 0-5.5" {...line} stroke="var(--accent)" />
    </svg>
  );
}

export function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" {...line} />
      <circle cx="16" cy="7" r="2" {...line} />
      <circle cx="10" cy="17" r="2" {...line} />
    </svg>
  );
}

export function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13" {...line} />
    </svg>
  );
}

export function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" {...line} />
      <path d="M12 11v5M12 8h.01" {...line} />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M14 6l-6 6 6 6" {...line} />
    </svg>
  );
}

/** 難しさを表すコーヒー豆の数 */
export function Bean({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <ellipse cx="6" cy="6" rx="3.6" ry="5" transform="rotate(30 6 6)" fill={filled ? 'var(--accent)' : 'none'} stroke="var(--accent)" stroke-width="1" />
      <path d="M4.2 2.6c1.6 2 .4 4.6 3.6 6.8" fill="none" stroke={filled ? 'var(--surface)' : 'var(--accent)'} stroke-width="0.9" />
    </svg>
  );
}

/** パズルの印（ナンプレは方眼、推理はルーペ、覆面算は数字と記号、ひらめきは電球）。48×48 の中央に描く */
function GenreMotif({ genre }: { genre: GenreId }) {
  return genre === 'nanpure' ? (
    <path d="M17 17h14v14H17zM21.7 17v14M26.3 17v14M17 21.7h14M17 26.3h14" fill="none" stroke="currentColor" stroke-width="1.6" />
  ) : genre === 'deduction' ? (
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="22.5" cy="22.5" r="6" />
      <path d="M27 27l5 5" />
    </g>
  ) : genre === 'masked' ? (
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <path d="M19 19v10M14 24h10M27 31h8M27 27h8" />
    </g>
  ) : (
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 27c-2-1.6-3-3.6-3-6a7 7 0 0 1 14 0c0 2.4-1 4.4-3 6v3h-8z" />
      <path d="M21 33h6" />
    </g>
  );
}

/** パズルのアイコン（スタンプと同じ印を、枠なしで） */
export function GenreIcon({ genre }: { genre: GenreId }) {
  return (
    <svg viewBox="11 11 26 26" aria-hidden="true">
      <GenreMotif genre={genre} />
    </svg>
  );
}

/** スタンプの絵柄。インクの円の中にパズルの印 */
export function StampMark({ genre }: { genre: GenreId }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="2.4" />
      <circle cx="24" cy="24" r="17.5" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="1.5 2.2" />
      <GenreMotif genre={genre} />
    </svg>
  );
}
