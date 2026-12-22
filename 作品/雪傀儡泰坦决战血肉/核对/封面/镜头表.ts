// 封面的方案表：S11「一颗雪球」扔出去那一刻（用户 12-22 点的），重新摆机位。主体都放在中间 4:3 里，B 站首页按 4:3 裁。纯数据，段.ts、地形视图.ts 也读。
import type { V3 } from '@engine/core/坐标.ts';
import { mountainOn } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../演出/布光.ts';
import type { Shot } from '../../演出/镜头.ts';
import { stageCam, stageLook } from '../../演出/舞台.ts';
import { bodyDusk, mountainDusk } from '../../镜头/S09-血肉巨山/镜头.ts';

/** 山顶那只眼睛 */
export const farEye = mountainOn('lookup').crown;
const [sx, sy, sz] = stages.lookup.at;
/** 主角周围高出脚面的地形全挖掉：雪坡和它的白身子叠在一起，缩成小图分不清人。包的原点是 [0, 64, −4096]，方块 z 和场景 y 反着 */
const clearing = [{ from: [sx - 18, sz + 64, -4096 - sy - 18], to: [sx + 18, sz + 64 + 70, -4096 - sy + 18] }];
/** 主角站哪、机位、瞄点（后两个相对主角）。比 S11 退远一点、镜头长一点，巨山显得更大 */
export const hero: V3 = [-0.5, 0, 0];
const [pos, tgt]: V3[] = [[-0.7, -3.4, 0.36], [-0.54, 0.1, 1.96]], lens = 27.4;
export type CoverPlan = { note: string; hearts: boolean };
export const plans: readonly CoverPlan[] = [
  { note: '带两颗红心', hearts: true },
  { note: '不带红心', hearts: false },
];

const stage = stages.lookup;
const [hx, hy, hz] = hero;
export const shots: readonly Shot[] = plans.map(({ note }, i) => ({
  key: `封面${i + 1}-${note}`,
  start: i,
  end: i + 1,
  terrain: { ...fleshLand, far: 900, cutouts: clearing },
  stage,
  frame: () => ({
    cam: stageCam(stage, { pos: [hx + pos[0], hy + pos[1], hz + pos[2]], tgt: [hx + tgt[0], hy + tgt[1], hz + tgt[2]], lens }),
    look: stageLook(stage, mixLook(mountainDusk, {
      ...bodyDusk,
      sun: { strength: 0.9 },
      grade: { vignette: 0.42 },
      lamps: [
        { pos: [hx + 0.1, -1.5, 0.35], radius: 3.4, color: '#fff0e0', strength: 1.7, wrap: 0.25 },
        { pos: [hx + 0.1, -1.0, 1.75], radius: 1.7, color: '#ffa04a', strength: 2.6, wrap: 0.3 },
        { pos: [hx - 2.2, 2.4, 3.2], radius: 6, color: '#ff3fb4', strength: 2, wrap: 0.2 },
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
}));
