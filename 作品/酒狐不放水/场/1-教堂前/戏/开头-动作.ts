// 开头三镜里两个人的动作（纯数据、纯函数）：酒狐的姿势、脸、耳朵，亚波伦的招式、脸、翅膀、头顶那只眼睛。时刻全从 开头-走位.ts 的 cue 来。
// 酒狐两只手一直没离开刀，鞘和手都挂在上身，弯腰、拧身时手还在原处，不用重解。手臂的角度是照鞘挂的位置反解的，手心离该握的地方不到 0.001 格。
import type { SheathSeat } from '../../../角色/酒狐.tsx';
import type { FaceKey, FoxFace } from '../../../角色/酒狐表情.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxStand, type Arm, type FoxKey, type FoxPose, type Leg } from '../../../角色/酒狐姿势.ts';
import type { EarFlick } from '../../../角色/酒狐耳朵.ts';
import { herFaces as faces, type HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { stance, type HerKey, type Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing } from '../../../角色/亚波伦翅膀.ts';
import { cue, foxAt } from './开头-走位.ts';
import { key, runner } from './小工具.ts';
import type { HerPart } from './类型.ts';

// ── 酒狐 ──
/** 第一镜左手搭在刀柄上往下压：柄低下去、朝左前方斜出来，鞘尾收到身后，近景里最先看见的是脸。右手过来握柄的时候左手让到鞘口 */
export const pressed: SheathSeat = { at: [-4.4, -3.9, -0.5], turn: -30, tilt: 4 };
const rest: Arm = [46.6, -19.7, 1.1, 101.4], mouth: Arm = [64.5, -14.9, 17.2, 101.5], loose: Arm = [-4, 0, 12, 14], reach: Arm = [1.1, 23.1, -58.4, 24.8];
/** 鞘平常的挂法：左手拇指搭在镡上，右手握柄 */
const thumb: Arm = [55.6, -11.5, 10.3, 98.4], grip: Arm = [5.1, 44.8, -37.5, 75.7];
const feet = [[-1.5, 1.2], [1.5, 1.2]] as const;
const wait = (p: Partial<FoxPose>) => foxStand(18.4, ...feet, { armL: rest, armR: loose, bend: 3, ...p });
/** 低着头压着火，深深吸一口气、呼出去 → 头转向大门（在她右后方）→ 手横过来握住柄 → 身子转过去，头摆正 */
const listen = wait({ head: [-13, 0, 0] }), swell = wait({ bend: 0.4, head: [-10, 0, 0] }), sigh = wait({ bend: 4.8, head: [-15, 0, 0] }), notice = wait({ head: [-9, -17, 2] }), clasp = wait({ armL: mouth, armR: reach, twist: 4, head: [-9, -21, 2] });
const facing = wait({ armL: thumb, armR: grip, twist: 6, bend: 4, head: [-4, -6, 0] });
/** 往下沉、上身压过去，拇指把镡推开；再蹬出去 */
const sink = foxStand(14.6, [7.2, 1.8], [-9.4, 2], { pitch: -13, bend: 15, twist: 20, head: [20, -19, 0], armL: thumb, armR: grip, ears: 0.35 });
/** 同一个姿势，脚踝改成跑步那种自己定的写法。混进跑步之前先换成它，不然脚踝的算法半路切换，膝盖一帧跳七十度 */
const rooted = (p: FoxPose): FoxPose => { const leg = ([thigh, knee, out]: Leg): Leg => [thigh, knee, out, Math.max(-35, Math.min(45, thigh - knee + p.pitch)), 1]; return { ...p, legR: leg(p.legR), legL: leg(p.legL) }; };
const running = runner(foxAt, cue.dash - 0.05, cue.end + 0.3);
/** 压低了跑，两只手还在刀上。下一镜从这个姿势接 */
export const rush = (t: number): FoxPose => ({ ...running(t), armL: thumb, armR: grip, ears: 0.55 });
export const foxPoseKeys: readonly FoxKey[] = [
  key(0, listen), key(0.4, swell), key(cue.neck - 0.06, sigh), key(cue.neck + 0.22, notice), key(cue.grip + 0.02, clasp, 'out'), key(cue.hall - 1e-3, clasp), key(cue.hall, facing), key(cue.open + 0.05, facing),
  key(cue.thumb + 0.1, sink, 'inOut'), key(cue.dash - 0.03, rooted(sink)), key(cue.dash + 0.15, rush), key(cue.end - 1e-3, rush),
];
/** 右耳（靠教堂那只）抽两下，第二下小 */
export const earFlicks: readonly EarFlick[] = [{ t: cue.ear, side: 'R', deg: 34 }, { t: cue.ear + 0.24, side: 'R', deg: 13 }];
const { gloomy } = foxFaces, lidded = (lid: number, look: FoxFace['look']): FoxFace => ({ ...gloomy, lidR: lid, lidL: lid, look });
export const foxFaceKeys: readonly FaceKey[] = [
  { t: 0, face: lidded(0.36, [0, -0.5]) },
  // 只有眼珠先滑过去，头还没动
  { t: cue.eyes, face: lidded(0.2, [-1, 0.1]), sec: 0.1 }, { t: cue.grip, face: lidded(0.24, [-0.75, 0.05]), sec: 0.2 },
  { t: cue.yard, face: gloomy }, { t: cue.open, face: 'fierce' },
];

// ── 亚波伦，门外 ──
/** 裹在翅膀里 → 翅膀张满、两手把杖横在身前拦着门 → 杖尖指过来 → 收着翅膀往下扑 → 落地撑开翅膀刹住 */
const curled = stance({ torso: { bend: 22 }, look: [0, -26], hand: [0.3, 0.4, 1.1], axis: [0.7, 0.1, 0.6], left: [-0.2, 0.4, 1.1], legs: [38, 60, 22, 70], wings: 'wrap' });
const across = { torso: { bend: -5 }, look: [0, -7], hand: [0.36, 0.48, 1.24], axis: [1, 0.02, 0.05], slide: -0.2, legs: [6, 24, -8, 34], wings: 'full' } as const satisfies Stance;
const barring = stance({ ...across, hold: -0.62 }), /** 左手松开、还停在原处：接着杖要转过来指人，手还攥着的话会被杖带着猛甩一下 */ freed = stance({ ...across, left: [-0.26, 0.468, 1.21] });
const aiming = stance({ torso: { bend: 3, turn: -24 }, look: [0, -8], hand: [0.3, 0.56, 1.38], axis: [-0.1, 0.98, -0.14], slide: 0.45, left: [-0.5, -0.05, 1], legs: [12, 40, -10, 44], wings: mixWing('full', 'raised', 0.5) });
const stooping = stance({ torso: { bend: 16, turn: -24 }, look: [0, 2], hand: [0.3, 0.58, 1.36], axis: [-0.08, 0.97, -0.05], slide: 0.45, left: [-0.55, -0.2, 1.05], legs: [46, 70, -6, 40], tilt: [16, 0], wings: 'swept' });
/** 刚落地：右手平端着杖，杖尖亮着，翅膀还撑着。下一镜从这个姿势接 */
export const landed = stance({ torso: { bend: 20, turn: -26 }, look: [0, 4], hand: [0.3, 0.6, 1.3], axis: [-0.06, 0.99, 0.02], slide: 0.45, left: [-0.6, 0, 1.1], legs: [46, 62, -14, 52], wings: 'full' });

export const herMoves: readonly HerKey[] = [
  // 人还裹在烟里（重拍才现身）就开始张，现身那一帧已经张到一半
  { t: 0, pose: curled }, { t: cue.open - 0.1, pose: curled }, { t: cue.open + 0.1, pose: barring, ease: 'out' }, { t: cue.point - 0.02, pose: barring }, { t: cue.point, pose: freed }, { t: cue.dash + 0.04, pose: aiming }, { t: cue.dash + 0.2, pose: stooping, ease: 'out' }, { t: cue.land - 0.06, pose: stooping }, { t: cue.end, pose: landed, ease: 'out' },
];
export const herBars: HerPart['bars'] = [{ start: -1, pose: '站立' }, { start: cue.yard, dest: cue.yard, pose: '悬停' }, { start: cue.land - 0.05, dest: cue.land + 0.05, pose: '站立' }];
const { glare } = faces;
export const herFaces: readonly HerFaceKey[] = [
  { t: 0, face: { ...glare, blink: false } },
];
