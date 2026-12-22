// S24b 埋葬：先看清那张裂了的脸和眼里一点暖光，雪从头顶压下来，剩一条缝，第 4 拍合死、全白，接 S25。
// 接 S23b 的抱姿：机位绕到右前方，脸才转得过来，扣在眼皮上的手在前景右边。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { stages } from '../../地点/舞台表.ts';
import { mixLook } from '../../手书/布光.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const [cx, , cz] = battleMountain.crown;
/** 南瓜脸的中心，和镜头站哪 */
const face: V3 = [cx - 25, -8, cz - 5], eye: V3 = [cx - 4, -50, cz - 1];
/** 雪缝在脸前面十八米、对着镜头：比手还靠前，合上时把手整个埋进去 */
export const sealToward: V3 = [eye[0] - face[0], eye[1] - face[1], 0];
const far = Math.hypot(sealToward[0], sealToward[1]);
export const sealAt: V3 = [face[0] + (sealToward[0] / far) * 18.5, face[1] + (sealToward[1] / far) * 18.5, face[2] + 4.6];

export default defineShot({
  key: 'S24b-埋葬',
  bar: 24,
  beat: 3,
  beats: 2,
  terrain: null,
  stage: stages.battle,
  frame: (clock) => {
    // 合死那一下就开始发白，十分之一秒铺满，不给人看见一面平墙
    const white = clamp01((clock.film - beatAt(24, 4) + 0.07) / 0.17) ** 1.4;
    // 整张脸沉在冷光的暗部里，暖的、亮的只有眼睛里那一点
    const look = flashIn(battleLook(clock.film, 60, {
      storm: { color: '#a9c6f6', strength: 0.55 },
      sun: { strength: 0.42 },
      shade: { strength: 0.5 },
      lamps: [{ pos: [cx - 44, -26, cz + 26], radius: 60, color: '#bcd6ff', strength: 0.4, wrap: 0.1 }],
      bloom: { strength: 0.7 },
      grade: { exposure: 1 },
    }, 1), clock.sec, { hold: 0.02, fade: 0.1, peak: 0.8 });
    return {
      cam: liveCam({ pos: eye, tgt: [face[0] + 2, face[1], face[2] + 1], lens: 33 }, clock.k, clock.film, { punch: 0.025, weak: betweenCuts, push: 0.16 }),
      // 切入的闪和最后合死的白取大的那个
      look: mixLook(look, { flash: { amount: Math.max(look.flash?.amount ?? 0, white) }, grade: { exposure: look.grade.exposure + 0.8 * white } }),
      near: 0.3,
    };
  },
});
