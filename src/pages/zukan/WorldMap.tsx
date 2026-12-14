// 旅のノートの世界地図。陸地の形は scripts/build-map.ts で作った 1 本のパス。
// 訪れた街にピン、旅した順に点線（太平洋を越えるほうが近い区間は、地図の端で折り返す）、まだ訪れていない街は淡い点（名前は伏せる）。
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import map from '../../data/collection/world-map.json';
import { MAP_HEIGHT, MAP_WIDTH, project, routePath } from '../../lib/geo';
import { CITIES, HOME, cityById } from '../../collection/data';
import type { CollectionState } from '../../progress/collection';

interface Area {
  id: string;
  name: string;
  /** 経度・緯度の範囲 [西, 南, 東, 北] */
  box?: [number, number, number, number];
}

const AREAS: Area[] = [
  { id: 'world', name: '世界' },
  { id: 'europe', name: 'ヨーロッパ', box: [-12, 35, 32, 63] },
  { id: 'asia', name: 'アジア', box: [68, -10, 146, 46] },
  { id: 'oceania', name: 'オセアニア', box: [110, -47, 180, -10] },
  { id: 'americas', name: 'アメリカ大陸', box: [-128, -40, -38, 50] },
  { id: 'africa', name: 'アフリカ・中東', box: [-20, -36, 68, 45] },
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
type LabelPos = { x: number; y: number; anchor: 'start' | 'end' | 'middle' };

/** 街の名前の置き場所。右に置いて、ほかの名前や点と重なるなら左、それでも重なるなら下へ（u は画面 1px あたりの地図座標） */
function placeLabels(items: { id: string; x: number; y: number; name: string }[], u: number): Map<string, LabelPos> {
  const out = new Map<string, LabelPos>();
  const boxes: [number, number, number, number][] = items.map(({ x, y }) => [x - 7 * u, y - 7 * u, x + 7 * u, y + 7 * u]);
  const hits = (b: [number, number, number, number]) => boxes.some((o) => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3]);
  for (const it of [...items].sort((a, b) => a.x - b.x)) {
    const w = it.name.length * 12 * u;
    const options: [LabelPos, [number, number, number, number]][] = [
      [{ x: 9 * u, y: 4 * u, anchor: 'start' }, [it.x + 9 * u, it.y - 9 * u, it.x + 9 * u + w, it.y + 5 * u]],
      [{ x: -9 * u, y: 4 * u, anchor: 'end' }, [it.x - 9 * u - w, it.y - 9 * u, it.x - 9 * u, it.y + 5 * u]],
      [{ x: 0, y: 19 * u, anchor: 'middle' }, [it.x - w / 2, it.y + 8 * u, it.x + w / 2, it.y + 22 * u]],
    ];
    const [pos, box] = options.find(([, b]) => !hits(b)) ?? options[0];
    out.set(it.id, pos);
    boxes.push(box);
  }
  return out;
}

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

interface MapProps {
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
  const visited = state.cities.map((c) => cityById.get(c.id)!);
  const route = [project(HOME.lon, HOME.lat), ...visited.map((c) => project(c.lon, c.lat))];
  const showNames = current.id !== 'world';
  const candidates = new Set(choose?.candidates ?? []);
  // 出発地の文字は、名前を出している街が近くにあるときは出さない（重なって読めなくなるため）
  const [hx, hy] = route[0];
  const labelled = CITIES.filter((c) => candidates.has(c.id) || choose?.selected === c.id).map((c) => project(c.lon, c.lat));
  const homeLabel = showNames && visited.length === 0 && !labelled.some(([x, y]) => Math.hypot(x - hx, y - hy) / u < 60);
  const named = showNames
    ? CITIES.filter((c) => state.owned.has(c.id) || candidates.has(c.id) || choose?.selected === c.id)
      .map((c) => { const [x, y] = project(c.lon, c.lat); return { id: c.id, x, y, name: c.name }; })
    : [];
  const labels = placeLabels(named, u);
  const Name = ({ id, name }: { id: string; name: string }) => {
    const l = labels.get(id);
    return l ? <text class="name" x={l.x} y={l.y} text-anchor={l.anchor} style={{ fontSize: `${12 * u}px` }}>{name}</text> : null;
  };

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
          <path class="route" d={routePath([HOME, ...visited])} style={{ strokeWidth: 1.6 * u, strokeDasharray: `${3 * u} ${4 * u}` }} />
        )}
        {/* 出発地 */}
        <g transform={`translate(${route[0][0]} ${route[0][1]})`}>
          <rect class="home" x={-4 * u} y={-4 * u} width={8 * u} height={8 * u} style={{ strokeWidth: 1.4 * u }} />
          {homeLabel && <text class="name" x={0} y={16 * u} text-anchor="middle" style={{ fontSize: `${11 * u}px` }}>出発地</text>}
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
              <circle r={(isCand || selected ? 6 : choose?.free ? 5 : 3) * u} style={{ strokeWidth: 1.4 * u }} />
              {(isCand || selected) && <Name id={c.id} name={c.name} />}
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
              <Name id={c.id} name={c.name} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
