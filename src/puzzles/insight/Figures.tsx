import { DIGIT_SEGS, type Seg } from './matchsticks';

export type Figure =
  | { type: 'grid'; n: number }
  | { type: 'dots'; n: number }
  | { type: 'triangle' }
  | { type: 'match'; expr: string }
  | { type: 'clock'; h: number; m: number };

const pen = { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function Grid({ n }: { n: number }) {
  const s = 180 / n;
  return (
    <svg viewBox="-10 -10 200 200" class="figure" role="img" aria-label={`${n}×${n} のマス目`}>
      {Array.from({ length: n + 1 }, (_, i) => (
        <g key={i}>
          <line x1={0} y1={i * s} x2={180} y2={i * s} {...pen} />
          <line x1={i * s} y1={0} x2={i * s} y2={180} {...pen} />
        </g>
      ))}
    </svg>
  );
}

/** 等間隔に並んだ点（n×n） */
function Dots({ n }: { n: number }) {
  const s = 180 / (n - 1);
  return (
    <svg viewBox="-14 -14 208 208" class="figure" role="img" aria-label={`縦横 ${n} 個ずつ並んだ点`}>
      {Array.from({ length: n * n }, (_, i) => (
        <circle key={i} cx={(i % n) * s} cy={Math.floor(i / n) * s} r="4.5" fill="var(--ink)" />
      ))}
    </svg>
  );
}

function Triangle() {
  // 頂点 (100,10)、底辺 y=180。底辺を 3 等分する 2 本の線と、y=110 の平行線
  const ax = 100, ay = 10, by = 180, l = 10, r = 190;
  const at = (x: number, y: number) => ax + ((x - ax) * (y - ay)) / (by - ay);
  const hy = 110;
  return (
    <svg viewBox="0 0 200 190" class="figure" role="img" aria-label="線を引いた三角形">
      <path d={`M${ax} ${ay}L${l} ${by}L${r} ${by}Z`} {...pen} />
      <line x1={ax} y1={ay} x2={70} y2={by} {...pen} />
      <line x1={ax} y1={ay} x2={130} y2={by} {...pen} />
      <line x1={at(l, hy)} y1={hy} x2={at(r, hy)} y2={hy} {...pen} />
    </svg>
  );
}

function Clock({ h, m }: { h: number; m: number }) {
  const ang = (deg: number, len: number) => [100 + len * Math.sin((deg * Math.PI) / 180), 100 - len * Math.cos((deg * Math.PI) / 180)];
  const [hx, hy] = ang((h % 12) * 30 + m * 0.5, 45);
  const [mx, my] = ang(m * 6, 68);
  return (
    <svg viewBox="0 0 200 200" class="figure" role="img" aria-label={`${h} 時 ${m} 分を指す時計`}>
      <circle cx="100" cy="100" r="88" fill="var(--surface)" stroke="var(--ink)" stroke-width="2" />
      {Array.from({ length: 12 }, (_, i) => {
        const [x1, y1] = ang(i * 30, 80);
        const [x2, y2] = ang(i * 30, i % 3 === 0 ? 68 : 74);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" stroke-width={i % 3 === 0 ? 2.4 : 1.2} />;
      })}
      <line x1="100" y1="100" x2={hx} y2={hy} stroke="var(--ink)" stroke-width="5" stroke-linecap="round" />
      <line x1="100" y1="100" x2={mx} y2={my} stroke="var(--accent)" stroke-width="3" stroke-linecap="round" />
      <circle cx="100" cy="100" r="4" fill="var(--ink)" />
    </svg>
  );
}

// マッチ棒 1 本の位置（数字 1 文字は幅 40・高さ 70 の枠）
export const SEG_POS: Record<Seg, [number, number, number, number]> = {
  a: [6, 3, 34, 3], b: [37, 6, 37, 32], c: [37, 38, 37, 64], d: [6, 67, 34, 67], e: [3, 38, 3, 64], f: [3, 6, 3, 32], g: [6, 35, 34, 35],
};

function Stick({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--match, #D9B98C)" stroke-width="5" stroke-linecap="round" />
      <circle cx={x1 < x2 || y1 < y2 ? x1 : x2} cy={x1 < x2 || y1 < y2 ? y1 : y2} r="3.6" fill="var(--match-head, #B5523B)" />
    </g>
  );
}

function Match({ expr }: { expr: string }) {
  const w = 52;
  return (
    <svg viewBox={`-6 -6 ${expr.length * w + 6} 82`} class="figure wide" role="img" aria-label={`マッチ棒の式 ${expr}`}>
      {[...expr].map((ch, i) => (
        <g key={i} transform={`translate(${i * w} 0)`}>
          {ch in DIGIT_SEGS &&
            DIGIT_SEGS[ch].map((s) => {
              const [x1, y1, x2, y2] = SEG_POS[s];
              return <Stick key={s} x1={x1} y1={y1} x2={x2} y2={y2} />;
            })}
          {(ch === '+' || ch === '-') && <Stick x1={6} y1={35} x2={34} y2={35} />}
          {ch === '+' && <Stick x1={20} y1={21} x2={20} y2={49} />}
          {ch === '=' && (
            <>
              <Stick x1={6} y1={27} x2={34} y2={27} />
              <Stick x1={6} y1={43} x2={34} y2={43} />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

export function FigureView({ f }: { f: Figure }) {
  switch (f.type) {
    case 'grid': return <Grid n={f.n} />;
    case 'dots': return <Dots n={f.n} />;
    case 'triangle': return <Triangle />;
    case 'clock': return <Clock h={f.h} m={f.m} />;
    case 'match': return <Match expr={f.expr} />;
  }
}
