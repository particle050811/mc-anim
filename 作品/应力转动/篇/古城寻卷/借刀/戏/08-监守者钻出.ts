// 7-监守者钻出（转 1，第三版，分镜见 剧本.md）：第四声叫完 90 刻（4.5 秒，原版 SculkShriekerBlockEntity 召唤），监守者从两个追兵正中间的地里钻出来，
//   站直比两人高一大截；三人僵住（追兵不知道规矩，是吓的；只有李樱是松的）；它往黄叛跟前迈一步，弯腰把脸凑到他脸前嗅。没有台词。
// 钻出动画（原版 6.68 秒）按戏剪：第一镜 1.28 倍放到头整个出来，切第二镜时跳过身子和腿出来那一截（动画 3.2 → 4.3 秒），第二镜 1.54 倍放到站直，
//   不然要 6 秒多才站直（剧本 3.5 秒要站直）。站位照 交接.ts handoffB2。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, lerpV, nearAngle, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { movePoint, READY, sumLayers, wardenChain, yawToward, type WardenMove } from '@库/生物/监守者动作.ts';
import { arm, poseMove, wardenListen } from '@库/生物/监守者招式.ts';
import { WARDEN_FOOT } from '@库/生物/监守者骨架.ts';
import { dollyShot } from '../动作/镜头.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { applyMove } from '../动作/招式.ts';
import { frozenInFear } from '../动作/受击.ts';
import { storyAt } from '../时钟.ts';
import { flat, forwardOf, pulseTrain, rightOf, startB2, tremble, wardenFrameState } from './转-共用.ts';
import type { Beat, BlockPos, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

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
// 段首那一帧动画已播 0.4 秒：钻出声按动画已播的秒往前推出开头，推到段首前半秒以内才挪进这一段接着放，推得更早就留在 6-第四声、在段缝被截（声音.ts 的 place）
const PRE = 0.4;
const RATE1 = (3.2 - PRE) / CUT;
const RATE2 = (6.68 - SKIP_TO) / (STAND - CUT + 0.03);
/** 段内秒 → 钻出动画播到第几秒（超过 6.68 = 播完） */
export const emergeAnimAt = (a: number) => (a < 0 ? (PRE * (a - emergeA)) / -emergeA : a < CUT ? PRE + a * RATE1 : SKIP_TO + (a - CUT) * RATE2);
/** 钻出动画到 4.5 秒那一刻（原版脚下的碎屑放到这时候） */
const crumbsEnd = CUT + (4.5 - SKIP_TO) / RATE2;
const STEP0 = 4.9; // 往黄叛跟前迈一步、弯腰凑过去（凑近嗅从 STEP0 − 0.05 起，0.85 秒弯到底）
const BEND0 = STEP0 + 0.05;
const BEND1 = STEP0 + 0.8;
export const times = { emergeA, cut: CUT, stand: STAND, step: STEP0, sniff: STEP0 - 0.05, bend: BEND0, endA: SEC };

// ---------- 监守者 ----------
// 钻出来就对着黄叛（射那支箭的是他，第四声记在他头上）。钻出照原版动画（按戏剪过）；站直以后歪头听发抖的刘心忠（wardenListen），
// 再往黄叛跟前迈一步、弯腰把脸压到他脸前嗅（凑近嗅，姿势层叠在 READY 上）。7-借刀 接着用同一个 sniffMove，到弓弦一响为止
const faceHpE = yawToward(W, HP); // 实体朝向（模型正面 −Y）
const emerge: WardenMove = {
  name: '钻出',
  t0: -10,
  t1: STAND,
  at: (t) => {
    const e = emergeAnimAt(t);
    // 触须：钻的时候一闪一闪（地上每一点动静它都听得见）
    return { p: W, entityYaw: faceHpE, props: { sec: t, ...(e < 6.68 ? { 钻出: Math.max(0, e) } : {}), tendril: pulseTrain(t, 0.75, 0.45, 0.1) } };
  },
  events: [],
  keys: [{ name: '站直', sec: STAND }],
  end: { p: W, entityYaw: faceHpE },
};
const listen = wardenListen({ from: { p: W, entityYaw: faceHpE }, startSec: STAND + 0.05, source: add3(LIU, [0, 0, 1.5]), sec: STEP0 - STAND - 0.1 });
/** 往前迈多远（脚底）：迈 0.6、弯 40°、蹲 0.14 时嘴离黄叛的脸 0.43 格（试过：再近头就碰上他） */
const SNIFF_STEP = 0.6;
const SNIFF_BEND = 40;
/**
 * 凑近嗅（startSec 起，动作的钟）：右脚先迈、左脚跟上，0.85 秒弯腰 40°、腿缩 0.14 格把脸压到黄叛脸前，两臂往后外张开（不然拳头拄到地上）；
 * 之后头一点一点地嗅（每秒 3.2 下）、触须一抽一抽。到 3.6 秒都弯着（7-借刀 弓弦一响就接别的动作）
 */
export const sniffMove = (startSec: number): WardenMove => {
  const bend = (τ: number) => smoothstep01((τ - 0.1) / 0.75);
  const nod = (τ: number) => (τ < 0.9 ? 0 : Math.sin((τ - 0.9) * 2 * Math.PI * 3.2) * smoothstep01((τ - 0.9) / 0.2));
  return poseMove({
    name: '凑近嗅',
    from: { p: W, entityYaw: faceHpE },
    startSec,
    length: 3.6,
    fwd: (τ) => SNIFF_STEP * smoothstep01(τ / 0.55),
    crouch: (τ) => -0.14 * bend(τ),
    steps: [
      { foot: 'right', lift: 0.02, land: 0.32, to: SNIFF_STEP - WARDEN_FOOT.half },
      { foot: 'left', lift: 0.3, land: 0.58, to: SNIFF_STEP - WARDEN_FOOT.half },
    ],
    pose: (τ) => {
      const k = bend(τ);
      const b = SNIFF_BEND * k;
      const n = nod(τ);
      const twitch = τ > 0.9 ? pulseTrain(τ, 0.31, 0.22) : 0;
      return sumLayers(READY, {
        body: { rot: [b + 2 * n, 0, 0] },
        head: { rot: [6 * n, 0, 0] },
        right_arm: { rot: [arm(34, b + 10) * k, 0, 22 * k] },
        left_arm: { rot: [arm(34, b + 10) * k, 0, -22 * k] },
        right_tendril: { rot: [0, 0, 10 * k + 18 * twitch] },
        left_tendril: { rot: [0, 0, -10 * k - 18 * twitch] },
      });
    },
    props: (τ) => ({ tendril: τ > 0.9 ? 0.5 + 0.5 * pulseTrain(τ, 0.31, 0.22) : 0.6 * pulseTrain(τ, 0.6, 0.4) }),
    keys: [
      { name: '迈', τ: 0.02 },
      { name: '弯到底', τ: 0.85 },
      { name: '嗅', τ: 0.9 },
    ],
  });
};
const SNIFF0 = STEP0 - 0.05;
// 接：监守者：钻出时触须一闪一闪的光、胸口心跳光照亮碎屑；站直时抖掉身上的幽匿碎屑
export const wardenMove = wardenChain([emerge, listen, sniffMove(SNIFF0)], 0.1);
export const wardenAt = (a: number): WardenState => wardenFrameState(wardenMove, a, 30);
/** 迈一步以后的脚底（7-借刀 接着站在这里） */
export const wardenSniffAt: V3 = add3(W, scale3(flat(sub3(HP, W)), SNIFF_STEP));
/** 这一刻它的脸大概在哪（镜头、人看它用）：钻出时头按动画往上冒（emergeProgress：头顶 0.8 秒露地面、3.22 秒头整个出来、6.64 秒站直） */
export const wardenHeadAt = (a: number): V3 => {
  const e = emergeAnimAt(a);
  if (e < 6.64) {
    const h = e < 0.8 ? 0.2 : e < 3.22 ? lerp(0.35, 1.6, (e - 0.8) / 2.42) : lerp(1.6, 2.6, smoothstep01((e - 3.22) / 3.42));
    return add3(W, [0, 0, h]);
  }
  return movePoint(wardenMove.at(a), 'mouth');
};

// ---------- 三个人 ----------
/** 看向 to 那一点的头转角、俯仰（人站在 feet、面朝 yaw，眼高 eye） */
const lookAt = (feet: V3, yaw: number, to: V3, eye = 1.62) => {
  const headYaw = Math.max(-65, Math.min(65, nearAngle(0, yawFromTo(feet, to) - yaw)));
  const headPitch = Math.max(-45, Math.min(42, (Math.atan2(to[2] - feet[2] - eye, Math.hypot(to[0] - feet[0], to[1] - feet[1])) * 180) / Math.PI));
  return { headYaw, headPitch };
};
// 头顶刚露出地面那一下（动画 0.8 秒）两个追兵一激灵：吓僵（受击.ts 的 frozenInFear：一缩、攥着兵器、膝一软、只剩发抖），一直僵到 7-借刀；
// 头另算：先低头看地裂（接 6-第四声），一激灵以后抬头盯着它的头
const flinchA = (0.8 - PRE) / RATE1;
/** 两人的吓僵（7-借刀 接着用，同一个钟换过去） */
export const fearOf = (startSec: number, weapon: 'bow' | 'staff') => frozenInFear(startSec, { duration: 12, weapon });
const hpFear = fearOf(flinchA + 0.02, 'bow');
const liuFear = fearOf(flinchA + 0.06, 'staff');

// 黄叛：左手攥着弓（弓低垂），绷着；它嗅过来时往后仰、憋着气
const hpYaw = yawFromTo(HP, W);
export const huangPanAt = (a: number): HuangPanState => {
  const lookK = smoothstep01(win(a, flinchA, flinchA + 0.25));
  const look = lookAt(HP, hpYaw, wardenHeadAt(a));
  const shrink = smoothstep01(win(a, BEND0 + 0.25, BEND1 + 0.1));
  const pose = applyMove(placePose(poses.tense, HP, hpYaw), hpFear, a);
  return {
    pose: {
      ...pose,
      // 低头看地裂 → 抬头盯着它的头；它凑过来时往后仰、下巴收着
      headYaw: look.headYaw * lookK + (pose.headYaw ?? 0),
      headPitch: lerp(-28, look.headPitch, lookK) + ((pose.headPitch ?? 0) + 12) - 6 * shrink,
      pitch: (pose.pitch ?? 0) + 12 * shrink,
    },
    bowPull: 0,
  };
};
// 刘心忠：杖攥在右手，杖头跟着手抖
const liuYaw = yawFromTo(LIU, W);
export const liuAt = (a: number): LiuState => {
  const lookK = smoothstep01(win(a, flinchA + 0.04, flinchA + 0.3));
  const target = a > BEND0 ? (lerpV(wardenHeadAt(a), add3(HP, [0, 0, 1.6]), 0.4) as V3) : wardenHeadAt(a);
  const look = lookAt(LIU, liuYaw, target);
  const pose = applyMove(placePose(poses.tense, LIU, liuYaw), liuFear, a);
  return {
    pose: { ...pose, headYaw: look.headYaw * lookK + (pose.headYaw ?? 0), headPitch: lerp(-26, look.headPitch, lookK) + ((pose.headPitch ?? 0) + 12) },
    staffSide: tremble(a, 3 * lookK, 5),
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
// 两个追兵和它连成一条斜线（东北—西南），机位都放在线的东南侧（北墙当背景），不跳轴；嗅在黄叛身后、线的东北头
const zuanDir: V3 = flat([0.643, -0.766, 0]); // 「钻」机位：东南再往南偏 5°
const hpFwd = forwardOf(hpYaw), hpRight = rightOf(hpYaw);
const liuFwd = forwardOf(liuYaw), liuRight = rightOf(liuYaw);
const liFwd = forwardOf(liYaw), liRight = rightOf(liYaw);
const toHp = flat([HP[0] - W[0], HP[1] - W[1], 0]);
const sideOfPair: V3 = [toHp[1], -toHp[0], 0]; // 两颗头连线的东南侧

// 承组在 6-拆恼鬼 铺在钻出点两边的两块羊毛，强者不绕方块、直接撞碎（用户 12-01），羊毛整块飞出去（崩碎.ts 的 woolBreakPlans）：
// 东南那块 [−863, −51, 218] 地面一拱就被顶飞（第 6.5 帧：落在两帧中间，正落在一帧上那一帧羊毛不画、碎块还没出，闪一下；它的背先拱起地面；头顶破土在钻出动画 0.8 秒，两个追兵一激灵的同一刻）：从钻出点往上翻，碎块慢、尘少、往外推得轻
// （照爆炸球的默认会朝镜头崩、冒一大团尘把黄叛盖住；往外推 2.5 时十几块白碎块朝镜头翻，比它还亮）。
// 它离贴地的「钻」机位 2 米、比机位高，原来等到嗅的时候右臂压上才碎，整整两秒挡住画右四成、黄叛整镜看不见（看片丙 S1）；等到头顶破土才飞，头 17 帧还挡着他一半（看片丙复看 L-2）。
// 往上翻 3 格/秒、原版破坏粒子只留 8 颗：往上抬 8 格/秒时碎块和六十几颗朝镜头的白方片翻到黄叛脸前、铺满画面中右上半（看片丙三看 中3、轻1）。
// 西边那块照旧站起来左臂扫上（anim verify collide 报的头一帧，往前半帧），往西扫开（照爆炸球的默认 22 格/秒崩，碎块飞进下一镜黄叛的脸前）；
// 不出原版破坏粒子：粒子往四面随机飞，有一颗从「黄叛」机位前半米横穿过去，占画宽一成多（看片丙三看 中4）
const smashedWool = [
  { t: 6.5 / 60, cell: [-863, -51, 218] as BlockPos, look: { from: add3(W, [0, 0, -0.6]), push: 1.2, spread: 1.2, lift: 3, dust: 0.12, particles: 8 } },
  { t: 219.5 / 60, cell: [-866, -51, 217] as BlockPos, look: { from: add3(W, [0, 0, 0.4]), push: 4, spread: 1, lift: 1.2, dust: 0.15, particles: 0 } },
];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  woolGone: smashedWool,
  // 钻出的碎屑原版颜色 0.6、不受光，暗场里看不见（看片丙 S1「钻出的碎屑也看不见」）：提到 1
  crumbs: [{ t: emergeA, at: W, durationSec: crumbsEnd - emergeA, shade: 1 }],
  shots: [
    // 钻：低机位（离地 1 米），两个追兵一左一右框着中间那块地，手、触须、头一点点拱出来（接：监守者：钻出时触须一闪一闪的光、胸口心跳光照亮碎屑）。
    // 画右前景那块羊毛头顶破土那一下被拱飞（见 smashedWool）。机位原来离地 0.42 米、比羊毛顶低，头两帧（接 6-第四声 的切点）羊毛占画右四成、黄叛整个挡在后头
    // （看片乙 14、丙 S1）：抬到 1 米、往南偏 5°、退 0.4 米，羊毛矮到画面一成多，黄叛上半身露在它右边。
    // 试过换到正南拍不挡羊毛：刘心忠背对镜头占掉画左三成，又和下一镜同一个方向，跳切
    { name: '钻', t0: 0, t1: CUT, cam: dollyShot(0, CUT, { pos: add3(W, add3(scale3(zuanDir, 4.3), [0, 0, 1.0])), tgt: add3(W, [0, 0, 0.7]), lens: 17 }, { pos: add3(W, add3(scale3(zuanDir, 3.8), [0, 0, 0.9])), tgt: add3(W, [0, 0, 1.2]), lens: 18 }) },
    // 站起：正南贴地大广角仰拍，它撑着地站起来，刘心忠在左前景、黄叛在右后，它比两人高出一截（接：监守者：站直时抖掉身上的幽匿碎屑）
    { name: '站起', t0: CUT, t1: STAND, cam: dollyShot(CUT, STAND, { pos: G4(-864.6, -50.72, 222.5), tgt: add3(W, [0, 0, 1.4]), lens: 15 }, { pos: G4(-864.7, -50.78, 222.7), tgt: add3(W, [0, 0, 2.3]), lens: 15 }) },
    // 僵 1：黄叛左前方近景，弓在手里抖，眼睛往上盯着它的头。退到 1.8 米、24 毫米、看点压低，垂在左手的弓框得进来（原来 1.25 米、30 毫米，弓不在画里，看片丙 M8）
    { name: '黄叛', t0: STAND, t1: 4.02, cam: dollyShot(STAND, 4.02, { pos: add3(head(HP, 1.42), add3(scale3(hpFwd, 1.55), scale3(hpRight, -0.95))), tgt: head(HP, 1.3), lens: 24 }, { pos: add3(head(HP, 1.42), add3(scale3(hpFwd, 1.45), scale3(hpRight, -0.9))), tgt: head(HP, 1.33), lens: 25 }) },
    // 僵 2：刘心忠右前方近景，杖头在抖。退到 2.2 米、22 毫米、看点抬到杖头和脸中间，右手攥着的杖连杖头（握点上 1.5 格）框得进来（同上）。
    // 往右只挪 0.9 米：挪 1.15 米时头 4 帧镜头贴着它身子的边，画右一条没纹理的深蓝竖条占一成多（看片丙三看 轻5）
    { name: '刘心忠', t0: 4.02, t1: 4.5, cam: dollyShot(4.02, 4.5, { pos: add3(head(LIU, 1.55), add3(scale3(liuFwd, 1.85), scale3(liuRight, 0.9))), tgt: head(LIU, 1.8), lens: 22 }, { pos: add3(head(LIU, 1.55), add3(scale3(liuFwd, 1.75), scale3(liuRight, 0.88))), tgt: head(LIU, 1.82), lens: 23 }) },
    // 僵 3：李樱正面偏右，站在羊毛上一动不动，肩是松的
    { name: '李樱', t0: 4.5, t1: 5.0, cam: dollyShot(4.5, 5.0, { pos: add3(head(LI, 1.45), add3(scale3(liFwd, 1.7), scale3(liRight, 0.6))), tgt: head(LI, 1.4), lens: 28 }, { pos: add3(head(LI, 1.45), add3(scale3(liFwd, 1.55), scale3(liRight, 0.58))), tgt: head(LI, 1.45), lens: 30 }) },
    // 嗅：黄叛身后（两颗头连线往东北的延长线上、往东南让 1 米、比他的头高 0.5 米）越过他的肩往西南看：它弯腰把脸凑到他脸前，头压在画中间、触须在两边抽动，
    // 两条胳膊分在两边，刘心忠在画左后面、墙头上的李樱在画右（接：监守者：嗅，凑到脸前一下一下地嗅、触须抽动）。下一镜咬牙接他的脸。
    // 原来从两颗头侧面拍，它往后外张开的那条胳膊横在镜头和两颗头之间，斜着占画左到画中四成多，头只剩画顶一块，读不出凑到脸前（看片丙三看 中6）；
    // 抬高、退远、拉长焦距都挡着（胳膊和头在同一侧）
    { name: '嗅', t0: 5.0, t1: 99, cam: (a) => {
      const k = smoothstep01(win(a, 5.0, SEC));
      return { pos: add3(head(HP), add3(scale3(toHp, lerp(2.4, 2.2, k)), add3(scale3(sideOfPair, 1.0), [0, 0, 0.5]))), tgt: lerpV(wardenHeadAt(Math.min(a, BEND1 + 0.3)), head(HP), 0.35) as V3, lens: lerp(26, 28, k) };
    } },
  ],
};
