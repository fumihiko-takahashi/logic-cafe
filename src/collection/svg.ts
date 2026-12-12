// SVG の説明コメントを取り除く（画面に出す前に、サイズを減らすため）
export const stripSvgComments = (svg: string): string => svg.replace(/<!--[\s\S]*?-->/g, '');
