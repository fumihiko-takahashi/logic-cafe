import { useId } from 'preact/hooks';
import type { GenreId } from '../puzzles/types';

const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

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

/** 1 つ戻す（左回りの矢印）。flip で右回り＝進む */
export function StepIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style={{ verticalAlign: '-3px', transform: flip ? 'scaleX(-1)' : undefined }}>
      <path d="M9 7L5 11l4 4" {...line} />
      <path d="M5 11h9a5 5 0 0 1 0 10h-3" {...line} />
    </svg>
  );
}

/** メモ帳（鉛筆） */
export function MemoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style={{ verticalAlign: '-3px' }}>
      <path d="M4 20l1-4L16 5l3 3L8 19z" {...line} />
      <path d="M14 7l3 3" {...line} />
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

/** パズルの印（ナンプレは方眼、ループは輪、ノノグラムは塗ったマス、橋は島と橋、推理はルーペ、覆面算は数字と記号、ひらめきは電球）。48×48 の中央に描く */
function GenreMotif({ genre }: { genre: GenreId }) {
  return genre === 'nanpure' ? (
    <path d="M17 17h14v14H17zM21.7 17v14M26.3 17v14M17 21.7h14M17 26.3h14" fill="none" stroke="currentColor" stroke-width="1.6" />
  ) : genre === 'deduction' ? (
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="22.5" cy="22.5" r="6" />
      <path d="M27 27l5 5" />
    </g>
  ) : genre === 'loop' ? (
    <g fill="currentColor">
      <path d="M17 17h9.3v4.7h4.7v9.3h-14z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <circle cx="21.7" cy="21.7" r="1" />
      <circle cx="21.7" cy="26.3" r="1" />
      <circle cx="26.3" cy="26.3" r="1" />
      <circle cx="31" cy="17" r="1" />
    </g>
  ) : genre === 'nonogram' ? (
    <g>
      <path d="M17 17h14v14H17zM21.7 17v14M26.3 17v14M17 21.7h14M17 26.3h14" fill="none" stroke="currentColor" stroke-width="1" />
      <path d="M21.7 17h4.6v4.7h-4.6zM17 21.7h14v4.6H17zM21.7 26.3h4.6V31h-4.6z" fill="currentColor" />
    </g>
  ) : genre === 'bridges' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.8">
      <circle cx="18.5" cy="18.5" r="3.2" />
      <circle cx="30" cy="18.5" r="3.2" />
      <circle cx="18.5" cy="30" r="3.2" />
      <path d="M21.7 17.4h5.1M21.7 19.6h5.1M18.5 21.7v5.1" stroke-width="1.4" />
    </g>
  ) : genre === 'lamp' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <circle cx="24" cy="24" r="3.4" fill="currentColor" stroke="none" />
      <path d="M24 16.5v2.6M24 28.9v2.6M16.5 24h2.6M28.9 24h2.6M18.7 18.7l1.8 1.8M27.5 27.5l1.8 1.8M29.3 18.7l-1.8 1.8M20.5 27.5l-1.8 1.8" />
    </g>
  ) : genre === 'guess' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6">
      <rect x="15.5" y="18.5" width="5" height="7" rx="1" />
      <rect x="21.5" y="18.5" width="5" height="7" rx="1" />
      <rect x="27.5" y="18.5" width="5" height="7" rx="1" />
      <circle cx="18" cy="29.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="24" cy="29.5" r="1.3" />
    </g>
  ) : genre === 'pack' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
      <path d="M17 17h14v14H17z" stroke-width="1" />
      <path d="M17 17h9.3v4.7h-4.6v9.3H17z" fill="currentColor" fill-opacity="0.25" />
      <path d="M26.3 17H31v9.3h-4.7z" />
      <path d="M21.7 26.3H31V31h-9.3z" />
    </g>
  ) : genre === 'slide' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
      <path d="M16.5 15.5h15v17h-5M21.5 32.5h-5v-17" />
      <rect x="19" y="18" width="10" height="9" rx="1.2" fill="currentColor" fill-opacity="0.25" />
      <path d="M24 28.5v4M22.4 31.2l1.6 1.6 1.6-1.6" stroke-width="1.2" stroke-linecap="round" />
    </g>
  ) : genre === 'flip' ? (
    <g stroke="currentColor" stroke-width="1.2">
      <rect x="17" y="17" width="4.2" height="4.2" fill="currentColor" />
      <rect x="21.9" y="17" width="4.2" height="4.2" fill="none" />
      <rect x="26.8" y="17" width="4.2" height="4.2" fill="currentColor" />
      <rect x="17" y="21.9" width="4.2" height="4.2" fill="none" />
      <rect x="21.9" y="21.9" width="4.2" height="4.2" fill="currentColor" />
      <rect x="26.8" y="21.9" width="4.2" height="4.2" fill="none" />
      <rect x="17" y="26.8" width="4.2" height="4.2" fill="currentColor" />
      <rect x="21.9" y="26.8" width="4.2" height="4.2" fill="none" />
      <rect x="26.8" y="26.8" width="4.2" height="4.2" fill="currentColor" />
    </g>
  ) : genre === 'jug' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
      <path d="M16.5 20.5v9.5q0 1.5 1.5 1.5h7q1.5 0 1.5 -1.5v-9.5" />
      <path d="M16.5 26.5h10" />
      <path d="M17 27v4h9.5v-4z" fill="currentColor" fill-opacity="0.3" stroke="none" />
      <path d="M28.5 24v6q0 1.5 1.5 1.5h1.5q1.5 0 1.5 -1.5v-6" />
      <path d="M24 16.5c2-1.2 4.5-1.2 6 1.5" stroke-linecap="round" />
      <path d="M29.6 16.4l.5 1.7-1.7.4" stroke-linecap="round" />
    </g>
  ) : genre === 'balance' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M24 17.5V31.5M20 31.5h8M16.5 19.5h15" />
      <path d="M16.5 19.5l-2.6 6M16.5 19.5l2.6 6M31.5 19.5l-2.6 6M31.5 19.5l2.6 6" stroke-width="1.1" />
      <path d="M13.6 25.5q2.9 2.4 5.8 0zM28.6 25.5q2.9 2.4 5.8 0z" fill="currentColor" fill-opacity="0.3" />
      <circle cx="24" cy="17" r="1.2" fill="currentColor" stroke="none" />
    </g>
  ) : genre === 'skyline' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
      <path d="M15.5 31.5h17" stroke-linecap="round" />
      <path d="M17 31.5v-6h4v6M21.5 31.5v-13h4.5v13M26.5 31.5v-9h4v9" />
      <path d="M21.5 18.5h4.5v13h-4.5z" fill="currentColor" fill-opacity="0.3" stroke="none" />
      <path d="M23 21.5h1.5M23 24.5h1.5M23 27.5h1.5" stroke-width="1" stroke-linecap="round" />
    </g>
  ) : genre === 'trio' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round">
      {/* 5 枚 × 2 段のタイルから、3 枚を選ぶ */}
      <rect x="12.1" y="18.2" width="3.8" height="4.8" rx="0.8" />
      <rect x="17.1" y="18.2" width="3.8" height="4.8" rx="0.8" fill="currentColor" />
      <rect x="22.1" y="18.2" width="3.8" height="4.8" rx="0.8" />
      <rect x="27.1" y="18.2" width="3.8" height="4.8" rx="0.8" />
      <rect x="32.1" y="18.2" width="3.8" height="4.8" rx="0.8" fill="currentColor" />
      <rect x="12.1" y="24.8" width="3.8" height="4.8" rx="0.8" />
      <rect x="17.1" y="24.8" width="3.8" height="4.8" rx="0.8" />
      <rect x="22.1" y="24.8" width="3.8" height="4.8" rx="0.8" />
      <rect x="27.1" y="24.8" width="3.8" height="4.8" rx="0.8" fill="currentColor" />
      <rect x="32.1" y="24.8" width="3.8" height="4.8" rx="0.8" />
    </g>
  ) : genre === 'hexsum' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round">
      <path d="M24 15.2l3.4 2v3.9L24 23.1l-3.4-2v-3.9z" />
      <path d="M17.2 19.1l3.4 2V25l-3.4 2-3.4-2v-3.9z" />
      <path d="M30.8 19.1l3.4 2V25l-3.4 2-3.4-2v-3.9z" />
      <path d="M24 23.1l3.4 2V29L24 31l-3.4-2v-3.9z" />
      <path d="M17.2 27l3.4 2v3.9" />
      <path d="M30.8 27l-3.4 2v3.9" />
      <path d="M17.2 23.1L30.8 23.1" stroke-width="2" stroke-linecap="round" />
    </g>
  ) : genre === 'cards' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
      <rect x="14.5" y="17" width="8" height="11" rx="1.2" transform="rotate(-8 18.5 22.5)" />
      <rect x="25.5" y="17" width="8" height="11" rx="1.2" transform="rotate(8 29.5 22.5)" fill="currentColor" fill-opacity="0.25" />
      <path d="M24 30v4M22 32h4" stroke-linecap="round" />
    </g>
  ) : genre === 'rect' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.1">
      <path d="M15 15h18v18H15zM21 15v18M27 15v18M15 21h18M15 27h18" />
      <rect x="21" y="15" width="12" height="12" fill="currentColor" fill-opacity="0.25" stroke-width="2" />
    </g>
  ) : genre === 'eqguess' ? (
    <g stroke="currentColor" stroke-width="1.2">
      <rect x="13.5" y="19.5" width="6" height="9" rx="1" fill="currentColor" />
      <rect x="21" y="19.5" width="6" height="9" rx="1" fill="currentColor" fill-opacity="0.35" />
      <rect x="28.5" y="19.5" width="6" height="9" rx="1" fill="none" />
      <path d="M30 23h3M30 25h3" stroke-linecap="round" />
    </g>
  ) : genre === 'link' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17 18v8h14v-8" />
      <circle cx="17" cy="17" r="2.6" fill="currentColor" stroke="none" />
      <circle cx="31" cy="17" r="2.6" fill="currentColor" stroke="none" />
      <path d="M17 31h14" stroke-width="1.2" stroke-dasharray="1.5 2" />
    </g>
  ) : genre === 'gomoku' ? (
    <g stroke="currentColor" stroke-width="0.9">
      <path d="M15 18h18M15 24h18M15 30h18M18 15v18M24 15v18M30 15v18" fill="none" />
      <circle cx="18" cy="30" r="2.6" fill="currentColor" />
      <circle cx="24" cy="24" r="2.6" fill="currentColor" />
      <circle cx="30" cy="18" r="2.6" fill="currentColor" />
      <circle cx="30" cy="30" r="2.6" fill="var(--surface, #fff)" />
    </g>
  ) : genre === 'rule' ? (
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <path d="M20.5 20a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3v1" />
      <circle cx="24" cy="30.5" r="1.1" fill="currentColor" stroke="none" />
      <path d="M14.5 17.5v13M33.5 17.5v13" stroke-width="1.2" />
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

/** スタンプの絵柄：旅の消印。二重丸の中にパズルの印、上の弧に解いた日（月.日） */
export function StampMark({ genre, date }: { genre: GenreId; date?: string }) {
  const id = useId();
  const md = date ? `${date.slice(5, 7)}.${date.slice(8, 10)}` : '';
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21.5" fill="none" stroke="currentColor" stroke-width="2" />
      <circle cx="24" cy="24" r="14.6" fill="none" stroke="currentColor" stroke-width="1" />
      <path id={id} d="M6.4 24a17.6 17.6 0 0 1 35.2 0" fill="none" />
      {md && (
        <text fill="currentColor" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="5.6" letter-spacing="0.8" text-anchor="middle">
          <textPath href={`#${id}`} startOffset="50%">{md}</textPath>
        </text>
      )}
      <circle cx="6.6" cy="27.5" r="1" fill="currentColor" />
      <circle cx="41.4" cy="27.5" r="1" fill="currentColor" />
      <g transform="translate(24 25.5) scale(0.7) translate(-24 -24)">
        <GenreMotif genre={genre} />
      </g>
    </svg>
  );
}
