// 旅の消印。アプリのアイコンと同じ形で、今いる街の写真や見出しに押す（飾りなので読み上げない）
import { useId } from 'preact/hooks';

const CUP = (
  <g>
    <path d="M14 26h30v8c0 10-7 16-15 16s-15-6-15-16z" fill="var(--pm-cup, transparent)" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" />
    <path d="M44 30c8 0 8 12-1 12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" />
    <path d="M24 20c-3-4 3-6 0-10M34 20c-3-4 3-6 0-10" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" />
  </g>
);

/** 丸い消印。top は上の弧に入れる文字（街の名前など）。waves で左側に波線の消印を付ける */
export function Postmark({ top, bottom = 'LOGIC CAFE', waves = false, class: cls }: { top: string; bottom?: string; waves?: boolean; class?: string }) {
  const id = useId();
  const size = top.length > 9 ? 3.9 : 4.6;
  return (
    <svg class={cls} viewBox={waves ? '-48 0 112 64' : '0 0 64 64'} aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle cx="32" cy="32" r="25" stroke-width="2.6" />
        <circle cx="32" cy="32" r="17" stroke-width="1.4" />
      </g>
      <path id={`${id}t`} d="M11.8 32a20.2 20.2 0 0 1 40.4 0" fill="none" />
      <path id={`${id}b`} d="M9.2 32a22.8 22.8 0 0 0 45.6 0" fill="none" />
      <g fill="currentColor" font-family="Georgia, 'Times New Roman', serif" font-weight="700" text-anchor="middle">
        <text font-size={size} letter-spacing="1.2"><textPath href={`#${id}t`} startOffset="50%">{top}</textPath></text>
        <text font-size="3.6" letter-spacing="1.3"><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
      </g>
      <circle cx="14.5" cy="38" r="1.2" fill="currentColor" />
      <circle cx="49.5" cy="38" r="1.2" fill="currentColor" />
      <g transform="translate(32 35) scale(.46) translate(-31 -34)">{CUP}</g>
      {waves && (
        <path d="M-44 22q6-4 12 0t12 0 12 0 12 0M-44 32q6-4 12 0t12 0 12 0 12 0M-44 42q6-4 12 0t12 0 12 0 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      )}
    </svg>
  );
}

/** ヘッダー用の小さな印（文字なし。小さくてもつぶれない形） */
export function PostmarkLogo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" class="pm-logo">
      <g fill="none" stroke="var(--stamp)">
        <circle cx="32" cy="32" r="28" stroke-width="3.6" />
        <circle cx="32" cy="32" r="21.5" stroke-width="2" />
      </g>
      <g transform="translate(32 35) scale(.62) translate(-31 -34)" style={{ color: 'var(--ink)', ['--pm-cup' as string]: 'var(--surface)' }}>{CUP}</g>
    </svg>
  );
}
