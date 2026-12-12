// 図の上に、指やマウスで自由に書きこめるようにする（数えた正方形に印をつける、など）。
// 書いた線は図の幅を 1000 とした座標で保存するので、画面の幅が変わっても位置がずれない。
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { StepIcon } from '../../components/icons';

const MAX = 300;

export function Sketch({ memo, onChange, disabled, children }: { memo: string[]; onChange: (next: string[]) => void; disabled: boolean; children: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(1); // 高さ ÷ 幅
  const [ink, setInk] = useState<number[][] | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => el.clientWidth && setRatio(el.clientHeight / el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const at = (ev: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const k = 1000 / r.width;
    return [Math.round((ev.clientX - r.left) * k), Math.round((ev.clientY - r.top) * k)];
  };
  const path = (pts: number[][]) => 'M' + pts.map((p) => p.join(' ')).join('L');

  const onDown = (ev: PointerEvent) => {
    if (disabled || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    setInk([at(ev)]);
  };
  const onMove = (ev: PointerEvent) => {
    if (!ink) return;
    const p = at(ev), last = ink[ink.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 6) setInk([...ink, p]);
  };
  const onUp = () => {
    if (!ink) return;
    // 点のように短い線も、印として残す
    const pts = ink.length === 1 ? [ink[0], [ink[0][0] + 1, ink[0][1]]] : ink;
    setInk(null);
    if (memo.length < MAX) onChange([...memo, path(pts)]);
  };

  return (
    <div class="sketch">
      <div class={`sketch-box${disabled ? '' : ' on'}`} ref={box}>
        {children}
        <svg
          class="sketch-ink"
          viewBox={`0 0 1000 ${Math.round(1000 * ratio)}`}
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setInk(null)}
        >
          {memo.map((d, i) => <path key={i} d={d} />)}
          {ink && <path d={path(ink)} />}
        </svg>
      </div>
      {!disabled && (
        <div class="sketch-tools">
          <span>図には、指で書きこめます。</span>
          {memo.length > 0 && (
            <>
              <button class="link-btn" onClick={() => onChange(memo.slice(0, -1))}><StepIcon /> 1 本消す</button>
              <button class="link-btn" onClick={() => onChange([])}>全部消す</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
