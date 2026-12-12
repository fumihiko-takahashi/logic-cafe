// ホーム画面用のアイコン（PNG）と favicon.svg を作る。実行：node scripts/build-icons.ts → public/
// 絵柄は「旅の消印」。形は src/components/postmarkShapes.ts を画面の消印と共有する。
// maskable は端末が丸や角丸に切り抜いても欠けないよう、余白を広く取る。
import { writeFileSync } from 'node:fs';
import { loadPlaywright } from './lib/playwright.ts';
import { CUP, MARK, STAMP, STAMP_RED, cupTransform } from '../src/components/postmarkShapes.ts';

const PAPER = '#F5EFE6';
const cup = (scale: number, width: number, steamWidth: number) => `<g transform="${cupTransform(scale)}">
<path d="${CUP.body}" fill="#FBF8F3" stroke="#3B2F2A" stroke-width="${width}" stroke-linejoin="round"/>
<path d="${CUP.handle}" fill="none" stroke="#3B2F2A" stroke-width="${width}" stroke-linecap="round"/>
<path d="${CUP.steam}" fill="none" stroke="#6B4F3A" stroke-width="${steamWidth}" stroke-linecap="round"/></g>`;

// 文字入りの消印（ホーム画面のアイコン）。上に LOGIC CAFE、下に TRAVEL
const stamp = `<circle cx="32" cy="32" r="${STAMP.outer}" fill="none" stroke="${STAMP_RED}" stroke-width="2.6"/>
<circle cx="32" cy="32" r="${STAMP.inner}" fill="none" stroke="${STAMP_RED}" stroke-width="1.4"/>
<path id="arc" d="${STAMP.topArc}" fill="none"/>
<text font-family="Georgia,'Times New Roman',serif" font-size="4.6" letter-spacing="1.4" fill="${STAMP_RED}" font-weight="bold"><textPath href="#arc" startOffset="50%" text-anchor="middle">LOGIC CAFE</textPath></text>
<path id="arc2" d="${STAMP.bottomArc}" fill="none"/>
<text font-family="Georgia,'Times New Roman',serif" font-size="4.2" letter-spacing="1.6" fill="${STAMP_RED}" font-weight="bold"><textPath href="#arc2" startOffset="50%" text-anchor="middle">TRAVEL</textPath></text>
${STAMP.dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${STAMP_RED}"/>`).join('')}
${cup(STAMP.cupScale, 3, 2.5)}`;
// 文字なしの小さな印（favicon）
const mark = `<g fill="none" stroke="${STAMP_RED}"><circle cx="32" cy="32" r="${MARK.outer - 2}" stroke-width="4"/><circle cx="32" cy="32" r="${MARK.inner - 2}" stroke-width="2.2"/></g>
${cup(0.58, 4, 3.2)}`;

const svg = (body: string, rounded: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"${rounded ? ' rx="14"' : ''} fill="${PAPER}"/>${body}</svg>`;
const scaled = (s: number) => `<g transform="translate(32 32) scale(${s}) translate(-32 -32)">${stamp}</g>`;

const any = svg(stamp, true);
const maskable = svg(scaled(0.72), false); // 中央 70% に消印
const full = svg(scaled(0.94), false); // iOS は自分で角を丸めるので全面に

const pub = new URL('../public/', import.meta.url).pathname;
writeFileSync(pub + 'favicon.svg', svg(mark, true) + '\n');
console.log('favicon.svg');

const b = await loadPlaywright().chromium.launch();
const p = await b.newPage();
for (const [name, body, size] of [
  ['icon-192.png', any, 192], ['icon-512.png', any, 512],
  ['maskable-512.png', maskable, 512], ['apple-touch-icon.png', full, 180],
] as const) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${body}`);
  await p.screenshot({ path: pub + 'icons/' + name, omitBackground: true });
  console.log(name);
}
await b.close();
