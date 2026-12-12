// 旅の消印の形（64×64 の座標）。画面の消印（Postmark.tsx）とアイコン作成（scripts/build-icons.ts）で共有する。
// node の型除去だけで読めるよう、ここには文字列と数値だけを置く。

/** カップ：本体・取っ手・湯気 */
export const CUP = {
  body: 'M14 26h30v8c0 10-7 16-15 16s-15-6-15-16z',
  handle: 'M44 30c8 0 8 12-1 12',
  steam: 'M24 20c-3-4 3-6 0-10M34 20c-3-4 3-6 0-10',
};
/** カップを丸の中に置くときの変換（scale で大きさだけ変える） */
export const cupTransform = (scale: number) => `translate(32 35) scale(${scale}) translate(-31 -34)`;

/** 文字入りの消印（画面の消印とアプリのアイコン） */
export const STAMP = {
  outer: 25,
  inner: 17,
  topArc: 'M11.8 32a20.2 20.2 0 0 1 40.4 0',
  bottomArc: 'M9.2 32a22.8 22.8 0 0 0 45.6 0',
  dots: [[14.5, 38], [49.5, 38]] as [number, number][],
  cupScale: 0.46,
};

/** 文字なしの小さな印（ヘッダーのロゴと favicon）。小さくてもつぶれないよう線を太く、カップを大きく */
export const MARK = { outer: 28, inner: 21.5, outerWidth: 3.6, innerWidth: 2, cupScale: 0.62 };

export const STAMP_RED = '#B4604C';
