// 抽刀（10:1～11:2.8，一镜到底）：酒狐急停低头，扯下白狐面具甩掉，从撑开的裂缝里抽出第二把刀，两把刀点亮，冲出去。动作、光、声音都在 双刀-抽刀.ts，这里只管接在哪、朝哪、哪几拍。
import { headingOf } from '../轨.ts';
import { add, cam, key } from './小工具.ts';
import { drawSpot, onGround, perch, starts } from './交接.ts';
import { drawBlade, slowBeats, type DrawBeats } from './双刀-抽刀.ts';
import { dualPoses } from './双刀-招式.ts';
import type { Act } from './类型.ts';

const spot = onGround(drawSpot), late = Object.fromEntries(Object.entries(slowBeats).map(([k, v]) => [k, v + 1])) as DrawBeats;
/** 面朝 perch：她在那边攒陨石、埋龙卷 */
export const scene = drawBlade({ at: spot, heading: headingOf(perch[0] - spot[0], perch[1] - spot[1]), bar: 10, beats: late });
const { act, when } = scene, { fox } = act, flying = fox.at(starts.ring);
/** 抽刀 → 六柱（11:2.8）：酒狐已经平飞出去，照起冲那一下的劲算的 */
export const toRing = { t: starts.ring, fox: add(flying, 0, 0, -onGround([0, 0, 0])[2]), her: perch } as const;

export const draw: Act = {
  ...act, to: starts.ring,
  fox: { ...fox, poses: [...fox.poses, key(when.dash + 0.08, dualPoses.glide, 'out')] },
  // 冲出去那一小截先从侧面跟着，接「六柱」的人定这一刀怎么切
  shots: [...act.shots, { name: '抽刀-冲', from: when.dash, cam: (t) => { const p = fox.at(t), side = scene.way([-3.4, 0, 1.3]), back = scene.way([0, -1.6, 0.9]); return cam(add(p, ...side), add(p, ...back), 50); } }],
  dim: scene.hush, spark: scene.spark,
};
