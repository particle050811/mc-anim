// 神匠锻铸之砧的版面（界面像素）和它在画面里的位置。二维界面照这里画，三维聚合从同一处算部件的起点。
import type { Part } from './部件表.ts';

/** 左边工具格占到哪、台身多宽、整个界面多大、一个界面像素是几个画面像素（1280×720） */
export const gui = { rack: 112, width: 442, height: 191, scale: 8 / 3 } as const;
/** 九乘九的格子：第一格左上角（相对台身）、格距 */
const grid = { x: 7, y: 22, pitch: 18 } as const;
/** 格子的左上角、中心（界面像素，从整个界面左上角量） */
export const cellCorner = (p: { x: number; y: number }) => ({ x: gui.rack + grid.x + grid.pitch * p.x, y: grid.y + grid.pitch * p.y });
export const cellCenter = (p: { x: number; y: number }) => cellCorner({ x: p.x + 0.5, y: p.y + 0.5 });
/** 箭头和成品格放在右下角的空处，刀和鞘都到不了那里 */
export const arrowAt = { x: gui.rack + 104, y: 148 } as const;
export const resultAtCell = { x: gui.rack + 136, y: 143.5 } as const;
/** 界面像素 → 1280×720 画面像素 */
export const toScreen = (p: { x: number; y: number }) => ({ x: 640 + (p.x - gui.width / 2) * gui.scale, y: 360 + (p.y - gui.height / 2) * gui.scale });
/** 部件画在哪、画多大（1280×720 画面像素） */
export const partSpot = (p: Part) => { const c = cellCenter(p), [dx, dy] = p.nudge ?? [0, 0]; return toScreen({ x: c.x + dx, y: c.y + dy }); };
export const partSize = (p: Part) => p.size * gui.scale;
