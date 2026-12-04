// 7-传送脱身（合 2，第三版）：假死是演出来的，不是说出来的。7-交手 末尾它扑空一爪、他蹿到它西边 6 米，它够不着就蓄音爆（原版监守者打不着才蓄音爆）。
//   他早一步就按住了：右手扣着刀柄，左手背到身后攥着传送石（Waystones：按满 32 刻传走，库/物品/传送石.tsx）。原版音爆第 34 刻出手，他得在它蓄之前 0.4 秒按，
//   按满才比出手早半秒：紫光一点点涨、一闪人没了（手边一盏紫光照亮巷子），空巷子里它还在蓄、停半秒，音爆才轰进他刚站的地方，往西犁出一条沟、尘墙往两边翻。
//   它收势，低着头走到沟头上嗅；墙头上两个人只看见烟慢慢散了、沟里什么都没有：黄叛探出身子挪了两步「……死了？」刘心忠盯着那条沟，不出声。
//   监守者：7-交手 段尾瞪着他的那几个动作接着放 → 音爆蓄力出手（库/生物/监守者招式.ts 的 wardenSonicBoom）→ 原版走路走到沟头 → 嗅 → 歪头听墙头。纯函数。
// 用户嫌第二版「传送假死太快、和音爆同时，容易漏看」；看片丁（12-03）：人没了到出手只有 9 帧、没有紫光一闪，音爆打到在画外——
//   这一版传走比出手早 0.5 秒，从他身后拍两镜（墙头那一镜插在中间）看清手里的紫光在涨；音爆打他脚后 2 格的地上，沟从他站的地方起，「轰」那一镜整个拍进去。
// 他按住那 1.6 秒站着不挪（原版用东西时只有两成速度，传送石的粒子也按站定的脚底冒）。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { onGround, pointAt } from '@库/角色/着地.ts';
import { READY, sumLayers, wardenChain, yawToward, type WardenMove } from '@库/生物/监守者动作.ts';
import { wardenListen, wardenSniff } from '@库/生物/监守者招式.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import { dustColors, dustJet, type Puff } from '@库/特效/烟尘计划.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, holdAt, lerpV, lineMove, moveTrack, norm3, poseTrack, scale3, sub3, win, yawFromTo, type Joints } from '../动作/关键帧.ts';
import { placePose, poses, sheathed, type Pose } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import * as b12 from './12-交手.ts';
import { DECK_FEET, hpWatch, liStand, liuWatch } from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime, type Beat, type HitStop, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type WardenState } from './类型.ts';

const key = '7-传送脱身';
const f = (n: number) => n / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);

// ---------- 接 7-交手：段尾那几个动作接着放——它掉过头就蓄音爆，蓄到一半进这一段（它的钟往后挪 b12.endA） ----------
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];
const T12 = b12.endA;
const tail: WardenMove = { ...b12.wardenTail, name: '接 7-交手', t0: b12.wardenTail.t0 - T12, t1: b12.wardenTail.t1 - T12, at: (t) => b12.wardenTail.at(t + T12), events: [], keys: [] };

// ---------- 时刻（动作秒；负的在 7-交手 段尾） ----------
// 复看丁：原来段头两边干站 0.8 秒、再蓄 1.7 秒。现在它掉过头就蓄、他刹住就按（都在 7-交手 段尾），原版 32 刻按满、第 34 刻出手，倒推出这几个时刻
/** 它开始蓄音爆（7-交手 段尾掉过头那一刻） */
const chargeA = b12.wardenBoom.t0 - T12;
/** 34 刻音爆出手 */
export const fireA = b12.wardenBoom.fireSec - T12;
/** 32 刻按满，他走了（比出手早半秒：空巷子里它还在蓄） */
export const warpA = fireA - 0.5;
/** 他按住传送石（7-交手 他刹住那一刻） */
const pressA = b12.PRESS_A - T12;
if (Math.abs(pressA - (warpA - 1.6)) > 1e-9) throw new Error('7-传送脱身：按住传送石到传走不是 32 刻');
// 出手以后的戏照第二版的间隔往前挪（收势、走到沟头、嗅、听、黄叛挪两步说话）
const walkA = [fireA + 1.3, fireA + 2.8] as const;
const listenA = fireA + 4.3;
const hpShuffleA = [fireA + 3.1, fireA + 3.9] as const;
const deadA = fireA + 3.65;
/** 段长：出手以后 5.75 秒（同第二版），对齐到帧 */
const SEC = Math.round((fireA + 0.05 + 5.75) * 60) / 60;

// ---------- 站位：他站在 7-交手 蹿过去刹住的地方，脸朝着它 ----------
const W = ground(tail.at(0).p);
const li = liStand;
/** 从它指向他（往西）：音爆往这边打，他背后、沟往这边犁 */
const back = flat(sub3(li, W));

// ---------- 监守者：蓄音爆（7-交手 段尾起蓄，胸口一路跟着动作走，出手那一刻就是音爆的起点）→ 收势 → 低着头走到沟头上嗅 → 歪头听墙头（下一段转过去嗅） ----------
const wPress = ground(tail.at(chargeA).p);
/** 音爆打到的点：他脚后 2 格的地上（7-交手 里定的，同一记音爆） */
const boomTarget = b12.BOOM_TARGET;
const boomFrom = b12.wardenBoom.chestAt(b12.wardenBoom.fireSec);
const BOOM_SPEED = 120; // 同 监守者音爆过程计划.ts 的默认波速
/** 打到那一刻（这一下顿 10 帧：剧本最重的几下到 12 帧） */
const hitA = fireA + dist3(boomFrom, boomTarget) / BOOM_SPEED;
/** 沟从他站的地方起（离出手点水平多远，往回 0.6 格），线打到以后再往西伸 7 格：沟犁到巷子西头那栋房子的东墙 */
const trenchFrom = Math.hypot(li[0] - boomFrom[0], li[1] - boomFrom[1]) - 0.6;
const BOOM_OVERSHOOT = 7;
/** 沟中间（他站的地方往西 1.5 格），墙头上的人往下看的地方 */
export const trenchMid = add3(li, scale3(back, 1.5));
/** 沟头（他站的地方往东 0.6 格，沟从这里起） */
const trenchHead = add3(li, scale3(back, -0.6));
/** 收完势站在哪、走到哪：低着头走到沟头东北边那格实地上（离沟头 1.4 格）。巷子地面在这一带被 7-交手 滑退铲的两道沟啃得一格一格的，
 *  它两只脚得都落在整格上：(−926, −52, 220) 这一格往北一排都完好（anim verify collide 查过） */
const wBoomEnd = b12.wardenBoom.end.p;
const wSniff = add3(li, [1.7, 0.85, 0]);
const walkYaw = yawToward(wBoomEnd, wSniff);
// 慢慢走两步：原版的走路动画（walkCycle），上身架势、低着头
const walk: WardenMove = {
  name: '走',
  t0: walkA[0],
  t1: walkA[1],
  at: (t) => {
    const p = lerpV(wBoomEnd, wSniff, smoothstep01(win(t, walkA[0], walkA[1]))) as V3;
    const head = smoothstep01(win(t, walkA[0], walkA[0] + 0.6));
    return { p, entityYaw: walkYaw, props: { sec: t, layer: sumLayers(READY, { body: { rot: [8 * head, 0, 0] }, head: { rot: [26 * head, 0, 0] } }), walkCycle: { legPhase: dist3(wBoomEnd, p), amplitude: 0.55 } } };
  },
  events: [],
  keys: [],
  end: { p: wSniff, entityYaw: walkYaw },
};
const sniff = wardenSniff({ from: { p: wSniff, entityYaw: walkYaw }, startSec: walkA[1] });
const listen = wardenListen({ from: { p: ground(sniff.at(listenA).p), entityYaw: sniff.at(listenA).entityYaw }, source: lerpV(hpWatch, liuWatch, 0.5) as V3, startSec: listenA, sec: 1.6 });
const wMove = wardenChain([tail, walk, sniff, listen]);
export const wardenAt = (a: number): WardenState => ({ ...wardenStateOf(wMove.at(a), { heartbeatTicks: 10 }), sec: storyAt(key, a) });

// ---------- 李樱：扣着刀柄、左手背在身后攥着传送石，脸朝着它；喘（刚蹿过来）；按住以后肩一沉、攥紧；第 32 刻没了 ----------
const faceW = yawFromTo(li, W);
const pose12 = b12.liYingAt(T12).pose;
const stand: Pose = { ...poses.tense, ...b12.HILT_GRIP, ...b12.HAND_BEHIND };
const liTrack = poseTrack([
  { t: 0, pose: pose12 as Partial<Joints> },
  { t: 0.15, pose: { ...stand, pitch: -9 }, ease: 'inOut' },
  // 它蓄的时候他压低，头一直对着它（身子一压，背在后腰的手照 pointAt 重对过：armL、elbowL 各收一点，手还在后腰正中）
  { t: chargeA + 0.7, pose: { ...stand, pitch: -11, headPitch: 14, armL: -48, elbowL: 26, legR: 22, kneeR: 34, legL: -18, kneeL: 26 }, ease: 'inOut' },
  { t: warpA, pose: { ...stand, pitch: -12, headPitch: 15, armL: -48, elbowL: 26, legR: 24, kneeR: 38, legL: -18, kneeL: 28 }, ease: 'inOut' },
]);
export const liYingAt = (a: number): LiYingState => {
  const pose = placePose(liTrack(a), li, faceW);
  if (a >= warpA) return { pose, blade: sheathed, hidden: true };
  // 刚蹿过来，喘得厉害，按住以后屏住
  const breathe = (1.8 - 1.2 * smoothstep01(win(a, pressA, chargeA + 0.6))) * Math.sin(a * 7.5);
  return { pose: { ...pose, pitch: pose.pitch + 0.5 * breathe, headPitch: pose.headPitch + breathe * 0.4 }, blade: sheathed, handL: 'warp' };
};
/** 左手（攥着传送石）这一刻在哪：传走以后停在按满那一刻 */
const handAt = (a: number): V3 => pointAt(liYingAt(Math.min(a, warpA - 1e-4)).pose, 'handL') as V3;

// ---------- 两个追兵：在墙头南沿探着身子看；它蓄力时黄叛咧嘴往前探、刘心忠攥紧杖；音爆一响往后一缩；往下看那条沟 ----------
// 段头接着 7-交手 末尾眼睛看的地方（它和他中间），半秒里转到它和他这一头
const look12 = lerpV(W, b12.liPosAt(T12), 0.5) as V3;
const look = (a: number) => (a < fireA ? lerpV(look12, lerpV(wPress, li, 0.6) as V3, smoothstep01(win(a, 0, 0.5))) : trenchMid) as V3;
const downAngle = (feet: V3, to: V3) => (Math.atan2(to[2] + 1.2 - (feet[2] + 1.4), Math.hypot(to[0] - feet[0], to[1] - feet[1])) * 180) / Math.PI;
/** 黄叛蹲在南沿上整个人往前压（比 7-交手 末尾蹲得浅一点：咧嘴往前探时屁股往后撅，会顶进身后的垛）；深蹲小腿那个角会插进地，过一道 onGround */
const hpLean: Pose = { pitch: -26, legR: 52, kneeR: 74, legL: 24, kneeL: 54, legRRoll: -6, legLRoll: -8 };
const DECK_Z = G4(0, DECK_FEET, 0)[2];
/** 喊「……死了？」前后往西挪两步、探出去看（不站着说话） */
const hpMove = moveTrack([holdAt(hpWatch, 0, hpShuffleA[0]), lineMove(hpWatch, add3(hpWatch, [-0.8, 0, 0]), hpShuffleA[0], hpShuffleA[1], 'inOut')]);
export const huangPanAt = (a: number): HuangPanState => {
  const feet = hpMove.at(a);
  const to = look(a);
  const yaw = yawFromTo(feet, to);
  const down = Math.max(-50, downAngle(feet, to) + 18);
  // 接：人物动作：黄叛咧嘴（脸上没有表情贴图，先拿往前探、抬下巴表示）
  const grin = bump(a, chargeA + 0.5, chargeA + 1.6);
  const flinch = bump(a, hitA + 0.03, hitA + 0.6);
  const peer = smoothstep01(win(a, hitA + 1.0, hitA + 1.8));
  const step = Math.sin(Math.PI * 2 * win(a, hpShuffleA[0], hpShuffleA[1])) * bump(a, hpShuffleA[0], hpShuffleA[1]);
  const pose = drawBowPose(feet, yaw, 0, down + 10 * grin - 14 * flinch, 0.12);
  return {
    pose: onGround({ ...pose, ...hpLean, legR: hpLean.legR! + 16 * step, legL: hpLean.legL! - 16 * step, pitch: -28 - 10 * grin + 20 * flinch - 8 * peer, armL: (pose.armL ?? 0) + 30 * flinch }, DECK_Z),
    bowPull: 0,
  };
};
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.tense, pitch: -14, legR: 22, kneeR: 18, legL: 6, kneeL: 10, armR: 50, armRRoll: 4 } },
  // 攥紧杖：手臂往里一收、杖立起来
  { t: chargeA + 0.7, pose: { pitch: -18, armR: 64, armRRoll: 10, armL: 40, armLRoll: 30, elbowL: 80 }, ease: 'inOut' },
  { t: hitA, pose: { pitch: -18, armR: 66 }, ease: 'linear' },
  { t: hitA + 0.12, pose: { ...poses.recoil, pitch: 8, armR: 70 }, ease: 'snap' },
  { t: hitA + 1.0, pose: { ...poses.tense, pitch: -20, legR: 22, legL: 6, armR: 44 }, ease: 'inOut' },
  // 往前凑到沿上，盯着那条沟，杖慢慢放下来
  { t: fireA + 2.4, pose: { pitch: -22, legR: 30, legL: -4, armR: 40 }, ease: 'inOut' },
  { t: fireA + 4.7, pose: { pitch: -24, legR: 22, legL: 6, armR: 36 }, ease: 'inOut' },
  { t: SEC, pose: { pitch: -26, armR: 28 }, ease: 'inOut' },
]);
const liuMove = moveTrack([holdAt(liuWatch, 0, fireA + 1.9), lineMove(liuWatch, add3(liuWatch, [0.25, -0.15, 0]), fireA + 1.9, fireA + 2.4, 'inOut')]);
export const liuAt = (a: number): LiuState => {
  const to = look(a);
  const feet = liuMove.at(a);
  const pose = placePose(liuTrack(a), feet, yawFromTo(feet, to));
  return { pose: onGround({ ...pose, headPitch: Math.max(-50, downAngle(feet, to) + 14) }, DECK_Z, 1.95) };
};

// ---------- 停顿 ----------
// 传走停 3 帧（剧本）；音爆打到是全场最重的三下之一（剧本「最重的几下到 12 帧」），人和镜头停 10 帧，环、尘、碎块照走
const stops: HitStop[] = [{ t: warpA, hold: f(3) }, { t: hitA, hold: f(10) }];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = { pressA, chargeA, warpA, fireA, hitA, deadA, endA };
const storyOfA = (a: number) => storyAt(key, screenTime(a, stops));

// ---------- 戏自己配的光和尘（故事秒） ----------
const PURPLE_CORE = hexRgb('#e9c8ff');
const PURPLE = hexRgb('#b45cff');
const PURPLE_DEEP = hexRgb('#7a2cff');
const pressS = storyOfA(pressA);
const warpS = storyOfA(warpA);
const hitS = storyOfA(hitA);
const chargeS = storyOfA(chargeA);
const fireS = storyOfA(fireA);
/** 传送石：按住那 1.6 秒手心里的紫光一点点涨（越到后面越快、一跳一跳地闪），只有巴掌大；按满那一下一闪（身子那么大，0.1 秒），一圈紫环散开，一盏紫光把巷子照亮再退。
 *  按住时的灯很弱、挪到手背后 0.5 格：灯不投影，贴着人放会把他身前也照紫（第一稿对那一镜他胸前的右手一片粉），亮了整个背是一片品红 */
const warpGlow = (t: number): ScreenFx => {
  const glows: GlowItem[] = [];
  const bloom: GlowItem[] = [];
  const lights: FxLight[] = [];
  if (t >= pressS && t < warpS) {
    const u = (t - pressS) / (warpS - pressS);
    const k = u ** 1.6;
    const hand = handAt(actionTime(t - storyAt(key, 0), stops));
    const flicker = 0.85 + 0.15 * Math.sin(t * 43) * Math.sin(t * 27 + 1.1) + 0.1 * k * Math.sin(t * 71);
    glows.push(new Glow(hand, undefined, 0.03 + 0.04 * k, PURPLE_CORE, (0.4 + 0.5 * k) * flicker, 0.4 + 0.5 * k, 0.15));
    glows.push(new Glow(hand, undefined, 0.07 + 0.1 * k, PURPLE, (0.1 + 0.18 * k) * flicker, 0, 0.15));
    bloom.push(new Glow(hand, undefined, 0.09 + 0.12 * k, PURPLE, (0.08 + 0.22 * k) * flicker, 0.3 * k));
    lights.push({ at: add3(hand, scale3(back, 0.5)), color: '#a855f7', intensity: (0.25 + 1.6 * k * k) * flicker, distance: 1.4 + 1.6 * k, decay: 2 });
  }
  const tau = t - warpS;
  if (tau >= -1e-6 && tau < 1.0) {
    const hand = handAt(warpA);
    const u = clamp01(tau / 0.3);
    if (tau < 0.1) glows.push(new Glow(hand, undefined, lerp(0.1, 0.24, tau / 0.1), PURPLE_CORE, 0.85 * (1 - tau / 0.1), 0.6, 0.2));
    if (tau < 0.3) {
      glows.push(new Glow(hand, undefined, lerp(0.25, 1.1, 1 - (1 - u) ** 2), PURPLE, 0.35 * (1 - u) ** 2, 0, 0.2, 'ring'));
      bloom.push(new Glow(hand, undefined, lerp(0.35, 0.6, u), PURPLE, 0.35 * (1 - u) ** 2, 0.5));
    }
    lights.push({ at: hand, color: '#b77bff', intensity: 28 * Math.exp(-tau / 0.06) + 5 * Math.exp(-tau / 0.3), distance: 11, decay: 1.5 });
  }
  return { glows, bloom, lights };
};
/** 它胸口的冷青光照不到墙头 9 米外两个人的脸（看片丁：墙头那一镜脸没被照亮）：跟着蓄力在他们面前补一盏同色的光 */
const watchEyes = lerpV(up(hpWatch, 1.5), up(liuWatch, 1.6), 0.5) as V3;
const wallLight = (t: number): FxLight[] => {
  if (t < chargeS || t > fireS + 0.3) return [];
  const k = smoothstep01((t - chargeS) / (fireS - chargeS));
  const fade = t > fireS ? 1 - (t - fireS) / 0.3 : 1;
  return [{ at: add3(lerpV(watchEyes, up(wPress, 1.6), 0.18) as V3, [0, -0.9, -0.6]), color: '#5ee8ff', intensity: (0.6 + 5 * k * k) * fade, distance: 5, decay: 1.5 }];
};
/** 「死了？」「盯」两镜给脸补一盏冷光（看片丁：全场唯一一句台词在最暗的一镜，黄叛的脸几乎看不清）：从下面沟那边漫上来的幽匿青 */
const faceLight = (t: number): FxLight[] => {
  const s0 = storyOfA(SHOT_DEAD), s1 = storyOfA(endA);
  if (t < s0 - 0.05 || t > s1) return [];
  const a = actionTime(t - storyAt(key, 0), stops);
  const hp = up(hpMove.at(a), 1.6);
  const liu = up(liuWatch, 1.7);
  const who = a < SHOT_STARE ? hp : liu;
  return [{ at: add3(who, [-0.35, -1.1, -0.7]), color: '#8fe3ff', intensity: 2.4, distance: 3.2, decay: 1.6 }];
};
/** 沟里慢慢散的烟：打到以后 0.3～1 秒沿沟一团团冒起来、贴地往两边漫，3～5 秒散（「烟散」那一镜看着它散），留几缕细的到下一段（沟还冒着烟） */
const trenchLen = BOOM_OVERSHOOT + 2.0 + 0.6;
export const trenchSmoke: readonly Puff[] = (() => {
  const out: Puff[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const at = add3(add3(trenchHead, scale3(back, k * trenchLen)), [0, 0, 0.3]);
    const sec = hitS + 0.25 + 0.6 * k;
    out.push(...dustJet({ sec, at, dir: [0, 0, 1], speed: 0.9, count: 3, cone: 1.2, size: 1.3 + 0.5 * k, life: 3.8, alpha: 0.42, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1330 + i, spreadSec: 0.4 }));
    if (i % 3 === 1) out.push(...dustJet({ sec: sec + 0.8, at, dir: [0, 0, 1], speed: 0.35, count: 2, cone: 0.5, size: 0.7, life: 9, alpha: 0.22, color: dustColors.deepslate, floor: FLOOR_Z, seed: 1360 + i, spreadSec: 1.2 }));
  }
  return out;
})();
const fx = (t: number): ScreenFx => {
  const w = warpGlow(t);
  return { glows: w.glows, bloom: w.bloom, lights: [...(w.lights ?? []), ...wallLight(t), ...faceLight(t)], puffs: trenchSmoke.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life) };
};

// ---------- 镜头 ----------
/** 机位不动，镜头往左转 yawDeg°、往上抬 pitchDeg°（负的是往下压），焦距乘 k */
const turnAim = (c: Cam, yawDeg: number, pitchDeg: number, k = 1): Cam => {
  const d = sub3(c.tgt, c.pos);
  const h = Math.hypot(d[0], d[1]);
  const len = Math.hypot(h, d[2]);
  const yaw = Math.atan2(d[1], d[0]) + (yawDeg * Math.PI) / 180;
  const pitch = Math.atan2(d[2], h) + (pitchDeg * Math.PI) / 180;
  return { pos: c.pos, tgt: add3(c.pos, [len * Math.cos(pitch) * Math.cos(yaw), len * Math.cos(pitch) * Math.sin(yaw), len * Math.sin(pitch)]), lens: c.lens * k };
};
// 机位在动作线南边（同 7-交手）；从他身后那两镜在西边、贴着他背后齐腰高往东看：前景他背在身后的左手，手后面是巷子南边的暗墙，它在画左蓄力
const wChest = up(wPress, 1.6);
const hpEye = up(hpWatch, 1.2);
const liuEye = up(liuWatch, 1.5);
/** 他身后（西边）的一点：dist 往后几格、side 往南（正）几格、h 多高（back 往西，往南 = back 顺时针转 90°） */
const behind = (dist: number, side: number, h: number): V3 => add3(add3(li, scale3(back, dist)), [-back[1] * side, back[0] * side, h]);
/** 他身前 ahead 格、腰那么高（背后两镜的看点） */
const aheadWaist = (ahead: number): V3 => add3(add3(li, scale3(back, -ahead)), [0, 0, 0.95]);
const SHOT_DEAD = fireA + 3.1;
/** 「……死了？」说完留 0.4 秒的字幕收完再切（复看丁：原来字幕拖进「盯」两帧；字幕从开口前 0.15 秒到说完后 0.4 秒，pipeline/合成/字幕.ts） */
const SHOT_STARE = deadA + 1.0;
// 开头几镜（蓄音爆、按传送石都在 7-交手 段尾起了头，这一段 1 秒就传走）：对 → 蓄 → 背后 → 墙头 → 传。
//   三看丁：墙头那镜 10 帧只够看到两个人影（后面「……死了？」靠它垫：墙上两个人一直在看）：拉到 17 帧，从背后挪 4 帧、传前头挪 3 帧
//   （传不能再晚：0.997 秒传走，传那一镜要拍到紫光一闪）
const SHOT_CHARGE = 0.25;
const SHOT_BEHIND = 0.47;
const SHOT_WALL = 0.66;
const SHOT_WARP = 0.94;
if (SHOT_WARP > warpA - 0.05) throw new Error('7-传送脱身：「传」切进来要在传走前 3 帧以上');
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  stops,
  // 蓄力往胸口收的能量线、碎块串、尘收到 0.45 倍（线 1.8～3.6 格、碎块串 2.5 格以内）：他站在它跟前 6 格，默认的范围会从他身上、
  //   从背后两镜的镜头跟前扫过去，一串串青白亮线盖住他手里的紫光（看片丁）；0.55 时「蓄」那一镜画左下一串还贴着镜头扫（复看丁）
  booms: [{ t: chargeA, fire: fireA, origin: boomFrom, target: boomTarget, seed: 1301, overshoot: BOOM_OVERSHOOT, trench: { from: trenchFrom }, chargeRadius: 0.45 }],
  // 按住时的粒子一颗都不出：身边那一大圈墙头看得见（剧本要只有观众看得到）；手边那几颗是照手举在身前算的（原版手偏移往前 0.52、高 1～2），
  // 背着手时落在他肩胛骨后头、正在背后两镜的镜头跟前，拍出来是几个大品红像素 X（看片丁同一条）。观众看的是手心里的紫光（fx），传走那一下的 128 个 portal 照原版
  warps: [{ t: pressA, feet: li, look: back, seed: 1302, useParticles: 'none' }],
  lines: [{ id: '7-黄叛-死了', t: deadA, who: '黄叛' }],
  // 脚步声：黄叛往西挪的两步、刘心忠往前凑的一步（监守者走路用原版 walkCycle，自带脚步声）
  env: [{ kind: 'steps', t: fireA + 2.15, steps: [fireA + 2.15, fireA + 3.3, fireA + 3.7].map((t) => ({ t, at: t < fireA + 2.8 ? liuMove.at(t) : hpMove.at(t), dir: t < fireA + 2.8 ? flat(sub3(trenchMid, liuWatch)) : ([-1, 0, 0] as V3) })), by: '人', seed: 1304 }],
  fx,
  shots: [
    // 对：它左肩后头（东南）、高过它头顶，越过它的肩看他：它已经在蓄（胸口亮起来），他刚刹住、喘着，右手扣着刀柄，左手背在身后按着传送石
    //   （复看丁：原来机位贴着它的头，前景右下一大块亮黄的触角；抬高、往外挪，触角落到画外）。
    //   三看丁：画左边沿一块白牙（幽匿催发体 −925,−49,225，离镜头 7 格）比他还亮：看点往画右（北）挪 1.3 格，他在画面四成处，催发体出画（机位往东挪反而把它挪进画里）
    { name: '对', t0: 0, t1: SHOT_CHARGE, cam: dollyShot(0, SHOT_CHARGE, { pos: add3(W, [2.1, -2.5, 3.6]), tgt: add3(up(li, 1.8), [0.36, 1.25, 0]), lens: 28 }, { pos: add3(W, [2.0, -2.4, 3.55]), tgt: add3(up(li, 1.78), [0.36, 1.25, 0]), lens: 29 }) },
    // 蓄：它正前方偏南、比它腰高一点：胸口越来越亮，地上的碎渣往它身上飘（复看丁：原来离它 5.3 格、高 0.8 格，收进来的亮线从镜头跟前扫过、
    //   画面下三分之一过曝：挪到 6.5 格、高 2.4 格，收的范围再缩到 0.45 倍）
    { name: '蓄', t0: SHOT_CHARGE, t1: SHOT_BEHIND, cam: dollyShot(SHOT_CHARGE, SHOT_BEHIND, { pos: add3(wPress, [-5.66, -3.2, 2.4]), tgt: wChest, lens: 27 }, { pos: add3(wPress, [-5.4, -3.35, 2.4]), tgt: up(wPress, 1.75), lens: 28 }) },
    // 背后：他右后方（西南，离他 2.3 格）齐腰高往东北看：画左他的背、背在后腰的左手攥着传送石，紫光一点点涨，手后头是巷子北边的暗墙；
    //   它在画右蓄力、胸口亮起来（第一稿镜头在他正后方，手正好叠在它蓄力吸起来的那几串碎块、亮线上，看不出紫光在涨）
    { name: '背后', t0: SHOT_BEHIND, t1: SHOT_WALL, cam: dollyShot(SHOT_BEHIND, SHOT_WALL, { pos: behind(1.7, 1.55, 1.0), tgt: aheadWaist(0.6), lens: 28 }, { pos: behind(1.65, 1.5, 1.0), tgt: aheadWaist(0.6), lens: 28 }) },
    // 墙头：两人斜下方往上看：黄叛往前探着身子咧嘴，刘心忠攥紧杖，脸被它胸口的光照青
    { name: '墙头', t0: SHOT_WALL, t1: SHOT_WARP, cam: dollyShot(SHOT_WALL, SHOT_WARP, { pos: add3(lerpV(hpWatch, liuWatch, 0.5) as V3, [0.3, -3.0, -0.25]), tgt: lerpV(hpEye, liuEye, 0.45) as V3, lens: 22 }, { pos: add3(lerpV(hpWatch, liuWatch, 0.5) as V3, [0.2, -3.2, -0.3]), tgt: lerpV(hpEye, liuEye, 0.45) as V3, lens: 23 }) },
    // 传：同一个方向再近一点（离他 1.7 格，头出画）：紫光涨满，一闪，一团传送粒子，人没了（停 3 帧）；画左空了，画右它还在蓄（半秒），看点慢慢往它那边移
    { name: '传', t0: SHOT_WARP, t1: fireA - 0.03, cam: dollyShot(SHOT_WARP, fireA, { pos: behind(1.3, 1.15, 1.0), tgt: aheadWaist(0.6), lens: 30 }, { pos: behind(1.25, 1.1, 1.0), tgt: aheadWaist(1.2), lens: 30 }) },
    // 轰：它身后偏南、拱墙西边那条空街口上空 5.8 格往西下方看（从南边侧拍会被巷子南边那排房子的墙挡住，第一稿在房顶上只看得见墙）：
    //   它在画右下挺身出手，一串环飞过他刚站的空地、打进他脚后的地里，沟顺着巷子往远处犁过去、尘墙往两边翻、碎块浪往上掀，全在画里
    { name: '轰', t0: fireA - 0.03, t1: fireA + 1.4, cam: dollyShot(fireA, hitA + 1.2, { pos: G4(-917.3, -45.2, 225.6), tgt: G4(-927.0, -50.5, 221.9), lens: 18 }, { pos: G4(-917.2, -45.0, 225.8), tgt: G4(-927.4, -50.4, 221.9), lens: 18.5 }) },
    // 烟散：墙头两人的眼睛那么高、往前探出去一点的半空往下看（就是他们看到的）：烟慢慢散开，沟里什么都没有；它低着头走到沟头上嗅
    //   （看片丁：原来离两人只有 0.9 格，前景被刘心忠的手和杖挡住，往前挪 0.8 格）
    //   复看丁：画左上一撮白牙（尖啸体 −927,−50,231、−924,−48,226，幽匿催发体 −925,−49,225、−929,−51,227）离镜头 8～13 格、太近：
    //   镜头往左转 18°、往下压 10°、焦距 ×1.38，四块都出画；沟还在画面正中，它从画左走进来
    { name: '烟散', t0: fireA + 1.4, t1: SHOT_DEAD, cam: dollyShot(fireA + 1.4, SHOT_DEAD, turnAim({ pos: add3(lerpV(hpEye, liuEye, 0.5) as V3, [0.6, -1.7, 0.2]), tgt: up(trenchMid, -0.4), lens: 22 }, 18, -10, 1.38), turnAim({ pos: add3(lerpV(hpEye, liuEye, 0.5) as V3, [0.7, -1.9, 0.15]), tgt: up(trenchMid, -0.6), lens: 23 }, 18, -10, 1.38)) },
    // 死了？：黄叛斜前下方：他探着身子往西挪两步、往下看「……死了？」
    { name: '死了', t0: SHOT_DEAD, t1: SHOT_STARE, cam: (a) => {
      const hp = hpMove.at(a);
      return { pos: add3(hp, [-0.9, -2.6, 0.75]), tgt: up(hp, 1.1), lens: 22 };
    } },
    // 盯：刘心忠斜前方：盯着那条沟，不出声，杖慢慢放下来（三看丁：原来机位在他脸朝向外 70°，只见紫兜帽的侧后：绕他往脸那边转 35°，拍到侧脸和眼睛）
    { name: '盯', t0: SHOT_STARE, t1: 99, cam: dollyShot(SHOT_STARE, endA, { pos: add3(liuWatch, [-0.71, -2.64, 0.9]), tgt: up(liuWatch, 1.5), lens: 22 }, { pos: add3(liuWatch, [-0.49, -2.53, 0.92]), tgt: up(liuWatch, 1.52), lens: 23 }) },
  ],
};
