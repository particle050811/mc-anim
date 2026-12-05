// 核对-人物动作 各视图共用的：视图、场上的人的形状，场子里的跑道，跟拍机位，匀速疾跑。纯函数。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintCadence } from '@库/角色/疾跑.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import type { BladeAim } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import type { BowAim, StaffAim } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import type { SheathAim } from '../../篇/古城寻卷/借刀/动作/招式-李樱.ts';

export type Who = '李樱' | '黄叛' | '刘心忠';
/** 场上的人：sheath 给了且 inHand 时刀鞘在左手里（李樱刀鞘击），腰上不画；rigid：黄叛、刘心忠照原来整根方盒的腿和胳膊画（对比用，默认弯膝弯肘） */
export type Actor = { who: Who; pose: FigurePose; blade?: BladeAim; bow?: BowAim; staff?: StaffAim; sheath?: SheathAim; bank?: number; bankPivot?: number; hurt?: boolean; rigid?: boolean };
/** 场上另摆的盒子（场景坐标 [x0,y0,z0,x1,y1,z1]）和颜色：墙、矮墙、靶子、箭 */
export type Box = readonly number[] | { box: readonly number[]; color: string };
/** 一个视图：长 length 秒；cam、actors 按视图里的秒 τ 给；frames 是接触表取的帧（视图里的帧号）；props 场上另摆的盒子（固定的，或按 τ 动的） */
export type View = { name: string; length: number; note?: string; cam: (τ: number) => Cam; actors: (τ: number) => Actor[]; frames: readonly number[]; props?: readonly Box[] | ((τ: number) => readonly Box[]) };

// 场子北边一条东西向的跑道（游戏 z 217，x −907～−843 地面平，北边 z 212～214 是墙）；往东跑 yaw −90。
// 地面顶在游戏 y −51（片场存档、古城碰撞的方块格都是这样），场景 z −1：视图里的 z 都按离地面算（地面 = 0），画面、碰撞体检统一往下挪 FLOOR_Z
export const FLOOR_Z = G4(0, -51, 0)[2];
export const LANE_Y = G4(0, 0, 217)[1];
export const ARENA_X0 = G4(-905, -50, 0)[0];
export const EAST = -90;
/** 跑道上 x 处的脚底（场景） */
export const lane = (x: number, dy = 0, z = 0): V3 => [x, LANE_Y + dy, z];

/** 跟拍：人在 p，机位在它的南（S）、东（E）等方向 dist 格处、比脚底高 h，看比脚底高 look 的那一点 */
export const follow = (p: readonly number[], dir: 'S' | 'N' | 'E' | 'W' | 'SE' | 'SW' | 'NE' | 'NW', dist: number, h = 1.0, lens = 24, look = 0.9): Cam => {
  const d = { S: [0, -1], N: [0, 1], E: [1, 0], W: [-1, 0], SE: [0.7071, -0.7071], SW: [-0.7071, -0.7071], NE: [0.7071, 0.7071], NW: [-0.7071, 0.7071] }[dir]!;
  return { pos: [p[0]! + d[0]! * dist, p[1]! + d[1]! * dist, p[2]! + h], tgt: [p[0]!, p[1]!, p[2]! + look], lens };
};
/** 定机位：看着 p，从 dir 方向 dist 格处 */
export const fixedCam = (p: readonly number[], dir: Parameters<typeof follow>[1], dist: number, h = 1.0, lens = 24, look = 0.9) => () => follow(p, dir, dist, h, lens, look);

/** 匀速疾跑：τ 秒、从 x0 往东、v 米/秒 */
export const steadyRun = (x0: number, v: number, τ: number, dy = 0) => ({ loc: lane(x0 + v * τ, dy), cycles: sprintCadence(v) * τ });
/** 一个疾跑周期的帧号（60 帧） */
export const cycleFrames = (v: number) => Array.from({ length: Math.round(60 / sprintCadence(v)) }, (_, i) => i);
/** 帧号 → 秒 */
export const fr = (n: number) => n / 60;
