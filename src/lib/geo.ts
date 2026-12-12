// 図鑑の世界地図に使う投影（Natural Earth 投影）。
// 地図の形（scripts/build-map.ts）と街のピンの位置は、どちらもこの関数で計算する。

/** 地図の描画範囲（SVG の座標）。南極は切り落とす */
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 440;
const SCALE = 180;
const OFFSET_Y = 254; // 北端（北緯 84 度）が上端から少し下、南米の先端が下端に収まる位置
export const MAP_SCALE = 180;
export const MAP_OFFSET_Y = OFFSET_Y;

/** 経度・緯度（度）を地図上の x, y に変換する */
export function project(lon: number, lat: number): [number, number] {
  const l = (lon * Math.PI) / 180;
  const p = (lat * Math.PI) / 180;
  const p2 = p * p;
  const p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [MAP_WIDTH / 2 + x * SCALE, OFFSET_Y - y * SCALE];
}

/** 2 地点間の大円距離（km） */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
