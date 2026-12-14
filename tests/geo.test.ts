import { describe, expect, it } from 'vitest';
import { MAP_WIDTH, routePath } from '../src/lib/geo';

/** パスを、つながった線ごとの点の列にする */
const strokes = (d: string) =>
  d.trim().split(/(?=M)/).map((s) => s.replace(/^M/, '').split(' L').map((p) => p.trim().split(' ').map(Number)));

describe('旅の点線', () => {
  const tokyo = { lon: 139.69, lat: 35.69 };
  const losAngeles = { lon: -118.24, lat: 34.05 };
  const paris = { lon: 2.35, lat: 48.86 };

  it('経度の差が 180 度以内なら、そのまま 1 本で結ぶ', () => {
    const s = strokes(routePath([tokyo, paris]));
    expect(s).toHaveLength(1);
    expect(s[0]).toHaveLength(2);
  });

  it('太平洋を越えるほうが近いときは、地図の外まで引いて、反対側の外から続ける', () => {
    for (const [a, b] of [[tokyo, losAngeles], [losAngeles, tokyo]]) {
      const s = strokes(routePath([a, b]));
      expect(s).toHaveLength(2);
      const [first, second] = s;
      // 1 本目は、地図の外（出発地に近い側の端の向こう）まで出る
      const east = a === tokyo;
      if (east) { expect(first[1][0]).toBeGreaterThan(MAP_WIDTH); expect(second[0][0]).toBeLessThan(0); }
      else { expect(first[1][0]).toBeLessThan(0); expect(second[0][0]).toBeGreaterThan(MAP_WIDTH); }
      // 2 本は、同じ直線を地図の幅だけずらしたもの（左右の端で切れる高さがそろう）
      const slope = (p: number[][]) => (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]);
      expect(slope(first)).toBeCloseTo(slope(second), 6);
      expect(Math.abs(first[1][0] - second[1][0])).toBeCloseTo(MAP_WIDTH, 1);
      const yAt = (p: number[][], x: number) => p[0][1] + slope(p) * (x - p[0][0]);
      expect(yAt(first, east ? MAP_WIDTH : 0)).toBeCloseTo(yAt(second, east ? 0 : MAP_WIDTH), 1);
      expect(first[1][1]).toBeCloseTo(second[1][1], 2);
      expect(first[0][1]).toBeCloseTo(second[0][1], 2);
    }
  });

  it('続けて旅した区間も、越える区間だけ切る', () => {
    const s = strokes(routePath([paris, tokyo, losAngeles, paris]));
    expect(s).toHaveLength(2);
    expect(s[0]).toHaveLength(3); // パリ → 東京 → 端
    expect(s[1]).toHaveLength(3); // 端 → ロサンゼルス → パリ
  });

  it('街が 1 つなら線を引かない', () => {
    expect(routePath([tokyo])).toBe('');
  });
});
