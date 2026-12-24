// 6 蓄势（第 31～33 小节），三镜。1 亚波伦先看见那把带鞘的刀，再低头看自己脚底下，明白过来才吓得蹦起来：这一刀够得着柱子。2 她把会的全倒出来，结界也套回身上；酒狐握着鞘侧步让过去，一沉到底；第 32 小节第一拍歌抽空，全场停在半空，只有镜头还在走，一直推到酒狐睁开眼。3 左手拇指推开镡，缝里漏出星光，停住等重拍。
// 刀一直插在鞘里，第一次出鞘就是第 33 小节第一拍（用户 12-24 定），归 世界斩.ts。机位在 蓄势-机位.ts；漫天的法术在 蓄势-法术阵项.ts，擦身而过的两块陨石在 蓄势-落石.ts；腰上的刀和漏出来的光在 蓄势-腰刀.tsx；花瓣、压黑在 蓄势-画面.tsx。纯数据、纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInQuad, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { herPoses, stance } from '../../../角色/亚波伦招式.ts';
import { herFaces } from '../../../角色/亚波伦表情.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxPoses, foxStand, type Arm, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { b, onGround, slashSpot, starts, toBrace, toCut } from './交接.ts';
import { flowing, key, poseFlow, progress } from './小工具.ts';
import type { Act, SceneSound } from './类型.ts';
import { brake } from './蓄势-法术阵项.ts';
import { missLights, misses } from './蓄势-落石.ts';
import { lookCam, near, passCam, shotFrom, stopAt, thumbCam } from './蓄势-机位.ts';

// ── 推镡 ──
/** 左手拇指顶开刀镡：第 32 小节第四拍 */
export const thumbAt = b(32, 3);
/** 镡离鞘口几像素（刀自己的像素）：只开一条缝，露出来的是光，不是刀 */
export const gapAt = (t: number): number => 1.7 * easeOutCubic(progress(t, thumbAt, thumbAt + 0.06));
/** 缝里漏出来的星光几成：迸开那一下最亮，落回来稳住，最后几帧又涨到顶 */
export const starLeak = (t: number): number => (t < thumbAt ? 0 : 0.62 * easeOutCubic(progress(t, thumbAt, thumbAt + 0.05)) + 0.38 * Math.exp(-(t - thumbAt) / 0.08) * progress(t, thumbAt, thumbAt + 0.03) + 0.38 * easeInQuad(progress(t, b(32, 3.6), toCut.t)));
/** 刀上那圈符文亮几成：她看过来那一下亮一亮，推开镡再亮起来 */
export const runeLit = (t: number): number => (t < shotFrom.thumb ? 0.3 : 0.08) + 0.5 * Math.exp(-(((t - b(31, 0.28)) / 0.09) ** 2)) + 0.2 * easeOutCubic(progress(t, thumbAt, thumbAt + 0.12));

// ── 酒狐 ──
/** 右手虚握着柄、左手攥着鞘口后面一截：两条胳膊的角度照骨骼正解解的，手心离柄、离鞘都在一毫米里，身子怎么拧都不滑开 */
const onHilt: Arm = [-25.9, 72.5, -2, 74.6], gripSheath: Arm = [51.7, 5, 1, 39.5];
/** 接刀末尾的样子：刀刚别进腰里，左手还扶着鞘 */
const belted: FoxPose = foxStand(17.5, [4.2, 1.6], [-3.6, 2], { bend: 2, twist: 17, head: [-2, -15, 0], armR: [-4, 0, 18, 14], armL: [54, 5.3, 1, 44.5] });
/** 右手按上柄，膝盖松下来 */
const ready: FoxPose = foxStand(16.2, [5.2, 1.5], [-5.4, 1.9], { pitch: -7, bend: 10, twist: 20, head: [8, -19, 0], armR: onHilt, armL: gripSheath });
/** 往左手边让：右脚一蹬、斜着身子滑出去、左脚踩住 */
const push: FoxPose = foxStand(14.6, [4.6, 1.2], [-4.6, 3], { pitch: -10, bend: 14, twist: 20, lean: -7, head: [14, -18, 5], armR: onHilt, armL: gripSheath });
const aside: FoxPose = foxStand(14.8, [2, -2.6], [-3.2, 5.6], { pitch: -10, bend: 14, twist: 24, lean: -10, head: [12, -23, 8], armR: onHilt, armL: gripSheath, ears: 0.5 });
const planted: FoxPose = foxStand(13.8, [4.6, 2.6], [-6.4, 4.4], { pitch: -14, bend: 19, twist: 25, lean: 5, head: [24, -27, -3], armR: onHilt, armL: gripSheath, ears: 0.3 });
/** 居合的弓步：前腿深弯、后腿蹬直，脸冲着正东 */
const lunge: FoxPose = foxStand(13.3, [7.7, 0.7], [-13.7, 1.7], { ...foxPoses.iai, pitch: -26, bend: 28, twist: 26, head: [55, -43, 0], armR: onHilt, armL: gripSheath });
/** 沉到底：比定住时再低一点，头埋着 */
const sunk: FoxPose = foxStand(12.5, [8.6, 0.9], [-13.2, 2.2], { ...lunge, pitch: -28, bend: 31, head: [44, -42, 0], ears: 0.6 });
/** 出刀前压到最低的那一下：拇指已经把镡顶开，右手跟着往前。世界斩从这个姿势甩出去 */
export const coiled: FoxPose = { ...lunge, armR: [-34.6, 59.4, 1.1, 73.2] };
/** 推镡那一下左手顺着鞘往前一顶（手心挪三厘米半），再慢慢松回来 */
const shoved: FoxPose = { ...coiled, armL: [57.7, 5, 1.6, 56.5] }, eased: FoxPose = { ...coiled, armL: [54.7, 5, 1.3, 48] };
/** 全场都停了，只有酒狐还在喘气：很慢的一起一伏 */
const alive = (t: number): number => Math.sin((t - stopAt) * 4.6) * smoothstep01(progress(t, stopAt - 0.1, stopAt + 0.2));
const breathing = (pose: FoxPose, t: number, amount = 1): FoxPose => { const k = amount * alive(t); return { ...pose, bend: pose.bend + 0.7 * k, head: [pose.head[0] - 0.4 * k, pose.head[1], pose.head[2]] }; };
/** 段内第几帧 → 秒 */
const frame = (n: number) => b(31) + n / 60;
/** 头埋下去，镜头推到跟前时抬起来 */
const bowed: FoxPose = { ...lunge, head: [45, -42, 0] };
const moving = poseFlow([
  [frame(0), belted], [frame(20), belted], [frame(40), ready], [frame(53), ready], [frame(59), push], [frame(65), aside], [frame(72), planted], [frame(81), planted], [frame(90), sunk], [frame(100), bowed],
  [frame(122), bowed], [frame(138), lunge], [frame(153), lunge],
]);
const foxPose = (t: number): FoxPose => breathing(t < frame(153) ? moving(t) : lunge, t);
/** 往北让出去多远、再滑回来 */
const north = flowing([[frame(56), 0], [frame(67), 0.86], [frame(76), 0.86], [frame(90), 0]], 0.03), east = flowing([[frame(56), 0], [frame(67), 0.16], [frame(76), 0.16], [frame(90), 0]], 0.03);
const foxAt = (t: number): V3 => { const [x, y, z] = onGround(slashSpot); return [x + east(t), y + north(t), z]; };

// ── 她 ──
/** 明白过来的那一刻：两脚头一回离地 */
export const startleAt = b(31, 1.3);
/** 蹦起来又快又急，到顶顿一下，接着一路往上退；全场停住时正好到 3.4 格 */
const rise = flowing([[startleAt, 0], [startleAt + 0.1, 1.15], [startleAt + 0.2, 1.9], [startleAt + 0.32, 2.25], [startleAt + 0.5, 2.3], [stopAt - 0.06, 3.38], [stopAt + 0.02, toCut.her[2]], [toCut.t, toCut.her[2]]], 0.03);
/** 先往后一缩，再慢慢回到柱子正上方：她得守着那儿 */
const shrink = flowing([[startleAt, 0], [startleAt + 0.14, 0.42], [startleAt + 0.34, 0.55], [stopAt - 0.1, 0], [stopAt + 0.3, 0]], 0.05);
const herAt = (t: number): V3 => { const [x, y, z] = onGround(toBrace.her); return [x + shrink(t), y, z + rise(t)]; };
/** 身子往前探一点，歪着头看那把刀 */
const eyeing = stance({ torso: { bend: 7, turn: -5 }, look: [-3, -7, 7], hand: [0.47, 0.06, 1.05], axis: [0.34, 0.24, 0.91], left: [-0.34, 0.06, 1.0], elbowL: [-0.9, -0.5, -0.5], wings: 'half' });
/** 低头瞅自己脚底下：抬起一只靴子，往底下看 */
const peeking = stance({ torso: { bend: 15, turn: 4, side: 2 }, look: [4, -40, -3], hand: [0.52, 0.02, 1.12], axis: [0.46, 0.05, 0.89], left: [-0.46, 0.02, 1.1], elbowL: [-0.9, -0.6, -0.4], legs: [22, 40, 0, 0], wings: 'half' });
/** 被自己吓着：两条胳膊往外甩开，不挡脸，腿蜷起来，翅膀全炸开 */
const flung = stance({ torso: { bend: -16, turn: 8, side: 5 }, look: [0, 0], hand: [0.6, 0.16, 1.3], axis: [0.72, 0.3, 0.62], slide: 0.4, left: [-0.68, 0.02, 1.3], elbow: [0.4, -0.6, -0.8], elbowL: [-0.2, -0.8, -0.6], legs: [40, 56, 16, 62], tilt: [-8, 0], wings: 'flare' });
/** 靴子上的紫纹：她低头看的时候亮起来，蹦起来以后跟着脚底那条线亮着 */
export const herBoots = (t: number) => (t < b(31, 0.5) || t >= starts.worldCut ? 0 : 0.75 * smoothstep01(progress(t, b(31, 0.6), b(31, 0.95))));
/** 从柱子连到她脚底的那条紫线：一直在地底下，她一离地就露出来 */
export const tether = (t: number) => (t < startleAt || t >= starts.worldCut ? 0 : 0.8 * smoothstep01(progress(t, startleAt, startleAt + 0.12)));

// ── 光 ──
/** 法术的光从正面照着酒狐：越近越亮，几种颜色抢着闪；一停就暗下来 */
const flicker = (t: number, k: number) => 0.72 + 0.28 * Math.sin(t * 47 * k + k * 5) * Math.sin(t * 31 * k);
const muzzleColors = ['#ff9a3c', '#b45cff', '#66e6ff', '#ffd45a', '#ff5a4a', '#7fb0ff'] as const;
/** 她身边一发一发出手的光，抢着映在她身上 */
const muzzle = (t: number): FxLight[] => {
  const beat = (Math.min(t, stopAt) - b(31, 1.8)) / 0.07, i = Math.floor(beat), pulse = 0.45 + 0.55 * Math.exp(-(beat - i) * 1.6), left = t < stopAt ? 1 : 0.5, [x, y, z] = herAt(t);
  return ([[0, 0.9, 1.9], [3, -0.9, 0.9]] as const).map(([k, n, up]) => new Lamp([x - 1.25, y + n, z + up], muzzleColors[(i + k) % muzzleColors.length]!, 22 * pulse * left, 7));
};
const lights = (t: number): FxLight[] => {
  if (t < b(31) || t >= toCut.t) return [];
  const out: FxLight[] = [];
  if (t < shotFrom.pour) {
    // 她脸上、靴子上各一盏：长焦里要看得清她在看哪
    const [x, y, z] = herAt(t);
    out.push(new Lamp([x - 2, y + 0.9, z + 1.9], '#ffe2d0', 24, 5), new Lamp([x + 1.3, y - 1.1, z + 2.3], '#b7a4ff', 20, 4.5), new Lamp([x - 0.7, y, z + 0.3], '#a24dff', 9 * herBoots(t), 2.8));
  }
  if (t > b(31, 1.8) && t < stopAt + 0.3) out.push(...muzzle(t));
  if (t >= shotFrom.pour) {
    const rush = smoothstep01(progress(t, b(31, 2.2), stopAt)), left = t < stopAt ? 1 : 0.16 + 0.84 * Math.exp(-(t - stopAt) / 0.05), clock = Math.min(t, stopAt);
    out.push(new Lamp(near(3.4 - 1.3 * rush, 1.4, 1.9), '#ff9a4a', 34 * rush * left * flicker(clock, 1), 4.5), new Lamp(near(3.2 - 1.2 * rush, -1.6, 1.7), '#8fb4ff', 30 * rush * left * flicker(clock, 0.8), 4.5), ...missLights(spellSec(t)));
  }
  // 停住以后只剩一点冷光从正前方照着酒狐的脸，睁眼那一下亮一亮
  if (t >= stopAt && t < shotFrom.thumb) out.push(new Lamp(near(1.75, 0.75, 1.3), '#cfe0ff', (6 + 3 * Math.exp(-(((t - eyesOpenAt - 0.06) / 0.1) ** 2))) * smoothstep01(progress(t, stopAt + 0.1, stopAt + 0.45)), 3.2));
  const leak = starLeak(t);
  // 推镡那一镜：左前方一盏淡淡的冷光，认得出手和鞘口；镡一开，光从缝里往上打到手和下巴上
  if (t >= shotFrom.thumb) out.push(new Lamp(near(0.35, 1.25, 1.05), '#d6e0ff', 3.4, 3));
  if (leak > 0.01) out.push(new Lamp(near(-0.04, 0.4, 0.72), '#bcd0ff', 3.6 * leak, 2), new Lamp(near(0.42, 0.42, 0.74), '#a9c2ff', 3 * leak, 1.4));
  return out;
};
/** 她背后垫一团光：夹在漫天法术中间也一眼找得到她 */
const glows = (t: number): GlowItem[] => {
  if (t < shotFrom.pour || t >= stopAt + 0.3) return [];
  const [x, y, z] = herAt(t), at: V3 = [x + 1.2, y, z + 1.1];
  return [new Glow(at, undefined, 2.7, [1, 0.36, 0.2], 0.5, 0.15), new Glow(at, undefined, 1.35, [1, 0.8, 0.62], 0.45, 0.3)];
};
/** 睁眼 */
export const eyesOpenAt = b(32, 1.2);

/** 压过来的浪推着风走，从正东迎面吹，花瓣拉成一道道；一停就没 */
const front = (t: number) => lerp(3, 26, smoothstep01(progress(t, b(31, 2), b(31, 3.4))));
const wind = (t: number): V3 => (t >= stopAt ? [0, 0, 0] : t < shotFrom.pour ? [-0.8, 0.5, 0] : [-front(t), 0.8 * Math.sin(t * 17), 1]);
/** 酒狐的头发、尾巴：第 1 镜往右手边吹，让出腰上的刀；后面吃浪里的风。停拍前那股风把垂在胸前的长发往后、往右手边掀开，时间一停就停在那儿，推镡那一镜才看得见左手 */
const hairWind = (t: number): V3 => { if (t < shotFrom.pour) return [-2, -7, 1]; const aside = smoothstep01((t - b(31, 3.05)) / 0.16); return [-front(t), lerp(-4, -9, aside), lerp(3, 7, aside)]; };

// ── 声音 ──
// 前两拍安静，只有她自己的一点动静；倾泻时一层叠一层往上堆，第 32 小节第一拍全断；抽空那一小节歌没有鼓，只剩心跳、刀鸣和推镡。响度是 Agent 取的，都压在歌（−16 LUFS）底下，用户没听过。
const one = (asset: string, sec: number, peakDb: number, name: string, o: Partial<SceneSound> = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `蓄势${name}`, ...o });
/** 停拍以前起的，到那一刻收干净 */
const cutOff = { end: { sec: stopAt + 0.02 }, fadeOutSec: 0.05 } as const;
/** 几十发里挑十来样出声：错开出手，火、电、冰、水、魂各有各的音色 */
const launches = [
  ['entity.wither.shoot', 1.85, -20], ['诡厄巫法/goety.shock_cast.2', 2, -20], ['entity.ghast.shoot', 2.15, -21], ['诡厄巫法/goety.corrupt_beam_start.1', 2.3, -20], ['诡厄巫法/goety.fire_breath_start', 2.45, -20],
  ['诡厄巫法/goety.water_jet', 2.6, -21], ['诡厄巫法/goety.ice_spike_cast', 2.75, -19], ['诡厄巫法/goety.trident_storm_pre.1', 2.9, -20], ['entity.evoker_fangs.attack', 3.05, -19], ['诡厄巫法/goety.thunderbolt.1', 3.2, -20], ['诡厄巫法/goety.soul_bolt_cast', 3.35, -20], ['诡厄巫法/goety.thunderbolt.3', 3.6, -19],
] as const;
const sounds: readonly SceneSound[] = [
  one('block.amethyst_block.hit.5', b(31, 0.24), -22, '刀上一亮', { 速率: 0.8 }), one('entity.warden.heartbeat.1', b(31, 0.9), -17, '她低头', { 速率: 1.1 }),
  one('entity.ender_dragon.flap.3', startleAt + 0.02, -14, '她蹦起来', { 速率: 1.35, ...cutOff }),
  ...launches.map(([asset, beat, db], i) => one(asset, b(31, beat), db, `出手${i}`, cutOff)),
  one('诡厄巫法/goety.rumble.2', b(31, 1.9), -20, '轰响一', { 速率: 1.15, ...cutOff }), one('诡厄巫法/goety.rumble.3', b(31, 2.5), -19, '轰响二', cutOff), one('诡厄巫法/goety.rumble.1', b(31, 3), -16, '轰响三', { 速率: 0.85, ...cutOff }),
  ...misses.flatMap(({ pass, hit }, i) => [one('efn.whoosh_light_2', pass - 0.06, -14 + i, `擦过${i}`, { 速率: 0.8 - 0.12 * i, ...cutOff }), one('epicfight.sfx.slam_light', hit, -12 + i, `砸地${i}`, { 速率: 0.95 - 0.12 * i, ...cutOff })]),
  // 越逼越近的风和一口憋上来的长音，正好在停拍那一刻到顶
  one('诡厄巫法/goety.wind_blast.1', stopAt - 0.8, -16, '浪头的风', cutOff), one('entity.warden.sonic_charge.1', stopAt - 0.85, -16, '憋气', cutOff),
  one('block.amethyst_block.hit.1', b(32, 0.3), -27, '刀鸣', { 速率: 0.5 }), one('block.amethyst_block.hit.8', eyesOpenAt, -23, '睁眼', { 速率: 1.3 }),
  ...[1, 2].map((beat, i) => one(`entity.warden.heartbeat.${i + 2}`, b(32, beat), -18 + 1.5 * i, `心跳${beat}`, { 速率: 0.95, end: { sec: toCut.t }, fadeOutSec: 0.05 })),
  one('block.lever.click', thumbAt - 0.01, -15, '推镡', { 速率: 1.3 }), one('block.chain.hit.2', thumbAt, -16, '镡响', { 速率: 1.35 }), one('block.amethyst_block.hit.3', thumbAt + 0.01, -19, '缝里漏光', { 速率: 1.25 }),
  one('诡厄巫法/goety.void_prepare_spell.3', thumbAt + 0.04, -24, '光往外涨', { 速率: 1.2, end: { sec: toCut.t }, fadeOutSec: 0.04 }),
];

export const brace: Act = {
  name: '蓄势', from: starts.brace, to: starts.worldCut,
  fox: {
    at: foxAt,
    poses: [key(b(31), foxPose), key(thumbAt, foxPose), key(thumbAt + 0.06, shoved, 'out'), key(thumbAt + 0.24, eased), key(toCut.t, coiled)],
    faces: [
      { t: b(31), face: 'focus' }, { t: frame(80), face: { ...foxFaces.closed, shade: 0.5, steady: true }, sec: 0.12 },
      { t: eyesOpenAt, face: { ...foxFaces.cold, lidR: 0.22, lidL: 0.22, glow: 1 }, sec: 0.12 },
    ],
    gear: () => ({ hold: 'none', weapon: 'infinity', sheaths: false }),
    yaw: () => -90,
    // 两只手一直按在刀和鞘上，自动加的那点甩会让手滑开
    inertia: () => 0,
  },
  her: {
    at: herAt, bars: [{ start: b(31), dest: b(31) + 0.1, pose: '站立' }, { start: startleAt, dest: startleAt + 0.25, pose: '悬停' }],
    moves: [
      { t: b(31), pose: 'free' }, { t: b(31, 0.32), pose: eyeing, ease: 'out' }, { t: b(31, 0.56), pose: eyeing }, { t: b(31, 0.9), pose: peeking }, { t: startleAt - 0.02, pose: peeking },
      { t: startleAt + 0.1, pose: flung, ease: 'snap' }, { t: b(31, 1.85), pose: flung }, { t: b(31, 2.15), pose: 'spread', ease: 'out' },
      // 往前推这一下不写招式名：按名字自动配的声音有尾巴，会拖进停拍以后的安静里，换成下面自己收口的
      { t: b(31, 2.6), pose: 'spread' }, { t: b(31, 3.1), pose: herPoses.pushWind }, { t: b(31, 3.55), pose: herPoses.push }, { t: toCut.t, pose: herPoses.push },
    ],
    faces: [
      { t: b(31), face: 'calm' }, { t: b(31, 0.22), face: { ...herFaces.calm, lid: 0.06, look: [-0.2, -0.35], slant: 3, blink: false }, sec: 0.08 }, { t: b(31, 0.62), face: { ...herFaces.down, lid: 0.2, blink: false }, sec: 0.1 },
      { t: startleAt - 0.03, face: 'shock', sec: 0.05 },
    ],
  },
  shots: [
    { name: '6-01', from: shotFrom.look, cam: (t) => lookCam(smoothstep01(progress(t, startleAt - 0.04, startleAt + 0.24)), progress(t, shotFrom.look, shotFrom.pour)) },
    { name: '6-02', from: shotFrom.pour, cam: passCam },
    { name: '6-03', from: shotFrom.thumb, cam: (t) => thumbCam(progress(t, shotFrom.thumb, toCut.t)) },
  ],
  // 倾泻时一下比一下晃得厉害，到停拍那一刻正好晃完，之后一丝不动；推镡那一下轻轻一磕
  impacts: [
    ...misses.map(({ hit }, i) => ({ sec: hit, strength: 0.014 + 0.006 * i, durationSec: Math.min(0.3, stopAt - hit), freq: 26 })),
    { sec: b(31, 3.1), strength: 0.012, durationSec: stopAt - b(31, 3.1), freq: 26 }, { sec: thumbAt, strength: 0.004, durationSec: 0.12 },
  ],
  // maxScreen 99.5 等于不封顶。前后几段的冲击都带这一项，这里也给齐：一样的对象有的带小数、有的没有，渲染页的 V8 容易崩（见 冲击扭曲状态.ts 的 ShockLens）
  shocks: [{ at: near(0, 0, 1.4), sec: stopAt, radius: 9, implode: true, strength: 0.6, ringSec: 0.9, maxScreen: 99.5 }],
  gusts: misses.map(({ hit, at }) => ({ sec: hit, at, radius: 6, power: 1, kind: 'ring' as const })),
  glows,
  lights,
  // 结界从外面一大圈「啪」地套回身上，收紧到三格；停拍时跟着暗下去；重拍那一刀劈过来，它齐着刀口断成两半
  cageMoves: [{ t: b(31, 2), act: 'wear', from: 9.5, size: 3, bright: 0.85 }, { t: stopAt, act: 'dim', bright: 0.4, sec: 0.2 }, { t: toCut.t, act: 'split', normal: [0, 1, 0] }],
  wind,
  hairWind,
  sounds,
};

/** 没主的东西（花瓣、头发、结界、流光、飞着的石头）走的钟：抽空那一小节慢到几乎停住，重拍一到接着走 */
const crawl = 0.035, silence = toCut.t - stopAt;
export const spellSec = (t: number): number => {
  const held = (u: number) => stopAt + brake * (1 - Math.exp(-u / brake)) + crawl * u;
  return t <= stopAt ? t : t < toCut.t ? held(t - stopAt) : held(silence) + (t - toCut.t);
};
