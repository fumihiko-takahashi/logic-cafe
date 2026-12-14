import { describe, expect, it } from 'vitest';
import insights from '../src/data/puzzles/insight.json';
import { isTrue, solutions } from '../src/puzzles/insight/matchsticks';

type Insight = { id: string; roast: string; answerType: string; answer: string; choices?: string[]; figure?: { type: string; expr?: string }; hints: string[] };
const ins = insights as Insight[];
const ans = (n: number) => ins.find((p) => p.id === `insight-${n}`)!.answer;
const choose = (n: number, k: number) => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};

describe('ひらめき問題 追加分', () => {
  it('各難易度が 10 問以上で、ヒントは 3 つ', () => {
    for (const r of ['light', 'medium', 'dark']) expect(ins.filter((p) => p.roast === r).length).toBeGreaterThanOrEqual(10);
    for (const p of ins) expect(p.hints).toHaveLength(3);
  });

  it('11 数列（前の 2 つの和）', () => {
    const s = [2, 3];
    while (s.length < 7) s.push(s[s.length - 1] + s[s.length - 2]);
    expect(s.slice(0, 6)).toEqual([2, 3, 5, 8, 13, 21]);
    expect(String(s[6])).toBe(ans(11));
  });

  it('12 握手（全ペアの数え上げ）', () => {
    let n = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) n++;
    expect(String(n)).toBe(ans(12));
  });

  it('13 4 時の角度', () => {
    const hour = (4 * 30) % 360;
    const min = 0;
    const d = Math.abs(hour - min);
    expect(String(Math.min(d, 360 - d))).toBe(ans(13));
  });

  it('14 ドリッパー 6 台で 24 杯', () => {
    let t = 0, cups = 0;
    while (cups < 24) { t += 4; cups += 6; }
    expect(String(t)).toBe(ans(14));
  });

  it('15 カレンダー（選択肢のうち正解だけが正しい）', () => {
    const days = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
    const d = days[(3 + (26 - 5)) % 7];
    const p = ins.find((x) => x.id === 'insight-15')!;
    expect(d).toBe(p.answer);
    expect(p.choices!.filter((c) => c === d)).toHaveLength(1);
    expect(p.choices).toHaveLength(4);
  });

  it('16 東 3 北 2 の道順', () => {
    const dp: number[][] = Array.from({ length: 3 }, () => new Array(4).fill(0));
    dp[0][0] = 1;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
      if (x) dp[y][x] += dp[y][x - 1];
      if (y) dp[y][x] += dp[y - 1][x];
    }
    expect(String(dp[2][3])).toBe(ans(16));
  });

  it('17 マッチ棒 2+3=6', () => {
    const p = ins.find((x) => x.id === 'insight-17')!;
    expect(p.figure!.expr).toBe('2+3=6');
    expect(solutions('2+3=6')).toEqual([p.answer]);
    for (const c of p.choices!) expect(isTrue(c)).toBe(true);
    for (const c of p.choices!.filter((c) => c !== p.answer)) expect(solutions('2+3=6')).not.toContain(c);
  });

  it('18 姉妹の年齢', () => {
    const sols: number[] = [];
    for (let a = 1; a < 40; a++) { const b = 40 - a; if (a - 5 === 2 * (b - 5) && b > 5) sols.push(a); }
    expect(sols).toEqual([25]);
    expect(String(sols[0])).toBe(ans(18));
  });

  it('19 仕事算', () => {
    let found = 0;
    for (let t = 1; t < 50; t++) if (Math.abs(t / 10 + t / 15 - 1) < 1e-9) found = t;
    expect(String(found)).toBe(ans(19));
  });

  it('20 硬貨の組み合わせ', () => {
    let n = 0;
    for (let a = 0; a <= 2; a++) for (let b = 0; b <= 4; b++) for (let c = 0; c <= 20; c++) if (100 * a + 50 * b + 10 * c === 200) n++;
    expect(String(n)).toBe(ans(20));
  });

  it('21 水差しの最短手数（幅優先探索）', () => {
    const cap = [3, 5];
    const key = (s: number[]) => s.join(',');
    const dist = new Map<string, number>([['0,0', 0]]);
    let q: number[][] = [[0, 0]];
    let best = -1;
    while (q.length && best < 0) {
      const next: number[][] = [];
      for (const s of q) {
        const moves: number[][] = [];
        for (let i = 0; i < 2; i++) {
          const f = [...s]; f[i] = cap[i]; moves.push(f);
          const e = [...s]; e[i] = 0; moves.push(e);
          const j = 1 - i;
          const t = Math.min(s[i], cap[j] - s[j]);
          const m = [...s]; m[i] -= t; m[j] += t; moves.push(m);
        }
        for (const m of moves) if (!dist.has(key(m))) {
          dist.set(key(m), dist.get(key(s))! + 1);
          next.push(m);
          if (m.includes(4) && best < 0) best = dist.get(key(m))!;
        }
      }
      q = next;
    }
    expect(String(best)).toBe(ans(21));
  });

  it('22 午前 0 時から翌 0 時までに針が重なる回数', () => {
    // 経過 t 分で、長針は 6t 度、短針は 0.5t 度。差が 360 度の k 倍 ⇔ 11t = 720k（整数だけで判定）
    let n = 0;
    for (let k = 1; k <= 100; k++) if (720 * k <= 11 * 1440) n++;
    expect(String(n)).toBe(ans(22));
  });

  it('23 長方形の面積（整数解の全探索）', () => {
    const sols: number[] = [];
    for (let a = 1; a <= 14; a++) { const b = 14 - a; if (a <= b && a * a + b * b === 100) sols.push(a * b); }
    expect(sols).toEqual([48]);
    expect(String(sols[0])).toBe(ans(23));
  });

  it('24 四人の申告（全パターン）', () => {
    const honestSets: number[][] = [];
    for (let mask = 0; mask < 16; mask++) {
      const honest = [0, 1, 2, 3].map((i) => (mask >> i) & 1);
      const liars = 4 - honest.reduce((a, b) => a + b, 0);
      const ok = honest.every((h, i) => (h === 1) === (liars === i + 1));
      if (ok) honestSets.push(honest.map((h, i) => (h ? i + 1 : 0)).filter(Boolean));
    }
    expect(honestSets).toEqual([[3]]);
    expect(String(honestSets[0][0])).toBe(ans(24));
  });

  it('25 4×4 の点で作れる正方形（頂点の全探索）', () => {
    const pts: [number, number][] = [];
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) pts.push([x, y]);
    const set = new Set(pts.map((p) => p.join(',')));
    const found = new Set<string>();
    for (const [x1, y1] of pts) for (const [x2, y2] of pts) {
      if (x1 === x2 && y1 === y2) continue;
      const dx = x2 - x1, dy = y2 - y1;
      const p3: [number, number] = [x2 - dy, y2 + dx];
      const p4: [number, number] = [x1 - dy, y1 + dx];
      if (set.has(p3.join(',')) && set.has(p4.join(','))) {
        found.add([[x1, y1], [x2, y2], p3, p4].map((p) => p.join(',')).sort().join('|'));
      }
    }
    expect(String(found.size)).toBe(ans(25));
  });

  it('26 2・3・5 のどれでも割り切れない数', () => {
    let n = 0;
    for (let i = 1; i <= 1000; i++) if (i % 2 && i % 3 && i % 5) n++;
    expect(String(n)).toBe(ans(26));
    expect(1000 - (500 + 333 + 200 - 166 - 100 - 66 + 33)).toBe(n);
  });

  it('27 和が 13 になる組が必ず含まれる最少の枚数（全部分集合）', () => {
    let maxSafe = 0;
    for (let mask = 0; mask < 1 << 12; mask++) {
      const chosen: number[] = [];
      for (let i = 0; i < 12; i++) if (mask & (1 << i)) chosen.push(i + 1);
      let bad = false;
      for (const a of chosen) if (chosen.includes(13 - a) && 13 - a !== a) bad = true;
      if (!bad) maxSafe = Math.max(maxSafe, chosen.length);
    }
    expect(String(maxSafe + 1)).toBe(ans(27));
  });

  it('28 通れない交差点のある道順', () => {
    const dp: number[][] = Array.from({ length: 5 }, () => new Array(5).fill(0));
    dp[0][0] = 1;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      if (x === 2 && y === 2) { dp[y][x] = 0; continue; }
      if (x) dp[y][x] += dp[y][x - 1];
      if (y) dp[y][x] += dp[y - 1][x];
    }
    expect(String(dp[4][4])).toBe(ans(28));
    expect(choose(8, 4) - choose(4, 2) ** 2).toBe(dp[4][4]);
  });

  it('29 円を 5 本の直線で分ける最大数（直線の交点を実際に数える）', () => {
    // 一般の位置の直線：k 本目は先の k-1 本と交わり k 個の領域を増やす。
    // 実際に円内で一般の位置になる直線を作り、領域数 = 1 + 線数 + 円内の交点数 で確かめる。
    // 円周上に端点を持つ 5 本の弦（ほぼ直径）。どの 2 本も円の内側で交わり、3 本が 1 点で交わることはない
    const pt = (deg: number) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const lines: [number, number, number][] = [0, 1, 2, 3, 4].map((i) => {
      const p = pt(30 * i + 7), q = pt(30 * i + 7 + 150 + 5 * i);
      const a = q[1] - p[1], b = p[0] - q[0];
      return [a, b, a * p[0] + b * p[1]];
    });
    let inter = 0;
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
      const [a1, b1, c1] = lines[i], [a2, b2, c2] = lines[j];
      const det = a1 * b2 - a2 * b1;
      const x = (c1 * b2 - c2 * b1) / det, y = (a1 * c2 - a2 * c1) / det;
      if (x * x + y * y < 1) inter++;
    }
    expect(inter).toBe(10);
    expect(String(1 + 5 + inter)).toBe(ans(29));
    let pieces = 1;
    for (let k = 1; k <= 5; k++) pieces += k;
    expect(String(pieces)).toBe(ans(29));
  });

  it('30 輪になった席替え（3 つ数えて抜ける）', () => {
    const a = Array.from({ length: 30 }, (_, i) => i + 1);
    let i = 0;
    while (a.length > 1) { i = (i + 2) % a.length; a.splice(i, 1); }
    expect(String(a[0])).toBe(ans(30));
  });
});
