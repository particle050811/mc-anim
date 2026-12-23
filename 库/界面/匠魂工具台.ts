// 匠魂 2 工具装配台那几块界面零件：台身、格子、箭头、成品格、左边挂着的工具按钮、右边的附加栏。切图坐标出自 1.12.2-2.13.0.183 的
// GuiToolStation、GuiButtonsToolStation、GuiInfoPanel，匠魂拔刀剑附属的拔刀剑锻造台用的也是这几张图。
// 只按坐标切图、不引贴图：toolstation.png、panel.png、icons.png 由作品 import 了传进来。单位是界面像素，画之前先把 ctx 缩放好。
import type { Png } from '../../engine/model/贴图.ts';

const canvases = new WeakMap<Png, HTMLCanvasElement>();
/** 贴图转成同样大的画布，好交给 drawImage；一张图只转一次 */
export const pngCanvas = (tex: Png): HTMLCanvasElement => {
  const kept = canvases.get(tex);
  if (kept) return kept;
  const canvas = document.createElement('canvas');
  canvas.width = tex.w;
  canvas.height = tex.h;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(tex.w, tex.h);
  image.data.set(tex.px);
  ctx.putImageData(image, 0, 0);
  canvases.set(tex, canvas);
  return canvas;
};

export const hexChannels = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** 深色栏上的字：材料色太暗就往白里提，色相不变 */
export const legibleOnDark = (hex: string) => {
  const [r, g, b] = hexChannels(hex), y = 0.25 * r + 0.63 * g + 0.12 * b, w = Math.max(0, (172 - y) / (255 - y || 1));
  return '#' + [r, g, b].map((c) => Math.round(c + (255 - c) * w).toString(16).padStart(2, '0')).join('');
};

type Ctx = CanvasRenderingContext2D;
export const stationWidth = 176;
/** 台身：上下两条边照原样，中间那截拉到要的高 */
export const drawStation = (ctx: Ctx, station: Png, height: number) => {
  const sheet = pngCanvas(station);
  ctx.drawImage(sheet, 0, 0, 176, 4, 0, 0, 176, 4);
  ctx.drawImage(sheet, 0, 79, 176, 4, 0, 4, 176, height - 10);
  ctx.drawImage(sheet, 0, 167, 176, 6, 0, height - 6, 176, 6);
};
/** 十八像素见方的物品格，x、y 是左上角 */
export const drawSlot = (ctx: Ctx, station: Png, x: number, y: number) => ctx.drawImage(pngCanvas(station), 7, 91, 18, 18, x, y, 18, 18);
export const drawArrow = (ctx: Ctx, station: Png, x: number, y: number) => ctx.drawImage(pngCanvas(station), 89, 37, 23, 17, x, y, 23, 17);
/** 二十六像素见方的成品格 */
export const drawResultSlot = (ctx: Ctx, station: Png, x: number, y: number) => ctx.drawImage(pngCanvas(station), 119, 33, 26, 26, x, y, 26, 26);

/** 右边的附加栏，两边各五像素的框，中间按宽、高拉开。metal = 锻造台那套金属皮，否则是木头的 */
export const drawSidePane = (ctx: Ctx, panel: Png, x: number, width: number, metal = true, height = 191) => {
  const frame = pngCanvas(panel), base = metal ? 83 : 0;
  const strip = (src: number, srcHeight: number, y: number, height: number) => {
    ctx.drawImage(frame, 126, src, 5, srcHeight, x, y, 5, height);
    ctx.drawImage(frame, 131, src, 116, srcHeight, x + 5, y, width - 10, height);
    ctx.drawImage(frame, 247, src, 5, srcHeight, x + width - 5, y, 5, height);
  };
  strip(base, 5, 0, 5);
  strip(base + 5, 71, 5, height - 12);
  strip(base + 76, 7, height - 7, 7);
};

/** 左边一排排挂着的按钮：每颗十八见方，隔二十二一颗 */
export const buttonRack = { pitch: 22, edge: 18 } as const;
export type RackButton = 'idle' | 'hover' | 'selected';
/** x、y 是第一颗按钮的左上角；横梁向左右各伸出 2、向上伸出 9。图案由 drawIcon 画，画的时候原点已经挪到按钮左上角 */
export const drawButtonRack = (
  ctx: Ctx, station: Png, icons: Png,
  { x, y, count, columns, metal = true, beam = true }: { x: number; y: number; count: number; columns: number; metal?: boolean; beam?: boolean },
  stateOf: (i: number) => RackButton, drawIcon: (i: number) => void,
) => {
  const body = pngCanvas(station), atlas = pngCanvas(icons), { pitch, edge } = buttonRack, width = pitch * (columns - 1) + edge;
  const chain = metal ? 36 : 18, beamV = metal ? 187 : 180;
  ctx.save();
  ctx.translate(x, y);
  if (beam) {
    ctx.drawImage(body, 0, beamV, 2, 7, -2, -9, 2, 7);
    ctx.drawImage(body, 2, beamV, 129, 7, 0, -9, width, 7);
    ctx.drawImage(body, 131, beamV, 2, 7, width, -9, 2, 7);
  }
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate((i % columns) * pitch, Math.floor(i / columns) * pitch);
    if (beam || i >= columns) ctx.drawImage(body, chain, 176, 18, 2, 0, -2, 18, 2);
    if (i + columns < count) ctx.drawImage(body, chain, 174, 18, 2, 0, 18, 18, 2);
    ctx.drawImage(atlas, { selected: 144, hover: 216, idle: 180 }[stateOf(i)], metal ? 198 : 180, edge, edge, 0, 0, edge, edge);
    drawIcon(i);
    ctx.restore();
  }
  ctx.restore();
};
/** 「修复&强化」那颗按钮的铁砧图案 */
export const drawRepairIcon = (ctx: Ctx, icons: Png) => ctx.drawImage(pngCanvas(icons), 54, 0, 18, 18, 0, 0, 18, 18);
