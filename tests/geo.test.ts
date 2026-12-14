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

  it('太平洋を越えるほうが近いときは、地図の端で切って反対側から続ける', () => {
    for (const [a, b] of [[tokyo, losAngeles], [losAngeles, tokyo]]) {
      const s = strokes(routePath([a, b]));
      expect(s).toHaveLength(2);
      const [first, second] = s;
      // 東京は右側、ロサンゼルスは左側。線は外側の端へ向かう
      const right = (p: number[]) => p[0] > MAP_WIDTH / 2;
      expect(right(first[0])).not.toBe(right(second[1]));
      expect(right(first[1])).toBe(right(first[0]));
      expect(right(second[0])).toBe(right(second[1]));
      // 端で切った高さは、両側で同じ
      expect(first[1][1]).toBeCloseTo(second[0][1], 5);
      // 端の点は、地図の外側（中央より遠い）にある
      expect(Math.abs(first[1][0] - MAP_WIDTH / 2)).toBeGreaterThan(Math.abs(first[0][0] - MAP_WIDTH / 2));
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
