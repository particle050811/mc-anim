// 亚波伦招式核对：总表一页六招，每招正面、四分之三侧各一个；连帧一页一招，从左到右是时间。格子下面写招式的键和一句说明，别的路照着挑。纯数据，段.ts 也读。
import type { V3 } from '@engine/core/坐标.ts';
import type { HerKey, HerPoseName } from '../../角色/亚波伦招式.ts';

/** 一格：站在哪一列哪一排、朝哪、哪一刻、招式怎么排；dummy 是对面站着的假人离多远 */
export type Cell = { label: string; note: string; col: number; row: number; yaw: number; t: number; keys: readonly HerKey[]; dummy?: number };
export type View = { name: string; cells: readonly Cell[]; cols: number };

/** 表里每一招一句话说清是什么 */
const notes: Record<HerPoseName, string> = {
  block: '横杖架刀', sweepWind: '横抡·预备', sweepEnd: '横抡·收势', slamWind: '抡圆了砸·预备', slamEnd: '抡圆了砸·砸下', butt: '杖尾往前戳',
  push: '左手推出气浪', stomp: '杖尾拄地', snap: '打响指', spread: '两手摊开', dust: '掸肩', glance: '低头瞥一眼',
  beckon: '勾手指', reel: '挨刀后仰', legCoil: '蛛腿竖起（刺的预备）', legStab: '蛛腿前刺', legShield: '蛛腿合拢当盾',
};
const names = Object.keys(notes) as HerPoseName[], perPage = 6, cols = 6;
const sheets = Array.from({ length: Math.ceil(names.length / perPage) }, (_, p): View => ({
  name: `总表 ${p + 1}`, cols,
  cells: names.slice(p * perPage, (p + 1) * perPage).flatMap((pose, i) => [180, 140].map((yaw, k): Cell => ({ label: pose, note: `${notes[pose]}${k ? '（侧前）' : ''}`, col: (i % 3) * 2 + k, row: Math.floor(i / 3), yaw, t: 0.4, keys: [{ t: 0, pose }] }))),
}));
/** 一串连帧：从 from 到 to 摊成 2 × 6 格，四分之三侧 */
const strip = (name: string, keys: readonly HerKey[], from: number, to: number, o: { yaw?: number; dummy?: number } = {}): View => ({
  name: `连帧 ${name}`, cols,
  cells: Array.from({ length: 12 }, (_, i): Cell => { const t = from + ((to - from) * i) / 11; return { label: `${Math.round(t * 60)} 帧`, note: '', col: i % 6, row: Math.floor(i / 6), yaw: o.yaw ?? 128, t, keys, dummy: o.dummy }; }),
});
const seq = (...keys: [number, HerKey['pose'], HerKey['ease']?][]): HerKey[] => keys.map(([t, pose, ease]) => ({ t, pose, ease }));
export const views: readonly View[] = [
  ...sheets,
  strip('横抡', seq([0, 'free'], [0.22, 'sweepWind', 'out'], [0.3, 'sweepWind'], [0.42, 'sweepEnd', 'snap'], [0.6, 'sweepEnd'], [0.95, 'free']), 0.04, 0.7),
  strip('砸地', seq([0, 'free'], [0.25, 'slamWind', 'out'], [0.34, 'slamWind'], [0.46, 'slamEnd', 'snap'], [0.7, 'slamEnd'], [1.1, 'free']), 0.04, 0.74),
  strip('蛛腿刺', seq([0, 'free'], [0.22, 'legCoil', 'out'], [0.3, 'legCoil'], [0.4, 'legStab', 'snap'], [0.52, 'legStab'], [0.9, 'free']), 0.04, 0.7, { dummy: 2.4 }),
];
/** 格子之间隔多远（格），第几列第几排的脚底在哪 */
export const spacing = { across: 2.9, down: 4.3 } as const;
export const footOf = (c: Pick<Cell, 'col' | 'row'>, columns: number): V3 => [(c.col - (columns - 1) / 2) * spacing.across, 0, (0.5 - c.row) * spacing.down - 0.1];
