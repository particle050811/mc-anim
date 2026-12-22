// S24b 埋葬：先看清那张裂了的脸和眼里一点暖光，雪从头顶慢慢压下来，剩一条缝，合死，满眼是雪，接 S25a。
// 接 S23b 的抱姿：机位绕到右前方，脸才转得过来，扣在眼皮上的手在前景右边。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../演出/布光.ts';
import { liveCam } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;
/** 南瓜脸的中心，和镜头站哪 */
const face: V3 = [cx - 25, -8, cz - 5], eye: V3 = [cx - 4, -50, cz - 1];
/** 雪缝在脸前面十八米、对着镜头：比手还靠前，合上时把手整个埋进去 */
export const sealToward: V3 = [eye[0] - face[0], eye[1] - face[1], 0];
const far = Math.hypot(sealToward[0], sealToward[1]);
export const sealAt: V3 = [face[0] + (sealToward[0] / far) * 18.5, face[1] + (sealToward[1] / far) * 18.5, face[2] + 4.6];

/** 最后一条缝合死的那一刻，之后满眼是雪，留小半拍接 S25a */
export const sealedAt = beatAt(24, 4.6);

/** 被雪埋住以后眼前的颜色，下一镜从它里面透出来。不用纯白，刺眼 */
export const buried = { color: '#cfdef6', peak: 0.86 };

export default defineShot({
  key: 'S24b-埋葬',
  bar: 24,
  beat: 3,
  beats: 2,
  terrain: null,
  stage: stages.battle,
  frame: (clock) => {
    // 快合死时开始发白，铺满时正好合死，不给人看见一面平墙
    const white = smoothstep(sealedAt - 0.2, sealedAt + 0.06, clock.film) ** 1.4;
    // 整张脸沉在冷光的暗部里，暖的、亮的只有眼睛里那一点
    const look = battleLook(clock.film, 60, {
      storm: { color: '#a9c6f6', strength: 0.55 },
      sun: { strength: 0.42 },
      shade: { strength: 0.5 },
      lamps: [{ pos: [cx - 44, -26, cz + 26], radius: 60, color: '#bcd6ff', strength: 0.4, wrap: 0.1 }],
      bloom: { strength: 0.7 },
      grade: { exposure: 1 },
    }, 1);
    return {
      cam: liveCam({ pos: eye, tgt: [face[0] + 2, face[1], face[2] + 1], lens: 33 }, clock.k, clock.film, { push: 0.16 }),
      look: mixLook(look, { flash: { amount: buried.peak * white, color: buried.color }, grade: { exposure: look.grade.exposure + 0.35 * white } }),
      near: 0.3,
    };
  },
});
