// S21b 贯穿：冰枪从獠牙冠头顶扎进去，眼睛正中劈成两半，品红的光从裂口涌出来；第 4 拍枪尖从山腰戳出来。黑白冲击帧切入。
import { smoothstep } from '@engine/core/数学.ts';
import { battleMountain } from '../../地点/巨山.ts';
import { fleshLand, stages } from '../../地点/舞台表.ts';
import { flashIn, impactIn, inkImpact, liveCam, speedLines } from '../../演出/卡点.ts';
import { defineShot } from '../../演出/镜头.ts';
import { battleLook } from '../决战布光.ts';
import { driveAt, exitAt, gush, hitAt } from './动作.ts';

const [cx, , cz] = battleMountain.crown;

export default defineShot({
  key: 'S21b-贯穿',
  bar: 21,
  beat: 3,
  beats: 2,
  terrain: { ...fleshLand, far: 700 },
  stage: stages.battle,
  frame: (clock) => {
    const light = gush(clock.film), out = smoothstep(driveAt - 0.1, driveAt + 0.12, clock.film);
    // 枪往下捅，镜头跟着往下沉
    const dip = 5 * smoothstep(hitAt + 0.2, driveAt + 0.4, clock.film);
    return {
      cam: liveCam({ pos: [cx - 74, -106, cz + 4], tgt: [cx - 5, 0, cz - 9 - dip], lens: 23.5 }, clock.k, clock.film, { push: 0.08, hits: [hitAt, driveAt], shake: 1.3 }),
      look: impactIn(
        flashIn(
          battleLook(clock.film, 140, {
            // 主光压到画面左边：山身和冠一边亮一边暗，不是一整片红
            sun: { dir: [-0.94, 0.1, 0.32], strength: 1.5 },
            shade: { strength: 0.24 },
            kick: { strength: 0.75 },
            // 冲击帧里远处的雪地压成两色全是麻点，用雾盖掉
            ...(clock.sec < 0.1 ? { fog: { near: 150, far: 250, max: 1 } } : {}),
            lamps: [
              { pos: [cx - 13, -13, cz + 1], radius: 34 + 16 * light, color: '#ff56bc', strength: 0.7 + 1.5 * light, wrap: 0.3, glow: 1 },
              // 冠挡住了主光，右边那根触手靠眼睛的光照出边来
              { pos: [cx + 20, -34, cz - 20], radius: 34, color: '#ff4f9e', strength: 0.7 + 0.9 * light, wrap: 0.3 },
              { pos: [exitAt[0] - 10, exitAt[1] - 12, exitAt[2] - 4], radius: 46, color: '#d6e8ff', strength: 1.3 * out, wrap: 0.3 },
            ],
            rays: speedLines(clock.film, [hitAt + 0.08, driveAt], { center: [0.54, 0.42], color: '#ffffff', inner: 0.56, seed: 60 }),
          }, 0.7),
          clock.sec - 0.1,
          // 前面已经有冲击帧，闪只留个尾巴，不盖住往后仰的那一下
          { hold: 0, fade: 0.06, peak: 0.5 },
        ),
        clock.sec,
        inkImpact,
      ),
      near: 0.5,
      far: 1200,
    };
  },
});
