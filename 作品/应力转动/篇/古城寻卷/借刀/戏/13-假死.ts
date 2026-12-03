// 7-假死（合 2，第三版）：假死是演出来的，不是说出来的。它吼完往前逼，他往后撤两步拉开（够不着就放音爆，原版监守者打不着才蓄音爆），
//   右手扣着刀柄，左手背到身后握住传送石（Waystones：按满 32 刻传走，库/物品/传送石.tsx）。它蓄音爆（原版 1.7 秒、第 34 刻出手），他同一刻按住：
//   按满那一下在出手前 2 刻（0.1 秒），紫光一闪人没了，音爆从他刚站的地方轰过去，穿过拱墙的破口、犁进场子里，一条沟。
//   它收势，低着头一步步走到沟头上嗅；墙头上两个人只看见烟散了、沟里什么都没有：黄叛探出身子挪了两步「……死了？」刘心忠盯着那条沟，不出声。
//   监守者：7-交手 那一吼接着放完 → 音爆蓄力出手（库/生物/监守者招式.ts 的 wardenSonicBoom）→ 原版走路走到沟头 → 嗅 → 歪头听墙头。纯函数。
// 用户嫌第二版「传送假死太快、和音爆同时，容易漏看」：从他身后拍两镜（墙头那一镜插在中间），先看清他手背在身后按着传送石、紫光一点点涨，再看紫光一闪。
// 他按住那 1.6 秒站着不挪（原版用东西时只有两成速度，传送石的粒子也按站定的脚底冒），三镜切开拍，手里的紫光一直在涨。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { onGround } from '@库/角色/着地.ts';
import { READY, sumLayers, wardenChain, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenListen, wardenRoar, wardenSniff, wardenSonicBoom } from '@库/生物/监守者招式.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, bump, dist3, holdAt, lerpV, lineMove, moveTrack, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed, type Pose } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { storyAt } from '../时钟.ts';
import * as b12 from './12-交手.ts';
import { DECK_FEET, hpWatch, liStand, liuWatch } from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import type { Beat, HitStop, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-假死';
const SEC = 8;
const f = (n: number) => n / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);

// ---------- 接 7-交手 ----------
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];
const W = ground(b12.wardenAt(b12.endA).p);
/** 7-交手 末尾它还在吼：吼已经放到第几秒 */
const roar0 = b12.endA - b12.times.roar;

// ---------- 时刻（动作秒） ----------
/** 它吼着，他往后（东）撤两步 */
const backA = [0.12, 0.55] as const;
const handBack = 0.35; // 左手背到身后、换出传送石（快捷栏换物品是一下的事）
/** 它开始蓄音爆、他同一刻按住传送石 */
const chargeA = 0.9;
/** 32 刻按满，他走了 */
export const warpA = chargeA + 1.6;
/** 34 刻音爆出手 */
export const fireA = chargeA + 1.7;
/** 出完手收势（0.95 秒回架势），低着头往沟头上走、嗅；最后歪头听墙头 */
const walkA = [3.5, 4.6] as const;
const listenA = 6.4;
const hpShuffleA = [5.3, 6.1] as const;
const deadA = 5.85;
// 传走停 3 帧（剧本）；音爆打到是全场最重的三下之一（剧本「最重的几下到 12 帧」），人和镜头停 10 帧，环、尘、碎块照走
const stops: HitStop[] = [{ t: warpA, hold: f(3) }, { t: fireA + 0.02, hold: f(10) }];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = { handBack, chargeA, warpA, fireA, deadA, endA };

// ---------- 站位：他往东撤一米站定按传送石 ----------
const back = flat(sub3(liStand, W));
const li = add3(liStand, scale3(back, 1.0));

// ---------- 监守者：那一吼放完 → 蓄音爆（它的胸口一路跟着动作走，出手那一刻就是音爆的起点）→ 收势 → 低着头走到沟头上嗅 → 歪头听墙头（下一段转过去嗅） ----------
const startOf = (m: { at: (t: number) => WardenMoveFrame }, t: number) => {
  const fr = m.at(t);
  return { p: ground(fr.p), entityYaw: fr.entityYaw };
};
const roarCont = wardenRoar({ from: b12.roarStart, startSec: -roar0, lookAt: liStand });
const liWaist = up(li, 0.9);
/** 蓄力站在哪（吼的时候往前顶了 0.3 格） */
const wPress = startOf(roarCont, chargeA).p;
const boom = wardenSonicBoom({ from: { p: wPress, entityYaw: roarCont.at(chargeA).entityYaw }, target: liWaist, startSec: chargeA });
if (Math.abs(boom.fireSec - fireA) > 1e-9) throw new Error('7-假死：音爆出手不在第 34 刻');
const boomFrom = boom.chestAt(fireA);
// 原版对着目标的眼睛打；他已经走了，对着他腰，往下犁进地里（沟由音爆打到那一下自带）：穿过拱墙的破口、进场子，越往后越深越宽
const boomDir = norm3(sub3(liWaist, boomFrom));
const boomTo = add3(liWaist, scale3(boomDir, 14));
const toLi = flat(sub3(li, W));
/** 沟头上（他身后 1.5 格的地面，再往后就钻进拱墙的破口了），墙头上的人往下看的地方 */
export const trenchMid = add3(li, scale3(toLi, 1.5));
/** 收完势站在哪：低着头走到沟头上（他刚才站的地方往西 3.1 格：音爆犁的沟从 x −918 那一格起往东，站在沟头前面那格实地上） */
const wBoomEnd = boom.end.p;
const wSniff = add3(li, scale3(toLi, -3.1));
const walkYaw = yawToward(wBoomEnd, wSniff);
// 慢慢走两步：库里的疾冲是 15～20 米/秒的跑，走路用原版的走路动画（walkCycle），上身架势、低着头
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
const listen = wardenListen({ from: startOf(sniff, listenA), source: lerpV(hpWatch, liuWatch, 0.5) as V3, startSec: listenA, sec: 1.6 });
const wMove = wardenChain([roarCont, boom, walk, sniff, listen]);
export const wardenAt = (a: number): WardenState => ({ ...wardenStateOf(wMove.at(a), { heartbeatTicks: 10 }), sec: storyAt(key, a) });

// ---------- 李樱：往后撤两步，右手扣着刀柄、左手背到身后握着传送石，脸朝着它；第 32 刻没了 ----------
const faceW = yawFromTo(li, W);
const liMove = moveTrack([holdAt(liStand, 0, backA[0]), lineMove(liStand, li, backA[0], backA[1], 'inOut')]);
// 接：人物动作：左手背在身后按传送石（拳心朝后、紫光从指缝里漏出来）。画面.tsx 现在只画右手的东西（handR），handL 的传送石要画面那边接上
const stand: Pose = { ...poses.tense, pitch: -2, headPitch: 12, armR: 26, armRRoll: 48, elbowR: 76, twist: 16, legR: 12, kneeR: 16, legL: -10, kneeL: 14 };
const handBehind: Pose = { armL: -34, armLRoll: 34, elbowL: 96, armLYaw: 10 };
const liTrack = poseTrack([
  { t: 0, pose: { ...stand, armL: 18, armLRoll: 30, elbowL: 60 } },
  // 退两步：左脚先往后，右脚跟上
  { t: backA[0] + 0.12, pose: { ...stand, armL: 18, armLRoll: 30, elbowL: 60, legL: -34, kneeL: 30, legR: 18, kneeR: 26, pitch: 2 }, ease: 'out' },
  { t: backA[0] + 0.28, pose: { ...stand, armL: 18, armLRoll: 30, elbowL: 60, legL: -4, kneeL: 20, legR: -26, kneeR: 34 }, ease: 'inOut' },
  { t: handBack + 0.3, pose: { ...stand, ...handBehind, legR: 20, kneeR: 30, legL: -16, kneeL: 22, pitch: -6 }, ease: 'inOut' },
  // 按住以后压低、握得更紧（肩微微一沉），头一直对着它
  { t: chargeA + 0.6, pose: { ...stand, ...handBehind, pitch: -8, armLRoll: 38, elbowL: 100, legR: 24, kneeR: 36, legL: -18, kneeL: 26 }, ease: 'inOut' },
  { t: warpA, pose: { ...stand, ...handBehind, pitch: -9, headPitch: 14, legR: 24, kneeR: 38, legL: -18, kneeL: 28 }, ease: 'inOut' },
]);
export const liYingAt = (a: number): LiYingState => {
  const pose = placePose(liTrack(a), liMove.at(a), faceW);
  if (a >= warpA) return { pose, blade: sheathed, hidden: true };
  // 呼吸
  const breathe = 1.5 * Math.sin(a * 2.6);
  return { pose: { ...pose, pitch: pose.pitch + 0.3 * breathe, headPitch: pose.headPitch + breathe * 0.4 }, blade: sheathed, handL: a > handBack + 0.15 ? 'warp' : undefined };
};

// ---------- 两个追兵：在墙头南沿探着身子看；它蓄力时黄叛咧嘴往前探、刘心忠攥紧杖；音爆一响往后一缩；往下看那条沟 ----------
// 段头接着 7-交手 末尾眼睛看的地方（它和他中间），半秒里转到它和他这一头
const look12 = lerpV(W, b12.liPosAt(b12.endA), 0.5) as V3;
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
  const grin = bump(a, 1.5, 2.6);
  const flinch = bump(a, fireA + 0.05, fireA + 0.6);
  const peer = smoothstep01(win(a, fireA + 1.0, fireA + 1.8));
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
  { t: 1.6, pose: { pitch: -18, armR: 64, armRRoll: 10, armL: 40, armLRoll: 30, elbowL: 80 }, ease: 'inOut' },
  { t: fireA, pose: { pitch: -18, armR: 66 }, ease: 'linear' },
  { t: fireA + 0.12, pose: { ...poses.recoil, pitch: 8, armR: 70 }, ease: 'snap' },
  { t: fireA + 1.0, pose: { ...poses.tense, pitch: -20, legR: 22, legL: 6, armR: 44 }, ease: 'inOut' },
  // 往前凑到沿上，盯着那条沟，杖慢慢放下来
  { t: 4.6, pose: { pitch: -22, legR: 30, legL: -4, armR: 40 }, ease: 'inOut' },
  { t: 6.9, pose: { pitch: -24, legR: 22, legL: 6, armR: 36 }, ease: 'inOut' },
  { t: SEC, pose: { pitch: -26, armR: 28 }, ease: 'inOut' },
]);
const liuMove = moveTrack([holdAt(liuWatch, 0, 4.1), lineMove(liuWatch, add3(liuWatch, [0.25, -0.15, 0]), 4.1, 4.6, 'inOut')]);
export const liuAt = (a: number): LiuState => {
  const to = look(a);
  const feet = liuMove.at(a);
  const pose = placePose(liuTrack(a), feet, yawFromTo(feet, to));
  return { pose: onGround({ ...pose, headPitch: Math.max(-50, downAngle(feet, to) + 14) }, DECK_Z, 1.95) };
};

// ---------- 镜头 ----------
// 机位在动作线南边（同 7-交手）；从他身后那两镜在东边贴着拱墙西面，往西看：前景他背在身后的左手，远处它胸口的冷青光；墙头的两个人在画右上角往下看，看不见他手里的东西
const wChest = up(wPress, 1.6);
const hand = add3(add3(li, scale3(back, 0.5)), [0, 0, 1.0]);
const hpEye = up(hpWatch, 1.2);
const liuEye = up(liuWatch, 1.5);
const mid = lerpV(wPress, li, 0.5) as V3;
/** 他身后（东边、偏南）齐腰高：back 是从它指向他的方向 */
const behind = (dist: number, side: number, h: number): V3 => add3(add3(li, scale3(back, dist)), [back[1] * side, -back[0] * side, h]);
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  stops,
  booms: [{ t: chargeA, fire: fireA, origin: boomFrom, target: boomTo, seed: 1301 }],
  // 背着手：粒子按「看的方向」朝身后算，手边那几颗就落在他背后左手边（原版手偏移 0.52 往前、0.3 往右，看的方向反过来就是背后、左手）
  // 接：投射物 / 爆炸环境：原版按住传送石时身边也冒 crimson_spore、reverse_portal，墙头看得见；要「只有观众看得到」得只留手边那几颗
  warps: [{ t: chargeA, feet: li, look: back, seed: 1302 }],
  lines: [{ id: '7-黄叛-死了', t: deadA, who: '黄叛' }],
  // 脚步声：他往后撤的两步、黄叛往西挪的两步、刘心忠往前凑的一步（监守者走路用原版 walkCycle，自带脚步声）
  env: [{ kind: 'steps', t: backA[0] + 0.12, steps: [backA[0] + 0.12, backA[0] + 0.28, 5.5, 5.9, 4.35].sort((x, y) => x - y).map((t) => ({ t, at: t < 1 ? liMove.at(t) : t < 5 ? liuMove.at(t) : hpMove.at(t), dir: t < 1 ? back : t < 5 ? flat(sub3(trenchMid, liuWatch)) : [-1, 0, 0] as V3 })), by: '人', seed: 1304 }],
  shots: [
    // 对：南边侧面中景：它在画左吼完往前压，他在画右往后撤两步，左手慢慢背到身后
    { name: '对', t0: 0, t1: 0.8, cam: dollyShot(0, 0.8, { pos: add3(mid, [0.6, -5.2, 1.0]), tgt: up(mid, 1.6), lens: 20 }, { pos: add3(mid, [0.9, -4.9, 1.0]), tgt: up(mid, 1.65), lens: 21 }) },
    // 蓄：它正前方偏南、低机位：吼声收住，胸口开始亮，地上碎渣往它身上飘
    { name: '蓄', t0: 0.8, t1: 1.22, cam: dollyShot(0.8, 1.22, { pos: add3(wPress, [3.3, -1.95, 0.7]), tgt: wChest, lens: 20 }, { pos: add3(wPress, [3.0, -2.15, 0.7]), tgt: up(wPress, 1.7), lens: 21 }) },
    // 背后A：他身后（东边）、齐腰高：背在身后的左手握着传送石，紫光一点点涨；远处它胸口越来越亮
    { name: '背后', t0: 1.22, t1: 1.72, cam: dollyShot(1.22, 1.72, { pos: behind(1.55, 0.95, 1.25), tgt: lerpV(hand, wChest, 0.25) as V3, lens: 22 }, { pos: behind(1.45, 1.05, 1.2), tgt: lerpV(hand, wChest, 0.22) as V3, lens: 23 }) },
    // 墙头：两人斜下方往上看：黄叛往前探着身子咧嘴，刘心忠攥紧杖，脸被它胸口的光照青
    { name: '墙头', t0: 1.72, t1: 2.1, cam: dollyShot(1.72, 2.1, { pos: add3(lerpV(hpWatch, liuWatch, 0.5) as V3, [0.3, -3.0, -0.25]), tgt: lerpV(hpEye, liuEye, 0.45) as V3, lens: 22 }, { pos: add3(lerpV(hpWatch, liuWatch, 0.5) as V3, [0.2, -3.2, -0.3]), tgt: lerpV(hpEye, liuEye, 0.45) as V3, lens: 23 }) },
    // 背后B：再近一点：紫光涨满，一闪，一团传送粒子，人没了（停 3 帧）
    { name: '传', t0: 2.1, t1: fireA - 0.02, cam: dollyShot(2.1, warpA, { pos: behind(1.25, 0.75, 1.15), tgt: lerpV(hand, wChest, 0.15) as V3, lens: 22 }, { pos: behind(1.15, 0.7, 1.1), tgt: lerpV(hand, wChest, 0.12) as V3, lens: 22 }) },
    // 轰：西南边远一点的侧面：它挺身出手（画左），一串环从他刚站的空地打过去，穿过拱墙的破口、犁进场子；镜头跟着往右摇
    { name: '轰', t0: fireA - 0.02, t1: 4.0, cam: dollyShot(fireA, fireA + 0.9, { pos: G4(-919.6, -47.8, 231.2), tgt: up(lerpV(li, wPress, 0.3) as V3, 0.9), lens: 18 }, { pos: G4(-919.3, -47.4, 231.6), tgt: up(lerpV(li, boomTo, 0.18) as V3, 1.6), lens: 18 }) },
    // 烟散：墙头两人的眼睛那么高、往前一点的半空往下看（就是他们看到的）：烟慢慢散开，沟里什么都没有；它低着头走进烟里嗅
    { name: '烟散', t0: 4.0, t1: 5.5, cam: dollyShot(4.0, 5.5, { pos: add3(lerpV(hpEye, liuEye, 0.5) as V3, [0.6, -0.9, 0.2]), tgt: up(trenchMid, -0.4), lens: 22 }, { pos: add3(lerpV(hpEye, liuEye, 0.5) as V3, [0.7, -1.1, 0.15]), tgt: up(trenchMid, -0.6), lens: 23 }) },
    // 死了？：黄叛斜前下方：他探着身子往西挪两步、往下看「……死了？」
    { name: '死了', t0: 5.5, t1: 6.8, cam: (a) => {
      const hp = hpMove.at(a);
      return { pos: add3(hp, [-0.9, -2.6, 0.75]), tgt: up(hp, 1.1), lens: 22 };
    } },
    // 盯：刘心忠斜前方：盯着那条沟，不出声，杖慢慢放下来
    { name: '盯', t0: 6.8, t1: 99, cam: dollyShot(6.8, endA, { pos: add3(liuWatch, [1.1, -2.5, 0.9]), tgt: up(liuWatch, 1.5), lens: 22 }, { pos: add3(liuWatch, [1.05, -2.35, 0.92]), tgt: up(liuWatch, 1.52), lens: 23 }) },
  ],
};
