// S02～S07、S13～S15 里生物和环境小景的建议机位、布光：纯数据和纯函数，镜头文件可以直接引，也可以抄数字。
// 坐标都相对「主角落脚点」：主角脚底中心在 (0, 0, 0)，镜头朝 +y 看，画面右方 = +x。真地形上用的时候整体加上落脚点（shiftFrame）。
// 对着参考片 BV1TkhX6VEvz 定：漫行是胸口高的侧拍，对峙是背影居中偏下、约占六成画面高，敌人在前方黑暗里排开。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp } from '@engine/core/数学.ts';
import { clearSnow, mixLook, redDark, type Lamp, type Look } from '../手书/布光.ts';
import { beatPulse } from '../手书/节拍.ts';
import type { ShotFrame } from '../手书/镜头.ts';

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** 机位和点光整体挪到落脚点 o */
export const shiftFrame = (frame: ShotFrame, o: V3): ShotFrame => ({
  ...frame,
  cam: { ...frame.cam, pos: add(frame.cam.pos, o), tgt: add(frame.cam.tgt, o) },
  look: frame.look.lamps ? { ...frame.look, lamps: frame.look.lamps.map((lamp) => ({ ...lamp, pos: add(lamp.pos, o) })) } : frame.look,
});

// ---------- 漫行 ----------
/** S02 初染：粉紫天，雪还是白的，阴影发紫 */
export const stainLook: Look = mixLook(clearSnow, {
  sky: { top: '#5546c8', horizon: '#ffb2d2', bottom: '#f4c4e0', spread: 0.36, strength: 1, clouds: { cover: 0.3, color: '#ffe4f1', strength: 1.05, drift: 0.4 } },
  sun: { dir: [-0.66, -0.46, 0.6], color: '#ffd6c6', strength: 0.95 },
  shade: { up: '#a893ee', down: '#7c63d4', strength: 0.52 },
  fog: { color: '#d897d2', strength: 1, near: 15, far: 110, max: 0.78 },
  focus: { dist: 5.5, depth: 3.4, blur: 5 },
  grade: { shadowTint: '#f3ecff', lightTint: '#fff4f8', saturation: 1.24, contrast: 1.14 },
});
/** k 是镜内进度 0～1，主角从 −0.3 走到 1.3，机位跟着平移一半 */
export const stainFrame = (k: number): ShotFrame => ({
  cam: { pos: [0.1 + k * 0.7, -5.4, 1.35], tgt: [0.1 + k * 0.7, 0, 1.52], lens: 46 },
  look: stainLook,
});

/** S03 侵蚀：橙红浑浊的天，绿光从池子里冒上来 */
export const rotLook: Look = mixLook(clearSnow, {
  sky: { top: '#6e2113', horizon: '#ff8f3e', bottom: '#b8431f', spread: 0.3, strength: 0.95, clouds: { cover: 0.42, color: '#ffb469', strength: 0.75, drift: 0.7 } },
  sun: { dir: [-0.62, -0.42, 0.5], color: '#ffb27a', strength: 0.86 },
  shade: { up: '#9a4a62', down: '#5b2440', strength: 0.42 },
  fog: { color: '#d8602c', strength: 0.85, near: 11, far: 62, max: 0.88 },
  ink: { color: '#120509' },
  focus: { dist: 7, depth: 4, blur: 5 },
  bloom: { strength: 0.6, threshold: 0.9 },
  grade: { shadowTint: '#fff0ea', lightTint: '#fff2de', saturation: 1.24, contrast: 1.18, vignette: 0.7 },
});
export const rotFrame = (k: number, lamps: readonly Lamp[]): ShotFrame => ({
  cam: { pos: [0.2 + k * 0.5, -6.5, 2.05], tgt: [0.2 + k * 0.5, 0, 1.22], lens: 38 },
  look: mixLook(rotLook, { lamps }),
});

/** S04 深处：紫黑，只有主角是白的 */
export const deepLook: Look = mixLook(redDark, {
  sky: { top: '#05030c', horizon: '#1c0a2a', bottom: '#08040d', strength: 0.75, stars: 0 },
  sun: { dir: [0.55, 0.62, 0.5], color: '#8a3cff', strength: 0.42 },
  shade: { up: '#2a1d4e', down: '#170a24', strength: 0.3 },
  fog: { color: '#0c0514', near: 9, far: 44, max: 0.94 },
  focus: { dist: 6.4, depth: 5, blur: 5, nearBlur: 7 },
  ink: { fadeFrom: 12, fadeTo: 40 },
});
export const deepFrame = (k: number): ShotFrame => {
  const x = lerp(0.35, 1.05, k);
  return {
    cam: { pos: [x - 0.5, -6.2, 1.42], tgt: [x - 0.5, 0, 1.55], lens: 42 },
    look: mixLook(deepLook, { lamps: [{ pos: [x + 0.55, -2.3, 1.1], radius: 4.4, color: '#f2f0ff', strength: 2.5, wrap: 0.25 }] }),
  };
};

// ---------- 对峙 ----------
/** 主角身上那团白光：灯在它背后靠下，雪身打亮、南瓜从底下照上去，脚边照出一圈地 */
export const heroGlow = (strength = 1): Lamp => ({ pos: [0.12, -1.75, 0.42], radius: 3.5, color: '#fff6ea', strength: 3.6 * strength, wrap: 0.12 });
export const faceOffCam: Cam = { pos: [0, -6.4, 1.32], tgt: [0, 0, 1.46], lens: 42 };
export const faceOffLook: Look = mixLook(redDark, {
  sky: { top: '#070b18', horizon: '#1b1526', bottom: '#0a0508', spread: 0.42, strength: 0.85, stars: 0.3 },
  sun: { dir: [0.86, 0.34, 0.36], color: '#ff1f2b', strength: 0.78 },
  shade: { up: '#2b3566', down: '#2a1020', strength: 0.27 },
  fog: { color: '#0d0810', near: 13, far: 70, max: 0.9 },
  focus: { dist: 7, depth: 5.5, blur: 4.5 },
  ink: { width: 6.5, fadeFrom: 16, fadeTo: 60, halo: 0.55 },
});
/** S05 肉畜 */
export const livestockFrame = (film: number): ShotFrame => ({ cam: faceOffCam, look: mixLook(faceOffLook, { lamps: [heroGlow(0.92 + 0.16 * beatPulse(film, 3))] }) });
/** S06 肉块：镜头更低更广，大肉块才压得下来。lamps 里再放大嘴里那盏红灯 */
export const blobFrame = (film: number, lamps: readonly Lamp[] = []): ShotFrame => ({
  cam: { pos: [0, -4.75, 0.95], tgt: [0, 0, 1.52], lens: 31 },
  look: mixLook(faceOffLook, { focus: { dist: 6, depth: 7, blur: 3.5 }, fog: { near: 18, far: 95 }, ink: { fadeFrom: 26, fadeTo: 90 }, lamps: [heroGlow(0.92 + 0.16 * beatPulse(film, 3)), ...lamps] }),
});
/** S07 同类：主角的白光更亮，照得到最前面那几只 */
export const victimFrame = (film: number): ShotFrame => ({
  cam: faceOffCam,
  look: mixLook(faceOffLook, { shade: { strength: 0.32 }, lamps: [heroGlow(1.15 + 0.16 * beatPulse(film, 3)), { pos: [0, 1.2, 1.5], radius: 5.2, color: '#c9d6ff', strength: 0.85, wrap: 0.1 }] }),
});
