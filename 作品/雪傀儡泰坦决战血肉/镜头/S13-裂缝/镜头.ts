// S13 裂缝：前两拍跟着南瓜落下，第三拍陷进雪地，第四拍撑起来，两颗心亮起。右边的绿光接双果。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../演出/布光.ts';
import { fromBlack, liveCam } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightCrevice } from '../../生物/补光.ts';

export const fruitGlow = '#22e58a';
const landing = beatAt(13, 3);
export const heartbeat = beatAt(13, 4);
export const ground = 0.25;
export const landingSec = landing - beatAt(13);

/** 镜头跟同一条轨迹，抛物线按实秒走，避免南瓜在空中跟拍子减速。 */
export const falling = (sec: number) => {
  const t = Math.min(1, sec / landingSec);
  return { t, x: -1.45 * (1 - t), y: -0.7 * (1 - t), z: ground + 5 / 16 + (1 - t) * (4.45 + 3.4 * t) };
};

export default defineShot({
  key: 'S13-裂缝',
  bar: 13,
  beats: 4,
  terrain: null,
  frame: ({ film, sec, left, k }) => {
    const p = falling(sec);
    // 追落时先看清南瓜下面整片雪，落地后贴近雪面，看见两只手先后支住、身子离开雪坑。
    const reveal = smoothstep(0.12, 0.81, sec), since = sec - landingSec;
    const plant = smoothstep(0.73, 1.48, sec), climb = smoothstep(0.22, 0.91, since);
    const aim = lerp(p.z, 0.66 + 0.565 * climb, smoothstep(0.69, 1.36, sec));
    const cam = liveCam({
      pos: [lerp(p.x + 0.35, 0.69, reveal), -5.4, aim + 0.42 + 1.05 * (reveal - plant)],
      tgt: [p.x * (1 - 0.7 * reveal) + 0.3 * climb, p.y, aim],
      lens: lerp(74, 32, reveal) + 26 * plant - 17 * climb,
    }, k, film, { punch: 0.006, push: 0, hits: [landing], shake: 0.035 });
    const look = lightCrevice(mixLook(redDark, {
      sky: { top: '#9fc4ff', horizon: '#6f95d8', bottom: '#04060d', strength: 0.5, stars: 0 },
      sun: { dir: [-0.35, -0.25, 0.9], color: '#bcd6ff', strength: 1.05 },
      shade: { up: '#1d2c55', down: '#0b0f22', strength: 0.34 },
      fog: { color: '#0a1226', near: 6, far: 30, max: 0.8 },
      focus: { dist: 5.4 + p.y, depth: 2, blur: 7 },
      bloom: { strength: 0.6 },
    }));
    return {
      cam,
      look: fromBlack(mixLook(look, {
        flash: { amount: 0.4 * smoothstep(0.42, 0.02, left), color: fruitGlow, at: [1, 0.66], reach: 0.45 + 0.5 * smoothstep(0.42, 0, left) },
      }), sec, 0.28),
    };
  },
});
