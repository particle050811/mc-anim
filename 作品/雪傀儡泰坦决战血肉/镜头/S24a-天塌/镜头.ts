// S24a 天塌：大全景。整片天的暴风雪卷成漏斗，两道百米高的雪浪从左后、右后立起来往山顶上扣，山顶上两个抱在一起的身影还在较劲。
// 机位和山顶一样高：从山脚往上看，S23b 那道雪坡会挡在前面。山腰以下泡在雪雾里，只剩这座山顶露在外面。
import { battleMountain, mountainHeave } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { betweenCuts, flashIn, liveCam } from '../../手书/卡点.ts';
import { beatAt } from '../../手书/节拍.ts';
import { defineShot } from '../../手书/镜头.ts';
import { battleLook } from '../决战布光.ts';

const { crown: [cx, , cz] } = battleMountain;
/** 雪雾淹到多高（舞台坐标）：正好没过雪坡的坡脚，坡最低只画到 74 */
const seaLevel = 126;
/** 镜尾两道浪往前倒、把人吞掉，倒了多少 0～1 */
export const fallAt = (film: number) => Math.max(0, 1 - (beatAt(24, 3) - film) / 0.2) ** 1.6;

export default defineShot({
  key: 'S24a-天塌',
  bar: 24,
  beats: 2,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.battle,
  frame: (clock) => {
    // 浪倒到灯跟前会白成一片，灯和太阳跟着收
    const dim = 1 - fallAt(clock.film);
    return {
      cam: liveCam({ pos: [cx - 34, -150, cz - 24], tgt: [cx - 14, 0, cz + 8], lens: 18 }, clock.k, clock.film, { punch: 0.03, weak: betweenCuts, push: 0.18, hits: [beatAt(24), beatAt(24, 2), beatAt(24, 2) + 0.24], shake: 1.6 }),
      look: flashIn(battleLook(clock.film, 210, {
        heave: mountainHeave('battle', clock.film, 3, 0.5),
        // 太阳抬高：浪檐的影子落进凹面里，凹面沉成深蓝，白的人和冠才跳得出来
        sun: { dir: [-0.36, -0.44, 0.82], strength: 0.8 + 0.35 * dim },
        sky: { top: '#050b20' },
        fog: { near: 120, far: 700, color: '#7d9fe0', max: 0.35, low: { base: seaLevel, height: 10, density: 0.014 } },
        // 风雪压淡，浪和漏斗才看得见
        storm: { density: 0.42, color: '#a9c6ff', strength: 0.55, reach: 420, veil: 0.3, deep: '#0a1a4c' },
        lamps: [{ pos: [cx - 34, -46, cz + 16], radius: 84, color: '#e4f1ff', strength: 0.3 + 1.1 * dim, wrap: 0.35 }, { pos: [cx + 40, -50, cz + 70], radius: 150, color: '#bcd8ff', strength: 0.6, wrap: 0.25 }, { pos: [cx - 6, -16, cz], radius: 30, color: '#ff62bc', strength: 0.7, wrap: 0.15, glow: 1 }],
        ink: { fadeFrom: 200, fadeTo: 600 },
      }), clock.sec, { hold: 0.03, fade: 0.11 }),
      near: 0.5,
      far: 1300,
    };
  },
});
