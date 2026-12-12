// ホーム画面用のアイコン（PNG）を作る。実行：node scripts/build-icons.ts → public/icons/
// maskable は端末が丸や角丸に切り抜いても欠けないよう、余白を広く取る。
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
let pw: typeof import('playwright');
try {
  pw = require('playwright');
} catch {
  pw = require(execSync('npm root -g').toString().trim() + '/playwright');
}

// 絵柄は「旅の消印」：朱の二重丸に LOGIC CAFE の文字とカップ（favicon.svg は文字を省いた小さい版）
const RED = '#B4604C';
const cup = `<path d="M14 26h30v8c0 10-7 16-15 16s-15-6-15-16z" fill="#FBF8F3" stroke="#3B2F2A" stroke-width="3" stroke-linejoin="round"/>
<path d="M44 30c8 0 8 12-1 12" fill="none" stroke="#3B2F2A" stroke-width="3" stroke-linecap="round"/>
<path d="M24 20c-3-4 3-6 0-10M34 20c-3-4 3-6 0-10" fill="none" stroke="#6B4F3A" stroke-width="2.5" stroke-linecap="round"/>`;
const mark = `<circle cx="32" cy="32" r="25" fill="none" stroke="${RED}" stroke-width="2.6"/>
<circle cx="32" cy="32" r="17" fill="none" stroke="${RED}" stroke-width="1.4"/>
<path id="arc" d="M11.8 32a20.2 20.2 0 0 1 40.4 0" fill="none"/>
<text font-family="Georgia,'Times New Roman',serif" font-size="4.6" letter-spacing="1.4" fill="${RED}" font-weight="bold"><textPath href="#arc" startOffset="50%" text-anchor="middle">LOGIC CAFE</textPath></text>
<circle cx="14.5" cy="38" r="1.2" fill="${RED}"/><circle cx="49.5" cy="38" r="1.2" fill="${RED}"/>
<g transform="translate(32 35) scale(.46) translate(-31 -34)">${cup}</g>`;
// any：角丸の台紙に消印。maskable：全面の台紙に、中央 70% に消印
const any = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#F5EFE6"/>${mark}</svg>`;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F5EFE6"/><g transform="translate(32 32) scale(0.72) translate(-32 -32)">${mark}</g></svg>`;
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F5EFE6"/><g transform="translate(32 32) scale(0.94) translate(-32 -32)">${mark}</g></svg>`;

const out = new URL('../public/icons/', import.meta.url).pathname;
const b = await pw.chromium.launch();
const p = await b.newPage();
for (const [name, svg, size] of [
  ['icon-192.png', any, 192], ['icon-512.png', any, 512],
  ['maskable-512.png', maskable, 512], ['apple-touch-icon.png', full, 180],
] as const) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await p.screenshot({ path: out + name, omitBackground: true });
  console.log(name);
}
await b.close();
