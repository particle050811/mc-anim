// 7-监守者钻出（转 1，第三版，分镜见 剧本.md）：第四声叫完 90 刻（4.5 秒，原版 SculkShriekerBlockEntity 召唤），监守者从两个追兵正中间的地里钻出来，
//   站直比两人高一大截；三人僵住（追兵不知道规矩，是吓的；只有李樱是松的）；它往黄叛跟前迈一步，弯腰把脸凑到他脸前嗅。没有台词。
// 钻出动画（原版 6.68 秒）按戏剪：第一镜 1.28 倍放到头整个出来，切第二镜时跳过身子和腿出来那一截（动画 3.2 → 4.3 秒），第二镜 1.54 倍放到站直，
//   不然要 6 秒多才站直（剧本 3.5 秒要站直）。站位照 交接.ts handoffB2。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, lerpV, nearAngle, scale3, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { storyAt } from '../时钟.ts';
import { flat, forwardOf, pulseTrain, rightOf, startB2, toward, tremble, WARDEN_BODY, wardenFace } from './转-共用.ts';
import type { Beat, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-监守者钻出';
const SEC = 7;
const W = startB2.warden;
const HP = startB2.hp;
const LIU = startB2.liu;
const LI = startB2.li;

// ---------- 时刻（段内秒，这段没有打击停顿，动作秒 = 画面秒） ----------
/** 开始钻（段首前 0.5 秒：第四声 + 4.5 秒） */
export const emergeA = startB2.emergeStory - storyAt(key, 0);
const CUT = 2.0; // 钻 → 站起 切镜
const SKIP_TO = 4.3; // 切镜时动画跳到这一秒
const STAND = 3.55; // 站直（动画 6.64）
const RATE1 = 3.2 / (CUT - emergeA);
const RATE2 = (6.68 - SKIP_TO) / (STAND - CUT + 0.03);
/** 段内秒 → 钻出动画播到第几秒（超过 6.68 = 播完） */
export const emergeAnimAt = (a: number) => (a < CUT ? (a - emergeA) * RATE1 : SKIP_TO + (a - CUT) * RATE2);
/** 钻出动画到 4.5 秒那一刻（原版脚下的碎屑放到这时候） */
const crumbsEnd = CUT + (4.5 - SKIP_TO) / RATE2;
const STEP0 = 4.9; // 往黄叛跟前迈一步
const STEP1 = 5.5;
const BEND0 = 5.15; // 弯腰凑过去
const BEND1 = 5.95;
export const times = { emergeA, cut: CUT, stand: STAND, step: STEP0, bend: BEND0, endA: SEC };

// ---------- 监守者 ----------
// 钻出来就对着黄叛（射那支箭的是他，第四声记在他头上），站直以后往他跟前迈半格，弯腰嗅
const faceHp = yawFromTo(W, HP);
/** 迈一步以后的脚底（迈近 0.45 格：再近脸就贴上了） */
export const wardenSniffAt = toward(W, HP, 0.45);
const wardenPos = (a: number): V3 => lerpV(W, wardenSniffAt, smoothstep01(win(a, STEP0, STEP1))) as V3;
/** 弯腰：根节点前栽、低头；凑到脸前以后一下一下地嗅（头点、身子往前送一点） */
const bendAt = (a: number) => smoothstep01(win(a, BEND0, BEND1));
const sniffNod = (a: number) => (a < BEND1 ? 0 : Math.sin((a - BEND1) * 2 * Math.PI * 3.2) * smoothstep01(win(a, BEND1, BEND1 + 0.2)));
export const wardenAt = (a: number): WardenState => {
  const e = emergeAnimAt(a);
  const anims: WardenState['anims'] = e < 6.68 ? { 钻出: Math.max(0, e) } : {};
  const bend = bendAt(a);
  // 站直以后听：头先偏向发抖的刘心忠，再转回黄叛（它是瞎的，认振动和气味）
  const listen = a > STAND ? smoothstep01(win(a, STAND + 0.1, STAND + 0.5)) * (1 - smoothstep01(win(a, 4.45, 4.9))) : 0;
  const toLiu = nearAngle(0, yawFromTo(W, LIU) - faceHp);
  // 迈步时腿摆一下（原版走路，摆幅按速度）
  const walking = a > STEP0 && a < STEP1 ? Math.sin(Math.PI * win(a, STEP0, STEP1)) : 0;
  // 触须：钻的时候一闪一闪（地上每一点动静它都听得见），嗅的时候一抽一抽
  const tendril = a < STAND ? pulseTrain(a, 0.75, 0.45, 0.1) : a > BEND1 ? 0.5 + 0.5 * pulseTrain(a, 0.31, 0.22) : 0.6 * pulseTrain(a, 0.6, 0.4);
  return {
    p: wardenPos(a),
    yaw: faceHp + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: walking > 0 ? { legPhase: (a - STEP0) * 9, amplitude: 0.25 * walking } : undefined,
    headYaw: -toLiu * 0.7 * listen,
    headPitch: 42 * bend + 5 * sniffNod(a),
    lean: 24 * bend + 2 * sniffNod(a),
    tendril,
    heartbeatTicks: 30,
  };
};
/** 这一刻它的脸大概在哪（镜头、人看它用）：钻出时头按动画往上冒（emergeProgress：头顶 0.8 秒露地面、3.22 秒头整个出来、6.64 秒站直） */
export const wardenHeadAt = (a: number): V3 => {
  const e = emergeAnimAt(a);
  const w = wardenAt(a);
  if (e < 6.64) {
    const h = e < 0.8 ? 0.2 : e < 3.22 ? lerp(0.35, 1.6, (e - 0.8) / 2.42) : lerp(1.6, WARDEN_BODY.neck + 0.5, smoothstep01((e - 3.22) / 3.42));
    return add3(w.p, [0, 0, h]);
  }
  return wardenFace(w.p, faceHp, w.lean ?? 0, w.headPitch ?? 0);
};

// ---------- 三个人 ----------
/** 看向 to 那一点的头转角、俯仰（人站在 feet、面朝 yaw，眼高 eye） */
const lookAt = (feet: V3, yaw: number, to: V3, eye = 1.62) => {
  const headYaw = Math.max(-65, Math.min(65, nearAngle(0, yawFromTo(feet, to) - yaw)));
  const headPitch = Math.max(-45, Math.min(42, (Math.atan2(to[2] - feet[2] - eye, Math.hypot(to[0] - feet[0], to[1] - feet[1])) * 180) / Math.PI));
  return { headYaw, headPitch };
};
// 头顶刚露出地面那一下（动画 0.8 秒）两个追兵一激灵：往后一缩、两手一抬，然后僵住不敢动
const flinchA = emergeA + 0.8 / RATE1;
const flinch = (a: number, delay: number) => Math.sin(Math.PI * win(a, flinchA + delay, flinchA + delay + 0.32));

// 黄叛：左手攥着弓（弓低垂），绷着；它嗅过来时往后仰、憋着气
const hpYaw = yawFromTo(HP, W);
export const huangPanAt = (a: number): HuangPanState => {
  const f = flinch(a, 0.02);
  const lookK = smoothstep01(win(a, flinchA, flinchA + 0.25));
  const look = lookAt(HP, hpYaw, wardenHeadAt(a));
  const shrink = smoothstep01(win(a, BEND0 + 0.25, BEND1 + 0.1));
  const base = placePose(poses.tense, HP, hpYaw);
  return {
    pose: {
      ...base,
      // 低头看地裂（接 6-第四声）→ 抬头盯着它的头
      headYaw: look.headYaw * lookK + tremble(a, 1.2, 1),
      headPitch: lerp(-28, look.headPitch, lookK) - 10 * f - 6 * shrink,
      pitch: (base.pitch ?? 0) + 12 * f + 9 * shrink,
      armL: 34 + 18 * f + tremble(a, 2.2, 2),
      elbowL: 24,
      armLRoll: -4,
      armR: 22 + 20 * f + tremble(a, 1.5, 3),
      kneeR: 26 + 6 * shrink,
      kneeL: 22 + 6 * shrink,
    },
    bowPull: 0,
  };
};
// 刘心忠：杖攥在右手，杖头跟着手抖；左手慢慢往胸前收
const liuYaw = yawFromTo(LIU, W);
export const liuAt = (a: number): LiuState => {
  const f = flinch(a, 0.06);
  const lookK = smoothstep01(win(a, flinchA + 0.04, flinchA + 0.3));
  const target = a > BEND0 ? lerpV(wardenHeadAt(a), add3(HP, [0, 0, 1.6]), 0.4) as V3 : wardenHeadAt(a);
  const look = lookAt(LIU, liuYaw, target);
  const base = placePose(poses.tense, LIU, liuYaw);
  return {
    pose: {
      ...base,
      headYaw: look.headYaw * lookK + tremble(a, 1.0, 4),
      headPitch: lerp(-26, look.headPitch, lookK) - 8 * f,
      pitch: (base.pitch ?? 0) + 10 * f,
      armR: 38 + 22 * f + tremble(a, 3.0, 5),
      armL: 20 + 16 * f + 22 * smoothstep01(win(a, 2.4, 4.2)),
      elbowL: 50 + 30 * smoothstep01(win(a, 2.4, 4.2)),
    },
  };
};
// 李樱：站在自己垫的羊毛上，右手虚搭刀柄，重心落在一条腿上，头跟着它转。他知道不出声它就找不到人
const liYaw = yawFromTo(LI, lerpV(W, HP, 0.4) as V3);
export const liYingAt = (a: number): LiYingState => {
  const look = lookAt(LI, liYaw, wardenHeadAt(a), 1.62);
  const k = smoothstep01(win(a, 0.15, 0.6));
  return {
    pose: {
      ...placePose(poses.rest, LI, liYaw),
      armR: 30,
      armRRoll: 10,
      elbowR: 40,
      legR: 5,
      kneeR: 9,
      legL: -3,
      headYaw: look.headYaw * k,
      // 喘气都不带一下：只有很慢的起伏
      headPitch: look.headPitch * k + 0.6 * Math.sin(a * 1.7),
      pitch: -2 + 0.4 * Math.sin(a * 1.7),
    },
    blade: sheathed,
  };
};

// ---------- 镜头 ----------
const head = (feet: V3, h = 1.62) => add3(feet, [0, 0, h]);
// 两个追兵和它连成一条斜线（东北—西南），机位都放在线的东南侧（北墙当背景），不跳轴
const se: V3 = flat([1, -1, 0]);
const hpFwd = forwardOf(hpYaw), hpRight = rightOf(hpYaw);
const liuFwd = forwardOf(liuYaw), liuRight = rightOf(liuYaw);
const liFwd = forwardOf(liYaw), liRight = rightOf(liYaw);
const toHp = flat([HP[0] - W[0], HP[1] - W[1], 0]);
const sideOfPair: V3 = [toHp[1], -toHp[0], 0]; // 两颗头连线的东南侧
const pairMid = (a: number) => lerpV(wardenHeadAt(a), head(HP), 0.5) as V3;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  crumbs: [{ t: emergeA, at: W, durationSec: crumbsEnd - emergeA }],
  shots: [
    // 钻：贴地，两个追兵的腿一左一右框着中间那块地，手、触须、头一点点拱出来（接：监守者：钻出时触须一闪一闪的光、胸口心跳光照亮碎屑）
    { name: '钻', t0: 0, t1: CUT, cam: dollyShot(0, CUT, { pos: add3(W, add3(scale3(se, 3.9), [0, 0, 0.42])), tgt: add3(W, [0, 0, 0.55]), lens: 17 }, { pos: add3(W, add3(scale3(se, 3.4), [0, 0, 0.36])), tgt: add3(W, [0, 0, 1.15]), lens: 18 }) },
    // 站起：正南贴地大广角仰拍，它撑着地站起来，刘心忠在左前景、黄叛在右后，它比两人高出一截（接：监守者：站直时抖掉身上的幽匿碎屑）
    { name: '站起', t0: CUT, t1: STAND, cam: dollyShot(CUT, STAND, { pos: G4(-864.6, -50.72, 221.5), tgt: add3(W, [0, 0, 1.4]), lens: 15 }, { pos: G4(-864.7, -50.78, 221.7), tgt: add3(W, [0, 0, 2.3]), lens: 15 }) },
    // 僵 1：黄叛左前方近景，弓在手里抖，眼睛往上盯着它的头
    { name: '黄叛', t0: STAND, t1: 4.02, cam: dollyShot(STAND, 4.02, { pos: add3(head(HP, 1.55), add3(scale3(hpFwd, 1.25), scale3(hpRight, -0.75))), tgt: head(HP, 1.6), lens: 30 }, { pos: add3(head(HP, 1.55), add3(scale3(hpFwd, 1.15), scale3(hpRight, -0.72))), tgt: head(HP, 1.62), lens: 32 }) },
    // 僵 2：刘心忠右前方近景，杖头在抖
    { name: '刘心忠', t0: 4.02, t1: 4.5, cam: dollyShot(4.02, 4.5, { pos: add3(head(LIU, 1.5), add3(scale3(liuFwd, 1.3), scale3(liuRight, 0.8))), tgt: head(LIU, 1.55), lens: 30 }, { pos: add3(head(LIU, 1.5), add3(scale3(liuFwd, 1.2), scale3(liuRight, 0.76))), tgt: head(LIU, 1.57), lens: 32 }) },
    // 僵 3：李樱正面偏右，站在羊毛上一动不动，肩是松的
    { name: '李樱', t0: 4.5, t1: 5.0, cam: dollyShot(4.5, 5.0, { pos: add3(head(LI, 1.45), add3(scale3(liFwd, 1.7), scale3(liRight, 0.6))), tgt: head(LI, 1.4), lens: 28 }, { pos: add3(head(LI, 1.45), add3(scale3(liFwd, 1.55), scale3(liRight, 0.58))), tgt: head(LI, 1.45), lens: 30 }) },
    // 嗅：两颗头的侧面，它弯腰把脸凑到黄叛脸前，黄叛往后仰、憋着气（接：监守者：嗅，凑到脸前一下一下地嗅、触须抽动）
    { name: '嗅', t0: 5.0, t1: 99, cam: (a) => {
      const k = smoothstep01(win(a, 5.0, SEC));
      const mid = pairMid(Math.min(a, BEND1 + 0.3));
      return { pos: add3(mid, add3(scale3(sideOfPair, lerp(3.0, 2.6, k)), [0, 0, lerp(0.05, -0.05, k)])), tgt: add3(mid, [0, 0, 0.0]), lens: lerp(22, 25, k) };
    } },
  ],
};
