// S09 血肉巨山：大全景。整座肉山就是原始血肉泰坦，山顶一圈獠牙、一只独眼。主角在画面下方只有米粒大。和 S25 同一个机位。
// 第 1 拍眼睛的光从左扫过全场，第 2 拍钉在主角身上；第 3 拍山腰的孔洞喷孢子，第 4 拍獠牙一齐张开。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, lerp } from '@engine/core/数学.ts';
import { groundUnder } from '../../地点/脚下.ts';
import { mountainHeave, mountainOn, onMountain } from '../../地点/巨山.ts';
import { vents } from '../../地点/肌理.ts';
import { fleshLand, stages, wideKnoll } from '../../地点/舞台表.ts';
import { mixLook, redDark, type DeepPartial, type Look } from '../../手书/布光.ts';
import { accent, flashIn, liveCam, type CamMotion } from '../../手书/卡点.ts';
import { beatAt, beatPulse, hitPulse } from '../../手书/节拍.ts';
import { defineShot, type ShotClock } from '../../手书/镜头.ts';
import { heartLamp, ventLamp } from '../../血肉/灯.ts';

/** S25 也用这个机位，只差慢推的快慢 */
export const wideCam = (clock: ShotClock, push = 0.05, motion: CamMotion = {}) => liveCam({ pos: [0, -22, 6], tgt: [0, 200, 92], lens: 21 }, clock.k, clock.film, { punch: 0.012, push, ...motion });

/** 血色黄昏：主光从左前方低低地打过来，山的左半边亮，右半边落进自己的影子里，沟是黑的，山才有体积，不是一片匀的红。
 * 朝镜头的面全山都有，侧光（kick）一开整片都亮，压得很低；右坡那道冷边各镜用一盏大灯单独打 */
export const mountainDusk: Look = mixLook(redDark, {
  sky: { top: '#1c0716', horizon: '#cc3f5e', bottom: '#5a1028', spread: 0.42, strength: 1, stars: 0 },
  sun: { dir: [-0.92, -0.24, 0.3], color: '#ffc2ae', strength: 1.45 },
  shade: { up: '#4c2a5c', down: '#1a0822', strength: 0.26 },
  kick: { dir: [0.94, 0.3, 0.1], color: '#a99aff', strength: 0.18 },
  fog: { color: '#5a1430', near: 120, far: 900, max: 0.34 },
  ink: { width: 6, color: '#0a0206', fadeFrom: 220, fadeTo: 700, crease: 0.4 },
  focus: { dist: 260, depth: 260, blur: 3 },
  bloom: { strength: 0.8, threshold: 0.85 },
});

/** 看得见整个身子的镜头再叠这一层：背光那半边留着紫，看得见一束束肌肉，右后的冷光给每束勾一道边 */
export const bodyDusk = { shade: { up: '#5e3672', down: '#2c1038', strength: 0.62 }, kick: { strength: 0.5 } } satisfies DeepPartial<Look>;

/** 山身上四个孔洞（肌理.ts 的 vents）哪一刻喷孢子：左肩第 3 拍，右肩反拍，左脚第 4 拍；最后一个只亮不喷 */
export const ventBursts = [beatAt(9, 3), beatAt(9, 3.5), beatAt(9, 4), undefined] as const;

const { crown } = mountainOn('wide');
/** 右坡外面、偏后的一盏大灯 */
const rimLight = onMountain('wide', -8, 86, 34);
const ground = groundUnder('wide'), caught = beatAt(9, 2);
/** 眼睛的光这一刻照在哪：从画面左边的雪原扫过来，第 2 拍钉在主角身上，之后跟着心跳微微抖 */
export const gazeSpot = (film: number): V3 => {
  const t = easeInOutCubic((film - beatAt(9, 1) - 0.12) / (caught - beatAt(9, 1) - 0.12)), [hx, hy, hz] = wideKnoll;
  const x = lerp(-74, hx, t) + 3.4 * hitPulse(film, caught, 0.09) * Math.sin((film - caught) * 46), y = lerp(64, hy, t);
  return [x, y, lerp(ground(x, y), hz, t)];
};

export default defineShot({
  key: 'S09-血肉巨山',
  bar: 9,
  beats: 4,
  terrain: { ...fleshLand, far: 900 },
  stage: stages.wide,
  frame: (clock) => {
    const [x, y, z] = gazeSpot(clock.film), held = hitPulse(clock.film, caught, 0.2);
    return {
      cam: wideCam(clock, 0.05, { punch: 0.024, weak: 0.9 }),
      look: flashIn(
        mixLook(mountainDusk, {
          heave: mountainHeave('wide', clock.film, 10, 1.4),
          ...bodyDusk,
          fog: { max: 0.2 },
          lamps: [
            { pos: [x, y - 2, z + 5], radius: 17, color: '#ff4fc8', strength: 2.6 + 1.6 * held, wrap: 0.4 },
            { pos: [x, y - 1, z + 2.5], radius: 5, color: '#fff0fa', strength: 2.2 + 1.4 * held, wrap: 0.4 },
            // 右坡的冷边、獠牙冠自己那只眼睛照亮的牙
            { pos: rimLight, radius: 72, color: '#b4a0ff', strength: 1.9, wrap: 0.45 },
            { pos: [crown[0], crown[1] - 30, crown[2] - 4], radius: 40, color: '#ff62c8', strength: 1.5, wrap: 0.3 },
            heartLamp('wide', clock.film),
            // 最多八盏，只亮不喷的那个孔洞不给灯
            ...vents.slice(0, 3).map((v, i) => ventLamp(onMountain('wide', v.turn - stages.wide.heading, v.height, v.size), v.size, 0.45 + 0.85 * beatPulse(clock.film, 4) + (ventBursts[i] === undefined ? 0 : 1.6 * hitPulse(clock.film, ventBursts[i], 0.3)))),
          ],
          grade: { exposure: 1 + 0.12 * accent(clock.film) },
        }),
        clock.sec,
        { hold: 0.12, fade: 0.14 },
      ),
      near: 0.3,
      far: 1200,
    };
  },
});
