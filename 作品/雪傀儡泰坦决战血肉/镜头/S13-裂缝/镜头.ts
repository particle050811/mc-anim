// S13 裂缝：南瓜落雪、沉住、撑起、回头各占一拍。右边的绿光接双果。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { mixLook, redDark } from '../../演出/布光.ts';
import { fromBlack, liveCam } from '../../演出/卡点.ts';
import { beatAt } from '../../演出/节拍.ts';
import { defineShot } from '../../演出/镜头.ts';
import { lightCrevice } from '../../生物/补光.ts';

export const fruitGlow = '#22e58a';
const landing = beatAt(13, 2);
export const heartbeat = beatAt(13, 3);
export const ground = 0.25;
export const landingSec = landing - beatAt(13);

/** 头和手先醒，镜头跟住重心。第三拍压住积雪，下一拍拔出腰，随后收势转向双果（用户 2026-12-25）。 */
export const riseAt = (film: number) => {
  const brace = smoothstep(beatAt(13, 2.79), beatAt(13, 3.1), film);
  const push = smoothstep(beatAt(13, 3.09), beatAt(13, 3.76), film);
  const pull = smoothstep(beatAt(13, 3.42), beatAt(13, 4), film);
  return { brace, push, pull };
};

/** 镜头跟同一条轨迹，抛物线按实秒走，避免南瓜在空中跟拍子减速。 */
export const falling = (sec: number) => {
  const t = Math.min(1, sec / landingSec);
  return { t, x: -0.86 * (1 - t), y: -0.35 * (1 - t), z: ground + 5 / 16 + (1 - t) * (2.15 + 1.48 * t) };
};

export default defineShot({
  key: 'S13-裂缝',
  bar: 13,
  beats: 4,
  terrain: null,
  frame: ({ film, sec, left, k }) => {
    const p = falling(sec);
    // 追落时先看清南瓜下面整片雪，落地后贴近雪面，看见两只手先后支住、身子离开雪坑。
    const { brace, push, pull } = riseAt(film);
    const reveal = smoothstep(0, landingSec, sec), climb = 0.17 * brace + 0.44 * push + 0.39 * pull;
    const settle = smoothstep(landing, landing + 0.16, film);
    const aim = lerp(p.z, 0.66 - 0.13 * settle + 0.7 * climb, smoothstep(0.18, landingSec + 0.02, sec));
    const cam = liveCam({
      pos: [lerp(-0.38, 0.69, reveal), -5.4, aim + 0.42 + 0.55 * (1 - reveal)],
      tgt: [p.x * (1 - 0.7 * reveal) + 0.3 * climb, p.y, aim],
      lens: 61 - 20 * Math.sin(Math.PI * reveal) - 4 * reveal - 16 * climb,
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
      }), sec, 0.17),
    };
  },
});
