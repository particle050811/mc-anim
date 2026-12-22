// 雪坡的高低：雪崩从画面左边一路堆到山顶跟前，脊线朝右上爬，到泰坦脚下是一块平台；泰坦一路犁过来，脊上留一道沟，两边翻起雪埂。
// 纯函数，坐标是决战舞台的（原点泰坦开场的脚下，+x 朝山轴）。网格在 雪坡.tsx。
import { clamp01, deg, lerp, smoothstep } from '@engine/core/数学.ts';
import { fbm, simplex2 } from '@engine/core/噪声.ts';
import { battleMountain } from '../地点/巨山.ts';
import { mountainRadius } from '../地点/山面.ts';
import { stages } from '../地点/舞台表.ts';
import { pressAt } from './S20b-光束/镜头.ts';

/** 平台顶面：比脚底高一格，脚埋在雪里 */
const [footX, footY, footZ] = pressAt;
export const treadZ = footZ + 1;
/** 格子范围和最低画到哪（再低的都在风雪里） */
export const rampBounds = { x: [-10, 128], y: [-66, 54], floor: 74 } as const;

const broad = simplex2(311), fine = simplex2(312);
const spineY = (x: number) => footY + 3 * Math.sin(x * 0.045 + 0.6) * smoothstep(0, 40, footX - x);

/** 山面在这一点有多高：从上往下找第一层半径盖得到这里的 */
const flankHeight = (x: number, y: number) => {
  const { base } = battleMountain, dx = x - base[0], dy = y - base[1], r = Math.hypot(dx, dy), angle = deg(Math.atan2(dy, dx)) + stages.battle.heading;
  for (let h = 158; h > 56; h -= 2) if (mountainRadius(angle, h) >= r) return base[2] + h;
  return -Infinity;
};

export const rampHeight = (x: number, y: number): number => {
  const back = Math.max(0, footX - 22 - x), ahead = Math.max(0, x - footX - 6);
  const side = Math.abs(y - spineY(x)), near = y < spineY(x) ? 1 : -1;
  const lumps = fbm(broad, x, y, 24, 3) * 0.5, small = fbm(fine, x, y, 6, 2) * 0.5;
  const crest = treadZ + 2.5 - back * 0.47 - 3 * smoothstep(0, 60, back) * Math.sin(back * 0.11);
  // 近山那头收窄，贴着山面收进去；两侧坡越往下越缓
  const half = Math.max(3, 21 - ahead * 0.55 + 7 * lumps + (near > 0 ? 2 : 0)), out = Math.max(0, side - half);
  let h = crest - out * 1.25 + 0.0032 * out * out + lumps * 9 * smoothstep(2, 18, out) + small * 1.3;
  // 雪崩的坡是一阶一阶的：三四格一级，级宽窄不一
  const step = 4, base = Math.floor(h / step + lumps) * step - lumps * step, rise = (h - base) / step;
  h = lerp(h, base + step * smoothstep(0.62, 1, rise), 0.72 * smoothstep(1, 10, out + back * 0.4));
  // 犁出来的沟和两边翻起的埂
  const trench = clamp01((footX + 15 - x) / 3), deep = lerp(3.4, 2.2, smoothstep(0, 60, back));
  const cut = 1 - smoothstep(11.5, 13, side + small), bank = Math.exp(-(((side - 15.5) / 2.4) ** 2)) * (2.6 + 1.4 * small);
  h += trench * (bank - deep * cut);
  // 平台里踩平：泰坦在这里前后挪
  const flat = cut * smoothstep(footX - 26, footX - 20, x) * trench;
  h = lerp(h, treadZ, flat);
  // 靠山那边往山面上糊几米雪，边不是一刀切齐的
  const flank = flankHeight(x, y), creep = 5 + 9 * lumps + 3 * small;
  return flank > h && flank - h < creep ? flank + 1.2 : h;
};
