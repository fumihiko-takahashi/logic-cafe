// 図鑑の世界地図に使う投影（Natural Earth 投影）。
// 地図の形（scripts/build-map.ts）と街のピンの位置は、どちらもこの関数で計算する。

/** 地図の描画範囲（SVG の座標）。南極は切り落とす */
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 440;
export const MAP_SCALE = 180;
export const MAP_OFFSET_Y = 254; // 北端（北緯 84 度）が上端から少し下、南米の先端が下端に収まる位置

/** 経度・緯度（度）を地図上の x, y に変換する */
export function project(lon: number, lat: number): [number, number] {
  const l = (lon * Math.PI) / 180;
  const p = (lat * Math.PI) / 180;
  const p2 = p * p;
  const p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [MAP_WIDTH / 2 + x * MAP_SCALE, MAP_OFFSET_Y - y * MAP_SCALE];
}

/** 2 地点間の大円距離（km） */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

type LonLat = { lon: number; lat: number };

/**
 * 旅した順に街を結ぶ点線の SVG パス。
 * 経度の差が 180 度を超える区間は、反対回り（太平洋側など）のほうが近いので、
 * 行き先を地図の幅だけ横にずらした位置まで引き、出発地を反対にずらした位置から行き先へ引き直す。
 * 2 本は同じ直線をずらしたものなので、地図の左右の端で同じ高さになる。はみ出た部分は SVG の表示範囲で切れる
 */
export function routePath(points: readonly LonLat[]): string {
  if (points.length < 2) return '';
  const fmt = ([x, y]: [number, number]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`;
  let d = `M${fmt(project(points[0].lon, points[0].lat))}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const pa = project(a.lon, a.lat), pb = project(b.lon, b.lat);
    const dLon = b.lon - a.lon;
    if (Math.abs(dLon) <= 180) { d += ` L${fmt(pb)}`; continue; }
    // 東へ越える（行き先が地図の左側）なら右へ、西へ越えるなら左へずらす
    const w = dLon < 0 ? MAP_WIDTH : -MAP_WIDTH;
    d += ` L${fmt([pb[0] + w, pb[1]])} M${fmt([pa[0] - w, pa[1]])} L${fmt(pb)}`;
  }
  return d;
}
