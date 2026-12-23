// 亚波伦招式核对：总表一页六招，每招正面、四分之三侧各一个；表情一页六张脸；连帧一页一招，从左到右、从上到下是时间。格子下面写键和一句说明，别的路照着挑。纯数据，段.ts 也读。
import type { V3 } from '@engine/core/坐标.ts';
import type { HerFace, HerFacePose } from '../../角色/亚波伦表情.ts';
import type { HerKey, HerPoseName } from '../../角色/亚波伦招式.ts';

/** 一格：站在哪一列哪一排、朝哪、哪一刻、招式怎么排；dummy 是对面站着的假人离多远 */
export type Cell = { label: string; note: string; col: number; row: number; yaw: number; t: number; keys: readonly HerKey[]; face?: HerFace | HerFacePose; dummy?: number };
/** 格子之间横竖各隔多远（格），画面正中对着多高。格子窄的是近看脸：不画杖和头上的眼形环 */
export type Grid = { cols: number; across: number; down: number; middle: number };
export const isClose = (g: Grid) => g.across < 2;
export type View = { name: string; cells: readonly Cell[]; grid: Grid };
const bodies: Grid = { cols: 6, across: 2.9, down: 4.3, middle: 0.6 }, heads: Grid = { cols: 3, across: 0.94, down: 0.79, middle: 1.55 };
/** 第几列第几排的脚底在哪。近看脸时后一排往镜头这边挪，帽子盖住前一排的身子 */
export const footOf = (c: Pick<Cell, 'col' | 'row'>, g: Grid): V3 => [(c.col - (g.cols - 1) / 2) * g.across, isClose(g) ? -c.row * 3 : 0, (0.5 - c.row) * g.down - (isClose(g) ? 0 : 0.1)];

/** 表里每一招一句话说清是什么 */
const notes: Record<HerPoseName, string> = {
  block: '横杖架刀', sweepWind: '横抡·预备', sweepEnd: '横抡·收势', slamWind: '抡圆了砸·预备', slamEnd: '抡圆了砸·砸下', butt: '杖尾往前戳',
  push: '左手推出气浪', stomp: '杖尾拄地', snap: '打响指', spread: '两手摊开', dust: '掸肩', glance: '低头瞥一眼',
  beckon: '勾手指', reel: '挨刀后仰', legCoil: '蛛腿竖起（刺的预备）', legStab: '蛛腿前刺', legShield: '蛛腿合拢当盾',
};
const faceNotes: Record<HerFace, string> = {
  calm: '平时', closed: '闭眼', down: '往下瞥', side: '斜眼看（往她左边）', sideR: '斜眼看（往她右边）', bored: '半睁着，懒得理',
  smirk: '笑一下', glare: '眯眼盯着', yawn: '打哈欠', hurt: '挨了一下', strain: '咬牙硬顶', shock: '惊讶（第一次变脸）',
};
const pages = <T,>(items: readonly T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, p) => items.slice(p * size, (p + 1) * size));
const moves = pages(Object.keys(notes) as HerPoseName[], 6).map((names, p): View => ({
  name: `总表 ${p + 1}`, grid: bodies,
  cells: names.flatMap((pose, i) => [180, 140].map((yaw, k): Cell => ({ label: pose, note: `${notes[pose]}${k ? '（侧前）' : ''}`, col: (i % 3) * 2 + k, row: Math.floor(i / 3), yaw, t: 0.4, keys: [{ t: 0, pose }] }))),
}));
const faces = pages(Object.keys(faceNotes) as HerFace[], 6).map((names, p): View => ({
  name: `表情 ${p + 1}`, grid: heads, cells: names.map((face, i): Cell => ({ label: face, note: faceNotes[face], col: i % 3, row: Math.floor(i / 3), yaw: 172, t: 0.4, keys: [], face })),
}));
/** 一串连帧：从 from 到 to 摊成 2 × 6 格 */
const strip = (name: string, keys: readonly HerKey[], from: number, to: number, o: { yaw?: number; dummy?: number } = {}): View => ({
  name: `连帧 ${name}`, grid: bodies,
  cells: Array.from({ length: 12 }, (_, i): Cell => { const t = from + ((to - from) * i) / 11; return { label: `${Math.round(t * 60)} 帧`, note: '', col: i % 6, row: Math.floor(i / 6), yaw: o.yaw ?? 128, t, keys, dummy: o.dummy }; }),
});
const seq = (...keys: [number, HerKey['pose'], HerKey['ease']?][]): HerKey[] => keys.map(([t, pose, ease]) => ({ t, pose, ease }));
export const views: readonly View[] = [
  ...moves, ...faces,
  strip('横抡', seq([0, 'free'], [0.22, 'sweepWind', 'out'], [0.3, 'sweepWind'], [0.42, 'sweepEnd', 'snap'], [0.6, 'sweepEnd'], [0.95, 'free']), 0.04, 0.7),
  strip('砸地', seq([0, 'free'], [0.25, 'slamWind', 'out'], [0.34, 'slamWind'], [0.46, 'slamEnd', 'snap'], [0.7, 'slamEnd'], [1.1, 'free']), 0.04, 0.74),
  strip('蛛腿刺', seq([0, 'free'], [0.22, 'legCoil', 'out'], [0.3, 'legCoil'], [0.4, 'legStab', 'snap'], [0.52, 'legStab'], [0.9, 'free']), 0.04, 0.7, { dummy: 2.4 }),
];
