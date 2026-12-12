// 図鑑カードのイラスト。描き方の決まりは src/styles/art.css と docs/ART.md を参照。
export function Art({ markup, wide = false, label }: { markup: string; wide?: boolean; label: string }) {
  const h = wide ? 140 : 200;
  return (
    <svg class="art" viewBox={`0 0 200 ${h}`} role="img" aria-label={label}>
      <rect class="plate" width="200" height={h} />
      <g class="fills" dangerouslySetInnerHTML={{ __html: markup }} />
      <g class="lines" dangerouslySetInnerHTML={{ __html: markup }} />
    </svg>
  );
}
