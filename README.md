# Logic Cafe

謎を解いて、世界のカフェをめぐる旅へ。大人がひと息つきながら頭をほぐす、静かなパズル集。

公開 URL: https://fumihiko-takahashi.github.io/logic-cafe/

## 開発

```bash
npm install
npm run dev
npm test
npm run build
```

## 図鑑のカードを足す

- 街：`src/data/collection/cities.json` に 1 件、`src/data/collection/city-art/<id>.svg` にイラストを 1 枚
- メニュー：`src/data/collection/menus.json` に 1 件、`src/data/collection/menu-art/<id>.svg` にイラストを 1 枚
- イラストの描き方は [docs/ART.md](docs/ART.md)。`npm run art-sheet -- city /tmp/sheet.png` で並べて確認できます
- 世界地図の形を作り直すときは `npm run map`

## 公開

main へ push すると GitHub Actions でビルドして GitHub Pages に公開されます。
初回のみ、リポジトリの Settings → Pages で Source を「GitHub Actions」にしてください。

## 設計

[docs/DESIGN.md](docs/DESIGN.md)・イラスト：[docs/ART.md](docs/ART.md)
