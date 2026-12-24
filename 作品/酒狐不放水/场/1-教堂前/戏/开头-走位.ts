// 开头三镜（第 0 小节到 2:2）的节拍、站位、走位、朝向、机位（纯数据、纯函数）。动作在 开头-动作.ts，总装在 开头.ts。
// 第一小句：樱花林里，酒狐黑着脸盯着教堂的门；第二小句：教堂里，亚波伦被抓了个现行；下一句的头上她化烟瞬移到门外，重拍现身，两人同时动。
// 切镜跟着乐句的头走，不跟歌词里的哪个词对应。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { headingOf, moveTrack, type PosAt } from '../轨.ts';
import { b, onGround } from './交接.ts';
import { cam, progress, spline } from './小工具.ts';

export const cue = {
  /** 三镜的切口：第二小句的头、下一句的头；重拍现身；交给后面的打戏 */
  hall: b(0, 2.5), yard: b(1, 3), open: b(2), end: b(2, 2),
  // 第一镜：耳朵抽一下 → 抬眼 → 头跟过去 → 右手握住刀柄 → 身子往大门转
  ear: 0.42, eyes: b(0), neck: b(0, 0.35), grip: b(0, 1), turn: b(0, 1.6),
  // 第二镜：拿杖尾戳史蒂夫的脸，戳到第三下门外两点眼光亮起来 → 她定住，头顶那只眼睛先眨一下、转过去 → 翅尖立起来 → 眼珠、头、上身、脚一个带一个转到正对大门 → 背对着我们和门外那个小小的酒狐对峙 → 杖一顿、化烟
  pokes: [2.09, 2.37], lit: b(1), freeze: 2.62, crown: 2.66, perk: 2.68, glance: 2.715, look: 2.765, met: 3.02, raise: 3.44, tap: b(1, 2.5), gone: 3.8,
  // 第三镜：烟卷拢 → 重拍炸开、张翅、横杖 → 酒狐往下沉、拇指推镡 → 下一拍两人同时动：她蹬出去、亚波伦往下扑，落地
  thumb: b(2, 0.5), point: b(2, 0.62), dash: b(2, 1), land: 5.09,
} as const;

// ── 站位 ──
/** 酒狐：院子南头，樱花树底下，正对大门，离门前台阶约 27 格 */
export const foxSpot: V3 = onGround([47, -108, 0]);
/** 亚波伦：教堂里史蒂夫的头跟前；门外现身的半空；落地的那一点 */
export const hallSpot: V3 = onGround([43.25, -38.45, 2.06]), airSpot: V3 = onGround([43.5, -80.6, 3.1]), landSpot: V3 = onGround([43.2, -83.6, 0]);
/** 镜头在教堂里头的那一镜 */
export const inHall = (t: number) => t >= cue.hall - 1e-6 && t < cue.yard - 1e-6;

/** 酒狐往门那边的水平单位向量、她的右手边、朝向 */
const way: V3 = (() => { const [x, y] = [landSpot[0] - foxSpot[0], landSpot[1] - foxSpot[1]], n = Math.hypot(x, y); return [x / n, y / n, 0]; })(), right: V3 = [way[1], -way[0], 0];
export const gateYaw = headingOf(way[0], way[1]);
/** 起跑：两三步加到每秒 19 格，之后匀速，后面的打戏直接接着跑 */
const pace = 19, warm = 0.13;
const run = (t: number) => { const s = Math.max(0, t - cue.dash); return pace * (s - warm * (1 - Math.exp(-s / warm))); };
export const foxAt: PosAt = (t) => { const s = run(t); return [foxSpot[0] + way[0] * s, foxSpot[1] + way[1] * s, foxSpot[2]]; };
/** 先冲着镜头站（她是背对着大门低头听的），再往右转过去正对大门 */
export const foxYaw = (t: number) => lerp(150, gateYaw, smoothstep01(progress(t, cue.turn, cue.lit - 0.04)));

export const herAt: PosAt = moveTrack([
  { t: 0, p: hallSpot }, { t: cue.yard, p: airSpot, cut: true },
  // 现身以后被自己扇起的风托着往上飘一点，下一拍往下扑
  { t: cue.open, p: airSpot }, { t: cue.dash, p: [airSpot[0], airSpot[1], airSpot[2] + 0.22], ease: 'smooth' }, { t: cue.land, p: landSpot, ease: 'drop' },
  { t: cue.end + 0.2, p: [landSpot[0], landSpot[1] - 0.5, landSpot[2]], ease: 'fling' },
]);
/** 教堂里脸朝北对着史蒂夫；到了门外就盯着酒狐 */
export const herLook: PosAt = (t) => (inHall(t) || t < cue.hall ? [hallSpot[0], hallSpot[1] + 9, hallSpot[2]] : foxAt(t));
/** 第二镜转身：从面朝史蒂夫往她左边转到正对门外的酒狐，各处转了几度。头顶那只眼睛早走，头、上身、脚一个带一个 */
const about = headingOf(foxSpot[0] - hallSpot[0], foxSpot[1] - hallSpot[1]) + 360;
const swivel = (from: number, sec: number) => (t: number) => about * smoothstep01(progress(t, from, from + sec));
export const turned = { crown: swivel(cue.crown, 0.2), head: swivel(cue.look, 0.17), chest: swivel(cue.look + 0.025, 0.19), feet: swivel(cue.look + 0.045, 0.21) } as const;
export const herYaw = (t: number) => (inHall(t) ? turned.feet(t) : undefined);

// ── 机位 ──
const g = foxSpot[2];
const under = spline([[0, cam([46.33, -110.9, g + 1.25], [46.65, -108, g + 1.2], 27)], [cue.hall, cam([46.45, -110, g + 1.42], [46.75, -108, g + 1.42], 26)]]);
/** 从祭坛那头越过史蒂夫、亚波伦往门外看：慢慢往里推，推完她的背影在左、门洞在右。
 * 镜头退得远、焦距长，门洞里的酒狐比起她来才不会太小。退到了后墙外头，中间隔着的墙和祭坛台子靠近裁剪面切掉，hallNear 格以内不画 */
const nave = spline([[cue.hall, cam([38.2, -15, 13], [43.92, -44.45, 10.2], 12.5)], [cue.yard, cam([39, -15.6, 12.7], [42.86, -45.35, 10.6], 8)]]);
export const hallNear = 11;
/** 酒狐左后方，越过她的肩膀看门前；她蹬出去以后镜头跟上去六成 */
const standoff = (t: number): Cam => {
  const s = 0.6 * run(t), close = smoothstep01(progress(t, cue.yard, cue.dash)), down = smoothstep01(progress(t, cue.dash, cue.end + 0.1)), [back, side, up] = [lerp(6, 5.5, close), -1.9, 1];
  const pos: V3 = [foxSpot[0] - way[0] * (back - s) + right[0] * side, foxSpot[1] - way[1] * (back - s) + right[1] * side, g + up];
  // 往下扑的时候镜头跟着压低，两个人一直都在画面里
  const turn = rad(-2.4), tilt = rad(lerp(3.7, 1.3, down));
  return cam(pos, [pos[0] + 20 * Math.sin(turn), pos[1] + 20 * Math.cos(turn), pos[2] + 20 * Math.tan(tilt)], 19);
};
export const shots = [{ name: '0-01 树底下', from: 0, cam: under }, { name: '0-02 教堂里', from: cue.hall, cam: nave }, { name: '0-03 门外', from: cue.yard, cam: standoff }] as const;
