import { useRef, useState } from 'preact/hooks';
import type { Stamp } from '../progress/rules';
import { StampCardView } from './parts';
import { formatJaDate } from '../lib/date';

/**
 * 埋まったスタンプカードを重ねて置く束。
 * 右にスライドすると、上（新しい方）のカードから順に右へずれていき、下の古いカードが見える。
 * 左にスライドすると戻る。
 */
export function StampDeck({ cards }: { cards: Stamp[][] }) {
  // 新しい順。0 番が一番上
  const deck = [...cards].reverse();
  const last = deck.length - 1;
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState<number | null>(null); // ドラッグ中の位置（小数）
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number; id: number; locked: boolean | null } | null>(null);

  const pos = drag ?? index;
  const go = (i: number) => setIndex(Math.max(0, Math.min(last, i)));

  const width = () => ref.current?.offsetWidth || 320;

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || last === 0) return;
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, locked: null };
  };
  const onMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.locked === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      s.locked = Math.abs(dx) > Math.abs(dy);
      if (!s.locked) { start.current = null; return; }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    let p = index + dx / (width() * 0.8);
    // 端では少しだけ引っぱれる
    if (p < 0) p = p / 4;
    if (p > last) p = last + (p - last) / 4;
    setDrag(p);
  };
  const onUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId || drag === null) { setDrag(null); return; }
    const dx = e.clientX - s.x;
    const v = dx / Math.max(1, performance.now() - s.t); // px/ms
    let next = Math.round(drag);
    if (Math.abs(v) > 0.4 && next === index) next = index + Math.sign(dx);
    setDrag(null);
    go(next);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { go(index + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { go(index - 1); e.preventDefault(); }
  };

  const active = deck[index];
  const number = (i: number) => deck.length - i;

  return (
    <div class="stampdeck">
      <div
        ref={ref}
        class={`deck${drag !== null ? ' dragging' : ''}`}
        tabIndex={0}
        role="group"
        aria-roledescription="カードの束"
        aria-label={`埋まったスタンプカード ${deck.length} 枚。左右の矢印キーでめくれます`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        {deck.map((c, i) => {
          const t = Math.max(0, Math.min(1, pos - i)); // 右にずれた量（0〜1）
          const depth = Math.max(0, i - pos); // まだ下に重なっている深さ
          const d = Math.min(depth, 3);
          const style = {
            zIndex: deck.length - i,
            transform:
              `translateX(calc(${t} * (100% + 32px))) rotate(${t * 6}deg) ` +
              `translateY(${d * 9}px) scale(${1 - d * 0.035})`,
            opacity: depth > 3 ? 0 : 1,
          };
          return (
            <div
              key={number(i)}
              class="deck-card"
              style={style}
              aria-hidden={i !== index}
            >
              <StampCardView stamps={c} number={number(i)} />
            </div>
          );
        })}
      </div>
      <div class="deck-nav">
        <button class="btn ghost" onClick={() => go(index - 1)} disabled={index === 0} aria-label="新しいカードへ">
          ‹
        </button>
        <p class="deck-caption" aria-live="polite">
          <span class="deck-no">{number(index)} 枚目</span>
          {formatJaDate(active[0].date)} 〜 {formatJaDate(active[active.length - 1].date)}
        </p>
        <button class="btn ghost" onClick={() => go(index + 1)} disabled={index === last} aria-label="古いカードへ">
          ›
        </button>
      </div>
      {last > 0 && <p class="deck-hint">右にスライドすると、前のカードが見られます</p>}
    </div>
  );
}
