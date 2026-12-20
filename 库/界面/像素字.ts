// 默认像素字（绑定资产 `字体/像素字`）：底层点阵光栅化、字宽与折行统一复用 `./像素字表.ts`，保持原有按字符折行与 CSS 颜色接口不变。
import raw from 'asset:字体/像素字';
import { lineHeight, makePixelFont } from './像素字表.ts';

export { lineHeight };

const defaultFont = makePixelFont(raw, '字体/像素字', (ch) => `像素字.json 里没有「${ch}」，先跑 npm run 取材 -- 6-3-2思索（字从各个思索镜头的 文案.json 取）`);

/** 文字阴影往右下偏多少（界面像素）：位图字 1、unihex 0.5；粗体的第二遍也偏这么多 */
export const shadowOffset = (ch: string) => defaultFont.shadowOffset(ch);

export const textWidth = (text: string) => defaultFont.textWidth(text);

/** 按宽度折行（界面像素，按字符硬折） */
export const wrapText = (text: string, maxWidth: number): string[] => defaultFont.wrapText(text, maxWidth, true);

/** 画一行字：x、y 是行顶左上角（界面像素），color 是 CSS 颜色（支持 rgba）；bold 照原版粗体右移叠画一遍 */
export const drawText = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale: number, bold = false) =>
  defaultFont.drawCss(ctx, text, x, y, color, scale, bold);
