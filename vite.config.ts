import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// `vite build --mode artifact` は、Claude のアーティファクトで動作確認するためのビルド。
// 相対パスで配信し、フォントは Google Fonts から読み込む。
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: artifact ? './' : '/logic-cafe/',
    plugins: [
      preact(),
      artifact && {
        name: 'artifact-fonts',
        transformIndexHtml: (html: string) =>
          html.replace(
            '</head>',
            '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500&family=Zen+Old+Mincho:wght@700&display=swap" />\n</head>',
          ),
      },
    ],
    build: artifact ? { outDir: 'dist-artifact', assetsInlineLimit: 100000 } : {},
  };
});
