// Natural Earth（パブリックドメイン）の陸地データから、図鑑の世界地図の形を作る。
// 実行：node scripts/build-map.ts  → src/data/collection/world-map.json
// 投影は src/lib/geo.ts の project() と同じ Natural Earth 投影（日付変更線での切り分けは d3-geo に任せる）。
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { MAP_HEIGHT, MAP_OFFSET_Y, MAP_SCALE, MAP_WIDTH, project } from '../src/lib/geo.ts';

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/land-110m.json', import.meta.url), 'utf8'));
const land = feature(topo, topo.objects.land);

const projection = geoNaturalEarth1().scale(MAP_SCALE).translate([MAP_WIDTH / 2, MAP_OFFSET_Y]).precision(0.3);
// 念のため、自前の投影と一致しているか確かめる
const a = projection([139.7, 35.7])!, b = project(139.7, 35.7);
if (Math.abs(a[0] - b[0]) > 0.01 || Math.abs(a[1] - b[1]) > 0.01) throw new Error('projection mismatch');

const raw = geoPath(projection).digits(1)(land as never) ?? '';
// 南極（下端より下）と、ごく小さな島を取り除く
const parts = raw.split(/(?=M)/).filter((sub) => {
  const nums = sub.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  if (Math.min(...ys) > MAP_HEIGHT - 4) return false;
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) >= 6;
});
const d = parts.join('');
writeFileSync(new URL('../src/data/collection/world-map.json', import.meta.url), JSON.stringify({ width: MAP_WIDTH, height: MAP_HEIGHT, land: d }) + '\n');
console.log('land path', d.length, 'chars,', parts.length, 'shapes');
