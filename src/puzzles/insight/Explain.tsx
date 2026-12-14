import type { ComponentChildren, VNode } from 'preact';
import { DIGIT_SEGS, type Seg } from './matchsticks';
import { SEG_POS } from './Figures';

/* ひらめき問題の解説用の図（ペン画の線で描く）。色は CSS 変数だけを使う。 */

const pen = { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
const thin = { fill: 'none', stroke: 'var(--sub)', 'stroke-width': 1.3, 'stroke-linecap': 'round' } as const;
const guide = { fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.2, 'stroke-linecap': 'round' } as const;
const hi = { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
const tint = { fill: 'var(--accent)', 'fill-opacity': 0.2 } as const;

type Tone = 'ink' | 'sub' | 'accent' | 'ok';
const TONE: Record<Tone, string> = { ink: 'var(--ink)', sub: 'var(--sub)', accent: 'var(--accent)', ok: 'var(--ok)' };

function T({ x, y, size = 14, tone = 'ink', anchor = 'middle', bold, halo, children }: {
  x: number; y: number; size?: number; tone?: Tone; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; halo?: boolean; children: ComponentChildren;
}) {
  return (
    <text
      x={x}
      y={y}
      font-size={size}
      fill={TONE[tone]}
      text-anchor={anchor}
      font-weight={bold ? 500 : 400}
      {...(halo ? { stroke: 'var(--surface)', 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' } : {})}
    >
      {children}
    </text>
  );
}

function Fig({ w, h, label, children }: { w: number; h: number; label: string; children: ComponentChildren }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} class="xfig" style={{ width: `${w}px` }} role="img" aria-label={label}>
      {children}
    </svg>
  );
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** 12 時の向きを 0 度として時計回りに測る */
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.sin(rad(deg)), cy - r * Math.cos(rad(deg))];
const f1 = (n: number) => Math.round(n * 10) / 10;

/** 数の列。隣どうしを下側の弧でつなぎ、弧の下に注を書く */
function Strip({ values, arcs, unders, q, x = 0, y = 0, cw }: {
  values: (number | string)[]; arcs?: string[]; unders?: string[]; q?: number; x?: number; y?: number; cw: number;
}) {
  const bw = cw - 6;
  return (
    <g transform={`translate(${x} ${y})`}>
      {values.map((v, i) => (
        <g key={i}>
          <rect x={i * cw + 3} y={0} width={bw} height={34} rx={6} fill-opacity={i === q ? 0.18 : 1} {...(i === q ? hi : pen)} stroke-width={i === q ? 2.6 : 1.6} fill={i === q ? 'var(--accent)' : 'var(--surface)'} />
          <T x={i * cw + cw / 2} y={23} size={17} tone={i === q ? 'accent' : 'ink'} bold={i === q}>{v}</T>
          {unders?.[i] && <T x={i * cw + cw / 2} y={52} size={12} tone={i === q ? 'accent' : 'sub'}>{unders[i]}</T>}
        </g>
      ))}
      {arcs?.map((a, i) => {
        const x1 = i * cw + cw / 2 + 6, x2 = (i + 1) * cw + cw / 2 - 6, mid = (x1 + x2) / 2;
        const last = i === arcs.length - 1 && q === values.length - 1;
        return (
          <g key={i}>
            <path d={`M${x1} 38 Q${mid} 62 ${x2} 38`} {...(last ? hi : thin)} stroke-width={last ? 2 : 1.3} />
            <T x={mid} y={64} size={13} tone={last ? 'accent' : 'ink'} bold={last}>{a}</T>
          </g>
        );
      })}
    </g>
  );
}

/* ---------- 01 続く数 ---------- */
function Seq1() {
  return (
    <Fig w={300} h={118} label="数の列 2, 6, 12, 20, 30 の差は 4, 6, 8, 10 と 2 ずつ増え、次の差は 12 で答えは 42">
      <Strip values={[2, 6, 12, 20, 30, 42]} arcs={['+4', '+6', '+8', '+10', '+12']} q={5} cw={50} x={0} y={8} />
      <T x={150} y={100} size={13} tone="sub">差が 2 ずつ増えていきます</T>
      <T x={150} y={116} size={13} tone="sub">1×2, 2×3, 3×4, 4×5, 5×6, 6×7</T>
    </Fig>
  );
}

/* ---------- 11 黒板の数列 ---------- */
function Seq11() {
  return (
    <Fig w={300} h={92} label="数の列 2, 3, 5, 8, 13, 21 は前の 2 つの和で、次は 13 + 21 = 34">
      <Strip values={[2, 3, 5, 8, 13, 21, 34]} unders={['', '', '2+3', '3+5', '5+8', '8+13', '13+21']} q={6} cw={43} x={0} y={8} />
      <T x={150} y={78} size={13} tone="sub">どの数も、前の 2 つの数の和</T>
    </Fig>
  );
}

/* ---------- 02 方眼の中の正方形 ---------- */
function GridPanel({ size, x, y }: { size: 1 | 2 | 3; x: number; y: number }) {
  const c = 24, n = 3, m = n - size + 1;
  const corners: [number, number][] = [];
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) corners.push([i, j]);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={size * c} height={size * c} {...tint} stroke="none" />
      {Array.from({ length: n + 1 }, (_, i) => (
        <g key={i}>
          <line x1={0} y1={i * c} x2={n * c} y2={i * c} {...pen} stroke-width={1.6} />
          <line x1={i * c} y1={0} x2={i * c} y2={n * c} {...pen} stroke-width={1.6} />
        </g>
      ))}
      <rect x={0} y={0} width={size * c} height={size * c} {...hi} />
      {corners.map(([i, j]) => (
        <circle key={`${i}${j}`} cx={i * c} cy={j * c} r={4} fill="var(--accent)" />
      ))}
    </g>
  );
}
function Grid3() {
  const rows: { size: 1 | 2 | 3; label: string; count: string }[] = [
    { size: 1, label: '1×1', count: '3×3 = 9 個' },
    { size: 2, label: '2×2', count: '2×2 = 4 個' },
    { size: 3, label: '3×3', count: '1×1 = 1 個' },
  ];
  return (
    <Fig w={300} h={176} label="3×3 のマス目で、1×1 が 9 個、2×2 が 4 個、3×3 が 1 個。合わせて 14 個">
      {rows.map((r, i) => (
        <g key={r.size}>
          <GridPanel size={r.size} x={14 + i * 98} y={28} />
          <T x={14 + i * 98 + 36} y={18} size={15} bold>{r.label}</T>
          <T x={14 + i * 98 + 36} y={126} size={13}>{r.count}</T>
        </g>
      ))}
      <T x={150} y={146} size={12} tone="sub">点は、正方形の左上の角になれる場所</T>
      <T x={150} y={168} size={15} tone="accent" bold>9 + 4 + 1 = 14 個</T>
    </Fig>
  );
}

/* ---------- 03, 07, 17 マッチ棒 ---------- */
function MatchRow({ expr, on, ghost, y }: { expr: string; on: string[]; ghost?: string[]; y: number }) {
  const w = 52;
  const x0 = (300 - expr.length * w + 12) / 2;
  const stick = (i: number, s: Seg | 'h' | 'v', pos: [number, number, number, number], state: 'plain' | 'move' | 'ghost') => (
    <line
      key={`${i}${s}${state}`}
      x1={pos[0]} y1={pos[1]} x2={pos[2]} y2={pos[3]}
      stroke={state === 'ghost' || state === 'move' ? 'var(--accent)' : 'var(--ink)'}
      stroke-width={state === 'ghost' ? 2.6 : state === 'move' ? 6 : 5}
      stroke-linecap="round"
      stroke-dasharray={state === 'ghost' ? '0.1 6' : undefined}
      opacity={state === 'plain' ? 0.4 : 1}
    />
  );
  const flat: [number, number, number, number] = [6, 35, 34, 35];
  const vert: [number, number, number, number] = [20, 21, 20, 49];
  return (
    <g transform={`translate(${x0} ${y})`}>
      {[...expr].map((ch, i) => (
        <g key={i} transform={`translate(${i * w} 0)`}>
          {DIGIT_SEGS[ch]?.map((s) => stick(i, s, SEG_POS[s], on.includes(`${i}${s}`) ? 'move' : 'plain'))}
          {ch === '+' && <>{stick(i, 'h', flat, 'plain')}{stick(i, 'v', vert, 'plain')}</>}
          {ch === '-' && stick(i, 'h', flat, 'plain')}
          {ch === '=' && <>{stick(i, 'h', [6, 27, 34, 27], 'plain')}{stick(i, 'v', [6, 43, 34, 43], 'plain')}</>}
          {ghost?.filter((g) => g.startsWith(`${i}`)).map((g) => stick(i, g[1] as Seg, SEG_POS[g[1] as Seg], 'ghost'))}
        </g>
      ))}
    </g>
  );
}
function MatchMove({ before, after, on1, on2, ghost, note, label }: {
  before: string; after: string; on1: string[]; on2: string[]; ghost: string[]; note: string; label: string;
}) {
  return (
    <Fig w={300} h={266} label={label}>
      <T x={150} y={16} size={13} tone="sub">もとの式（動かす 1 本が色つき）</T>
      <MatchRow expr={before} on={on1} y={26} />
      <path d="M150 110 V132 M143 125 L150 134 L157 125" {...pen} stroke-width={1.8} />
      <T x={150} y={156} size={13} tone="sub">動かしたあと（点線は、もとの場所）</T>
      <MatchRow expr={after} on={on2} ghost={ghost} y={166} />
      <T x={150} y={260} size={13} tone="accent" bold>{note}</T>
    </Fig>
  );
}
const Match03 = () => (
  <MatchMove before="1+5=9" after="1+5=6" on1={['4b']} on2={['4e']} ghost={['4b']} note="9 の右上の 1 本を、左下へ（9 → 6）" label="マッチ棒の式 1+5=9 で、9 の右上の棒を左下に動かして 6 にし、1+5=6 にする図" />
);
const Match07 = () => (
  <MatchMove before="0+7=9" after="8+1=9" on1={['2a']} on2={['0g']} ghost={['2a']} note="7 の上の 1 本を 0 の中へ（0 → 8、7 → 1）" label="マッチ棒の式 0+7=9 で、7 の上の棒を 0 の真ん中に動かして 8+1=9 にする図" />
);
const Match17 = () => (
  <MatchMove before="2+3=6" after="3+3=6" on1={['0e']} on2={['0c']} ghost={['0e']} note="2 の左下の 1 本を右下へ（2 → 3）" label="マッチ棒の式 2+3=6 で、2 の左下の棒を右下に動かして 3 にし、3+3=6 にする図" />
);

/* ---------- 時計 ---------- */
function Face({ cx, cy, r, hour, min, wedge, wedgeLabel, nums = 'all', spokes, hand = true }: {
  cx: number; cy: number; r: number; hour: number; min: number; wedge?: [number, number]; wedgeLabel?: [string, number];
  nums?: 'all' | number[]; spokes?: boolean; hand?: boolean;
}) {
  const [a, b] = wedge ?? [0, 0];
  const [x1, y1] = polar(cx, cy, r * 0.62, a);
  const [x2, y2] = polar(cx, cy, r * 0.62, b);
  const [hx, hy] = polar(cx, cy, r * 0.45, hour);
  const [mx, my] = polar(cx, cy, r * 0.7, min);
  const showNum = (h: number) => nums === 'all' || nums.includes(h);
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} {...pen} fill="var(--surface)" />
      {spokes && Array.from({ length: 12 }, (_, i) => {
        const [sx, sy] = polar(cx, cy, r - 4, i * 30);
        return <line key={i} x1={cx} y1={cy} x2={sx} y2={sy} {...guide} />;
      })}
      {wedge && <path d={`M${cx} ${cy} L${f1(x1)} ${f1(y1)} A${r * 0.62} ${r * 0.62} 0 ${b - a > 180 ? 1 : 0} 1 ${f1(x2)} ${f1(y2)} Z`} {...tint} stroke="var(--accent)" stroke-width={1.6} />}
      {Array.from({ length: 12 }, (_, i) => {
        const h = i === 0 ? 12 : i;
        const [tx, ty] = polar(cx, cy, r - 9, i * 30);
        const on = typeof nums !== 'string' && showNum(h);
        return showNum(h) ? (
          <T key={i} x={tx} y={ty + 4} size={r > 70 ? 13 : 11} tone={on ? 'ink' : 'sub'} bold={on}>{h}</T>
        ) : null;
      })}
      {hand && <line x1={cx} y1={cy} x2={f1(hx)} y2={f1(hy)} stroke="var(--ink)" stroke-width={5} stroke-linecap="round" />}
      {hand && <line x1={cx} y1={cy} x2={f1(mx)} y2={f1(my)} stroke="var(--accent)" stroke-width={3} stroke-linecap="round" />}
      <circle cx={cx} cy={cy} r={3.5} fill="var(--ink)" />
      {wedgeLabel && (() => {
        const [lx, ly] = polar(cx, cy, r * 0.36, wedgeLabel[1]);
        return <T x={lx} y={ly + 4} size={13} tone="accent" bold halo>{wedgeLabel[0]}</T>;
      })()}
    </g>
  );
}

/* ---------- 04 重なる針 ---------- */
function Clock04() {
  const ov = 90 + 0.5 * (180 / 11);
  return (
    <Fig w={300} h={238} label="3 時ちょうどは長針と短針が 90 度あいていて、1 分に 5.5 度ずつ縮まり、3 時 16 と 11 分の 4 分に重なる">
      <Face cx={64} cy={78} r={56} hour={90} min={0} wedge={[0, 90]} wedgeLabel={['90°', 45]} nums={[12, 3, 6, 9]} />
      <Face cx={236} cy={78} r={56} hour={ov} min={ov} nums={[12, 3, 6, 9]} />
      <path d="M126 78 H174 M167 71 L175 78 L167 85" {...pen} stroke-width={1.8} />
      <T x={64} y={164} size={14} bold>3 時ちょうど</T>
      <T x={236} y={164} size={14} bold>はじめて重なる</T>
      <T x={150} y={192} size={13} tone="sub">長針は 1 分に 6°、短針は 1 分に 0.5°</T>
      <T x={150} y={211} size={13}>差は 1 分に 5.5° ずつ縮む</T>
      <T x={150} y={232} size={15} tone="accent" bold>90 ÷ 5.5 = 16 と 4/11 分</T>
    </Fig>
  );
}

/* ---------- 13 四時の針 ---------- */
function Clock13() {
  return (
    <Fig w={300} h={226} label="4 時ちょうどの時計。目盛り 1 つぶんは 30 度で、12 と 4 のあいだは 4 つ分なので 120 度">
      <Face cx={150} cy={104} r={92} hour={120} min={0} wedge={[0, 120]} wedgeLabel={['120°', 62]} nums={[12, 4]} spokes />
      <T x={150} y={216} size={15} tone="accent" bold>30° × 4 = 120°</T>
    </Fig>
  );
}

/* ---------- 22 重なる針の回数 ---------- */
function Clock22() {
  const x0 = 14, x1 = 286, W = x1 - x0;
  const X = (h: number) => x0 + (h / 24) * W;
  return (
    <Fig w={300} h={140} label="24 時間の目盛りの上に、針が重なる 22 回の時刻を 12/11 時間おきに並べた図">
      <line x1={x0} y1={58} x2={x1} y2={58} {...pen} />
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={X(h)} y1={52} x2={X(h)} y2={64} {...pen} stroke-width={1.6} />
          <T x={X(h)} y={82} size={13} tone="sub">{h} 時</T>
        </g>
      ))}
      {Array.from({ length: 22 }, (_, k) => (
        <circle key={k} cx={X(((k + 1) * 12) / 11)} cy={58} r={3.8} fill="var(--accent)" />
      ))}
      <circle cx={X(0)} cy={58} r={4.2} {...pen} stroke-width={1.8} fill="var(--surface)" />
      <T x={150} y={34} size={13}>点の間隔は 12/11 時間（約 65 分）</T>
      <T x={150} y={112} size={14}>24 ÷ 12/11 = 22 回</T>
      <T x={150} y={134} size={12} tone="sub">○ は数えない 0 時、色つきの点が 22 個</T>
    </Fig>
  );
}

/* ---------- 05 天秤 ---------- */
function Box({ x, y, w, h, lines, tone = 'ink' }: { x: number; y: number; w: number; h: number; lines: string[]; tone?: 'ink' | 'accent' }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} {...(tone === 'accent' ? hi : pen)} stroke-width={tone === 'accent' ? 2.2 : 1.6} fill="var(--surface)" />
      {lines.map((l, i) => (
        <T key={i} x={x + w / 2} y={y + h / 2 + 5 + (i - (lines.length - 1) / 2) * 17} size={13} tone={tone === 'accent' ? 'accent' : 'ink'}>{l}</T>
      ))}
    </g>
  );
}
function Balance05() {
  return (
    <Fig w={300} h={232} label="8 枚を 3 枚、3 枚、2 枚に分け、3 枚と 3 枚をはかる。傾いても、つり合っても、2 回目で偽物が決まる">
      <Box x={30} y={4} w={240} h={34} lines={['8 枚 → 3 枚・3 枚・残り 2 枚に分ける']} />
      <T x={150} y={56} size={12} tone="sub">1 回目：3 枚と 3 枚をはかる</T>
      <path d="M60 40 L66 74 M240 40 L234 74" {...pen} stroke-width={1.6} />
      <Box x={6} y={76} w={134} h={50} lines={['傾いた', '軽い側の 3 枚']} />
      <Box x={160} y={76} w={134} h={50} lines={['つり合った', '残りの 2 枚']} />
      <path d="M73 128 V150 M227 128 V150" {...pen} stroke-width={1.6} />
      <T x={150} y={146} size={12} tone="sub">2 回目</T>
      <Box x={6} y={152} w={134} h={50} lines={['3 枚のうち 1 枚と 1 枚', '（残りは 1 枚）']} />
      <Box x={160} y={152} w={134} h={50} lines={['2 枚を 1 枚ずつ', 'はかる']} />
      <T x={150} y={226} size={14} tone="accent" bold>どちらでも 2 回で決まる</T>
    </Fig>
  );
}

/* ---------- 06 店主と娘 ---------- */
function Bar({ x, y, w, h = 20, tone = 'ink', label }: { x: number; y: number; w: number; h?: number; tone?: 'ink' | 'accent'; label?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} {...(tone === 'accent' ? { fill: 'var(--accent)', 'fill-opacity': 0.22, stroke: 'var(--accent)', 'stroke-width': 1.8 } : { fill: 'var(--surface)', stroke: 'var(--ink)', 'stroke-width': 1.8 })} />
      {label && <T x={x + w / 2} y={y + h / 2 + 4.5} size={12} tone={tone === 'accent' ? 'accent' : 'ink'}>{label}</T>}
    </g>
  );
}
function Age06() {
  const u = 40, x0 = 48; // □ = 40px（= 10 歳）。20 年 = 80px
  return (
    <Fig w={300} h={232} label="線分図。いま店主は娘の 4 倍。20 年後、店主の長さ 4 個ぶんと 20 は、娘の 2 倍の 2 個ぶんと 40 に等しいので、1 個ぶんは 10 歳">
      <T x={6} y={14} size={13} tone="sub" anchor="start">いま</T>
      <T x={x0 - 4} y={39} size={13} anchor="end">娘</T>
      <Bar x={x0} y={24} w={u} label="□" />
      <T x={x0 - 4} y={67} size={13} anchor="end">店主</T>
      <Bar x={x0} y={52} w={u * 4} label="□□□□" />
      <T x={6} y={108} size={13} tone="sub" anchor="start">20 年後（20 歳ぶん = 80）</T>
      <T x={x0 - 4} y={133} size={13} anchor="end">店主</T>
      <Bar x={x0} y={118} w={u * 4} label="□□□□" />
      <Bar x={x0 + u * 4} y={118} w={80} tone="accent" label="20" />
      <T x={x0 - 4} y={161} size={13} anchor="end">娘×2</T>
      <Bar x={x0} y={146} w={u} label="□" />
      <Bar x={x0 + u} y={146} w={80} tone="accent" label="20" />
      <Bar x={x0 + u + 80} y={146} w={u} label="□" />
      <Bar x={x0 + u * 2 + 80} y={146} w={80} tone="accent" label="20" />
      <T x={150} y={196} size={13}>同じ長さなので、□□ = 20</T>
      <T x={150} y={220} size={15} tone="accent" bold>□ = 10、店主は 4 × 10 = 40 歳</T>
    </Fig>
  );
}

/* ---------- 18 姉妹の年齢 ---------- */
function Age18() {
  const u = 80, x0 = 44;
  return (
    <Fig w={300} h={208} label="線分図。5 年前の姉妹の年齢は 2 対 1 で合計 30 なので妹 10、姉 20。いまは妹 15、姉 25">
      <T x={6} y={14} size={13} tone="sub" anchor="start">5 年前（合計 40 − 5×2 = 30）</T>
      <T x={x0 - 4} y={44} size={13} anchor="end">妹</T>
      <Bar x={x0} y={29} w={u} label="10" />
      <T x={x0 - 4} y={74} size={13} anchor="end">姉</T>
      <Bar x={x0} y={59} w={u} label="10" />
      <Bar x={x0 + u} y={59} w={u} label="10" />
      <path d={`M${x0 + u * 2 + 8} 29 q8 0 8 8 V${70} q0 8 -8 8`} {...thin} />
      <T x={x0 + u * 2 + 24} y={58} size={13} anchor="start">計 30</T>
      <T x={6} y={118} size={13} tone="sub" anchor="start">いま（5 年たつので、それぞれ + 5）</T>
      <T x={x0 - 4} y={148} size={13} anchor="end">妹</T>
      <Bar x={x0} y={133} w={u} label="10" />
      <Bar x={x0 + u} y={133} w={26} tone="accent" label="5" />
      <T x={x0 - 4} y={178} size={13} anchor="end">姉</T>
      <Bar x={x0} y={163} w={u * 2} label="20" />
      <Bar x={x0 + u * 2} y={163} w={26} tone="accent" label="5" />
      <T x={x0 + u * 2 + 32} y={178} size={14} tone="accent" bold anchor="start">姉 25 歳</T>
      <T x={x0 + u + 32} y={148} size={13} anchor="start">妹 15 歳</T>
    </Fig>
  );
}

/* ---------- 08 三角形を数える ---------- */
function Tri08() {
  const ax = 120, ay = 10, by = 190, l = 20, r = 220, hy = 120;
  const at = (x: number, y: number) => ax + ((x - ax) * (y - ay)) / (by - ay);
  const xs = [l, 80, 160, r];
  return (
    <Fig w={300} h={268} label="頂点から出る 4 本の線から 2 本を選ぶ 6 通りと、底辺の候補 2 本で、三角形は 6 × 2 = 12 個">
      {/* 例：線 2 と線 4、上の底辺 */}
      <path d={`M${ax} ${ay} L${at(xs[3], hy)} ${hy} L${at(xs[1], hy)} ${hy} Z`} {...tint} stroke="none" />
      <path d={`M${ax} ${ay} L${l} ${by} L${r} ${by} Z`} {...pen} />
      <line x1={ax} y1={ay} x2={xs[1]} y2={by} {...pen} />
      <line x1={ax} y1={ay} x2={xs[2]} y2={by} {...pen} />
      <line x1={at(l, hy)} y1={hy} x2={at(r, hy)} y2={hy} {...pen} />
      <path d={`M${ax} ${ay} L${at(xs[3], hy)} ${hy} L${at(xs[1], hy)} ${hy} Z`} {...hi} stroke-width={2.4} />
      {xs.map((x, i) => (
        <T key={i} x={x} y={by + 20} size={14} tone="accent" bold>{`線${i + 1}`}</T>
      ))}
      <T x={262} y={hy + 5} size={13} tone="sub" anchor="middle">上の底辺</T>
      <T x={262} y={by + 5} size={13} tone="sub" anchor="middle">下の底辺</T>
      <T x={150} y={by + 66} size={15} tone="accent" bold>線の選び方 6 通り × 底辺 2 通り = 12 個</T>
      <T x={150} y={by + 40} size={12} tone="sub">色つきは「線 2・線 4・上の底辺」でできる三角形</T>
    </Fig>
  );
}

/* ---------- 09 百個のランプ ---------- */
function Lamps09() {
  return (
    <Fig w={300} h={254} label="12 の約数は 1×12、2×6、3×4 の組で 6 個。36 は 6×6 が重なるので 9 個で奇数。平方数は 100 までに 10 個">
      <T x={80} y={18} size={14} bold>12 の約数</T>
      {['1 × 12', '2 × 6', '3 × 4'].map((s, i) => (
        <T key={s} x={80} y={42 + i * 22} size={14}>{s}</T>
      ))}
      <T x={80} y={118} size={13} tone="sub">6 個（組になる）</T>
      <T x={218} y={18} size={14} bold>36 の約数</T>
      {['1 × 36', '2 × 18', '3 × 12', '4 × 9', '6 × 6'].map((s, i) => (
        <T key={s} x={218} y={42 + i * 22} size={14} tone={i === 4 ? 'accent' : 'ink'} bold={i === 4}>{s}</T>
      ))}
      <T x={218} y={160} size={13} tone="accent">9 個（6 が 1 つ余る）</T>
      <line x1={150} y1={8} x2={150} y2={166} {...guide} />
      <T x={150} y={190} size={13} tone="sub">約数が奇数個 ＝ 平方数</T>
      {[1, 4, 9, 16, 25, 36, 49, 64, 81, 100].map((n, i) => (
        <g key={n}>
          <rect x={14 + i * 28} y={200} width={26} height={22} rx={4} {...hi} stroke-width={1.5} fill="var(--surface)" />
          <T x={14 + i * 28 + 13} y={216} size={n >= 100 ? 10 : 12} tone="ink">{n}</T>
        </g>
      ))}
      <T x={150} y={246} size={14} tone="accent" bold>平方数 10 個が点灯</T>
    </Fig>
  );
}

/* ---------- 12 握手 ---------- */
function Hand12() {
  const cx = 150, cy = 98, R = 78;
  const pts = Array.from({ length: 6 }, (_, i) => polar(cx, cy, R, i * 60));
  const lines: VNode[] = [];
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++)
      lines.push(<line key={`${i}-${j}`} x1={f1(pts[i][0])} y1={f1(pts[i][1])} x2={f1(pts[j][0])} y2={f1(pts[j][1])} {...(i === 0 ? hi : thin)} stroke-width={i === 0 ? 2.6 : 1.3} />);
  return (
    <Fig w={300} h={216} label="6 人を円のまわりの点で表し、全員を結ぶと線は 15 本。ひとりぶんの 5 本が色つき">
      {lines}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={f1(x)} cy={f1(y)} r={6} {...pen} stroke-width={1.8} fill={i === 0 ? 'var(--accent)' : 'var(--surface)'} />
      ))}
      <T x={150} y={202} size={15} tone="accent" bold>6 × 5 ÷ 2 = 15 回</T>
    </Fig>
  );
}

/* ---------- 14 ドリッパー ---------- */
function Dripper14() {
  const x0 = 54, cw = 56, ch = 26, y0 = 30;
  return (
    <Fig w={300} h={240} label="6 台が 4 分で 6 杯ずつ、4 回繰り返して 24 杯。16 分かかる">
      {['4 分', '8 分', '12 分', '16 分'].map((t, i) => (
        <T key={t} x={x0 + i * cw + cw / 2} y={20} size={13} tone={i === 3 ? 'accent' : 'sub'} bold={i === 3}>{t}</T>
      ))}
      {Array.from({ length: 6 }, (_, r) => (
        <g key={r}>
          <T x={x0 - 8} y={y0 + r * (ch + 4) + 18} size={13} anchor="end">{`${r + 1} 台目`}</T>
          {Array.from({ length: 4 }, (_, c) => (
            <g key={c}>
              <rect x={x0 + c * cw + 2} y={y0 + r * (ch + 4)} width={cw - 4} height={ch} rx={5} {...(c === 3 ? hi : pen)} stroke-width={c === 3 ? 2 : 1.4} fill="var(--surface)" />
              <T x={x0 + c * cw + cw / 2} y={y0 + r * (ch + 4) + 18} size={12} tone={c === 3 ? 'accent' : 'ink'}>1 杯</T>
            </g>
          ))}
        </g>
      ))}
      <T x={150} y={228} size={14} tone="accent" bold>6 杯 × 4 回 = 24 杯、4 分 × 4 = 16 分</T>
    </Fig>
  );
}

/* ---------- 15 曜日 ---------- */
function Cal15() {
  const dates = [5, 12, 19, 26];
  const cw = 52, gap = 24, x0 = 8;
  return (
    <Fig w={300} h={130} label="5 日、12 日、19 日、26 日は 7 日ずつ離れていて、どれも水曜日">
      {dates.map((d, i) => {
        const x = x0 + i * (cw + gap);
        return (
          <g key={d}>
            <rect x={x} y={24} width={cw} height={56} rx={8} {...(i === 3 ? hi : pen)} stroke-width={i === 3 ? 2.4 : 1.6} fill="var(--surface)" />
            <T x={x + cw / 2} y={50} size={18} tone={i === 3 ? 'accent' : 'ink'} bold>{d}</T>
            <T x={x + cw / 2} y={70} size={13} tone={i === 3 ? 'accent' : 'ink'}>水</T>
            {i < 3 && (
              <>
                <path d={`M${x + cw + 3} 52 H${x + cw + gap - 3} M${x + cw + gap - 9} 46 L${x + cw + gap - 3} 52 L${x + cw + gap - 9} 58`} {...thin} />
                <T x={x + cw + gap / 2} y={40} size={12} tone="sub">+7</T>
              </>
            )}
          </g>
        );
      })}
      <T x={150} y={112} size={14} tone="accent" bold>21 日後 = ちょうど 3 週間後</T>
    </Fig>
  );
}

/* ---------- 16, 28 道順 ---------- */
function paths(nx: number, ny: number, blocked?: [number, number]) {
  const g: number[][] = [];
  for (let j = 0; j <= ny; j++) {
    g[j] = [];
    for (let i = 0; i <= nx; i++) {
      if (blocked && blocked[0] === i && blocked[1] === j) g[j][i] = 0;
      else if (i === 0 && j === 0) g[j][i] = 1;
      else g[j][i] = (i > 0 ? g[j][i - 1] : 0) + (j > 0 ? g[j - 1][i] : 0);
    }
  }
  return g;
}
export const routeCount = (nx: number, ny: number, blocked?: [number, number]) => paths(nx, ny, blocked)[ny][nx];

function Lattice({ nx, ny, s, blocked, label, foot }: { nx: number; ny: number; s: number; blocked?: [number, number]; label: string; foot: string }) {
  const g = paths(nx, ny, blocked);
  const ox = (300 - nx * s) / 2, top = 34, oy = top + ny * s;
  const X = (i: number) => ox + i * s, Y = (j: number) => oy - j * s;
  return (
    <Fig w={300} h={oy + 62} label={label}>
      {Array.from({ length: ny + 1 }, (_, j) => <line key={`h${j}`} x1={X(0)} y1={Y(j)} x2={X(nx)} y2={Y(j)} {...pen} stroke-width={1.5} />)}
      {Array.from({ length: nx + 1 }, (_, i) => <line key={`v${i}`} x1={X(i)} y1={Y(0)} x2={X(i)} y2={Y(ny)} {...pen} stroke-width={1.5} />)}
      {g.map((row, j) =>
        row.map((n, i) => {
          const isB = blocked && blocked[0] === i && blocked[1] === j;
          const goal = i === nx && j === ny;
          return (
            <g key={`${i}-${j}`}>
              <circle cx={X(i)} cy={Y(j)} r={13} {...(goal ? hi : isB ? hi : pen)} stroke-width={goal || isB ? 2.4 : 1.2} stroke-opacity={goal || isB ? 1 : 0.5} fill="var(--surface)" />
              {isB ? (
                <path d={`M${X(i) - 6} ${Y(j) - 6} l12 12 M${X(i) + 6} ${Y(j) - 6} l-12 12`} {...hi} />
              ) : (
                <T x={X(i)} y={Y(j) + 5} size={14} tone={goal ? 'accent' : 'ink'} bold={goal}>{n}</T>
              )}
            </g>
          );
        }),
      )}
      <T x={X(0)} y={oy + 34} size={13} tone="sub">家</T>
      <T x={X(nx)} y={Y(ny) - 20} size={13} tone="accent" bold>カフェ</T>
      {blocked && <T x={X(blocked[0]) + s / 2} y={Y(blocked[1]) + s / 2 + 4} size={12} tone="accent">工事中</T>}
      <T x={150} y={oy + 56} size={13} tone="accent" bold>{foot}</T>
    </Fig>
  );
}
const Route16 = () => (
  <Lattice nx={3} ny={2} s={64} label="東 3 区画、北 2 区画の道。各交差点までの道順は、左の数と下の数を足して求め、カフェまでは 10 通り" foot="交差点ごとに、左と下の数を足す" />
);
const Route28 = () => (
  <Lattice nx={4} ny={4} s={54} blocked={[2, 2]} label="東 4 区画、北 4 区画の道。工事中の交差点の数を 0 にして足していくと、カフェまでは 34 通り" foot="工事中の交差点は 0 として足す（70 − 36 = 34）" />
);

/* ---------- 19 パン作り ---------- */
function Work19() {
  const x0 = 18, bw = 44;
  return (
    <Fig w={300} h={200} label="全体を 30 とすると、A さんは 1 時間に 3、B さんは 2 で、合わせて 5。30 を 5 で割って 6 時間">
      <T x={150} y={18} size={13} tone="sub">全体を 30 とおくと</T>
      <T x={150} y={38} size={13}>A は 1 時間に 3（30÷10）、B は 2（30÷15）</T>
      {Array.from({ length: 6 }, (_, k) => (
        <g key={k}>
          <rect x={x0 + k * bw} y={52} width={bw} height={30} {...tint} stroke="var(--accent)" stroke-width={1.6} />
          <rect x={x0 + k * bw} y={82} width={bw} height={20} fill="var(--soft)" stroke="var(--ink)" stroke-width={1.6} />
          <T x={x0 + k * bw + bw / 2} y={72} size={13} tone="accent">{k === 0 ? 'A 3' : '3'}</T>
          <T x={x0 + k * bw + bw / 2} y={97} size={13}>{k === 0 ? 'B 2' : '2'}</T>
          <T x={x0 + k * bw + bw / 2} y={122} size={12} tone="sub">{k + 1} 時間</T>
        </g>
      ))}
      <T x={150} y={150} size={13}>1 時間に 3 + 2 = 5 ずつ進む</T>
      <T x={150} y={176} size={15} tone="accent" bold>30 ÷ 5 = 6 時間</T>
    </Fig>
  );
}

/* ---------- 20 おつりのない支払い ---------- */
function Coins20() {
  const rows = [
    ['0 枚', '0〜4 枚', '5 通り'],
    ['1 枚', '0〜2 枚', '3 通り'],
    ['2 枚', '0 枚', '1 通り'],
  ];
  const cols = [58, 148, 212, 276];
  return (
    <Fig w={300} h={186} label="100 円玉の枚数ごとに、50 円玉の使える枚数を数える。5 通りと 3 通りと 1 通りで合計 9 通り">
      <T x={cols[0]} y={20} size={13} bold>100 円玉</T>
      <T x={cols[1]} y={20} size={13} bold>50 円玉</T>
      <T x={cols[2]} y={20} size={13} bold tone="sub">10 円玉</T>
      <T x={cols[3]} y={20} size={13} bold tone="accent">通り数</T>
      {rows.map((r, i) => (
        <g key={i}>
          <line x1={10} y1={32 + i * 38} x2={290} y2={32 + i * 38} {...guide} />
          <T x={cols[0]} y={58 + i * 38} size={15}>{r[0]}</T>
          <T x={cols[1]} y={58 + i * 38} size={15}>{r[1]}</T>
          <T x={cols[2]} y={58 + i * 38} size={12} tone="sub">残りで払う</T>
          <T x={cols[3]} y={58 + i * 38} size={15} tone="accent" bold>{r[2]}</T>
        </g>
      ))}
      <line x1={10} y1={146} x2={290} y2={146} {...pen} stroke-width={1.5} />
      <T x={150} y={172} size={15} tone="accent" bold>5 + 3 + 1 = 9 通り</T>
    </Fig>
  );
}

/* ---------- 21 水くみ ---------- */
const JUGS: [number, number, string][] = [
  [0, 5, '5 L を満たす'],
  [3, 2, '5 L → 3 L'],
  [0, 2, '3 L を空に'],
  [2, 0, '5 L → 3 L'],
  [2, 5, '5 L を満たす'],
  [3, 4, '5 L → 3 L'],
];
function Jug21() {
  const u = 11;
  return (
    <Fig w={300} h={244} label="3 L と 5 L の容器の水の量を 6 回の操作で追った図。最後に 5 L の容器に 4 L が残る">
      {JUGS.map(([a, b, act], k) => {
        const px = 6 + (k % 3) * 98, py = 4 + Math.floor(k / 3) * 118;
        const last = k === 5;
        return (
          <g key={k}>
            <T x={px + 44} y={py + 14} size={13} tone={last ? 'accent' : 'sub'} bold>{`${k + 1} 回目`}</T>
            {[
              { cap: 3, lv: a, x: px + 10, name: '3 L' },
              { cap: 5, lv: b, x: px + 52, name: '5 L' },
            ].map((j) => (
              <g key={j.name}>
                <rect x={j.x} y={py + 24 + (5 - j.cap) * u + (j.cap - j.lv) * u} width={26} height={j.lv * u} {...tint} fill-opacity={last && j.cap === 5 ? 0.38 : 0.2} />
                <path d={`M${j.x} ${py + 24 + (5 - j.cap) * u} V${py + 24 + 5 * u} H${j.x + 26} V${py + 24 + (5 - j.cap) * u}`} {...pen} stroke-width={1.8} />
                {j.lv > 0 && <T x={j.x + 13} y={py + 24 + 5 * u - 6} size={13} tone={last && j.cap === 5 ? 'accent' : 'ink'} bold={last && j.cap === 5}>{j.lv}</T>}
                <T x={j.x + 13} y={py + 24 + 5 * u + 15} size={11} tone="sub">{j.name}</T>
              </g>
            ))}
            <T x={px + 44} y={py + 24 + 5 * u + 33} size={12} tone={last ? 'accent' : 'ink'}>{act}</T>
          </g>
        );
      })}
    </Fig>
  );
}

/* ---------- 23 庭の長方形 ---------- */
function Rect23() {
  const u = 14, ox = 52, oy = 30, a = 8, b = 6;
  const P = (x: number, y: number): string => `${ox + x * u},${oy + y * u}`;
  const S = (a + b) * u;
  return (
    <Fig w={300} h={306} label="縦と横の和 a+b = 14 を 1 辺とする正方形の中に、斜辺 10 の直角三角形 4 つと 1 辺 10 の正方形が入っている図。196 = 100 + 2ab で ab = 48">
      <rect x={ox} y={oy} width={S} height={S} {...pen} fill="var(--surface)" />
      <polygon points={`${P(a, 0)} ${P(a + b, a)} ${P(b, a + b)} ${P(0, b)}`} {...tint} stroke="var(--accent)" stroke-width={2.4} stroke-linejoin="round" />
      <T x={ox + S / 2} y={oy + S / 2 + 2} size={14} tone="accent" bold>10 × 10</T>
      <T x={ox + S / 2} y={oy + S / 2 + 19} size={13} tone="accent">= 100</T>
      {[[2.4, 2.4], [a + b - 2.3, 2.6], [a + b - 2.5, a + b - 2.2], [2.3, a + b - 2.3]].map(([x, y], i) => (
        <T key={i} x={ox + x * u} y={oy + y * u + 4} size={13}>½ab</T>
      ))}
      <T x={ox + (a * u) / 2} y={oy - 8} size={14} bold>a</T>
      <T x={ox + a * u + (b * u) / 2} y={oy - 8} size={14} bold>b</T>
      <T x={ox - 12} y={oy + (b * u) / 2 + 5} size={14} bold>b</T>
      <T x={ox - 12} y={oy + b * u + (a * u) / 2 + 5} size={14} bold>a</T>
      <T x={150} y={oy + S + 26} size={13}>大きな正方形の 1 辺は a + b = 14</T>
      <T x={150} y={oy + S + 46} size={14}>196 = 100 + 4 ×（½ab）= 100 + 2ab</T>
      <T x={150} y={oy + S + 68} size={15} tone="accent" bold>ab = 48 平方メートル</T>
    </Fig>
  );
}

/* ---------- 24 四人の申告 ---------- */
function Liar24() {
  return (
    <Fig w={300} h={158} label="嘘つきが 3 人だと仮定すると、正しい発言は「ちょうど 3 人」と言った 3 人目だけで、つじつまが合う">
      <T x={150} y={16} size={13} tone="sub">もし嘘つきが 3 人なら</T>
      {[1, 2, 3, 4].map((n, i) => {
        const x = 8 + i * 72, ok = n === 3;
        return (
          <g key={n}>
            <rect x={x} y={28} width={64} height={62} rx={8} {...(ok ? hi : pen)} stroke-width={ok ? 2.4 : 1.5} fill="var(--surface)" />
            <T x={x + 32} y={48} size={13}>{n} 人目</T>
            <T x={x + 32} y={66} size={12} tone="sub">「{n} 人」</T>
            {ok ? (
              <circle cx={x + 32} cy={79} r={5} {...pen} stroke="var(--ok)" stroke-width={2.2} />
            ) : (
              <path d={`M${x + 27} 74 l10 10 M${x + 37} 74 l-10 10`} {...thin} stroke-width={1.8} />
            )}
          </g>
        );
      })}
      <T x={150} y={118} size={13}>うそは × の 3 人</T>
      <T x={150} y={140} size={14} tone="accent" bold>正直者は 3 人目だけ</T>
    </Fig>
  );
}

/* ---------- 25 点のあいだの正方形 ---------- */
function SqPanel({ k, kind, x, y }: { k: number; kind: number; x: number; y: number }) {
  const s = 22;
  const v: [number, number][] = kind === 0 ? [[0, 0], [k, 0], [k, k], [0, k]] : [[kind, 0], [k, kind], [k - kind, k], [0, k - kind]];
  const pts = v.map(([a, b]) => `${a * s},${b * s}`).join(' ');
  return (
    <g transform={`translate(${x} ${y})`}>
      {kind > 0 && <rect x={0} y={0} width={k * s} height={k * s} {...guide} stroke-dasharray="3 3" />}
      <polygon points={pts} {...tint} stroke="var(--accent)" stroke-width={2.4} stroke-linejoin="round" />
      {Array.from({ length: (k + 1) * (k + 1) }, (_, i) => (
        <circle key={i} cx={(i % (k + 1)) * s} cy={Math.floor(i / (k + 1)) * s} r={2.8} fill="var(--ink)" />
      ))}
    </g>
  );
}
function Sq25() {
  const rows = [
    { k: 1, place: 9, label: '外わくが 1×1', total: '9 か所 × 1 = 9 個' },
    { k: 2, place: 4, label: '外わくが 2×2', total: '4 か所 × 2 = 8 個' },
    { k: 3, place: 1, label: '外わくが 3×3', total: '1 か所 × 3 = 3 個' },
  ];
  let y = 4;
  const out: VNode[] = [];
  for (const r of rows) {
    const py = y + 28;
    out.push(
      <g key={r.k}>
        <T x={10} y={y + 16} size={14} bold anchor="start">{r.label}</T>
        <T x={290} y={y + 16} size={14} tone="accent" bold anchor="end">{r.total}</T>
        {Array.from({ length: r.k }, (_, t) => (
          <g key={t}>
            <SqPanel k={r.k} kind={t} x={20 + t * (r.k * 22 + 26)} y={py} />
            <T x={20 + t * (r.k * 22 + 26) + (r.k * 22) / 2} y={py + r.k * 22 + 17} size={11} tone="sub">{t === 0 ? 'まっすぐ' : 'ななめ'}</T>
          </g>
        ))}
      </g>,
    );
    y = py + r.k * 22 + 28;
  }
  return (
    <Fig w={300} h={y + 34} label="4×4 の点で、外わくの大きさ 1、2、3 ごとに作れる正方形を数える図。9 個と 8 個と 3 個で合計 20 個">
      {out}
      <line x1={10} y1={y - 4} x2={290} y2={y - 4} {...guide} />
      <T x={150} y={y + 22} size={16} tone="accent" bold>9 + 8 + 3 = 20 個</T>
    </Fig>
  );
}

/* ---------- 26 割り切れない数 ---------- */
function Venn26() {
  const r = 60;
  const A: [number, number] = [108, 82], B: [number, number] = [172, 82], C: [number, number] = [140, 138];
  const n = 1000;
  const c = (d: number) => Math.floor(n / d);
  const abc = c(30), ab = c(6) - abc, ac = c(10) - abc, bc = c(15) - abc;
  const a = c(2) - ab - ac - abc, b = c(3) - ab - bc - abc, cc = c(5) - ac - bc - abc;
  const out = n - (a + b + cc + ab + ac + bc + abc);
  return (
    <Fig w={300} h={252} label="2、3、5 の倍数の 3 つの輪の図。輪のどれにも入らない数が 266 個">
      <rect x={6} y={6} width={288} height={214} rx={10} {...pen} stroke-width={1.6} fill="var(--surface)" />
      <circle cx={A[0]} cy={A[1]} r={r} {...tint} stroke="var(--ink)" stroke-width={1.8} />
      <circle cx={B[0]} cy={B[1]} r={r} {...tint} stroke="var(--ink)" stroke-width={1.8} />
      <circle cx={C[0]} cy={C[1]} r={r} {...tint} stroke="var(--ink)" stroke-width={1.8} />
      <T x={40} y={26} size={12} tone="sub" anchor="middle">2 の倍数</T>
      <T x={240} y={26} size={12} tone="sub" anchor="middle">3 の倍数</T>
      <T x={238} y={186} size={12} tone="sub" anchor="middle">5 の倍数</T>
      <T x={78} y={72} size={13}>{a}</T>
      <T x={202} y={72} size={13}>{b}</T>
      <T x={140} y={176} size={13}>{cc}</T>
      <T x={140} y={62} size={13}>{ab}</T>
      <T x={108} y={118} size={13}>{ac}</T>
      <T x={172} y={118} size={13}>{bc}</T>
      <T x={140} y={96} size={13}>{abc}</T>
      <T x={16} y={186} size={12} tone="sub" anchor="start">どれでもない</T>
      <T x={16} y={206} size={16} tone="accent" bold anchor="start">{out}</T>
      <T x={150} y={242} size={13} tone="sub">1000 − 734 = 266 個（輪の中は合計 734 個）</T>
    </Fig>
  );
}

/* ---------- 27 十三になる組 ---------- */
function Pairs27() {
  const pairs: [number, number][] = [[1, 12], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
  return (
    <Fig w={300} h={196} label="和が 13 になる 6 組。各組から 1 枚ずつ選ぶと 6 枚までは組ができず、7 枚目で必ずどれかの組がそろう">
      {pairs.map(([p, q], i) => {
        const x = 8 + (i % 3) * 96, y = 8 + Math.floor(i / 3) * 58;
        return (
          <g key={i}>
            <rect x={x} y={y} width={88} height={44} rx={8} {...pen} stroke-width={1.5} fill="var(--surface)" />
            <rect x={x + 4} y={y + 4} width={36} height={36} rx={5} {...tint} stroke="var(--accent)" stroke-width={1.6} />
            <T x={x + 22} y={y + 28} size={16} tone="accent" bold>{p}</T>
            <T x={x + 65} y={y + 28} size={16} tone="sub">{q}</T>
          </g>
        );
      })}
      <T x={150} y={138} size={13}>各組から 1 枚ずつ（色つき）選べば、</T>
      <T x={150} y={158} size={13}>6 枚までは和が 13 の組はできない</T>
      <T x={150} y={182} size={14} tone="accent" bold>7 枚目で、必ずどれかの組がそろう</T>
    </Fig>
  );
}

/* ---------- 29 ケーキ ---------- */
const CUTS: [number, number][] = [[-8.2, 185.7], [39.3, 202.9], [67.6, 260.3], [110.9, 273.4], [146.7, 342.7]];
function Cake29() {
  const cx = 150, cy = 86, R = 76;
  return (
    <Fig w={300} h={262} label="丸いケーキに 5 本の線を、どれも交わるように引くと 16 個に分かれる。回数ごとの個数は 1、2、4、7、11、16">
      <circle cx={cx} cy={cy} r={R} {...pen} fill="var(--surface)" />
      {CUTS.map(([a, b], i) => {
        const [x1, y1] = polar(cx, cy, R, a), [x2, y2] = polar(cx, cy, R, b);
        return <line key={i} x1={f1(x1)} y1={f1(y1)} x2={f1(x2)} y2={f1(y2)} {...pen} stroke-width={1.8} />;
      })}
      <T x={150} y={182} size={12} tone="sub">0 回〜5 回切ったときの個数</T>
      <Strip values={[1, 2, 4, 7, 11, 16]} arcs={['+1', '+2', '+3', '+4', '+5']} q={5} cw={48} x={6} y={192} />
    </Fig>
  );
}

/* ---------- 30 輪になった席替え ---------- */
function Seats30() {
  const cx = 150, cy = 140, R = 116;
  const first = new Set([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
  return (
    <Fig w={300} h={290} label="30 人が輪になった図。1 周目で 3 の倍数の 10 人が抜け、最後に 29 番が残る">
      {Array.from({ length: 30 }, (_, i) => {
        const n = i + 1;
        const [x, y] = polar(cx, cy, R, (i * 360) / 30);
        const gone = first.has(n), win = n === 29;
        return (
          <g key={n}>
            <circle cx={f1(x)} cy={f1(y)} r={11} {...(win ? hi : pen)} stroke-width={win ? 2.6 : 1.1} stroke-opacity={win || !gone ? 1 : 0.35} fill="var(--surface)" />
            <T x={f1(x)} y={f1(y) + 4} size={11} tone={win ? 'accent' : gone ? 'sub' : 'ink'} bold={win}>{n}</T>
            {gone && <line x1={f1(x) - 7} y1={f1(y) + 7} x2={f1(x) + 7} y2={f1(y) - 7} {...thin} stroke-width={1.1} />}
          </g>
        );
      })}
      <T x={cx} y={cy - 22} size={13} tone="sub">1 周目で斜線の 10 人が</T>
      <T x={cx} y={cy - 4} size={13} tone="sub">抜けます。この先も</T>
      <T x={cx} y={cy + 14} size={13} tone="sub">数え直して……</T>
      <T x={cx} y={cy + 44} size={16} tone="accent" bold>最後は 29 番</T>
    </Fig>
  );
}

/* ---------- 31〜35 天秤 ---------- */
/** 天秤。left / right は皿の上に書く文字。tilt は傾き（正で右が下がる） */
function Scale({ cx, y, left, right, tilt = 0, w = 150, pan = 28, tone = 'ink' }: {
  cx: number; y: number; left: string; right: string; tilt?: number; w?: number; pan?: number; tone?: 'ink' | 'accent';
}) {
  const half = w / 2, dy = tilt * 10;
  const lx = cx - half, rx = cx + half, ly = y - dy, ry = y + dy;
  const ink = tone === 'accent' ? hi : pen;
  return (
    <g>
      <path d={`M${cx} ${y} V${y + 46} M${cx - 18} ${y + 46} H${cx + 18}`} {...pen} stroke-width={1.8} />
      <path d={`M${lx} ${ly} L${rx} ${ry}`} {...ink} />
      <circle cx={cx} cy={y} r={3} fill="var(--ink)" />
      {([[lx, ly, left], [rx, ry, right]] as const).map(([x, py, label], i) => (
        <g key={i}>
          <path d={`M${x} ${py} L${x - pan + 6} ${py + 26} M${x} ${py} L${x + pan - 6} ${py + 26} M${x - pan} ${py + 26} H${x + pan}`} {...thin} />
          <T x={x} y={py + 21} size={13} tone={tone} bold halo>{label}</T>
        </g>
      ))}
    </g>
  );
}

function Bags31() {
  return (
    <Fig w={300} h={226} label="天秤 2 台。A 2 つと B 3 つ、B 2 つと C 3 つがつり合う。A 4 つは B 6 つ、B 6 つは C 9 つ">
      <Scale cx={76} y={20} w={92} pan={26} left="AA" right="BBB" />
      <Scale cx={224} y={20} w={92} pan={26} left="BB" right="CCC" />
      <T x={150} y={104} size={13} tone="sub">どちらも 2 倍、3 倍にしてつなぐ</T>
      <T x={150} y={134} size={15}>A 4 つ ＝ B 6 つ</T>
      <T x={150} y={160} size={13} tone="sub">（AA ＝ BBB を 2 組）</T>
      <T x={150} y={190} size={15}>B 6 つ ＝ C 9 つ</T>
      <T x={150} y={216} size={13} tone="sub">（BB ＝ CCC を 3 組）　→ 答えは 9</T>
    </Fig>
  );
}

function Weights32() {
  const rows = [['1', '1'], ['2', '2'], ['3', '1 + 2'], ['4', '4'], ['5', '1 + 4'], ['6', '2 + 4'], ['7', '1 + 2 + 4']];
  return (
    <Fig w={300} h={212} label="1 g、2 g、4 g の組み合わせで、1 g から 7 g までの 7 通りがすべてはかれる">
      <T x={150} y={18} size={13} tone="sub">のせるおもりの組み合わせ</T>
      {rows.map(([g, how], i) => {
        const col = i < 4 ? 0 : 1, row = i < 4 ? i : i - 4;
        const x = 28 + col * 140, y = 50 + row * 34;
        return (
          <g key={g}>
            <T x={x} y={y} size={15} tone="accent" bold anchor="start">{g} g</T>
            <T x={x + 40} y={y} size={14} anchor="start">＝ {how}</T>
          </g>
        );
      })}
      <T x={150} y={200} size={14} tone="accent" bold>1 g から 7 g まで、7 通り</T>
    </Fig>
  );
}

function Bags33() {
  return (
    <Fig w={300} h={176} label="1 番から 10 番の袋から 1 粒から 10 粒。全部で 55 粒なら 55 g のはずが、55.7 g。0.7 g 多いので重い粒は 7 粒、7 番の袋">
      <T x={150} y={16} size={13} tone="sub">袋の番号 ＝ 取り出した粒の数</T>
      <Strip values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} q={6} cw={29} x={5} y={26} />
      <T x={150} y={90} size={14}>55 粒すべてふつうなら 55 g</T>
      <T x={150} y={116} size={14}>はかると 55.7 g → 0.7 g 多い</T>
      <T x={150} y={142} size={14}>1 粒 0.1 g 重いので、重い粒は 7 粒</T>
      <T x={150} y={168} size={15} tone="accent" bold>7 粒取った 7 番の袋</T>
    </Fig>
  );
}

function Cans34() {
  return (
    <Fig w={300} h={274} label="12 個を 4 個、4 個、4 個に分けて 4 個と 4 個をはかる。つり合えば残り 4 個が重いか軽いかで 8 通り、傾けばのせた 8 個が 8 通り。どちらも 9 通り以下なので、残り 2 回で決まる">
      <Box x={30} y={4} w={240} h={34} lines={['12 個 → 4 個・4 個・残り 4 個']} />
      <path d="M90 40 L74 64 M210 40 L226 64" {...pen} stroke-width={1.6} />
      <Box x={4} y={66} w={140} h={62} lines={['つり合った', '残り 4 個 × 2', '＝ 8 通り']} />
      <Box x={156} y={66} w={140} h={62} lines={['傾いた', 'のせた 8 個', '＝ 8 通り']} />
      <T x={150} y={150} size={13} tone="accent" bold>どちらも 9 通り以下 → 残り 2 回で決まる</T>
      <T x={150} y={180} size={12} tone="sub">ほかの分け方だと（つり合った / 傾いた）</T>
      <T x={150} y={204} size={13}>3 個ずつ：12 通り / 6 通り</T>
      <T x={150} y={226} size={13}>5 個ずつ：4 通り / 10 通り</T>
      <T x={150} y={248} size={13}>6 個ずつ：0 通り / 12 通り</T>
      <T x={150} y={268} size={12} tone="sub">9 通りをこえると、2 回では決めきれない</T>
    </Fig>
  );
}

function Weights35() {
  return (
    <Fig w={300} h={232} label="5 g をはかる例。豆と 1 g と 3 g を左の皿、9 g を右の皿にのせるとつり合う。おもりは 1、3、9、27 g で、使い方は 3 通りずつ、81 通りの半分 40 通り">
      <Scale cx={150} y={20} w={186} pan={56} left="豆＋1＋3" right="9" tone="accent" />
      <T x={150} y={96} size={13} tone="sub">5 g の豆：豆 + 1 + 3 ＝ 9</T>
      <T x={150} y={128} size={15}>おもり 1・3・9・27 g</T>
      <T x={150} y={154} size={13} tone="sub">反対の皿／のせない／豆と同じ皿 の 3 通り</T>
      <T x={150} y={182} size={14}>3 × 3 × 3 × 3 ＝ 81 通り</T>
      <T x={150} y={206} size={13} tone="sub">0 g をのぞいた半分の 40 通りが 1〜40 g</T>
      <T x={150} y={228} size={15} tone="accent" bold>いちばん重いのは 27 g</T>
    </Fig>
  );
}

/* ---------- 一覧 ---------- */
const FIGS: Record<string, () => VNode> = {
  'insight-01': () => <Seq1 />,
  'insight-02': () => <Grid3 />,
  'insight-03': () => <Match03 />,
  'insight-04': () => <Clock04 />,
  'insight-05': () => <Balance05 />,
  'insight-06': () => <Age06 />,
  'insight-07': () => <Match07 />,
  'insight-08': () => <Tri08 />,
  'insight-09': () => <Lamps09 />,
  'insight-11': () => <Seq11 />,
  'insight-12': () => <Hand12 />,
  'insight-13': () => <Clock13 />,
  'insight-14': () => <Dripper14 />,
  'insight-15': () => <Cal15 />,
  'insight-16': () => <Route16 />,
  'insight-17': () => <Match17 />,
  'insight-18': () => <Age18 />,
  'insight-19': () => <Work19 />,
  'insight-20': () => <Coins20 />,
  'insight-21': () => <Jug21 />,
  'insight-22': () => <Clock22 />,
  'insight-23': () => <Rect23 />,
  'insight-24': () => <Liar24 />,
  'insight-25': () => <Sq25 />,
  'insight-26': () => <Venn26 />,
  'insight-27': () => <Pairs27 />,
  'insight-28': () => <Route28 />,
  'insight-29': () => <Cake29 />,
  'insight-30': () => <Seats30 />,
  'insight-31': () => <Bags31 />,
  'insight-32': () => <Weights32 />,
  'insight-33': () => <Bags33 />,
  'insight-34': () => <Cans34 />,
  'insight-35': () => <Weights35 />,
};

/** 解説の図。図のない問題は undefined */
export function explainFigure(id: string): VNode | undefined {
  return FIGS[id]?.();
}
export const explainIds = Object.keys(FIGS);
