import { useEffect, useRef, useState } from 'preact/hooks';
import type { Stamp } from '../progress/rules';
import { StampCardView } from './parts';
import { formatJaDate } from '../lib/date';

/**
 * スタンプカードの束。一番上が今のカードで、その下に埋まったカードが新しい順に重なる。
 * 左にスライドすると、上のカードから順に左へずれていき、下の古いカードが見える。
 * 右にスライドすると戻る。勢いよく払うと、慣性で何枚もめくれる。
 */
export function StampDeck({ current, filled }: { current: Stamp[]; filled: Stamp[][] }) {
  // 新しい順。0 番が一番上（今のカード）
  const deck = [current, ...[...filled].reverse()];
  const last = deck.length - 1;
  // pos はめくった枚数（小数）。指で動かしている間と、慣性で流れている間は毎フレーム書き換える
  const [pos, setPos] = useState(0);
  const [moving, setMoving] = useState(false);
  const posRef = useRef(0);
  const anim = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number; from: number; locked: boolean | null } | null>(null);
  const samples = useRef<{ x: number; t: number }[]>([]);

  const setP = (p: number) => { posRef.current = p; setPos(p); };
  const index = Math.max(0, Math.min(last, Math.round(pos)));
  const width = () => (ref.current?.offsetWidth || 320) * 0.8; // カード 1 枚ぶんの指の移動量
  const clamp = (i: number) => Math.max(0, Math.min(last, i));
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const stop = () => { cancelAnimationFrame(anim.current); anim.current = 0; };
  useEffect(() => stop, []);

  /** to まで流す。離れているほど長く、終わりはゆっくり止まる */
  const animateTo = (to: number) => {
    stop();
    const from = posRef.current;
    const dist = Math.abs(to - from);
    if (dist < 0.001 || reduced()) { setP(to); setMoving(false); return; }
    const dur = Math.min(1800, 260 + 170 * Math.sqrt(dist) * Math.min(dist, 3));
    const t0 = performance.now();
    setMoving(true);
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setP(from + (to - from) * e);
      if (k < 1) anim.current = requestAnimationFrame(step);
      else { anim.current = 0; setMoving(false); }
    };
    anim.current = requestAnimationFrame(step);
  };
  const go = (i: number) => animateTo(clamp(i));

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || last === 0) return;
    stop();
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, from: posRef.current, locked: null };
    samples.current = [{ x: e.clientX, t: performance.now() }];
  };
  const onMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.locked === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      s.locked = Math.abs(dx) > Math.abs(dy);
      if (!s.locked) { start.current = null; if (anim.current === 0) go(Math.round(posRef.current)); return; }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setMoving(true);
    }
    const now = performance.now();
    samples.current.push({ x: e.clientX, t: now });
    while (samples.current.length > 2 && now - samples.current[0].t > 100) samples.current.shift();
    // 左に動かすと次（古い方）のカードへ
    let p = s.from - dx / width();
    // 端では少しだけ引っぱれる
    if (p < 0) p = p / 4;
    if (p > last) p = last + (p - last) / 4;
    setP(p);
  };
  const onUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    if (!s.locked) { if (s.locked === null) go(Math.round(posRef.current)); return; }
    // 直前 100ms の指の速さ（カード枚数 / ms）。左向きが正
    const a = samples.current[0];
    const dt = Math.max(1, performance.now() - a.t);
    const v = -(e.clientX - a.x) / dt / width();
    // 慣性：速さに比例して先まで流れる（指を止めてから離したら流れない）
    const fresh = performance.now() - samples.current[samples.current.length - 1].t < 60;
    const glide = fresh ? v * 600 : 0;
    let target = Math.round(posRef.current + glide);
    // 軽く払っただけでも 1 枚は動かす
    if (fresh && Math.abs(v) > 0.0012 && target === Math.round(s.from)) target = Math.round(s.from) + Math.sign(v);
    go(target);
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
        class={`deck${moving ? ' dragging' : ''}${last === 0 ? ' single' : ''}`}
        tabIndex={last > 0 ? 0 : undefined}
        role="group"
        aria-roledescription="カードの束"
        aria-label={last > 0 ? `スタンプカード ${deck.length} 枚。左右の矢印キーで、埋まったカードをめくれます` : 'スタンプカード'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        {deck.map((c, i) => {
          const t = Math.max(0, Math.min(1, pos - i)); // 左にずれた量（0〜1）
          const depth = Math.max(0, i - pos); // まだ下に重なっている深さ
          const d = Math.min(depth, 3);
          const style = {
            zIndex: deck.length - i,
            transform:
              `translateX(calc(${-t} * (100% + 32px))) rotate(${-t * 6}deg) ` +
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
      {last > 0 && <div class="deck-nav">
        <button class="btn ghost" onClick={() => go(index - 1)} disabled={index === 0} aria-label="新しいカードへ">
          ‹
        </button>
        <p class="deck-caption" aria-live="polite">
          <span class="deck-no">{number(index)} 枚目{index === 0 ? '（今のカード）' : ''}</span>
          {active.length ? `${formatJaDate(active[0].date)} 〜 ${index === 0 ? '' : formatJaDate(active[active.length - 1].date)}` : 'まだスタンプはありません'}
        </p>
        <button class="btn ghost" onClick={() => go(index + 1)} disabled={index === last} aria-label="古いカードへ">
          ›
        </button>
      </div>}
      {/* めくった後も場所は残す（下の内容が動かないように） */}
      {last > 0 && <p class={`deck-hint${index === 0 ? '' : ' off'}`} aria-hidden={index !== 0}>左にスライドすると、埋まったカードが見られます</p>}
    </div>
  );
}
