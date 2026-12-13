import { describe, expect, it } from 'vitest';
import type { VNode } from 'preact';
import insights from '../src/data/puzzles/insight.json';
import { explainFigure, explainIds, routeCount } from '../src/puzzles/insight/Explain';

/** 関数コンポーネントを順に呼び出して、svg の木を最後まで組み立てる（描画できるかの確認） */
function expand(node: unknown, found: { svgs: Record<string, unknown>[] }): void {
  if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return;
  if (Array.isArray(node)) return node.forEach((n) => expand(n, found));
  const v = node as VNode<Record<string, unknown>>;
  if (typeof v.type === 'function') return expand((v.type as (p: unknown) => unknown)(v.props), found);
  if (v.type === 'svg') found.svgs.push(v.props);
  expand(v.props?.children, found);
}

describe('ひらめき問題の解説図', () => {
  const ids = (insights as { id: string }[]).map((p) => p.id);

  it('図のある id はすべて問題として存在し、15 問以上に図がある', () => {
    for (const id of explainIds) expect(ids).toContain(id);
    expect(explainIds.length).toBeGreaterThanOrEqual(15);
  });

  it('30 問すべてで呼び出しても例外にならず、図は svg で説明文がある', () => {
    for (const id of ids) {
      const fig = explainFigure(id);
      if (!explainIds.includes(id)) {
        expect(fig).toBeUndefined();
        continue;
      }
      expect(fig).toBeDefined();
      const found = { svgs: [] as Record<string, unknown>[] };
      expand(fig, found);
      expect(found.svgs.length).toBeGreaterThan(0);
      for (const s of found.svgs) {
        expect(s.role).toBe('img');
        expect(String(s['aria-label'])).toMatch(/[ぁ-んァ-ン一-龥]/);
      }
    }
  });

  it('道順の図の数え上げが答えと合う', () => {
    const ans = (n: number) => Number((insights as { id: string; answer: string }[]).find((p) => p.id === `insight-${n}`)!.answer);
    expect(routeCount(3, 2)).toBe(ans(16));
    expect(routeCount(4, 4, [2, 2])).toBe(ans(28));
  });
});
