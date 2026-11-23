// 李樱对照的视图表（纯数据，段.ts 也读）：照旧项目 模型/角色/李樱对照.tsx 的 VIEWS 原样搬（一秒一个视图），页面 900×1200 同旧 Composition。
// 方位角 az：0 = 正面（人朝 +Y），-90 = 机位在人的左手边（设定图侧视画的是左侧），180 = 背面；el 是仰角（度）。
// span：画面竖向装下的高度（格），centerZ、centerX：画面中心（格）；不给用 SPAN、CENTER_Z、0。
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';

export type View = { name: string; az: number; el: number; pose: FigurePose; ortho?: boolean; span?: number; centerZ?: number; centerX?: number };

export const SPAN = 2.5;
export const CENTER_Z = 1.02;
export const pageWidth = 900;
export const pageHeight = 1200;

const at = standPose([0, 0, 0]);
const leanPose: FigurePose = { ...at, armR: 8, armRRoll: -12, armL: 4, armLRoll: -12, legRRoll: -5, legLRoll: -5 };

// 第 0～2 个：正、侧、背，姿态机位照设定图摆（手臂外张、两腿叉开、机位略高），这样才能并排比外观。
// 第 3～5 个：正、侧、背，站直 + 平行投影，量各部位宽高用。
// 第 6～7 个：左前方 45° 斜侧（全身、上半身特写），核对带子、齿轮、发块的厚度。
// 第 8～9 个：三个齿轮（左胸、左肩、左腿外侧）的近景，正面和左前方 45° 各一张。
export const views: readonly View[] = [
  { name: '正-照设定图', az: 0, el: 8, pose: { ...at, armR: 10, armRRoll: -20, armL: 6, armLRoll: -18, legRRoll: -9, legLRoll: -9, legR: 4, legL: -4 } },
  { name: '侧-照设定图', az: -90, el: 6, pose: { ...at, armR: 38, armRRoll: -4, armL: -6, armLRoll: -4, legR: 3, legL: -3 } },
  { name: '背-照设定图', az: 180, el: 8, pose: { ...at, armR: 6, armRRoll: -18, armL: 10, armLRoll: -20, legRRoll: -9, legLRoll: -9, legR: -4, legL: 4 } },
  { name: '正-平行投影', az: 0, el: 0, pose: at, ortho: true },
  { name: '侧-平行投影', az: -90, el: 0, pose: at, ortho: true },
  { name: '背-平行投影', az: 180, el: 0, pose: at, ortho: true },
  { name: '斜45-全身', az: -45, el: 12, pose: leanPose },
  { name: '斜45-上半身', az: -45, el: 12, pose: leanPose, span: 1.45, centerZ: 1.36 },
  { name: '齿轮-正面', az: 0, el: 4, pose: { ...at, armLRoll: -12 }, span: 1.15, centerZ: 0.98, centerX: -0.22 },
  { name: '齿轮-斜45', az: -45, el: 8, pose: { ...at, armLRoll: -12 }, span: 1.15, centerZ: 0.98, centerX: -0.2 },
];
