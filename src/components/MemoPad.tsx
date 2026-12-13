// 考えながら書きこめる、手書きのメモ帳。どのパズルのプレイ画面からも開ける。
// スマートフォンでは画面の下半分に、広い画面では右側に出す。盤面を見ながら書けるように、画面全体はふさがない。
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { loadMemo, saveMemo } from '../store/memo';
import { StepIcon } from './icons';

type Tool = 'pen' | 'eraser';
const MAX = 600;
const path = (pts: number[][]) => 'M' + pts.map((p) => p.join(' ')).join('L');
const pointsOf = (d: string) => {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const out: number[][] = [];
  for (let k = 0; k + 1 < n.length; k += 2) out.push([n[k], n[k + 1]]);
  return out;
};

/** solved：解き終えた問題。メモはもう保存しない（画面に出ている分は、閉じるまで見られる） */
export function MemoPad({ id, open, solved, onClose }: { id: string; open: boolean; solved: boolean; onClose: () => void }) {
  const [strokes, setStrokes] = useState<string[]>(() => loadMemo(id));
  const [past, setPast] = useState<string[][]>([]);
  const [tool, setTool] = useState<Tool>('pen');
  const [ink, setInk] = useState<number[][] | null>(null);
  const [ratio, setRatio] = useState(1);
  const paper = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const erasing = useRef<{ before: string[]; now: string[] } | null>(null);
  // 開くときは下からスッと出し、閉じるときは下へ引っこめてから消す
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      setLeaving(false);
    } else if (mounted) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) setMounted(false);
      else setLeaving(true);
    }
  }, [open]);

  // ほかの画面から戻ったときなど、問題が変わったら読み直す
  useEffect(() => {
    setStrokes(loadMemo(id));
    setPast([]);
  }, [id]);

  // 開いている間は、ページの下（広い画面では右）に、メモ帳のぶんの余白を空ける
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('memo-open', open);
    if (open) first.current?.focus();
    return () => root.classList.remove('memo-open');
  }, [open]);

  useLayoutEffect(() => {
    if (!mounted) return;
    const el = paper.current!;
    const measure = () => el.clientWidth && setRatio(el.clientHeight / el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  if (!mounted) return null;

  const commit = (next: string[], before: string[] = strokes) => {
    setPast((h) => [...h.slice(-100), before]);
    setStrokes(next);
    if (!solved) saveMemo(id, next);
  };
  const undo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setStrokes(prev);
    if (!solved) saveMemo(id, prev);
  };

  const at = (ev: PointerEvent) => {
    const r = paper.current!.getBoundingClientRect();
    const k = 1000 / r.width;
    return [Math.round((ev.clientX - r.left) * k), Math.round((ev.clientY - r.top) * k)];
  };
  /** 消しゴムが触れた線を取り除く */
  const eraseAt = (p: number[]) => {
    const e = erasing.current!;
    const keep = e.now.filter((d) => !pointsOf(d).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 22));
    if (keep.length !== e.now.length) {
      e.now = keep;
      setStrokes(keep);
    }
  };

  const onDown = (ev: PointerEvent) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    const p = at(ev);
    // ペンのお尻（消しゴム側）や、ペンタブレットの消しゴムボタンでも消せる
    if (tool === 'eraser' || ev.buttons === 32) {
      erasing.current = { before: strokes, now: strokes };
      eraseAt(p);
    } else setInk([p]);
  };
  const onMove = (ev: PointerEvent) => {
    const p = at(ev);
    if (erasing.current) return eraseAt(p);
    if (!ink) return;
    const last = ink[ink.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 4) setInk([...ink, p]);
  };
  const onUp = () => {
    if (erasing.current) {
      const { before, now } = erasing.current;
      erasing.current = null;
      if (now.length !== before.length) commit(now, before);
      return;
    }
    if (!ink) return;
    const pts = ink.length === 1 ? [ink[0], [ink[0][0] + 1, ink[0][1]]] : ink;
    setInk(null);
    if (strokes.length < MAX) commit([...strokes, path(pts)]);
  };

  return (
    <aside
      class={`memo-pad${leaving ? ' leaving' : ''}`}
      aria-labelledby="memo-title"
      onKeyDown={(ev) => ev.key === 'Escape' && onClose()}
      onAnimationEnd={(ev) => {
        if (ev.target === ev.currentTarget && leaving) {
          setLeaving(false);
          setMounted(false);
        }
      }}
    >
      <div class="memo-bar">
        <h2 id="memo-title" class="sr-only">メモ帳</h2>
        <div class="memo-tools">
          <button ref={first} aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>ペン</button>
          <button aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}>消しゴム</button>
          <button onClick={undo} disabled={!past.length} aria-label="戻す"><StepIcon /></button>
          <button onClick={() => commit([])} disabled={!strokes.length}>全部消す</button>
          <button class="memo-close" onClick={onClose} aria-label="メモ帳を閉じる">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </div>
      </div>
      <div class={`memo-paper${tool === 'eraser' ? ' erasing' : ''}`} ref={paper}>
        <svg
          viewBox={`0 0 1000 ${Math.round(1000 * ratio)}`}
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {strokes.map((d, i) => <path key={i} d={d} />)}
          {ink && <path d={path(ink)} />}
        </svg>
      </div>
      <p class="sr-only">指やペンで自由に書きこめる手書きのメモです。書いたものはこの問題に残ります。</p>
    </aside>
  );
}
