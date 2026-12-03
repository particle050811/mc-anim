// 核对-监守者动作 的视图表（纯数据，段.ts 也读）：库/生物/监守者疾冲.ts、监守者招式.ts 的每个动作在古城4x 场子里演一遍，各占 length 秒，接着排（sequenceViews）。
// 每个动作两遍：先在场子里（arena，借刀/地点.ts 的 arena），再在灰台子上（grey，同一套坐标、地上一格一线：黑监守者看得清轮廓、看得出脚滑没滑）。
// 场子：地面脚底 y −51 = 场景 z −1；北墙脚下 z 215～220 那一条 60 格没有东西挡（量过 动作区方块），中央高台 x −882～−870、z 222～237；
// z 221 那一排 x −893、−892、−861～−859、−854 有矮方块，x −898～−891、z 228～238 有一座 3 格高的小屋，(−881, 215)、(−845, 216) 各有一格矮方块，东墙在 x −841：
// 机位都避开（侧面机位放在 z 220.5，跑道和矮方块之间）。北墙南面在 z 215：跑道放在 z 217.5、原地招式站在 z 218.5，
// 跑起来甩开的手臂、触须、横扫的手臂离墙和矮方块还有半格以上（跑道在 216.5 时触须蹭进北墙 4 厘米，在 217 时手臂蹭到 (−881, 215)）。
// samples：接触表取哪几刻（视图内秒），每个动作 6～10 帧。机位是视图内秒和这一帧的函数（跟拍）。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { sequenceViews } from '@engine/段/核对段.ts';
import { G4 } from '../../地点/古城4x/古城4x坐标.ts';
import type { WardenMove, WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenLeap, wardenListen, wardenPunch, wardenRoar, wardenSniff, wardenSonicBoom, wardenStagger, wardenSweeps, wardenTurn } from '@库/生物/监守者招式.ts';

export type View = {
  name: string;
  note: string;
  length: number;
  /** 场地：arena 古城4x 场子（默认）；grey 灰台子加网格 */
  stage?: 'arena' | 'grey';
  move: WardenMove;
  cam: (τ: number, f: WardenMoveFrame) => Cam;
  /** 接触表取哪几刻（视图内秒） */
  samples: readonly number[];
};

export const floorZ = -1;
/** 视图长度对到 1/60 秒（段长要落在帧格上） */
const len = (sec: number) => Math.ceil(sec * 60 - 1e-6) / 60;
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
/** 场子北边那条空地上的点（游戏 x、z，脚底 y −51） */
const at = (x: number, z: number) => G4(x, -51, z);
/** 定机位：眼、看的点用游戏坐标给（y 是游戏高） */
const fixed = (eye: V3, look: V3, lens: number) => (): Cam => ({ pos: G4(eye[0], eye[1], eye[2]), tgt: G4(look[0], look[1], look[2]), lens });
/** 跟着根走的机位（只跟水平，高度按地面） */
const follow = (offset: V3, look: V3, lens: number) => (_τ: number, f: WardenMoveFrame): Cam => {
  const base: V3 = [f.p[0], f.p[1], floorZ];
  return { pos: add(base, offset), tgt: add(base, look), lens };
};
/** 动作开始前留 0.25 秒站着，样本按动作内秒给 */
const lead = 0.25;
const τs = (...xs: number[]) => xs.map((x) => lead + x);

// ---------- 疾冲、急停、肩撞：北墙脚那条跑道，游戏 z 217.5，x −904 → −848 往东跑 ----------
const laneFrom = G4(-904, -51, 217.5);
const laneTo = G4(-848, -51, 217.5);
const sprint = wardenSprint({ path: [laneFrom, laneTo], startSec: 0.3, speed: 18 });
const skidRun = wardenSprint({ path: [laneFrom, G4(-882, -51, 217.5)], startSec: 0.3, speed: 18, stop: 'skid' });
// 肩撞放在跑过中央高台以后（x > −868）
const ram = wardenSprint({ path: [laneFrom, laneTo], startSec: 0.3, speed: 18, shoulder: { from: 2.45, to: 3.45 }, bumps: [{ sec: 2.85 }] });
const ramSamples = [2.5, 2.62, 2.74, 2.82, 2.85, 2.88, 2.92, 3.0, 3.15, 3.4];
const cycle = (from: number) => Array.from({ length: 10 }, (_, i) => from + (i * 0.6) / 10);
const cycleWest = sprint.keys.find((k) => k.name.startsWith('右脚') && k.sec > 1.6)!.sec - 0.02;
// 跑过中央高台东边（x > −868）的一个周期：场子里侧面机位不被高台挡
const cycleEast = sprint.keys.find((k) => k.name.startsWith('右脚') && k.sec > 2.45)!.sec - 0.02;
const skidLand = skidRun.events.find((e) => e.kind === 'land')!.sec;
const skidStop = skidRun.keys.find((k) => k.name === '滑停')!.sec;
const foot5 = sprint.keys.find((k) => k.name === '右脚5')!.sec;

// ---------- 原地的招式：都站在 (−864, 218.5)，面朝西 ----------
const spot = at(-864, 218.5);
const from = { p: spot, entityYaw: -90 };
const leap = wardenLeap({ from: { p: at(-900, 217.5), entityYaw: 90 }, to: at(-888, 217.5), startSec: lead });
const hopBack = wardenLeap({ from: { p: at(-849, 217.5), entityYaw: 90 }, to: at(-853, 217.5), startSec: lead, slam: false, face: 'keep', apex: 1.3 });
const sweeps = wardenSweeps({ from, target: at(-870, 218.5), startSec: lead });
const punch = wardenPunch({ from, target: G4(-866.9, -49.4, 218.5), startSec: lead });
const turn = wardenTurn({ from, toYaw: 90, startSec: lead });
const roar = wardenRoar({ from, startSec: lead });
const sniff = wardenSniff({ from, startSec: lead });
const listen = wardenListen({ from, source: at(-865, 213), startSec: lead });
const arrowHit = wardenStagger({ from, kind: 'arrow', source: G4(-884, -49.6, 218.5), startSec: lead });
const slashHit = wardenStagger({ from, kind: 'slash', push: [0, -1, 0], startSec: lead });
const blastHit = wardenStagger({ from, kind: 'blast', source: at(-866.5, 218.5), startSec: lead });
const boom = wardenSonicBoom({ from, target: G4(-894, -49.6, 218.5), startSec: lead });
const tc = boom.keys.find((k) => k.name === '蓄满')!.sec - lead;
const tf = boom.fireSec - lead;
const leapKeys = leap.keys.map((k) => k.sec);

// 看站在 spot 的动作：侧面（南边 7 格，北墙在后）、正前方（西边 6.5 格）、正前方高处、斜前方（西南）
const side = fixed([-864, -49.4, 225.5], [-864.5, -49.6, 218.5], 26);
const frontCam = fixed([-870.8, -49.0, 218.0], [-864.3, -49.4, 218.5], 24);
const frontHigh = fixed([-870.5, -46.4, 219.6], [-864.6, -49.7, 218.5], 22);
const quarter = fixed([-869.5, -49.3, 222.5], [-864.2, -49.6, 218.5], 26);
// 跑道的侧面：机位在跑道南边 3 格（z 220.5，夹在跑道和 z 221 那排矮方块、中央高台之间），广角
const laneSide = (height: number) => follow([0, -3, height], [0, 0, 1.4], 16);

type Act = Omit<View, 'stage'>;
const acts: readonly Act[] = [
  { name: '疾冲-侧面', note: '18 格/秒，0.4 秒加到全速；一个周期（两步），机位跟着根走', length: 3.4, move: sprint, cam: laneSide(1.5), samples: cycle(cycleWest) },
  { name: '疾冲-正面', note: '机位在前面 10 格往后退', length: 3.4, move: sprint, cam: follow([10, -1.5, 1.8], [0, 0, 1.5], 34), samples: cycle(cycleWest) },
  { name: '疾冲-侧面高处', note: '跑过中央高台东边的一个周期，机位在南边高 3 格跟着走', length: 3.4, move: sprint, cam: laneSide(3.0), samples: cycle(cycleEast) },
  { name: '疾冲-定机位', note: '机位不动、贴地：看脚踩地不滑（右脚 5 着地前后逐帧）', length: 3.4, move: sprint, cam: fixed([-878.5, -50.4, 220.5], [-878.5, -50.7, 217.5], 24), samples: Array.from({ length: 10 }, (_, i) => foot5 - 3 / 60 + i / 60) },
  {
    name: '急停',
    note: '全速冲 22 格，最后一步两脚一起落地、往前滑停（land、skid），再收脚站定',
    length: len(skidRun.t1 + 0.3),
    move: skidRun,
    cam: fixed([-877, -49.3, 220.5], [-883, -50.0, 217.5], 20),
    samples: [skidLand - 0.1, skidLand, skidLand + 0.06, skidLand + 0.13, skidStop, skidStop + 0.15, skidStop + 0.3, skidRun.t1],
  },
  { name: '肩撞', note: '冲到 2.45 秒压低右肩，2.85 秒撞上东西：减速 35%、上身一磕；前方偏右看', length: len(ram.t1 + 0.2), move: ram, cam: follow([7, -2.8, 1.8], [0, 0, 1.5], 28), samples: ramSamples },
  { name: '肩撞-侧面', note: '同一次，从右边（领头的右肩那一侧）看', length: len(ram.t1 + 0.2), move: ram, cam: laneSide(1.8), samples: ramSamples },
  {
    name: '跳扑砸地',
    note: '蹲 0.28 秒 → 扑到 12 格外（飞 0.6 秒）、脚底最高离地 2.2 格 → 空中双臂举过头 → 落地 0.05 秒后双拳砸地 → 定 → 起身',
    length: len(leap.t1 + 0.3),
    move: leap,
    cam: fixed([-893.5, -47.5, 226], [-894.5, -47.5, 217.5], 16),
    samples: [...leapKeys.slice(0, 4), leapKeys[4]! - 0.12, ...leapKeys.slice(4)],
  },
  {
    name: '砸地近看',
    note: '同一跳，落点东南边近看：落地、双拳砸地（砸点 = 给的 to）、撑地起身',
    length: len(leap.t1 + 0.3),
    move: leap,
    cam: fixed([-884, -49.2, 222.5], [-889, -50.2, 217.5], 24),
    samples: [leapKeys[4]! - 0.12, leapKeys[4]! - 0.05, leapKeys[4]!, leapKeys[5]!, leapKeys[5]! + 0.06, leapKeys[6]!, leapKeys[6]! + 0.12, leapKeys[6]! + 0.25, leapKeys[7]!],
  },
  { name: '跳开', note: '往后跳 4 格（朝向不变）', length: len(hopBack.t1 + 0.3), move: hopBack, cam: fixed([-851, -49.4, 224.5], [-851, -49.6, 217.5], 22), samples: hopBack.keys.map((k) => k.sec) },
  { name: '横扫两连', note: '右臂右往左扫（0.2 秒打到）、左臂左往右扫回（0.33 秒），每扫一下垫一步；正前方高处看', length: len(sweeps.t1 + 0.3), move: sweeps, cam: frontHigh, samples: τs(0, 0.14, 0.18, 0.2, 0.25, 0.3, 0.33, 0.39, 0.52, 0.85) },
  { name: '直拳', note: '拉拳 0.18 秒 → 0.07 秒打到 → 定 → 后脚跟上、收', length: len(punch.t1 + 0.3), move: punch, cam: side, samples: τs(0, 0.1, 0.18, 0.22, 0.25, 0.3, 0.36, 0.5, 0.75) },
  { name: '转身甩头', note: '小跳着转 180°，头落后再甩过头，触须甩开', length: len(turn.t1 + 0.3), move: turn, cam: quarter, samples: τs(0, 0.05, 0.12, 0.18, 0.24, 0.27, 0.34, 0.44, 0.6, 0.84) },
  { name: '吼', note: '原版吼叫 × 1.4（后半段往回扳 14°），触须竖起、肋骨张开、往前顶；1.5 秒出 roar', length: len(roar.t1 + 0.2), move: roar, cam: quarter, samples: τs(0, 0.72, 1.24, 1.5, 1.75, 2.04, 2.44, 3.0, 3.6, 4.2) },
  { name: '嗅', note: '原版', length: len(sniff.t1 + 0.2), move: sniff, cam: quarter, samples: τs(0, 0.56, 0.96, 1.52, 2.2, 2.8, 3.32, 4.16) },
  { name: '听', note: '歪头听北边的动静，触须竖起抖', length: len(listen.t1 + 0.2), move: listen, cam: frontCam, samples: τs(0, 0.06, 0.14, 0.5, 0.9, 1.08, 1.25, 1.4) },
  { name: '中箭', note: '从正面射中：小、一顿', length: len(arrowHit.t1 + 0.2), move: arrowHit, cam: side, samples: τs(-0.05, 0, 0.015, 0.03, 0.06, 0.1, 0.18, 0.3, 0.55) },
  { name: '被砍', note: '从右边砍：往左晃、拧、退一步', length: len(slashHit.t1 + 0.2), move: slashHit, cam: frontCam, samples: τs(-0.05, 0, 0.02, 0.035, 0.06, 0.12, 0.2, 0.35, 0.75) },
  { name: '被炸', note: '正前方炸：后仰、两臂甩开、离地一点、往后滑 0.95 格', length: len(blastHit.t1 + 0.2), move: blastHit, cam: side, samples: τs(-0.05, 0, 0.03, 0.05, 0.1, 0.18, 0.3, 0.5, 0.8, 1.15) },
  {
    name: '音爆-侧面',
    note: '蓄 1.56 秒：后仰、肋骨张开、两臂往后张、触须竖起、越抖越快 → 0.14 秒往前顶、冲一步 → 1.7 秒出手',
    length: len(boom.t1 + 0.2),
    move: boom,
    cam: side,
    samples: τs(0, 0.25, 0.6, 0.95, 1.3, tc, tc + 0.07, tf, tf + 0.1, tf + 0.6),
  },
  { name: '音爆-斜前', note: '同一发从西南斜前方看：肋骨张开、两臂张成翅膀', length: len(boom.t1 + 0.2), move: boom, cam: quarter, samples: τs(0, 0.6, 1.3, tc, tf, tf + 0.1, tf + 0.6, tf + 0.95) },
  { name: '音爆-正面', note: '同一发从正前方（被打的那一边）看', length: len(boom.t1 + 0.2), move: boom, cam: frontCam, samples: τs(0, 0.6, 1.3, tc, tf, tf + 0.1, tf + 0.6, tf + 0.95) },
];

export const views: readonly View[] = [
  ...acts.map((a) => ({ ...a, name: `${a.name}（场子）`, stage: 'arena' as const })),
  ...acts.map((a) => ({ ...a, name: `${a.name}（灰）`, stage: 'grey' as const })),
];

export const timeline = sequenceViews(views);
