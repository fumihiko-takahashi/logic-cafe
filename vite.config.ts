import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// `vite build --mode artifact` は、Claude のアーティファクトで動作確認するためのビルド。
// 相対パスで配信し、フォントは Google Fonts から読み込む。
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: artifact ? './' : '/logic-cafe/',
    plugins: [
      preact(),
      // ホーム画面に追加でき、一度開けば電波のない所でも遊べるようにする（動作確認版では使わない）
      !artifact &&
        VitePWA({
          // 新しい版への切り替えは src/app/sw.ts で、遊んでいる最中を避けて行う
          registerType: 'prompt',
          injectRegister: false,
          includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
          manifest: {
            name: 'Logic Cafe Travel',
            short_name: 'Cafe Travel',
            description: '謎を解いて、世界のカフェをめぐる旅へ。大人がひと息つきながら頭をほぐす、静かなパズル集。',
            lang: 'ja',
            start_url: '.',
            scope: '.',
            display: 'standalone',
            background_color: '#F5EFE6',
            theme_color: '#F5EFE6',
            icons: [
              { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            // アプリ本体（図鑑の絵も含む）は最初に保存する。文字のフォントは数が多いので、使った分だけ保存する
            globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
            globIgnores: ['**/fonts-*.css'],
            maximumFileSizeToCacheInBytes: 600 * 1024,
            runtimeCaching: [
              {
                urlPattern: ({ url }) => /\/assets\/.*\.(woff2?|css)$/.test(url.pathname),
                handler: 'CacheFirst',
                options: { cacheName: 'logic-cafe-fonts', expiration: { maxEntries: 800 } },
              },
            ],
          },
        }),
      artifact && {
        name: 'artifact-fonts',
        transformIndexHtml: (html: string) =>
          html.replace(
            '</head>',
            '  <meta name="claude:search" content="Logic Cafe Travel の動作確認版。旅とカフェがテーマの 22 ジャンルのパズル集で、盤面に書きこむパズル（ナンプレ、ループ、ノノグラム、橋、照明、見えるビル、線つなぎ）、動かして試すパズル（敷き詰め、スライド、裏返し、水差し、数当て、詰め五目）、読んで考えるパズル（推理パズル、覆面算・虫食い算、ひらめき問題、規則当て）、数で組み立てるパズル（三枚の式、六角の和、カードの式、長方形の和、式の色当て）を遊べる。トップには「今いる街」のイラストと次の街までのスタンプ数が出る。解くたびにスタンプカードにスタンプが押され、カードが埋まると世界地図で次の街へ旅をして、ペン画に淡い色を付けたイラストの「旅のノート」（世界の街・世界のカフェメニュー・世界の豆）が集まる。" />\n' +
            '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500&family=Zen+Old+Mincho:wght@700&display=swap" />\n</head>',
          ),
      },
    ],
    build: artifact
      ? { outDir: 'dist-artifact', assetsInlineLimit: 100000 }
      : {
          // パズルの部分を本体と別のファイルにする（どちらも最初に保存できる大きさに収める）
          rollupOptions: {
            output: {
              manualChunks: (id: string) => (id.includes('/src/puzzles/') ? 'puzzles' : undefined),
            },
          },
        },
  };
});
