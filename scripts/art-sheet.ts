// イラストの見本帳を作って撮影する（描いた絵の確認用）。
// 実行：node scripts/art-sheet.ts <city|menu|beans> <出力 png> [id,id,...]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// Playwright はプロジェクトに入れず、端末に入っているものを使う
const require = createRequire(import.meta.url);
let pw: typeof import('playwright');
try {
  pw = require('playwright');
} catch {
  pw = require(execSync('npm root -g').toString().trim() + '/playwright');
}
const { chromium } = pw;

const [kind = 'city', out = 'art-sheet.png', only] = process.argv.slice(2);
const root = new URL('../', import.meta.url);
const css = readFileSync(new URL('src/styles/art.css', root), 'utf8');
const wide = kind === 'city';
const h = wide ? 140 : 200;
let items: { id: string; markup: string }[] = [];
if (kind === 'city' || kind === 'menu') {
  const dir = new URL(`src/data/collection/${kind}-art/`, root);
  items = readdirSync(dir).filter((f) => f.endsWith('.svg')).sort().map((f) => ({ id: f.replace('.svg', ''), markup: readFileSync(new URL(f, dir), 'utf8') }));
} else {
  const { beanArt } = await import(new URL('src/data/collection/beans-art.ts', root).href);
  const file = new URL(process.env.BEANS_JSON ? `file://${process.env.BEANS_JSON}` : 'src/data/collection/beans.json', root);
  items = JSON.parse(readFileSync(file, 'utf8')).map((b: { id: string }) => ({ id: b.id, markup: beanArt(b) }));
}
if (only) items = items.filter((i) => only.split(',').includes(i.id));
const cell = (i: { id: string; markup: string }) => `<figure><svg class="art" viewBox="0 0 200 ${h}"><rect class="plate" width="200" height="${h}"/><g class="fills">${i.markup}</g><g class="lines">${i.markup}</g></svg><figcaption>${i.id}</figcaption></figure>`;
const html = `<!doctype html><meta charset="utf-8"><style>${css}
body{margin:0;padding:16px;background:#F5EFE6;font:13px system-ui;--font-head:serif}
main{display:grid;grid-template-columns:repeat(${wide ? 3 : 4},${wide ? 360 : 260}px);gap:14px}
figure{margin:0;background:#FBF8F3;border:1px solid #E3D9CC;border-radius:6px;padding:8px}figcaption{color:#7A6A5E;margin-top:4px}</style><main>${items.map(cell).join('')}</main>`;
const tmp = `/tmp/art-sheet-${process.pid}.html`;
writeFileSync(tmp, html);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: wide ? 1160 : 1140, height: 400 }, deviceScaleFactor: 1 });
await p.goto('file://' + tmp);
await p.screenshot({ path: out, fullPage: true });
await b.close();
console.log(items.length, 'items →', out);
