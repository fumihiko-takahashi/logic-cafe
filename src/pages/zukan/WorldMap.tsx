// 図鑑の世界地図。陸地の形は scripts/build-map.ts で作った 1 本のパス。
// 訪れた街にピン、旅した順に点線、まだ訪れていない街は淡い点（名前は伏せる）。
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import map from '../../data/collection/world-map.json';
import { MAP_HEIGHT, MAP_WIDTH, project } from '../../lib/geo';
import { CITIES, HOME, cityById } from '../../collection/data';
import type { CollectionState } from '../../progress/collection';

interface Area {
  id: string;
  name: string;
  /** 経度・緯度の範囲 [西, 南, 東, 北] */
  box?: [number, number, number, number];
}

export const AREAS: Area[] = [
  { id: 'world', name: '世界' },
  { id: 'europe', name: 'ヨーロッパ', box: [-12, 35, 32, 63] },
  { id: 'asia', name: 'アジア・オセアニア', box: [100, -40, 154, 46] },
  { id: 'americas', name: 'アメリカ大陸', box: [-128, -40, -38, 50] },
  { id: 'africa', name: 'アフリカ・中東', box: [10, -5, 55, 45] },
];

/** 範囲を地図と同じ縦横比に広げた viewBox */
function viewBoxOf(area: Area): [number, number, number, number] {
  if (!area.box) return [0, 0, MAP_WIDTH, MAP_HEIGHT];
  const [w, s, e, n] = area.box;
  const pts = [project(w, n), project(e, n), project(w, s), project(e, s), project((w + e) / 2, n), project((w + e) / 2, s)];
  let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
  let y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  // 拡大した範囲は、横長すぎず縦長すぎない形にそろえる（横 : 縦 = 1 〜 地図全体の比）
  const ratio = Math.min(MAP_WIDTH / MAP_HEIGHT, Math.max(1, (x1 - x0) / (y1 - y0)));
  if ((x1 - x0) / (y1 - y0) > ratio) {
    const h = (x1 - x0) / ratio, cy = (y0 + y1) / 2;
    y0 = cy - h / 2; y1 = cy + h / 2;
  } else {
    const w2 = (y1 - y0) * ratio, cx = (x0 + x1) / 2;
    x0 = cx - w2 / 2; x1 = cx + w2 / 2;
  }
  return [x0, y0, x1 - x0, y1 - y0];
}

/** 街が入る地域（最初に開く範囲を決めるため） */
export function areaOfCity(lat: number, lon: number): string {
  for (const a of AREAS) {
    if (!a.box) continue;
    const [w, s, e, n] = a.box;
    if (lon >= w && lon <= e && lat >= s && lat <= n) return a.id;
  }
  return 'world';
}

/** 押せる点：マウス・指・キーボード（Enter / スペース）のどれでも選べる */
function pressable(label: string, on: () => void, pressed?: boolean) {
  return {
    role: 'button' as const,
    tabindex: 0,
    'aria-label': label,
    ...(pressed === undefined ? {} : { 'aria-pressed': pressed }),
    onClick: on,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        on();
      }
    },
  };
}

export interface MapProps {
  state: CollectionState;
  /** 行き先を選ぶ画面：候補の街と、自由に選べるか */
  choose?: { candidates: string[]; free: boolean; selected: string | null; onSelect: (id: string) => void };
  onOpenCity?: (id: string) => void;
  area: string;
  onArea: (id: string) => void;
}

export function WorldMap({ state, choose, onOpenCity, area, onArea }: MapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [px, setPx] = useState(360);
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const measure = () => setPx(el.getBoundingClientRect().width || 360);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const current = AREAS.find((a) => a.id === area) ?? AREAS[0];
  const vb = viewBoxOf(current);
  // 画面上の 1px が地図の何単位か。ピンや文字は画面上の大きさで決める
  const u = vb[2] / px;
  const visited = state.cities.map((c) => cityById.get(c.id)!).filter(Boolean);
  const route = [project(HOME.lon, HOME.lat), ...visited.map((c) => project(c.lon, c.lat))];
  const showNames = current.id !== 'world';
  const candidates = new Set(choose?.candidates ?? []);

  return (
    <div class="worldmap">
      <div class="chips" role="tablist" aria-label="地図の範囲">
        {AREAS.map((a) => (
          <button key={a.id} class={`chip${a.id === current.id ? ' on' : ''}`} role="tab" aria-selected={a.id === current.id} onClick={() => onArea(a.id)}>
            {a.name}
          </button>
        ))}
      </div>
      <svg ref={svgRef} viewBox={vb.join(' ')} role="group" aria-label={`世界地図（${current.name}）。訪れた街 ${visited.length} か所`}>
        <rect class="sea" x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} />
        <path class="land" d={map.land} style={{ strokeWidth: 0.8 * u }} />
        {route.length > 1 && (
          <polyline class="route" points={route.map((p) => p.join(',')).join(' ')} style={{ strokeWidth: 1.6 * u, strokeDasharray: `${3 * u} ${4 * u}` }} />
        )}
        {/* 出発地 */}
        <g transform={`translate(${route[0][0]} ${route[0][1]})`}>
          <rect class="home" x={-4 * u} y={-4 * u} width={8 * u} height={8 * u} style={{ strokeWidth: 1.4 * u }} />
          {showNames && visited.length === 0 && <text class="name" x={7 * u} y={4 * u} style={{ fontSize: `${11 * u}px` }}>出発地</text>}
        </g>
        {/* まだ訪れていない街 */}
        {CITIES.filter((c) => !state.owned.has(c.id)).map((c) => {
          const [x, y] = project(c.lon, c.lat);
          const isCand = candidates.has(c.id);
          const selectable = !!choose && (choose.free || isCand);
          const selected = choose?.selected === c.id;
          return (
            <g key={c.id} transform={`translate(${x} ${y})`} class={`dot${isCand ? ' cand' : ''}${selected ? ' sel' : ''}${selectable ? ' tap' : ''}`}
              {...(selectable ? pressable(`${c.name}（${c.country}）を行き先に選ぶ`, () => choose!.onSelect(c.id), selected) : { 'aria-hidden': true })}>
              {selectable && <circle class="hit" r={14 * u} />}
              <circle r={(isCand || selected ? 6 : choose?.free ? 4.5 : 3) * u} style={{ strokeWidth: 1.4 * u }} />
              {(isCand || selected) && showNames && (
                <text class="name" x={9 * u} y={4 * u} style={{ fontSize: `${12 * u}px` }}>{c.name}</text>
              )}
            </g>
          );
        })}
        {/* 訪れた街 */}
        {visited.map((c) => {
          const [x, y] = project(c.lon, c.lat);
          const here = state.here.cityId === c.id;
          return (
            <g key={c.id} transform={`translate(${x} ${y})`} class={`pin${here ? ' here' : ''}${onOpenCity ? ' tap' : ''}`}
              {...(onOpenCity ? pressable(`${c.name}のカードを開く${here ? '（今いる街）' : ''}`, () => onOpenCity(c.id)) : { 'aria-hidden': true })}>
              {onOpenCity && <circle class="hit" r={14 * u} />}
              {here && <circle class="ring" r={11 * u} style={{ strokeWidth: 1.4 * u }} />}
              <circle r={6 * u} style={{ strokeWidth: 1.8 * u }} />
              {showNames && <text class="name" x={9 * u} y={4 * u} style={{ fontSize: `${12 * u}px` }}>{c.name}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
