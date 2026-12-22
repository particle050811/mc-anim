// S18b 环冰：泰坦周身悬着十几根方块拼成的巨型冰锥，尖都朝右；背景里巨山的触手举着酸液团也对准了它。冰锥一齐后缩蓄力，切走前射出去。接 S18a 直接切，不闪白。
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { slamTo } from '../../角色/姿势.ts';
import { liveCam } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { battleLook } from '../决战布光.ts';

export default defineShot({
  key: 'S18b-环冰',
  bar: 18,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => ({
    cam: liveCam({ pos: [-34, -84, 14], tgt: [16, 0, 32], lens: 28 }, clock.k, clock.film, { push: 0.06 }),
    look: battleLook(clock.film, 150, { lamps: [{ pos: [4, -20, 40], radius: 64, color: '#9fe0ff', strength: 0.7 + 1.1 * slamTo(clock.film, beatAt(18, 4) + 0.05, 0.5), wrap: 0.35 }, { pos: [64, -40, 26], radius: 62, color: '#ff3a6a', strength: 2.4, wrap: 0.35 }] }),
    near: 0.5,
    far: 1200,
  }),
});
