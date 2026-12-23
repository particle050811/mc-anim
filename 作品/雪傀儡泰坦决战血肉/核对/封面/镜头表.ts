// 封面的方案表：S11「一颗雪球」扔出去那一刻（用户 12-22 点的），重新摆机位。先按 4:3 构图，也就是画面正中那块，B 站首页推荐用的是它；16:9 是同一张往两边多出一截（用户 12-23）。
// 竖版给抖音，只看正中 9:16。纯数据，段.ts、地形视图.ts 也读。一秒一个方案，最多排三个：转场按全片秒画（转场.ts），第 2.86 秒起会有树干扫过来挡住画面。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { mountainOn } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../演出/布光.ts';
import type { Shot } from '../../演出/镜头.ts';
import { stageCam, stageLook } from '../../演出/舞台.ts';
import { bodyDusk, mountainDusk } from '../../镜头/S09-血肉巨山/镜头.ts';

/** 山顶正中，那只眼睛原来的位置 */
export const farEye = mountainOn('lookup').crown;
const [sx, sy, sz] = stages.lookup.at;
/** 主角周围高出脚面的地形全挖掉：雪坡和它的白身子叠在一起，缩成小图分不清人。包的原点是 [0, 64, −4096]，方块 z 和场景 y 反着 */
const clearing = [{ from: [sx - 18, sz + 64, -4096 - sy - 18], to: [sx + 18, sz + 64 + 70, -4096 - sy + 18] }];
/** 主角站在舞台哪里 */
export const spot = [-0.5, 0] as const;
/** 除了 head 都相对主角的脚底 */
export type CoverPlan = {
  note: string;
  /** 主角垫高几米。镜头拉长、机位退远以后要压到脚面以下才仰得起来，脚在画面外，看不出垫过 */
  lift: number;
  /** 主角朝哪（度）。机位绕开几度它就转几度，近处的灯也跟着转，人在画面里的样子不变 */
  yaw: number;
  cam: Cam;
  ball: V3;
  ballSize: number;
  heart: V3;
  /** 山顶那颗头：往镜头探出几米、低头几度、眼睛睁多大、看哪边、瞳孔多宽。从山脚仰着看，不探出来眼睛下半截会被脖子挡住；探过 9 米脖子的接口就露出来了 */
  head: { reach: number; bow: number; open: number; gaze: readonly [number, number]; pupil: number };
  /** 速度线离眼睛多远起头（半个画面高是 1），别压在獠牙冠上 */
  raysFrom: number;
  /** 照主角的灯加亮几倍。竖版机位绕得多，太阳照不到朝着镜头的这几面 */
  fill?: number;
};
export const plans: readonly CoverPlan[] = [
  // 用户 12-22 定稿的那张，红心、姿势、灯都照它
  {
    note: '定稿', lift: 0, yaw: 172, cam: { pos: [-0.7, -3.4, 0.36], tgt: [-0.54, 0.1, 1.96], lens: 27.4 },
    ball: [-1.63, 0.73, 2.57], ballSize: 0.4, heart: [0.12, 0, 2.1], raysFrom: 0.5,
    head: { reach: 0, bow: 40, open: 1.25, gaze: [12, -11], pupil: 0.42 },
  },
  // 12-23 先按 4:3 重摆：镜头拉长，巨山放大四成；眼睛整个露出来盯着主角；雪球让开眼睛
  {
    note: '4比3', lift: 1.28, yaw: 181.3, cam: { pos: [-0.21, -5.3, -0.98], tgt: [-0.7, -1.9, 1.05], lens: 39 },
    ball: [-1.14, 0.17, 1.65], ballSize: 0.34, heart: [0.27, -0.22, 1.96], raysFrom: 0.7,
    head: { reach: 7, bow: 25, open: 1.2, gaze: [16, -15], pupil: 0.45 },
  },
  // 抖音竖版：巨山在上、主角在下
  {
    note: '竖版', lift: 0.66, yaw: 193.5, cam: { pos: [1.26, -5.33, -0.36], tgt: [0.42, -1.85, 1.43], lens: 30 },
    ball: [-0.57, 0, 2.04], ballSize: 0.34, heart: [0.28, -0.15, 1.95], raysFrom: 0.7, fill: 1.5,
    head: { reach: 7, bow: 25, open: 1.2, gaze: [10, -20], pupil: 0.45 },
  },
];

const stage = stages.lookup;
/** 照主角的几盏灯，位置是主角朝 172 度时量的 */
const nearLamps: readonly { at: V3; radius: number; color: string; strength: number; wrap: number }[] = [
  { at: [0.1, -1.5, 0.35], radius: 3.4, color: '#fff0e0', strength: 1.7, wrap: 0.25 },
  { at: [0.1, -1.0, 1.75], radius: 1.7, color: '#ffa04a', strength: 2.6, wrap: 0.3 },
  { at: [-2.2, 2.4, 3.2], radius: 6, color: '#ff3fb4', strength: 2, wrap: 0.2 },
];
export const shots: readonly Shot[] = plans.map(({ note, lift, yaw, cam: { pos, tgt, lens }, fill = 1 }, i) => {
  const from = ([x, y, z]: V3): V3 => [spot[0] + x, spot[1] + y, lift + z], c = Math.cos(rad(yaw - 172)), s = Math.sin(rad(yaw - 172));
  return {
    key: `封面${i + 1}-${note}`,
    start: i,
    end: i + 1,
    terrain: { ...fleshLand, far: 900, cutouts: clearing },
    stage,
    frame: () => ({
      cam: stageCam(stage, { pos: from(pos), tgt: from(tgt), lens }),
      look: stageLook(stage, mixLook(mountainDusk, {
        ...bodyDusk,
        sun: { strength: 0.9 },
        grade: { vignette: 0.42 },
        lamps: [
          ...nearLamps.map(({ at: [x, y, z], strength, ...lamp }) => ({ pos: from([x * c - y * s, x * s + y * c, z]), strength: strength * fill, ...lamp })),
          { pos: [farEye[0] + 5, farEye[1] - 32, farEye[2] - 12], radius: 52, color: '#ff5cc4', strength: 3.6, wrap: 0.4 },
          { pos: [farEye[0] + 62, farEye[1] - 20, farEye[2] - 40], radius: 80, color: '#b4a0ff', strength: 2.6, wrap: 0.45 },
          // 正面补一盏，缩成小图时巨山的身子才不是一团黑
          { pos: [farEye[0] - 30, farEye[1] - 60, farEye[2] - 60], radius: 90, color: '#ff6a8a', strength: 1.3, wrap: 0.5 },
        ],
        focus: { dist: 100, depth: 110, blur: 1.4 },
        ink: { fadeFrom: 160, fadeTo: 500 },
      })),
      near: 0.1,
      far: 1200,
    }),
  };
});
