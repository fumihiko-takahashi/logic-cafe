// 旅の消印。アプリのアイコンと同じ形で、今いる街の写真や見出しに押す（飾りなので読み上げない）
import { useId } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { CUP, MARK, STAMP, cupTransform } from './postmarkShapes';

/** カップ。線は currentColor、中は --pm-cup（指定がなければ透明） */
const Cup = ({ scale }: { scale: number }) => (
  <g transform={cupTransform(scale)}>
    <path d={CUP.body} fill="var(--pm-cup, transparent)" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" />
    <path d={CUP.handle} fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" />
    <path d={CUP.steam} fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" />
  </g>
);

/** 丸い消印。top は上の弧に入れる文字（街の名前など） */
export function Postmark({ top, bottom = 'LOGIC CAFE', class: cls }: { top: string; bottom?: string; class?: string }) {
  const id = useId();
  const size = top.length > 9 ? 3.9 : 4.6;
  return (
    <svg class={cls} viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle cx="32" cy="32" r={STAMP.outer} stroke-width="2.6" />
        <circle cx="32" cy="32" r={STAMP.inner} stroke-width="1.4" />
      </g>
      <path id={`${id}t`} d={STAMP.topArc} fill="none" />
      <path id={`${id}b`} d={STAMP.bottomArc} fill="none" />
      <g fill="currentColor" font-family="Georgia, 'Times New Roman', serif" font-weight="700" text-anchor="middle">
        <text font-size={size} letter-spacing="1.2"><textPath href={`#${id}t`} startOffset="50%">{top}</textPath></text>
        <text font-size="3.6" letter-spacing="1.3"><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
      </g>
      {STAMP.dots.map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.2" fill="currentColor" />)}
      <Cup scale={STAMP.cupScale} />
    </svg>
  );
}

const LOGO_CUP_STYLE: CSSProperties = { color: 'var(--ink)', '--pm-cup': 'var(--surface)' };

/** ヘッダー用の小さな印（文字なし。小さくてもつぶれない形）。mono は色の付いた帯の上で使う 1 色版 */
export function PostmarkLogo({ mono = false }: { mono?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" stroke={mono ? 'currentColor' : 'var(--stamp)'}>
        <circle cx="32" cy="32" r={MARK.outer} stroke-width={MARK.outerWidth} />
        <circle cx="32" cy="32" r={MARK.inner} stroke-width={MARK.innerWidth} />
      </g>
      {mono ? <Cup scale={MARK.cupScale} /> : <g style={LOGO_CUP_STYLE}><Cup scale={MARK.cupScale} /></g>}
    </svg>
  );
}
