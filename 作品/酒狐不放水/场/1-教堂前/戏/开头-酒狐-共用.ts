// 开头第一镜（0 到 cue.hall）酒狐几版共用的：一版由哪些东西组成、她往教堂走的步子、沉着的那张脸、教堂照过来的光。各版在 开头-酒狐-甲/乙/丙/丁.ts，用哪一版在 开头-酒狐.ts。纯数据、纯函数。
// 每一版都要：身子冲着大门；镜末站在 foxSpot、脸朝 gateYaw、姿势是 ready，后面接得上第二镜门洞里那个她。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mod, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { foxFaces, type FaceKey, type FoxFace } from '../../../角色/酒狐表情.ts';
import type { EarFlick } from '../../../角色/酒狐耳朵.ts';
import { pixel, soleDepth, standOnToe } from '../../../角色/酒狐腿.ts';
import { foxPose, foxStand, type Arm, type FoxKey, type FoxPose, type Leg } from '../../../角色/酒狐姿势.ts';
import type { DoorLight } from '../../../特效/门光.tsx';
import { Lamp } from '../../../特效/逐帧件.ts';
import type { PosAt } from '../轨.ts';
import { b } from './交接.ts';
import { foxSpot, landSpot } from './开头-走位.ts';
import { add, axes } from './小工具.ts';
import type { FoxGear, SceneSound } from './类型.ts';

export type FoxTake = {
  name: string;
  at: PosAt;
  yaw: (t: number) => number;
  poses: readonly FoxKey[];
  faces: readonly FaceKey[];
  earFlicks?: readonly EarFlick[];
  gear: (t: number) => FoxGear;
  cam: (t: number) => Cam;
  /** 镜头这边托脸的那盏灯开几成（天光.tsx 的 ActorLights） */
  front: (t: number) => number;
  lights: (t: number) => readonly Lamp[];
  /** 花瓣雨让开的几条线：镜头到脸 */
  clear: readonly { from: V3; to: V3; wide: number }[];
  /** 门里的灯在地上铺的那条光，最亮处照亮几倍；不给就没有 */
  lane?: number;
  /** 吹她头发、尾巴的风 */
  wind?: (t: number) => V3;
  sounds: readonly SceneSound[];
};

/** 冲着大门的水平单位向量、她的右手边 */
export const [toGate, toRight] = axes(foxSpot, landSpot);
/** 从她站定的那一点量：往门那边 ahead 格、往她右手边 side 格、离地 up 格 */
export const fromSpot = (ahead: number, side: number, up: number): V3 => add(foxSpot, toGate[0] * ahead + toRight[0] * side, toGate[1] * ahead + toRight[1] * side, up);

// ── 步子：一拍一步，脚跟踩在拍子上 ──
const beat = b(0, 1) - b(0), /** 一个来回（左右各一步）几秒、一只脚踩着地占几成 */ cycle = 2 * beat, planted = 0.58;
/** 走到 stop 那一刻收住，之前匀速，一步 pace 格 */
const brake = 0.3;
export const walkTo = (stop: number, pace: number): PosAt => (t) => { const s = stop - t, v = pace / beat, far = s <= 0 ? 0 : s < 2 * brake ? (v * s * s) / (4 * brake) : v * (s - brake); return fromSpot(-far, 0, 0); };
/** 走路的一刻。右脚在 b(0) 踩下去；手臂不给就垂着跟步子甩。给了 stop，收步那一段步子跟着速度一步比一步小，末了两脚正好收到身子底下 */
export const stride = (pace: number, arms: Partial<Pick<FoxPose, 'armL' | 'armR'>> = {}, p: Partial<FoxPose> = {}, stop = Infinity) => (t: number): FoxPose => {
  const size = clamp01((stop - t) / (2 * brake)), phase = mod((t - b(0)) / cycle, 1), reach = (size * planted * 2 * pace) / 2 / pixel, pitch = p.pitch ?? -5, tall = lerp(17.6, 16.5, clamp01((pace - 0.7) / 0.2)), bob = size * Math.cos(4 * Math.PI * (phase - 0.04)), hip = tall - 0.55 * bob;
  const leg = (u: number): Leg => {
    const x = u / planted, y = (u - planted) / (1 - planted), on = u < planted;
    // 踩着：脚从身前匀速退到身后，末了脚跟抬起来；悬着：屈膝提过去，脚尖勾一点，脚跟先着地
    const f = on ? lerp(reach, -reach, x) : lerp(-reach, reach, smoothstep01(y)), high = on ? 0 : 3.4 * size * Math.sin(Math.PI * y) ** 1.2, tilt = size ** 2 * (on ? 34 * smoothstep(0.62, 1, x) - 8 * (1 - smoothstep(0, 0.16, x)) : lerp(34, -8, smoothstep01(clamp01(y * 1.15))));
    const j = standOnToe(f + 3.3, hip - high, tilt);
    return [j.thigh - pitch, j.knee, 2, j.foot, 1];
  };
  const swing = size * Math.cos(2 * Math.PI * (phase - 0.02)), arm = (a: Arm, k: number): Arm => [a[0] + 27 * k, a[1], a[2], a[3] - 10 * k];
  const twist = -5 * swing;
  const pose = foxPose({ bend: 4, ...p, pitch, twist: (p.twist ?? 0) + twist, head: [(p.head?.[0] ?? 0) + 0.5 * Math.cos(4 * Math.PI * phase), (p.head?.[1] ?? 0) - twist, p.head?.[2] ?? 0], legR: leg(phase), legL: leg(mod(phase + 0.5, 1)), armR: arms.armR ?? arm([2, 0, 12, 26], swing), armL: arms.armL ?? arm([2, 0, -12, 26], -swing) });
  // 髋照一条平顺的曲线起伏：只靠踩着的脚定高低，换脚那两帧头会一顿一顿
  return { ...pose, lift: Math.max(0, (tall + 0.4 * size - 0.4 * bob) * pixel - soleDepth(pose)) };
};

// ── 站定 ──
/** 左手拇指搭在镡上、右手握柄：角度照鞘挂的位置反解的，同 开头-动作.ts 的 thumb、grip（第二镜从这个姿势接） */
export const thumb: Arm = [55.6, -11.5, 10.3, 98.4], grip: Arm = [5.1, 44.8, -37.5, 75.7];
export const feet = [[-1.5, 1.2], [1.5, 1.2]] as const;
export const stand = (p: Partial<FoxPose>) => foxStand(18.4, ...feet, { bend: 3, ...p });
/** 走着走着刚收住：膝盖还留一点弯。髋比走路时高太多，收步那几帧整个人会往上弹 */
export const settle = (p: Partial<FoxPose>, hip = 17.4) => foxStand(hip, ...feet, { bend: 3, ...p });
export const ready = stand({ armL: thumb, armR: grip, twist: 6, bend: 4, head: [-4, -6, 0] });

// ── 脸：沉着脸盯人。没有黑影、竖线，就是她自己的眼睛和睫毛：眼皮垂下来压着、往里拧一点，嘴抿平，高光留着 ──
const { focus } = foxFaces;
export const stern: FoxFace = { ...focus, lidR: 0.3, lidL: 0.3, brow: -0.22, frown: 0.62, mouth: 'flat', squint: 0.3, pupil: 0.92, shade: 0.2, steady: true };
/** 更狠一点：嘴角往下撇 */
export const glare: FoxFace = { ...stern, lidR: 0.34, lidL: 0.34, brow: -0.36, frown: 0.85, mouth: 'frown', squint: 0.42, shade: 0.3 };

// ── 光：教堂的门窗在她正前方，暖光照在脸上 ──
/** 跟着她走的一盏：在她前方 ahead 格、偏她右手 side 格。decay 1.75 是只照人、不照地的记号（天光.tsx 的 actorDecay） */
export const gateLight = (at: PosAt, power: number, ahead = 3.4, side = 0.9, up = 2.1) => (t: number): Lamp[] => { const p = at(t); return [Object.assign(new Lamp([p[0] + toGate[0] * ahead + toRight[0] * side, p[1] + toGate[1] * ahead + toRight[1] * side, p[2] + up], '#ffb482', power, 9), { decay: 1.75 })]; };

/** 地上那条光从门口铺到她身后，她站在正中 */
export const laneOf = (take: FoxTake, t: number): DoorLight | undefined => (take.lane ? { from: fromSpot(25, 0.9, 0), to: fromSpot(-9, -0.3, 0), wide: [1.5, 2.7], power: take.lane, body: take.at(t) } : undefined);

export const worn: FoxGear = { hold: 'none', weapon: 'dual', sheaths: true, loneSheath: true, mask: true };
export const sound = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `开头-${name}`, ...(rate === 1 ? {} : { 速率: rate }) });
/** 落脚的拍子：从 from 到 to，一拍一步，踩在花瓣和草上 */
export const treads = (from: number, to: number) => [-1, 0, 1, 2].map((k, i) => [b(0) + k * beat, i] as const).filter(([t]) => t >= from && t <= to).map(([t, i]) => sound(`block.grass.step.${i + 1}`, t, -17, `脚步${i}`, 0.82));
