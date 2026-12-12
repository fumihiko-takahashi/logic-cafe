import { useMemo } from 'preact/hooks';
import data from '../../data/puzzles/alphametic.json';
import type { Alphametic } from './alphametic';
import { generateMushikui } from './mushikui';
import { AlphaPlay } from './AlphaPlay';
import { MushiPlay } from './MushiPlay';
import { seededId } from '../seeded';
import type { Genre, PlayProps, PuzzleMeta, Roast } from '../types';

const alphametics = data as Alphametic[];
const alphaById = new Map(alphametics.map((p) => [p.id, p]));

const MUSHI_NOTE: Record<Roast, string> = {
  light: '3 桁どうしの足し算。はじめての方に。',
  medium: '2 桁 × 2 桁の掛け算。途中の式も虫に食われています。',
  dark: '3 桁 × 2 桁の掛け算。手がかりはわずかです。',
};
const MUSHI_EST: Record<Roast, number> = { light: 4, medium: 10, dark: 20 };

const ids = seededId('masked-m');

function alphaMeta(p: Alphametic): PuzzleMeta {
  return { id: p.id, genre: 'masked', title: p.title, roast: p.roast, estMinutes: p.estMinutes };
}

function meta(id: string): PuzzleMeta | undefined {
  const m = ids.parse(id);
  if (m) {
    return { id, genre: 'masked', title: `虫食い算 ${ids.no(m.seed)}`, roast: m.roast, estMinutes: MUSHI_EST[m.roast] };
  }
  const p = alphaById.get(id);
  return p && alphaMeta(p);
}

function alphameticList(roast?: Roast): PuzzleMeta[] {
  return alphametics.filter((p) => !roast || p.roast === roast).map(alphaMeta);
}

function Play(props: PlayProps) {
  const m = ids.parse(props.id);
  const mushi = useMemo(() => (m ? generateMushikui(m.roast, m.seed) : null), [props.id]);
  if (mushi) return <MushiPlay p={mushi} {...props} />;
  const p = alphaById.get(props.id);
  return p ? <AlphaPlay p={p} {...props} /> : <p>この問題は見つかりませんでした。</p>;
}

export const maskedGenre: Genre = {
  id: 'masked',
  name: '覆面算・虫食い算',
  short: '隠れた数字を探す',
  description: '文字や空欄に数字を当てはめて、筆算を元に戻します。繰り上がりがいちばんの手がかり。',
  meta,
  Play,
  list: alphameticList,
  listTitle: '覆面算',
  generator: {
    title: '虫食い算（新しい問題を作る）',
    note: MUSHI_NOTE,
    newId: ids.make,
    isGenerated: (id) => ids.parse(id) !== null,
  },
};
