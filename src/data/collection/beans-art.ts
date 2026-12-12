// 世界の豆のイラスト。麻袋に産地名を刷り、手前に豆を置いた絵を、データから組み立てる。
// 描き方の決まりは docs/ART.md（ペン ＋ 淡彩）。
import type { Roast } from '../../puzzles/types';

export interface BeanArtSpec {
  id: string;
  label: string;
  accent: string;
  roast: Roast;
}

const BEAN_COLOR = { light: 'wood', medium: 'coffee', dark: 'dark' } as const;

function bean(x: number, y: number, rot: number, color: string): string {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
<ellipse class="o c-${color}" rx="9" ry="6.2"/>
<path class="det" d="M-7 0.5C-3 -2 3 3 7 -0.5"/>
<path class="hl" d="M-5 -3.6Q0 -5.6 5 -3.6"/></g>`;
}

export function beanArt(b: BeanArtSpec): string {
  const color = BEAN_COLOR[b.roast];
  // 袋の幅（約 84）に収まる文字の大きさ。大文字のセリフ体は 1 文字およそ 0.72 字幅
  const size = Math.min(14, (84 / Math.max(b.label.length, 1) - 1) / 0.72);
  return `<circle class="wash" cx="100" cy="104" r="78"/>
<ellipse class="f c-stone2" cx="100" cy="171" rx="72" ry="8"/>
<path class="o c-sand" d="M52 168C43 140 45 102 59 76L141 76C155 102 157 140 148 168Q100 177 52 168Z"/>
<path class="hatch" d="M140 92C147 112 148 140 143 162M134 100C139 118 140 142 136 162M60 96C55 116 54 140 58 160"/>
<path class="det" d="M70 84L74 92M84 80L86 90M118 80L116 90M131 84L127 92"/>
<ellipse class="o c-sand" cx="100" cy="76" rx="45" ry="11"/>
<ellipse class="o c-${color}" cx="100" cy="76.5" rx="38" ry="6.5"/>
<path class="det" d="M74 75q3 -3 6 0M86 73q3 -3 6 0M98 76q3 -3 6 0M110 73q3 -3 6 0M121 76q3 -3 6 0"/>
<circle class="o c-${b.accent}" cx="100" cy="106" r="13"/>
<circle class="det" cx="100" cy="106" r="9.5"/>
<ellipse class="det" cx="100" cy="106" rx="4.2" ry="6" transform="rotate(25 100 106)"/>
<path class="det" d="M98.6 100.6C101.6 104 98.4 108 101.4 111.4"/>
<text class="txt" x="100" y="136" text-anchor="middle" font-size="${size.toFixed(1)}" letter-spacing="1">${b.label}</text>
<path class="f c-${b.accent}" d="M66 144H134V148H66Z"/>
<path class="det" d="M66 144H134M66 148H134"/>
<path class="hl" d="M62 90C57 110 56 132 59 150"/>
${bean(46, 168, -20, color)}${bean(62, 176, 15, color)}${bean(150, 172, 30, color)}`;
}
