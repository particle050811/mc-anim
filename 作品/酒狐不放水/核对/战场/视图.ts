// 战场核对的视图表（纯数据，段.ts 也读）：一秒一个视图。坐标照场景约定（Z 朝上：x 东、y 北、z 上，单位格），和教堂网格同一套，基岩顶面 z 7。
// 头一组是四种光（交手、双刀、蓄势、世界斩，再加星空褪掉以后）各看三样：同一个大机位、酒狐近景、亚波伦近景；后一组是场地的各个角落。
import type { CheckShot, Vec3 } from '@engine/段/核对段.ts';
import { b } from '../../场/1-教堂前/戏/交接.ts';
import type { GroundMark } from '../../特效/地痕项.ts';
import type { Gust } from '../../特效/花瓣项.ts';

export type View = CheckShot & {
  name: string;
  note?: string;
  /** 照场里哪一刻的光（秒），不给就是开打时 */
  when?: number;
  /** 天走到第几秒，不给就是这一秒 */
  clock?: number;
  /** 世界斩出刀后几秒；cover 是槽里星空还剩多少 */
  slash?: number;
  cover?: number;
  /** 柱子裂开多少 */
  split?: number;
  /** 两个人站在哪、朝哪（度，0 朝北） */
  fox?: { at: Vec3; yaw: number };
  her?: { at: Vec3; yaw: number };
  /** 无尽拔刀剑摆出来看 */
  blade?: boolean;
  /** 花瓣受的风、地上的痕迹、过了多久积了多厚。时刻照 petalSec 起的那只钟，一个视图走一秒 */
  gusts?: readonly Gust[];
  marks?: readonly GroundMark[];
  pile?: number;
  wind?: Vec3;
};
/** 每个视图里花瓣的钟都从这一秒起 */
export const petalSec = 20;

const lights = [
  { name: '交手', when: b(3) }, { name: '双刀', when: b(12) }, { name: '蓄势', when: b(32, 2) }, { name: '世界斩', when: b(35), slash: 3.4 }, { name: '星空褪掉', when: b(40, 3), slash: 12.8, cover: 0 },
] as const;
const people = { fox: { at: [40.4, -122.4, 7], yaw: -38 }, her: { at: [45.6, -115.6, 7.9], yaw: 138 } } as const;
const lit = (name: string, rest: Omit<View, 'name' | 'when'>): View[] => lights.map((l) => ({ ...l, ...rest, name: `${l.name}的光：${name}` }));

/** 五种痕迹排开看 */
const traces: readonly GroundMark[] = [
  { sec: 0, at: [36.8, -141.2, 7], kind: 'scorch', size: 1.5, seed: 3 }, { sec: 0, at: [44.2, -141.4, 7], kind: 'frost', size: 1.4, seed: 5 }, { sec: 0, at: [40.4, -141.6, 7], kind: 'crater', size: 1.4, seed: 7 },
  { sec: 0, at: [40, -138.4, 7], kind: 'slash', size: 6, dir: [1, 0.22, 0], seed: 9 }, { sec: 0, at: [40.6, -134.6, 7], kind: 'crater', size: 2.2, seed: 12 }, { sec: 0, at: [47, -136, 7], kind: 'sweep', size: 3 },
];
export const views: readonly View[] = [
  ...lit('大机位', { eye: [33.6, -132.4, 8.5], target: [44.6, -112, 12.6], fov: 56, ...people }),
  ...lit('酒狐近景', { eye: [38.7, -127.2, 8.4], target: [40.5, -123, 8.2], fov: 34, fox: { at: [40.4, -122.8, 7], yaw: 160 } }),
  ...lit('亚波伦近景', { eye: [44, -120.4, 9], target: [45.8, -115.8, 9.5], fov: 36, her: { at: [45.8, -115.8, 7.9], yaw: 160 } }),
  { name: '从南边高处看战场', eye: [96.3, -214.6, 58.4], target: [46, -112, 10], fov: 44 },
  { name: '从高处看出去：平地和天边', eye: [43, -96, 44], target: [-60, -190, 6], fov: 62 },
  { name: '站在战场中间看教堂', eye: [30.4, -160.3, 9.2], target: [44, -90, 22], fov: 56 },
  { name: '贴着地往西看', eye: [70, -132, 7.35], target: [-20, -140, 9.5], fov: 58 },
  { name: '贴着地往南看', eye: [50, -112, 7.5], target: [40, -172, 10], fov: 58 },
  { name: '贴着地往东看', eye: [18, -126, 7.4], target: [110, -134, 11], fov: 58 },
  ...[0.15, 0.5, 1.1, 1.9, 2.8, 4.2].map((t): View => ({ name: `正东喷上来 ${t} 秒`, eye: [18, -126, 9.4], target: [110, -132, 22], fov: 40, clock: 17.13 + t })),
  { name: '门洞和院子', eye: [47, -112, 8.6], target: [43.5, -78, 12], fov: 50 },
  { name: '空腔里的黑曜石柱', eye: [47.1, -132.6, -6.9], target: [52.5, -129, -4.4], fov: 62 },
  { name: '出刀 0.08 秒：白线', eye: [17.2, -131.6, 11.3], target: [120, -129, 9], fov: 50, when: b(33) + 0.08, slash: 0.08 },
  { name: '出刀 0.4 秒：撑开', eye: [17.2, -131.6, 11.3], target: [120, -129, 9], fov: 50, when: b(33) + 0.4, slash: 0.4 },
  { name: '高处看断面盖着星空', eye: [24.6, -156.8, 36.2], target: [66, -128, 0], fov: 50, when: b(35), slash: 3 },
  { name: '褪完，露出方块', eye: [24.6, -156.8, 36.2], target: [66, -128, 0], fov: 50, when: b(41), slash: 12, cover: 0, split: 1 },
  ...([['一圈推开', 'ring'], ['顺着一道拖过去', 'wake'], ['往上卷', 'lift']] as const).map(([name, kind]): View => ({ name: `花瓣：${name}`, eye: [30, -153, 9.4], target: [43, -139, 8.4], fov: 54, gusts: [{ sec: petalSec + 0.05, at: kind === 'wake' ? [34, -140, 7] : [41, -141, 7], radius: kind === 'ring' ? 14 : kind === 'wake' ? 18 : 6, power: 1, kind, dir: [1, 0.1, 0] }] })),
  ...[0.06, 0.6, 2.4, 8].map((age): View => ({ name: `地痕：留下 ${age} 秒`, eye: [36.5, -146.6, 9.6], target: [40.2, -139.6, 6.9], fov: 58, marks: traces.map((m) => ({ ...m, sec: petalSec + 0.5 - age })) })),
  { name: '花瓣：大风里斜着飞', eye: [33.6, -132.4, 8.5], target: [44.6, -112, 12.6], fov: 56, wind: [-13, 5, 0], ...people },
  { name: '花瓣：过了很久，积厚了', eye: [30, -153, 9.4], target: [43, -139, 8.4], fov: 54, pile: 1 },
  { name: '无尽拔刀剑', eye: [30.2, -121.4, 9.2], target: [30.2, -118, 9.1], fov: 34, blade: true },
];
