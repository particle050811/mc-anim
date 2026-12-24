// 开头三镜里两个人的动作（纯数据、纯函数）：酒狐的姿势、脸、耳朵，亚波伦的招式、脸、翅膀、头顶那只眼睛。时刻全从 开头-走位.ts 的 cue 来。
// 酒狐两只手一直没离开刀，鞘和手都挂在上身，弯腰、拧身时手还在原处，不用重解。手臂的角度是照鞘挂的位置反解的，手心离该握的地方不到 0.001 格。
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { SheathSeat } from '../../../角色/酒狐.tsx';
import type { FaceKey, FoxFace } from '../../../角色/酒狐表情.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxStand, type Arm, type FoxKey, type FoxPose, type Leg } from '../../../角色/酒狐姿势.ts';
import type { EarFlick } from '../../../角色/酒狐耳朵.ts';
import { herFaces as faces, type HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { wandReach } from '../../../角色/亚波伦骨架.ts';
import { crownEye } from '../../../角色/亚波伦头顶眼.ts';
import { stance, type HerKey, type HerPose, type Stance } from '../../../角色/亚波伦招式.ts';
import { mixWing, type WingShape } from '../../../角色/亚波伦翅膀.ts';
import { cue, foxAt, turned } from './开头-走位.ts';
import { key, norm, progress, runner } from './小工具.ts';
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

// ── 亚波伦，教堂里 ──
/** 史蒂夫朝她这边的脸颊在哪（她的身体坐标，面朝北时量的）；戳过去时杖尖那头朝哪 */
const cheek: V3 = [0.52, 1.16, 0.42], prod = norm([-0.12, -0.55, 0.83]), choke = -0.45;
/** 弯下腰，一只手背在身后，拿杖尾戳他的脸：k 戳下去几成 */
const poke = (k: number) => { const far = wandReach(choke).tail + 0.16 * (1 - k); return stance({ torso: { bend: 20 + 4 * k, turn: 5 }, look: [10, -38], hand: [cheek[0] + prod[0] * far, cheek[1] + prod[1] * far, cheek[2] + prod[2] * far], axis: prod, slide: choke, left: [-0.14, -0.24, 0.98], elbowL: [-1, -0.4, 0], wings: 'folded' }); };
/** 戳完第二下停在他脸上，头顶那只眼睛已经在动了 */
const resting = (k: number) => { const p = poke(k); return (t: number): HerPose => ({ ...p, ...crowned(t) }); };
/** 头顶那只眼睛睁开几成：门外一亮它先眨一下，瞪圆了转过去，再眯起来盯着 */
const crownOpen = (t: number) => 1 - 0.88 * smoothstep(cue.lit + 0.015, cue.lit + 0.045, t) + 1.16 * smoothstep(cue.lit + 0.055, cue.lit + 0.1, t) - 0.5 * smoothstep(cue.met - 0.12, cue.met + 0.1, t);
const crowned = (t: number) => crownEye(turned.crown(t) - turned.feet(t), crownOpen(t));
/** 转身的那几拍：写的是正对着脚尖站的姿势，头、上身比脚早转的那些度数加在上面，长发往后甩 */
const swivelled = (s: Stance) => (t: number): HerPose => {
  const own = turned.feet(t), head = turned.head(t) - own, chest = turned.chest(t) - own, whirl = Math.sin(Math.PI * progress(t, cue.look, cue.met + 0.12));
  return { ...stance({ ...s, torso: { ...s.torso, turn: (s.torso?.turn ?? 0) - chest }, hip: (s.hip ?? 0) - 0.5 * chest, look: [(s.look?.[0] ?? 0) - head, s.look?.[1] ?? 0] }), ...crowned(t), hair: { pos: [20 * whirl, 24 * whirl] } };
};
/** 炸毛：两边翅膀往上支棱成一个 V，从背后也看得出是翅膀 */
const hackles: WingShape = { lift: 77, sweep: 24, wrist: 29, fan: 0.48, curl: 0.5, wrap: 0, shiver: 0 };
const behindBack = { left: [-0.14, -0.24, 0.98], elbowL: [-1, -0.4, 0] } as const satisfies Partial<Stance>;
/** 定住、翅尖立起来 → 拧着身子转 → 背对着我们站定，翅膀慢慢张开 */
const caught = swivelled({ ...behindBack, torso: { bend: 13, turn: 3 }, look: [4, -16], hand: [0.36, 0.56, 1.3], axis: [0.02, -0.4, 0.92], slide: -0.4, wings: mixWing('folded', hackles, 0.4) });
const pivot = swivelled({ ...behindBack, torso: { bend: 5, side: 5 }, look: [0, -4], hand: [0.46, 0.38, 1.16], axis: [0.04, -0.12, 1], slide: -0.28, legs: [12, 28, -14, 24], shift: [0, 0, -0.02], wings: mixWing('folded', hackles, 0.46) });
const squared = (rise: number) => swivelled({ ...behindBack, torso: { bend: -2 }, look: [0, -2 + 3 * rise], hand: [0.5, 0.2, 0.98], axis: [0.08, 0.05, 1], slide: -0.2, wings: mixWing('folded', hackles, 0.62 + 0.38 * rise) });
const [met, bristled] = [squared(0), squared(1)];
/** 杖提一下、往地上一顿，人化成烟 */
const lifted = swivelled({ ...behindBack, torso: { bend: -4 }, look: [0, 2], hand: [0.5, 0.22, 1.18], axis: [0.06, 0.04, 1], slide: -0.2, wings: hackles });
const tapped = swivelled({ ...behindBack, torso: { bend: 6 }, look: [0, -4], hand: [0.5, 0.24, 0.8], axis: [0.05, 0.02, 1], slide: -0.2, wings: mixWing('folded', hackles, 0.3) });

// ── 亚波伦，门外 ──
/** 裹在翅膀里 → 翅膀张满、两手把杖横在身前拦着门 → 杖尖指过来 → 收着翅膀往下扑 → 落地撑开翅膀刹住 */
const curled = stance({ torso: { bend: 22 }, look: [0, -26], hand: [0.3, 0.4, 1.1], axis: [0.7, 0.1, 0.6], left: [-0.2, 0.4, 1.1], legs: [38, 60, 22, 70], wings: 'wrap' });
const across = { torso: { bend: -5 }, look: [0, -7], hand: [0.36, 0.48, 1.24], axis: [1, 0.02, 0.05], slide: -0.2, legs: [6, 24, -8, 34], wings: 'full' } as const satisfies Stance;
const barring = stance({ ...across, hold: -0.62 }), /** 左手松开、还停在原处：接着杖要转过来指人，手还攥着的话会被杖带着猛甩一下 */ freed = stance({ ...across, left: [-0.26, 0.468, 1.21] });
const aiming = stance({ torso: { bend: 3, turn: -24 }, look: [0, -8], hand: [0.3, 0.56, 1.38], axis: [-0.1, 0.98, -0.14], slide: 0.45, left: [-0.5, -0.05, 1], legs: [12, 40, -10, 44], wings: mixWing('full', 'raised', 0.5) });
const stooping = stance({ torso: { bend: 16, turn: -24 }, look: [0, 2], hand: [0.3, 0.58, 1.36], axis: [-0.08, 0.97, -0.05], slide: 0.45, left: [-0.55, -0.2, 1.05], legs: [46, 70, -6, 40], tilt: [16, 0], wings: 'swept' });
/** 刚落地：右手平端着杖，杖尖亮着，翅膀还撑着。下一镜从这个姿势接 */
export const landed = stance({ torso: { bend: 20, turn: -26 }, look: [0, 4], hand: [0.3, 0.6, 1.3], axis: [-0.06, 0.99, 0.02], slide: 0.45, left: [-0.6, 0, 1.1], legs: [46, 62, -14, 52], wings: 'full' });

const [first, second] = cue.pokes;
export const herMoves: readonly HerKey[] = [
  { t: 0, pose: poke(0) }, { t: first - 0.09, pose: poke(0) }, { t: first, pose: poke(1), ease: 'out' }, { t: first + 0.15, pose: poke(0) }, { t: second - 0.09, pose: poke(0) }, { t: second, pose: poke(1), ease: 'out' }, { t: second + 0.15, pose: resting(0) },
  { t: cue.freeze, pose: resting(0.45), ease: 'out' }, { t: cue.perk, pose: resting(0.45) }, { t: cue.look + 0.02, pose: caught, ease: 'out' }, { t: cue.look + 0.13, pose: pivot }, { t: cue.met, pose: met }, { t: cue.raise, pose: bristled }, { t: cue.tap - 0.05, pose: lifted }, { t: cue.tap, pose: tapped, ease: 'out' }, { t: cue.yard - 0.02, pose: tapped },
  // 人还裹在烟里（重拍才现身）就开始张，现身那一帧已经张到一半
  { t: cue.yard - 0.01, pose: curled }, { t: cue.open - 0.1, pose: curled }, { t: cue.open + 0.1, pose: barring, ease: 'out' }, { t: cue.point - 0.02, pose: barring }, { t: cue.point, pose: freed }, { t: cue.dash + 0.04, pose: aiming }, { t: cue.dash + 0.2, pose: stooping, ease: 'out' }, { t: cue.land - 0.06, pose: stooping }, { t: cue.end, pose: landed, ease: 'out' },
];
export const herBars: HerPart['bars'] = [{ start: -1, pose: '站立' }, { start: cue.yard, dest: cue.yard, pose: '悬停' }, { start: cue.land - 0.05, dest: cue.land + 0.05, pose: '站立' }];
const { glare } = faces;
export const herFaces: readonly HerFaceKey[] = [
  { t: 0, face: 'down' },
  // 定住时瞪大一下，眼珠先斜过去，头再转
  { t: cue.freeze, face: { lid: -0.05, look: [0, -0.4], iris: 0.86, slant: -3, mouth: 'line', blink: false }, sec: 0.06 }, { t: cue.glance, face: { lid: 0, look: [-1, 0], iris: 0.86, slant: 0, mouth: 'line', blink: false }, sec: 0.06 },
  { t: cue.yard, face: { ...glare, blink: false } },
];
