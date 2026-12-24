// 开头三镜里两个人的动作（纯数据、纯函数）：酒狐的姿势、脸、耳朵，亚波伦的招式、脸、翅膀。时刻全从 开头-走位.ts 的 cue 来。
// 酒狐两只手一直没离开刀：左手扶着鞘口，右手握柄。鞘和手都挂在上身，弯腰、拧身时手还在原处，不用重解。
import type { FaceKey, FoxFace } from '../../../角色/酒狐表情.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxStand, type Arm, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import type { EarFlick } from '../../../角色/酒狐耳朵.ts';
import { herFaces as faces, type HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { stance, type HerKey, type Stance } from '../../../角色/亚波伦招式.ts';
import { cue, foxAt } from './开头-走位.ts';
import { key, runner } from './小工具.ts';
import type { HerPart } from './类型.ts';

// ── 酒狐 ──
/** 左手拇指搭在镡上、扶着鞘口；右手垂着，右手握住柄。照鞘挂的位置反解出来的，误差不到 0.001 格 */
const thumb: Arm = [55.6, -11.5, 10.3, 98.4], loose: Arm = [-4, 0, 12, 14], grip: Arm = [5.1, 44.8, -37.5, 75.7];
const feet = [[-1.5, 1.2], [1.5, 1.2]] as const;
const wait = (p: Partial<FoxPose>) => foxStand(18.4, ...feet, { armL: thumb, armR: loose, bend: 3, ...p });
/** 低着头听 → 头转向大门（在她右后方）→ 手横过来握住柄 → 身子转过去，头摆正 */
const listen = wait({ head: [-13, 0, 0] }), notice = wait({ head: [-9, -17, 2] }), clasp = wait({ armR: grip, twist: 4, head: [-9, -21, 2] }), facing = wait({ armR: grip, twist: 6, bend: 4, head: [-4, -6, 0] });
/** 往下沉、上身压过去，拇指把镡推开；再蹬出去 */
const sink = foxStand(14.6, [7.2, 1.8], [-9.4, 2], { pitch: -13, bend: 15, twist: 20, head: [20, -19, 0], armL: thumb, armR: grip, ears: 0.35 });
const running = runner(foxAt, cue.dash - 0.05, cue.end + 0.3);
const rush = (t: number): FoxPose => ({ ...running(t), armL: thumb, armR: grip, ears: 0.55 });
export const foxPoseKeys: readonly FoxKey[] = [
  key(0, listen), key(cue.neck - 0.06, listen), key(cue.neck + 0.22, notice), key(cue.grip + 0.02, clasp, 'out'), key(cue.turn, clasp), key(cue.lit - 0.04, facing), key(cue.open + 0.05, facing),
  key(cue.thumb + 0.1, sink, 'inOut'), key(cue.dash - 0.03, sink), key(cue.dash + 0.13, rush, 'out'), key(cue.end - 1e-3, rush),
];
/** 右耳（靠教堂那只）抽两下，第二下小 */
export const earFlicks: readonly EarFlick[] = [{ t: cue.ear, side: 'R', deg: 34 }, { t: cue.ear + 0.24, side: 'R', deg: 13 }];
/** 阴沉：上半张脸压着影子、半垂着眼、抿着嘴，不眨眼 */
const gloomy: FoxFace = { ...foxFaces.fierce, lidR: 0.42, lidL: 0.42, brow: -0.4, frown: 0.5, squint: 0.3, shade: 1, look: [0, -0.5], mouth: 'flat' };
export const foxFaceKeys: readonly FaceKey[] = [
  { t: 0, face: gloomy },
  // 只有眼珠先滑过去，头还没动
  { t: cue.eyes, face: { ...gloomy, lidR: 0.24, lidL: 0.24, frown: 0.8, look: [-1, 0.1] }, sec: 0.1 }, { t: cue.grip, face: { ...gloomy, lidR: 0.26, lidL: 0.26, frown: 0.8, look: [-0.75, 0.05] }, sec: 0.2 },
  { t: cue.yard, face: { ...gloomy, look: [0, 0] } }, { t: cue.open, face: 'fierce' },
];

// ── 亚波伦 ──
/** 翅膀：收在背后、翅尖立起来一点、张满 */
const wings = {
  folded: { knee: [0.34, -0.34, 1.62], outer: [0.42, -0.5, 0.42], middle: [0.3, -0.52, 0.62], inner: [0.2, -0.46, 0.85], bulge: [0.6, -0.8, 0] },
  perked: { knee: [0.46, -0.36, 1.78], outer: [0.95, -0.62, 1.25], middle: [0.8, -0.6, 1], inner: [0.6, -0.5, 0.95], bulge: [0.6, -0.6, 0.4] },
  full: { knee: [0.72, -0.2, 2.05], outer: [2, -0.25, 2.5], middle: [1.95, -0.15, 1.7], inner: [1.35, -0.1, 1], bulge: [0.4, -0.4, 0.8] },
  swept: { knee: [0.6, -0.55, 1.95], outer: [1.5, -1.5, 2.2], middle: [1.3, -1.45, 1.7], inner: [0.9, -1.2, 1.3], bulge: [0.4, -0.6, 0.6] },
} as const satisfies Record<string, NonNullable<Stance['limbs']>>;

/** 弯下腰，拿杖尾戳史蒂夫的脸：k 戳下去几成 */
const poke = (k: number) => stance({ torso: { bend: 20 + 4 * k, turn: 4 }, look: [2, -40], hand: [0.25, 0.54 + 0.1 * k, 1.34 - 0.15 * k], axis: [0, -0.6, 0.8], slide: -0.45, left: [-0.24, 0.32, 0.78], limbs: wings.folded });
const poised = poke(0.45);
/** 定住 → 翅尖立起来 → 头往左后方转过去望着大门，肩膀跟着拧一点 */
const caught = stance({ torso: { bend: 15, turn: 3 }, look: [0, -26], hand: [0.27, 0.52, 1.32], axis: [0.02, -0.5, 0.86], slide: -0.4, left: [-0.24, 0.32, 0.8], limbs: wings.perked });
const turned = stance({ torso: { bend: 5, turn: -32 }, hip: -20, look: [-62, -3], hand: [0.2, 0.52, 1.12], axis: [0.04, -0.12, 1], slide: -0.2, left: [-0.36, 0.05, 0.86], limbs: wings.perked });
/** 杖提一下、往地上一顿，人化成烟 */
const lifted = stance({ torso: { bend: 3, turn: -32 }, hip: -20, look: [-64, 0], hand: [0.2, 0.5, 1.24], axis: [0.03, -0.06, 1], slide: -0.2, left: [-0.36, 0.05, 0.9], limbs: wings.perked });
const tapped = stance({ torso: { bend: 7, turn: -32 }, hip: -20, look: [-64, -5], hand: [0.2, 0.5, 0.93], axis: [0.02, -0.02, 1], slide: -0.2, left: [-0.36, 0.05, 0.84], limbs: wings.folded });
/** 缩在烟里 → 翅膀张满、两手把杖横在身前拦着门 → 杖尖指过来 → 收着翅膀往下扑 → 落地一撑 */
const curled = stance({ torso: { bend: 26 }, look: [0, -30], hand: [0.3, 0.4, 1.1], axis: [0.7, 0.1, 0.6], left: [-0.2, 0.4, 1.1], legs: [38, 60, 22, 70], limbs: wings.folded });
const barring = stance({ torso: { bend: -5 }, look: [0, -7], hand: [0.36, 0.48, 1.24], axis: [1, 0.02, 0.05], slide: -0.2, hold: -0.62, legs: [6, 24, -8, 34], limbs: wings.full });
const aiming = stance({ torso: { bend: 3, turn: -24 }, look: [0, -8], hand: [0.3, 0.56, 1.38], axis: [-0.1, 0.98, -0.14], slide: 0.45, left: [-0.5, -0.05, 1], legs: [12, 40, -10, 44], limbs: wings.full });
const stooping = stance({ torso: { bend: 16, turn: -24 }, look: [0, 2], hand: [0.3, 0.58, 1.36], axis: [-0.08, 0.97, -0.05], slide: 0.45, left: [-0.55, -0.2, 1.05], legs: [46, 70, -6, 40], tilt: [16, 0], limbs: wings.swept });
const landed = stance({ torso: { bend: 20, turn: -26 }, look: [0, 4], hand: [0.3, 0.6, 1.3], axis: [-0.06, 0.99, 0.02], slide: 0.45, left: [-0.6, 0, 1.1], legs: [46, 62, -14, 52], limbs: wings.full });
const [first, second] = cue.pokes;
export const herMoves: readonly HerKey[] = [
  { t: 0, pose: poke(0) }, { t: first - 0.09, pose: poke(0) }, { t: first, pose: poke(1), ease: 'out' }, { t: first + 0.15, pose: poke(0) }, { t: second - 0.09, pose: poke(0) }, { t: second, pose: poke(1), ease: 'out' }, { t: second + 0.15, pose: poke(0) },
  { t: cue.freeze, pose: poised, ease: 'out' }, { t: cue.perk, pose: poised }, { t: cue.look, pose: caught, ease: 'out' }, { t: cue.met, pose: turned }, { t: cue.met + 0.1, pose: turned }, { t: cue.tap - 0.05, pose: lifted }, { t: cue.tap, pose: tapped, ease: 'out' }, { t: cue.yard - 0.02, pose: tapped },
  { t: cue.yard - 0.01, pose: curled }, { t: cue.open - 0.03, pose: curled }, { t: cue.open + 0.12, pose: barring, ease: 'snap' }, { t: cue.point, pose: barring }, { t: cue.dash + 0.02, pose: aiming, ease: 'out' }, { t: cue.dash + 0.2, pose: stooping, ease: 'out' }, { t: cue.land - 0.06, pose: stooping }, { t: cue.end, pose: landed, ease: 'out' },
];
export const herBars: HerPart['bars'] = [{ start: -1, pose: '站立' }, { start: cue.yard, dest: cue.yard, pose: '悬停' }, { start: cue.land - 0.05, dest: cue.land + 0.05, pose: '站立' }];
const { glare } = faces;
export const herFaces: readonly HerFaceKey[] = [
  { t: 0, face: 'down' },
  // 眼珠先斜过去，头再转；对上了才瞪大一下
  { t: cue.glance, face: 'side', sec: 0.08 }, { t: cue.met - 0.04, face: { lid: -0.06, look: [-1, 0], iris: 0.86, slant: 0, mouth: 'line', blink: false }, sec: 0.08 },
  { t: cue.yard, face: { ...glare, blink: false } },
];
