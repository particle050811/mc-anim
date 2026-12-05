// 核对-人物动作：李樱、黄叛、刘心忠各招的视图。一招一个视图：人站在跑道上面朝东，起手前 0.2 秒开始、收完后 0.25 秒结束，招式自带的位移照 root 挪，
// 机位默认在东南（人的右前方）跟着人；接触表的帧默认取 起手前、每一下接触前 3 帧 / 接触 / 后 3 帧、能接下一招、收完（最多 10 帧）。纯函数。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintCadence, sprintPose } from '@库/角色/疾跑.ts';
import { aimDirection, onGround, pointAt } from '@库/角色/着地.ts';
import { arcMoveTimed, withLoc, type Joints } from '../../篇/古城寻卷/借刀/动作/关键帧.ts';
import { blade as bladePos, full, poses, type BladeAim } from '../../篇/古城寻卷/借刀/动作/姿势库.ts';
import { applyMove, f, placeByRoot, settles, type BowAim, type Move, type StaffAim } from '../../篇/古城寻卷/借刀/动作/招式.ts';
import * as li from '../../篇/古城寻卷/借刀/动作/招式-李樱.ts';
import * as hp from '../../篇/古城寻卷/借刀/动作/招式-黄叛.ts';
import * as lx from '../../篇/古城寻卷/借刀/动作/招式-刘心忠.ts';
import { ARENA_X0, EAST, follow, lane, type Actor, type Box, type View, type Who } from './场地.ts';

type Kit = Move & { sheath?: (t: number) => li.SheathAim };
const LEAD = 0.2;
const TAIL = 0.25;
export const heightOf = (who: Who) => (who === '刘心忠' ? 1.95 : 1.875);
const frames60 = (sec: number) => Math.ceil(sec * 60) / 60;
const GUARD_BLADE: BladeAim = { ...bladePos.guard };

/** 接触表的帧：每一下接触、各关键帧（预备到顶、出手、定、收）、接触前后 3 帧、起手前 2 帧、能接下一招、收完，按这个先后挑够 max 个（默认 10），再按时间排 */
export const moveFrames = (m: Move, length: number, max = 10): number[] => {
  const fr = (t: number) => Math.max(0, Math.min(Math.round(length * 60) - 1, Math.round(t * 60)));
  const ranked = [
    ...m.hits.map(fr),
    ...m.keys.map((k) => fr(k.t)),
    ...m.hits.flatMap((h) => [fr(h - f(3)), fr(h + f(3))]),
    fr(m.t0 - f(2)), fr(m.cancel), fr(m.end),
  ];
  const out: number[] = [];
  for (const x of ranked) if (!out.includes(x) && out.length < max) out.push(x);
  return out.sort((x, y) => x - y);
};

type Opts = {
  name: string;
  who: Who;
  note?: string;
  /** 招式（起手时刻传进去） */
  build: (t0: number) => Kit;
  /** 起手前、收完后站的架势 */
  base?: Partial<Joints>;
  /** 人站在跑道上哪（x，场景） */
  x?: number;
  /** 机位：默认东南 4.2 米跟着人 */
  cam?: (τ: number, p: V3) => Cam;
  /** 人在哪：不给 = 起手那一点按 root 挪；给了就照它（迅冲斩的路线、空中的高度） */
  path?: (τ: number, anchor: V3, m: Kit) => V3 | undefined;
  /** 底下的姿势：不给 = 架势；给了照它（跑着射叠在疾跑上） */
  under?: (τ: number, p: V3) => FigurePose;
  mask?: 'upper';
  /** 场上另摆的盒子：poseAt 给这一视图任一时刻人的姿势（箭要对准接触那一刻的刀） */
  props?: (τ: number, m: Kit, poseAt: (t: number) => FigurePose) => readonly Box[];
  extra?: (τ: number, m: Kit) => Actor[];
  frames?: (m: Kit, length: number) => number[];
  tail?: number;
};
const baseOf = (who: Who) => (who === '李樱' ? poses.guard : who === '刘心忠' ? { ...poses.rest, armR: 40, elbowR: 40, twist: 10 } : poses.rest);

export const moveView = (o: Opts): View => {
  const m = o.build(LEAD);
  const length = frames60(m.end + (o.tail ?? TAIL));
  const anchor = lane(o.x ?? ARENA_X0 + 10);
  const h = heightOf(o.who);
  const at = (τ: number) => {
    const placed = placeByRoot(m, τ, anchor, EAST);
    const p = o.path?.(τ, anchor, m) ?? placed.loc;
    const stance: FigurePose = { ...withLoc(full({ ...poses.rest, ...(o.base ?? baseOf(o.who)) }), p), yaw: EAST, ground: m.air && τ >= m.air[0] && τ <= m.air[1] ? 0 : 1 };
    let pose = o.under ? o.under(τ, p) : stance;
    pose = applyMove(pose, m, τ, { blendIn: f(4), mask: o.mask, groundLoc: o.under ? p : undefined });
    pose = { ...pose, loc: o.under ? pose.loc : p, yaw: (o.under ? pose.yaw ?? EAST : EAST) + (placed.yaw - EAST) };
    pose = onGround(pose, anchor[2], h, settles(m, τ));
    return { pose, bank: placed.bank };
  };
  return {
    name: o.name,
    length,
    note: o.note,
    cam: (τ) => {
      const p = at(τ).pose.loc as V3;
      return o.cam ? o.cam(τ, p) : follow([p[0], p[1], 0.6 * p[2]], 'SE', 4.2, 1.3 + 0.4 * p[2], 26, 0.95 + 0.4 * p[2]);
    },
    actors: (τ) => {
      const { pose, bank } = at(τ);
      const a: Actor = {
        who: o.who,
        pose,
        bank,
        bankPivot: 0.9,
        blade: o.who === '李樱' ? (m.blade?.(τ) ?? GUARD_BLADE) : undefined,
        bow: m.bow?.(τ) as BowAim | undefined,
        staff: m.staff?.(τ) as StaffAim | undefined,
        sheath: m.sheath?.(τ),
      };
      return [a, ...(o.extra?.(τ, m) ?? [])];
    },
    props: o.props ? (τ) => o.props!(τ, m, (t) => at(t).pose) : undefined,
    frames: o.frames ? o.frames(m, length) : moveFrames(m, length),
  };
};

// ---------- 磕箭的箭：40 米/秒从东边平着飞来，箭到那一刻正好碰到刀身中段（刀尖往里 0.55 米），之后照磕的方向飞走 ----------
const ARROW = '#c9b28a';
const arrowBox = (p: readonly number[]): Box => ({ box: [p[0]! - 0.35, p[1]! - 0.025, p[2]! - 0.025, p[0]! + 0.35, p[1]! + 0.025, p[2]! + 0.025], color: ARROW });
const bladeMid = (pose: FigurePose, aim: BladeAim, h: number): V3 => {
  const hand = pointAt(pose, 'handR', h);
  const d = aimDirection(pose, aim.angle, aim.side);
  return [hand[0] + 0.55 * d[0], hand[1] + 0.55 * d[1], hand[2] + 0.55 * d[2]];
};
const arrowProps = (after: (dt: number, hit: V3) => V3) => (τ: number, m: Kit, poseAt: (t: number) => FigurePose): readonly Box[] => {
  const hit = bladeMid(poseAt(m.contact), m.blade?.(m.contact) ?? GUARD_BLADE, 1.875);
  const dt = τ - m.contact;
  return [arrowBox(dt < 0 ? [hit[0] - 40 * dt, hit[1], hit[2]] : after(dt, hit))];
};

// 空中的招：机位跟着人上下（看身子中间），离 dist 格，人占画面一大半，看得清身子倒多少、腿伸没伸直
const airCam = (p: readonly number[], dist: number, look: number) => follow(p, 'SE', dist, look + 0.1, 26, look);

// ---------- 李樱 ----------
const liViews: View[] = [
  moveView({ name: '李樱-居合拔刀斩', who: '李樱', base: poses.iaiReady, build: (t) => li.iaiSlash(t), note: '压 8 帧、4 帧拔出横扫（往前冲 1.2 米），残心 22 帧' }),
  moveView({ name: '李樱-三连斩', who: '李樱', build: (t) => li.tripleSlash(t), note: '横、撩、劈；每下预备 6/4/8 帧、出手 4 帧，每下踏一步' }),
  moveView({
    name: '李樱-腾空上撩', who: '李樱', build: (t) => li.risingAirSlash(t), note: '蹲 7 帧，起跳同时从下往上撩（5 帧），撩完往后仰、刀臂伸直，拧着旋一圈往上（侧倾 22°），23 帧升到 2.8 米',
    cam: (τ, p) => airCam(p, 3.6, 1.1),
  }),
  moveView({
    name: '李樱-空中旋身斩', who: '李樱', build: (t) => li.spinSlash(t), note: '半空（2.4 米，这里悬着不落）侧倾 50°、刀臂伸直，转 1.5 圈、一圈 14 帧，刀扫一个斜着的圆盘',
    path: (τ, a) => [a[0], a[1], 2.4],
    cam: (τ, p) => airCam(p, 3.8, 0.95),
  }),
  moveView({
    name: '李樱-下落劈', who: '李樱', build: (t) => li.plungeSlash(t + f(16)), note: '从 2.8 米往下落，预备 12 帧团身往前翻一整圈、翻到刀举过头，4 帧劈下、落地那一刻劈到底，蹲 5 帧、定 20 帧',
    path: (τ, a, m) => (τ < m.contact ? (arcMoveTimed([a[0] - 1.2, a[1], 2.8], a, m.t0, m.contact, 0.2).at(Math.max(m.t0, τ)) as V3) : a),
    cam: (τ, p) => airCam(p, 4.0, 0.7),
  }),
  (() => {
    // 核对里只冲 7.2 米（0.06 秒），一个机位装得下起点、靶子、终点
    const pass = 0.06;
    const dist = 120 * pass;
    return moveView({
      name: '李樱-迅冲斩', who: '李樱', build: (t) => li.dashSlash(t, pass), note: '居合压低 10 帧，120 米/秒（这里冲 7.2 米、0.06 秒）穿过靶子那一下拔刀横扫，背对靶子定 36 帧',
      x: ARENA_X0 + 2,
      path: (τ, a, m) => {
        const go = m.contact - pass / 2;
        return [a[0] + dist * clamp01((τ - go) / pass), a[1], a[2]];
      },
      props: (τ, m) => [{ box: [ARENA_X0 + 2 + dist / 2 - 0.3, lane(0)[1] - 0.3, 0, ARENA_X0 + 2 + dist / 2 + 0.3, lane(0)[1] + 0.3, τ < m.contact + f(18) ? 1.9 : 1.1], color: '#7a5a3a' }],
      cam: () => ({ pos: [ARENA_X0 + 2 + dist / 2, lane(0)[1] - 5.4, 1.6], tgt: [ARENA_X0 + 2 + dist / 2, lane(0)[1], 0.9], lens: 20 }),
    });
  })(),
  moveView({ name: '李樱-刀鞘击', who: '李樱', build: (t) => li.scabbardStrike(t), note: '左手连鞘拿下（4 帧）、往左后拉（6 帧）、4 帧反手抡出去，定 12 帧再挂回' }),
  moveView({ name: '李樱-前蹬', who: '李樱', build: (t) => li.pushKick(t), note: '收膝 5 帧、3 帧蹬直' }),
  moveView({ name: '李樱-转身后踢', who: '李樱', build: (t) => li.spinKick(t), note: '9 帧转一整圈，转到 270° 时右腿横扫' }),
  moveView({
    name: '李樱-腾空回旋踢', who: '李樱', build: (t) => li.airSpinKick(t), note: '蹲 6 帧一蹬，半空身子倒到 76～80°（差不多横平）、右腿蹬直，18 帧转 540°，右腿扫过正前方（第 450°），26 帧落地',
    cam: (τ, p) => airCam(p, 3.2, 0.9),
  }),
  moveView({
    name: '李樱-磕箭-上挑', who: '李樱', build: (t) => li.deflectUp(t + f(7)), note: '箭到前 7 帧动，4 帧往上一挑，箭往上飞走',
    props: arrowProps((dt, p) => [p[0] + 10 * dt, p[1], p[2] + 16 * dt]),
  }),
  moveView({
    name: '李樱-磕箭-下压', who: '李樱', build: (t) => li.deflectDown(t + f(8)), note: '箭到前 8 帧刀举到右上，5 帧斜劈下去，箭压进地里',
    props: arrowProps((dt, p) => [p[0] - Math.min(dt, 0.08) * 6, p[1], Math.max(0.05, p[2] - 14 * dt)]),
  }),
  moveView({
    name: '李樱-磕箭-弹回', who: '李樱', build: (t) => li.deflectBack(t + f(8)), note: '5 帧横着从右后扫到左前，箭原路飞回去',
    props: arrowProps((dt, p) => [p[0] + 36 * dt, p[1], p[2] + 0.5 * dt]),
  }),
  moveView({ name: '李樱-收刀', who: '李樱', build: (t) => li.sheathe(t), note: '血振 5 帧、8 帧把刀横到左腰对鞘轴、第 22 帧入鞘' }),
];

// ---------- 黄叛 ----------
const runV = 20;
// 弓在左手、左肩朝目标：从左前方（东北）看，背景是场子南边的地面
const bowCam = (τ: number, p: V3) => follow([p[0], p[1], 0.6 * p[2]], 'NE', 4.2, 1.3 + 0.4 * p[2], 26, 0.95 + 0.4 * p[2]);
const hpViews: View[] = [
  moveView({ name: '黄叛-快拉快放', who: '黄叛', build: (t) => hp.bowShot(t), note: '5 帧抬弓搭箭、8 帧拉满、第 14 帧放（0.23 秒）', cam: bowCam }),
  moveView({
    name: '黄叛-跑着射', who: '黄叛', build: (t) => hp.runningShot(t, { aimYaw: -75 }), note: '20 米/秒疾跑，上身照快拉快放、往右侧（南，镜头这边）射；腿照跑',
    x: ARENA_X0 + 2, mask: 'upper',
    path: (τ, a) => [a[0] + runV * τ, a[1], a[2]],
    under: (τ, p) => sprintPose(p, EAST, sprintCadence(runV) * τ, runV),
    // 机位 2.4 米高：跑道南边 4 米那排地上有一格凸起（游戏 (−893, −50, 221)），1.4 米高时镜头扎进去
    cam: (τ, p) => follow([p[0], p[1], 0], 'S', 4.2, 2.4, 26, 0.9),
  }),
  moveView({
    name: '黄叛-后空翻射', who: '黄叛', build: (t) => hp.backflipShot(t), note: '蹲 6 帧一蹬，往后上翻（升 2.6 米、退 2.8 米），倒着的那一刻（第 26 帧）往前下射，52 帧落地',
    cam: (τ, p) => follow([p[0] + 0.6, p[1], 0.7 * p[2]], 'NE', 4.4, 1.3 + 0.3 * p[2], 26, 1.0),
  }),
  moveView({ name: '黄叛-连射三箭', who: '黄叛', build: (t) => hp.pointBlankTriple(t), note: '一箭 10 帧（6 帧搭拉、第 7 帧放），箭间横挪一步', cam: bowCam }),
  moveView({ name: '黄叛-弓身格挡', who: '黄叛', build: (t) => hp.bowBlock(t + f(6)), note: '挨打前 6 帧横举弓，一磕后仰 3 帧，16 帧缓过来', cam: bowCam }),
  moveView({ name: '黄叛-前蹬', who: '黄叛', build: (t) => li.pushKick(t, { leg: 'L' }), note: '同李樱的前蹬（左腿）', cam: bowCam }),
  moveView({ name: '黄叛-侧闪翻滚', who: '黄叛', build: (t) => hp.sideRoll(t, 'L'), note: '4 帧转身朝左（北），扑出去滚一圈（2.6 米）蹲起，转回来能接着拉弓', cam: (τ, p) => follow([p[0], p[1], 0], 'SE', 5.0, 1.6, 26, 0.6) }),
];

// ---------- 刘心忠 ----------
const lxViews: View[] = [
  moveView({ name: '刘心忠-杖指前施法', who: '刘心忠', build: (t) => lx.castPoint(t, { aimPitch: 8 }), note: '8 帧收杖到右肩、4 帧往前一戳指着目标，定 14 帧' }),
  moveView({ name: '刘心忠-双手推杖', who: '刘心忠', build: (t) => lx.staffPush(t), note: '杖横在胸前，8 帧收、4 帧推直往前跨' }),
  moveView({ name: '刘心忠-举杖召唤', who: '刘心忠', build: (t) => lx.summonRaise(t), note: '10 帧蹲下压杖，6 帧一挺直举过头，定 24 帧' }),
  moveView({ name: '刘心忠-甩杖抛炮', who: '刘心忠', build: (t) => lx.mortarVolley(t, { n: 4 }), note: '四发：头一发预备 9 帧，之后一发 13 帧（抡 7、甩 4、跟 2）', frames: (m, len) => moveFrames(m, len, 10) }),
  moveView({
    name: '刘心忠-火箭跳', who: '刘心忠', build: (t) => lx.rocketJump(t), note: '6 帧蹲下杖头对地，第 8 帧炸，笔直崩上去（24 帧升 5 米、前冲 3 米），空中收腿张手',
    cam: (τ, p) => follow([p[0], p[1], 0.75 * p[2]], 'S', 6.0, 1.4 + 0.5 * p[2], 24, 1.0),
  }),
  moveView({ name: '刘心忠-推盾', who: '刘心忠', build: (t) => lx.shieldPush(t), note: '6 帧左手收到左肩，5 帧推直、左脚往前跨' }),
  moveView({ name: '刘心忠-杖舞', who: '刘心忠', build: (t) => lx.staffTwirl(t), note: '杖在身前竖着转两圈（一圈 12 帧），身子一起一伏', cam: (τ, p) => follow([p[0], p[1], 0], 'E', 4.0, 1.3, 26, 1.0) }),
];

export const moveViews: View[] = [...liViews, ...hpViews, ...lxViews];
