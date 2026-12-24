// 7 世界斩（第 33～41 小节），五镜，一镜讲一件事：
// 1 酒狐头一回拔这把刀，一条白线从天到地。2 线劈到地底，柱子断、链子断，镜头跟着断链回到亚波伦跟前：护甲掉光，光把她吞进去，只剩光环裂成两半，生死不知（用户 12-23：不给倒地的镜头）。
// 3 酒狐收刀，镡磕上鞘口，世界从她脚边一直裂到天边。4 顺着裂口飞、扎进两面银河中间，怎么飞都没有头（用户 12-24：地狱是无限延伸的，不拍它的前面和后面）。
// 5 机位钉死，过了很久：银河从上往下退掉，露出被劈开的方块。裂口不合上。纯数据、纯函数；画面在 世界斩-画面.tsx 和 ../劈开/。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { easeInOutSine, easeInQuad, easeOutCubic, clamp01, lerp, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { swingWhoosh } from '@库/音效/打击音效.ts';
import { wingShapes, type WingShape } from '../../../角色/亚波伦翅膀.ts';
import { stance } from '../../../角色/亚波伦招式.ts';
import { unmoved, type HalfPose } from '../../../地点/下界剖面/姿态.ts';
import { foxPoses, type Arm, type FoxPose } from '../../../角色/酒狐姿势.ts';
import type { GalaxyAim } from '../../../特效/星空.ts';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { cutArc, hues } from '../../../特效/斩光.ts';
import { moveTrack } from '../轨.ts';
import { b, slashSpot, starts, toCut } from './交接.ts';
import { breathe, cam, groundY, key, lift, progress } from './小工具.ts';
import { coiled } from './蓄势.ts';
import type { Act } from './类型.ts';

const px = pillar.x, py = -pillar.z, sx = slashSpot[0];
/** 她吓得离了地，悬在柱子正上方（交接.ts）：一条线穿过她，再往下正好是那根柱子 */
export const herSpot: V3 = toCut.her;
const herFeet = groundY + herSpot[2];
// ── 时刻 ──
/** 五镜各从几时起 */
export const shotFrom = { draw: b(33), pillar: b(33, 3), sheathe: b(35, 2), flight: b(37, 2), ages: b(38, 3) } as const;
/** 出刀的那一刻：重拍 */
export const slashAt = toCut.t;
/** 镜头切到出刀那一镜：比重拍早一帧 */
export const cutIn = slashAt - 0.02;
/** 白线从天到地：重拍后第 3 帧，刀正撩过半路，一帧就全在 */
export const lineAt = slashAt + 0.045;
/** 白线劈到地底那根柱子；看清它裂开，镜头再跟着断了的链子平着升上去，几时回到她跟前 */
export const pillarCut = b(33, 3.5), backAt = shotFrom.pillar + 1.56;
const riseFrom = pillarCut + 0.32;
/** 镜头正往上升：地面上的场地照画，地底画成剖开的一面（劈开/剖开的井.tsx） */
export const risingAt = (t: number) => t >= riseFrom && t < backAt;
/** 链子没了，护甲跟着掉 */
export const armorCut = b(34, 3);
/** 光从线上漫出来把她盖住；她在光最宽的那一刻没了，光再收回成一条线 */
const engulf = [b(35), b(35, 1)] as const, closed = b(35, 1) + 0.16;
export const swallowed = engulf[1];
/** 镡磕上鞘口，世界就从这一刻裂开：第 36 小节第一拍。在这以前安静，响的都从这里起 */
export const openAt = b(36);
/** 世界是不是裂着：场地换成两半的画法 */
export const splitWorldAt = (t: number) => t >= openAt;

// ── 两半世界 ──
/** 北半边不动，南半边平着让开、往外倒一点：贴着地的裂口近处宽、远处细，收到天边一个点；天从那一点往上越张越宽 */
export const southPose = (t: number): HalfPose => {
  if (t < openAt) return unmoved;
  const open = 1 - (1 - progress(t, openAt, openAt + 1.9)) ** 2.5, more = smoothstep01(progress(t, b(37), shotFrom.ages)), drift = Math.max(0, t - shotFrom.ages);
  return { move: [0, -0.4 - 32 * open - 10 * more - 0.25 * drift, -1.5 * open], roll: 7 * open, pitch: 0, yaw: 0, pivot: [sx, py, groundY] };
};
/** 两面墙这会儿隔多远 */
export const gapAt = (t: number) => -southPose(t).move[1];
/** 断面上的星空退掉几成 */
export const drainAt = (t: number) => smoothstep01(progress(t, shotFrom.ages + 1.25, shotFrom.ages + 2.75));
/** 过了多久（0～1）：长出新的树和藤、银河转过去多少都看它 */
export const ageAt = (t: number) => clamp01((t - shotFrom.ages - 0.4) / 1.9);
/** 时间一快起来酒狐就不在了 */
export const foxLeft = shotFrom.ages + 0.72;
/** 外头的天和断面里的天共用一张银河，每一镜怎么摆：银心朝哪（正东往北几度、抬多高）、银河斜着几度 */
const galaxies: readonly (readonly [from: number, aim: GalaxyAim])[] = [
  [openAt, [-22, -26, -68]],
  [shotFrom.flight, [-11, -9, 68]],
  [shotFrom.ages, [128, -25, -84]],
];
export const galaxyAt = (t: number): GalaxyAim => {
  const [az, up, roll] = (galaxies.findLast(([sec]) => t >= sec) ?? galaxies[0]!)[1];
  return [az, up, roll + 0.5 * (t - openAt) + 118 * smoothstep01(ageAt(t))];
};

// ── 白线 ──
/** 白线这一刻多亮；裂开以后半秒里熄掉 */
export const lineGlow = (t: number) => (t < lineAt || t >= openAt + 0.5 ? 0 : t < openAt ? 0.78 + 0.5 * Math.exp(-(t - lineAt) * 14) + 0.06 * Math.sin(t * 61) : Math.exp(-(t - openAt) * 9));
/** 盖住她的那道光多宽（格，半宽） */
export const engulfWidth = (t: number) => {
  if (t < engulf[0] || t >= closed) return 0;
  return t < engulf[1] ? 1.75 * progress(t, engulf[0], engulf[1]) ** 1.7 : 1.75 * (1 - progress(t, engulf[1], closed)) ** 1.5;
};
/** 她没了，头后的光环裂成两半：从原来的位置、原来的大小起，往两边漂开一点 */
export const haloAt = (t: number): { at: V3; size: number; age: number; yaw: number; tilt: number; bright: number } | null => {
  if (t < swallowed || t >= shotFrom.sheathe) return null;
  const age = t - swallowed;
  return { at: [herSpot[0] - 0.1, herSpot[1], herFeet + 1.98 - 0.22 * age], size: 0.45, age: 1.6 * age, yaw: -90, tilt: 0, bright: 0.95 };
};

// ── 酒狐 ──
/** 一刀撩到头顶：刀竖着指天，正在刀口那个面上，天上的白线像是从刀尖长出来的。腿还是蓄势那个弓步，身子跟着直起来。胳膊往外让开，不挡脸 */
const skyward: FoxPose = { ...coiled, pitch: -12, bend: 4, twist: -26, lean: 0, head: [16, 22, 0], armR: [-176, 0, -16, 4], armL: [50, 6, -8, 44], legR: [92, 76, 10], legL: [-34, 8, 8], aimR: [0.08, 0.1, 0.99, 0, -0.99, 0.1], ears: 0 };
/** 路上两个样子：刀先平着往前抽出去，再往上撩。不写这两个，刀会从背后绕上去 */
const drawn: FoxPose = { ...coiled, pitch: -21, bend: 15, twist: 4, head: [36, -6, 0], armR: [-84, 22, 0, 16], aimR: [0.12, 0.97, -0.2, 0, 0.2, 0.97] };
const rising: FoxPose = { ...coiled, pitch: -16, bend: 8, twist: -14, head: [26, 10, 0], armR: [-128, 8, 4, 6], legR: [98, 81, 10], legL: [-32, 8, 8], aimR: [0.06, 0.74, 0.67, 0, -0.67, 0.74] };
/** 劲往回弹一点，定住 */
const poised: FoxPose = { ...skyward, bend: 0, twist: -20, armR: [-168, 0, -20, 10], aimR: [0.10, 0.2, 0.97, 0, -0.97, 0.2] };
/** 站直，刀垂到身侧、刀尖朝外：天在她面前裂开，她不动 */
const after: FoxPose = { ...foxPoses.stare, bend: 0, twist: -8, head: [8, 6, 0], armR: [-18, 0, 38, 6], armL: [10, 0, -18, 26], legR: [16, 12, 8], legL: [-16, 8, 8], aimR: [0.62, 0.34, -0.7, 0.2, -0.88, -0.4], ears: 0 };
/** 收刀：刀还有几格在鞘外头（0 = 推到底）。先一口气推进去大半，剩最后一截停一停，正好在第 36 小节第一拍推到底 */
export const bladeOut = (t: number) => { const last = b(35, 3.6); return t < last ? lerp(0.32, 0.08, easeInOutSine(progress(t, shotFrom.sheathe, b(35, 3.2)))) : 0.08 * (1 - easeInQuad(progress(t, last, openAt))); };
/** 刀每多露出 0.08 格，右臂的四个角。照骨骼正解解的：刀的朝向就是鞘的轴线，手沿着它走一条直线，左手扶着鞘不动 */
const slides: readonly Arm[] = [[-28.6, 76.3, 1.5, 73.7], [-32.7, 66.5, 3.2, 75.2], [-37.3, 56.8, 2, 71.7], [-45.7, 48, 1.3, 62.9], [-54.9, 39.8, -4.7, 46.9]];
const sheathing = (t: number): FoxPose => {
  const x = bladeOut(t) / 0.08, i = Math.min(slides.length - 2, Math.floor(x));
  return { ...foxPoses.noto, head: [-9, 2, 0], armR: slides[i]!.map((v, k) => lerp(v, slides[i + 1]![k]!, x - i)) as unknown as Arm, aimR: [0.263, -0.902, -0.343, -0.084, 0.333, -0.939] };
};
/** 刀一出去人往北让半步，正好站在断口北沿上 */
const edgeSpot: V3 = [sx + 0.35, py + 0.62, 0];
const foxAt = moveTrack(lift([{ t: slashAt, p: toCut.fox }, { t: slashAt + 0.09, p: edgeSpot, ease: 'fling' }, { t: starts.end, p: edgeSpot }]));

/** 护甲一掉：人往后一仰，两手往两边低低地摊开，不挡翅膀 */
const unguarded = stance({ torso: { bend: -22, turn: 6, side: 4 }, look: [0, 4], hand: [0.56, 0.24, 0.82], axis: [0.76, 0.34, -0.55], slide: 0.62, left: [-0.56, 0.24, 0.86], elbow: [0.5, -0.6, -0.6], elbowL: [-0.5, -0.6, -0.6], legs: [34, 30, 16, 40], tilt: [-12, 0] });
/** 那一下翅膀往上往两边炸开，翅骨全朝上散成扇面：正面看过去，朝下的几根会像腿 */
const burst: WingShape = { ...wingShapes.flare, lift: 54, sweep: 6, wrist: -8, fan: 1.05, curl: 0.35, shiver: 4 }, spread: WingShape = { ...burst, lift: 44, wrist: 6, fan: 0.95, curl: 0.5, shiver: 0 };

const herAt = moveTrack(lift([{ t: slashAt, p: herSpot }, { t: starts.end, p: herSpot }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose });

// ── 机位 ──
/** 2 一镜到底，把「看穿」那条路倒着走：洞里看着柱子断开，跟着断链升上来，穿过岩层、基岩，停在她脸前。看点比镜头慢一点，镜头低过她衣摆的时候是往下看着链子的，不从底下看她 */
const chainCam = (t: number): Cam => {
  const up = easeInOutSine(progress(t, riseFrom, backAt)), seen = easeInOutSine(progress(t - 0.085, riseFrom, backAt)), near = smoothstep01(progress(t, riseFrom + 0.42, backAt + 0.1)), push = progress(t, shotFrom.pillar, riseFrom), on = easeOutCubic(progress(t, backAt, engulf[0]));
  // 光盖住她的时候镜头往上抬，光一收，正对着的是裂成两半的光环
  const raise = 0.84 * smoothstep01(progress(t, engulf[0] + 0.08, closed + 0.12)), x = lerp(px - 8 + 0.4 * push, herSpot[0] - 3.9 + 0.95 * on, near), y = lerp(py, herSpot[1], up), z = herFeet + 1.02;
  return cam([x, y - 0.4 * (1 - near), lerp(-5.55, z, up) + raise], [lerp(px, herSpot[0], up), y, lerp(-6.05, z, seen) + raise], lerp(46, 43, near));
};
/** 3 先在她左胯这一边贴近了看：右手把刀一寸寸推进鞘、左手扶着鞘。世界一裂，镜头绕到她身后、往后往上让开，裂口从她脚边一直通到天边 */
const splitCam = (t: number): Cam => {
  const k = easeInOutSine(progress(t, openAt - 0.05, openAt + 1.9)), push = progress(t, shotFrom.sheathe, openAt), on = progress(t, openAt + 1.9, shotFrom.flight);
  const near = cam([sx - 0.45 + 0.12 * push, py + 2.5 - 0.1 * push, groundY + 1.32], [sx + 0.48, py + 0.5, groundY + 1.06], 41), far = cam([sx - 7 - 0.4 * on, py - 1.1 - 0.16 * on, groundY + 3.6 + 0.16 * on], [sx + 92, py - 15.6, groundY - 11], 55, -3.5);
  // 绕着她转：朝向照她在哪个方位算，她从画面正中慢慢让到左边，一路都在画面里
  const at = lerpV(near.pos, far.pos, k), toFox = (p: V3) => Math.atan2(edgeSpot[1] - p[1], edgeSpot[0] - p[0]);
  const [from, to] = [near, far].map(({ pos, tgt }) => { const [x, y, z] = [tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]]; return { side: Math.atan2(y, x) - toFox(pos), up: z / Math.hypot(x, y) }; }) as [{ side: number; up: number }, { side: number; up: number }];
  const yaw = toFox(at) + lerp(from.side, to.side, k);
  return cam(at, [at[0] + 40 * Math.cos(yaw), at[1] + 40 * Math.sin(yaw), at[2] + 40 * lerp(from.up, to.up, k)], lerp(41, 55, k), -3.5 * k);
};
/** 4 从哪一列往东飞到哪一列 */
export const flight = { from: 110, to: 264 } as const;
/** 先在两边林子上头，再扎下去，在两面墙中间一直往前冲 */
const flightCam = (t: number): Cam => {
  const k = progress(t, shotFrom.flight, shotFrom.ages), dip = smoothstep01(progress(k, 0.16, 0.56)), x = lerp(flight.from, flight.to, k), y = py - gapAt(t) * 0.5, z = lerp(groundY + 28, -13, dip);
  return cam([x, y, z], [x + 100, y, z + lerp(-32, 1, dip)], lerp(60, 68, dip), -3.5);
};
/** 5 钉死在裂口里头：右边斜着一整面大墙，酒狐很小地站在墙顶上，左边是对面那堵，两面墙收到天边的雾里 */
const agesCam = cam([100, -160, -10], [30, -131, -14], 55, 1);

const lights = (t: number): FxLight[] => {
  const out: FxLight[] = [], line = lineGlow(t);
  // 出刀那两帧白线还没到，接着蓄势那盏灯，认得出脸。各段的灯是整场一起算的，两头都要卡，不然前几段的酒狐也被它照亮
  if (t >= cutIn && t < lineAt) out.push({ at: [sx + 1.6, py - 0.7, groundY + 1.2], color: '#cdbcff', intensity: 8, distance: 7, decay: 1.75 });
  // 白线照着人：出刀那一镜在她身后勾边，收刀那一镜在她身前。衰减 1.75 是 天光.tsx 的 actorDecay：地不吃这几盏，不会有一圈光斑
  if (line > 0 && t < shotFrom.pillar) out.push({ at: [sx - 1.5, py - 0.5, groundY + 2.2], color: '#cfe0ff', intensity: 34 * line, distance: 8, decay: 1.75 }, { at: [sx + 2.4, py - 1.9, groundY + 1.7], color: '#e6ecff', intensity: 11 * line, distance: 7, decay: 1.75 }, { at: [sx - 0.4, py, groundY + 0.5], color: '#9fbcff', intensity: 3.5 * line, distance: 6 });
  if (line > 0 && t >= backAt - 0.3 && t < shotFrom.sheathe) {
    out.push({ at: [herSpot[0] - 2.3, herSpot[1] - 0.6, herFeet + 1.6], color: '#dce8ff', intensity: 22 * line + 60 * engulfWidth(t), distance: 9, decay: 1.75 });
    // 翅膀几乎是黑的，天也是黑的：左右各一盏贴着翅膀照，骨架才认得出来
    if (t < swallowed) for (const s of [-1, 1]) out.push({ at: [herSpot[0] - 0.9, herSpot[1] + s * 1.9, herFeet + 2.2], color: '#e2d6ff', intensity: 46 * line, distance: 4.5, decay: 1.75 });
  }
  if (line > 0 && t >= shotFrom.sheathe && t < openAt) out.push({ at: [sx + 1.8, py - 0.7, groundY + 2], color: '#cfe0ff', intensity: 20 * line, distance: 8, decay: 1.75 }, { at: [sx + 0.1, py + 2.7, groundY + 1.9], color: '#c3cfff', intensity: 15, distance: 7, decay: 1.75 });
  // 裂开以后：底下的星光从裂口里托上来
  if (t >= openAt && t < shotFrom.flight) out.push({ at: [sx + 1.4, py - 2.4, groundY + 0.4], color: '#9fc0ff', intensity: 26 * Math.min(1, (t - openAt) * 6), distance: 9, decay: 1.75 });
  if (t >= shotFrom.ages && t < foxLeft) out.push({ at: [sx + 1.6, py - 1.6, groundY + 1.4], color: '#bcd2ff', intensity: 40, distance: 8, decay: 1.75 });
  return out;
};

export const worldCut: Act = {
  name: '世界斩', from: starts.worldCut, to: starts.end,
  fox: {
    at: foxAt,
    poses: [
      // 六帧从身后抽到头顶：再快就只看见结果，看不见刀走过来
      key(slashAt, coiled), key(slashAt + 0.04, drawn, 'in'), key(slashAt + 0.076, rising, 'linear'), key(slashAt + 0.108, skyward, 'linear'), key(slashAt + 0.22, poised, 'inOut'), key(shotFrom.pillar + 0.1, poised), key(b(34, 2), after),
      // 收刀：前面一寸寸推，最后一截停一口气，正好在第 36 小节第一拍推到底
      key(b(35), after), key(shotFrom.sheathe - 0.02, sheathing), key(openAt + 0.9, sheathing, 'hold'), key(b(37, 1), after), key(b(41), breathe('stare', 1)),
    ],
    faces: [{ t: b(33), face: 'fierce' }, { t: slashAt + 0.05, face: 'shout', sec: 0.04 }, { t: slashAt + 0.3, face: 'cold', sec: 0.16 }],
    // 收刀起腰上的刀和鞘归 世界斩-画面.tsx 画：这把刀比鞘直，插进去后半截会从鞘旁边穿出来，要在鞘口切掉
    gear: (t) => (t < shotFrom.sheathe ? { hold: 'R', weapon: 'infinity', sheaths: true } : { hold: 'none', weapon: 'infinity', sheaths: false }),
    // 出刀那几帧、收刀时手都要走在排好的线上，不加惯性
    inertia: (t) => (t < b(34) ? smoothstep01(progress(t, slashAt + 0.1, slashAt + 0.2)) : 1 - smoothstep01(progress(t, b(35), b(35, 1.5)))),
    yaw: () => -90,
  },
  her: {
    at: herAt, cuts: [slashAt], bars: [bar(33, 1, '开盘', 0.05)], moves: [{ t: slashAt, pose: 'free' }, { t: armorCut - 0.04, pose: 'free' }, { t: armorCut + 0.1, pose: unguarded, ease: 'snap' }],
    // 悬着的时候翅膀半张；护甲一掉全张开、发抖
    wings: [{ t: slashAt, pose: spread }, { t: armorCut - 0.04, pose: spread }, { t: armorCut + 0.14, pose: burst, ease: 'snap' }],
    faces: [{ t: slashAt, face: 'calm' }, { t: backAt - 0.1, face: 'down', sec: 0.05 }, { t: armorCut + 0.16, face: 'shock', sec: 0.08 }], gone: [[swallowed, starts.end + 1]],
  },
  shots: [
    { name: '7-01', from: cutIn, cam: (t) => { const k = easeOutCubic(progress(t, b(33), shotFrom.pillar)); return cam([sx + 3.0 + 0.3 * k, py - 1.0 - 0.1 * k, groundY + 0.82 + 0.06 * k], [sx + 0.2, py + 0.3, groundY + 1.68 + 0.1 * k], 50); } },
    { name: '7-02', from: shotFrom.pillar, cam: chainCam },
    { name: '7-03', from: shotFrom.sheathe, cam: splitCam },
    { name: '7-04', from: shotFrom.flight, cam: flightCam },
    { name: '7-05', from: shotFrom.ages, cam: () => agesCam },
  ],
  wind: (t) => (t < openAt ? [0, 0, 0] : t < shotFrom.ages ? [-8 - 1.5 * Math.sin(t * 9), 3.5 + Math.sin(t * 7), 1.6] : [-0.9, 1.6 + 0.5 * Math.sin(t * 1.3), 0.5]),
  // 刀光：一大道圆弧，从左腰底下撩过身前到头顶。弧头落在刀后头一点，不盖住刀，刀尖一直看得见
  ribbons: (t) => (t < slashAt || t > slashAt + 0.5 ? [] : cutArc({ sec: slashAt + 0.1, center: [sx + 0.35, py + 0.45, groundY + 1.3], from: [0.65, 0.57, -0.5], axis: [0.66, -0.75, 0], sweepDeg: 112, radius: 1.95, width: 0.2, hue: hues.blue, tail: hues.white, swing: 0.085, linger: 0.22, seed: 71 }, t)),
  // 裂开那一镜看的是天边，震屏的平移跟着看点的远近放大，照默认的给会让跟前的酒狐一帧横跳两三格，所以只留一点点
  impacts: [{ sec: pillarCut, strength: 0.03, durationSec: 0.5 }, { sec: openAt, strength: 0.05, durationSec: 1.3, freq: 15, translate: 0.006 }],
  lights,
  sounds: [
    { asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', 在: { sec: slashAt }, peakDb: -8, name: '出鞘', 速率: 1.9 }, ...swingWhoosh(slashAt + 0.06, { strength: 0.85, heavy: true, pitch: 'high', prefix: '出刀-', gainDb: -7 }),
    { asset: '音效/block.glass.break.2', 在: { sec: pillarCut }, peakDb: -8, name: '柱子裂', 速率: 0.55 }, { asset: '音效/block.amethyst_block.break.2', 在: { sec: pillarCut + 0.02 }, peakDb: -10, name: '柱子裂开' },
    { asset: '音效/诡厄巫法/goety.soul_explode.1', 在: { sec: pillarCut + 0.03 }, end: { sec: backAt }, fadeOutSec: 0.7, peakDb: -16, name: '紫线断' }, { asset: '音效/block.respawn_anchor.deplete.1', 在: { sec: pillarCut + 0.05 }, end: { sec: backAt + 0.3 }, fadeOutSec: 0.5, peakDb: -12, name: '紫线熄' },
    // 柱子一断，悬着的法术全灭；接着结界两半倒下、护甲裂开掉光，一样一声
    { asset: '音效/block.glass.break.1', 在: { sec: pillarCut + 0.1 }, peakDb: -14, name: '法术碎', 速率: 0.8 }, { asset: '音效/block.glass.break.3', 在: { sec: backAt - 0.3 }, peakDb: -13, name: '结界倒下', 速率: 0.6 }, { asset: '音效/entity.item.break', 在: { sec: armorCut }, peakDb: -9, name: '护甲裂开', 速率: 0.75 },
    { asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', 在: { sec: openAt }, peakDb: -9, name: '收刀', 速率: 1.6 },
    { asset: '音效/诡厄巫法/goety.thunder_strike_fast.1', 在: { sec: openAt }, peakDb: -8, name: '劈' }, { asset: '音效/entity.lightning_bolt.thunder.3', 在: { sec: openAt }, end: { sec: b(41) }, fadeOutSec: 0.8, peakDb: -11, name: '裂开的低频', 速率: 0.55 },
    { asset: '音效/诡厄巫法/goety.void_rift_open', 在: { sec: openAt }, end: { sec: b(41) }, fadeOutSec: 0.8, peakDb: -11, name: '裂口张开', 速率: 0.8 }, { asset: '音效/block.deepslate.break.1', 在: { sec: openAt + 0.05 }, peakDb: -12, name: '石头裂1', 速率: 0.5 }, { asset: '音效/block.deepslate.break.3', 在: { sec: openAt + 0.22 }, peakDb: -12, name: '石头裂2', 速率: 0.45 },
    // 歌淡出去，底下的岩浆才听得见
    { asset: '音效/block.lava.ambient', 在: { sec: b(39, 3) }, end: { sec: b(41) }, fadeOutSec: 0.6, peakDb: -20, name: '断口底下的岩浆' },
  ],
};
