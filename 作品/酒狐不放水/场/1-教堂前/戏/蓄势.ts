// 6 蓄势（第 31～33 小节）：她第一次怕了，往后窜，把会的全倒出来铺满半边天；酒狐不看，收刀入鞘，压低身子。第 32 小节第一拍歌抽空，法术全停在半空，只剩手、眼睛、鞘口漏出来的星光和越转越快的符文环，末了拇指顶开刀镡。第 33 小节第一拍出刀归 世界斩.ts。
// 漫天的法术哪一发停在哪在 蓄势-法术阵项.ts，画在 蓄势-法术阵.tsx、蓄势-起手阵.tsx；腰上的刀、星光、符文环在 蓄势-腰刀.tsx；花瓣、压黑在 蓄势-画面.tsx。纯数据、纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, easeInQuad, easeOutCubic, lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { vMad } from '@库/特效/向量.ts';
import { herPoses, stance } from '../../../角色/亚波伦招式.ts';
import { foxFaces } from '../../../角色/酒狐表情.ts';
import { foxPoses, foxStand, type Arm, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { cutArc, hues } from '../../../特效/斩光.ts';
import { moveTrack } from '../轨.ts';
import { b, starts, toBrace, toCut } from './交接.ts';
import { cam, key, lift, progress } from './小工具.ts';
import type { Act, SceneSound } from './类型.ts';
import { brake, near, stopAt, wallCam } from './蓄势-法术阵项.ts';

// ── 收刀、推镡 ──
/** 刀镡磕上鞘口的那一声 */
export const clickAt = b(31, 3);
/** 抽空那一小节一镜一镜往里切的时刻：鼻尖前的剑、握着柄的手和符文环、眼睛、拇指推镡，最后退回全身的剪影 */
export const closeUps = { nose: b(32, 0.9), ring: b(32, 1.5), eyes: b(32, 2.1), thumb: b(32, 2.7), figure: b(32, 3.35) } as const;
/** 拇指顶开刀镡 */
export const thumbAt = b(32, 3);
/** 切到她腰边看收刀的那一刻：从这里起刀归鞘管，画在 蓄势-腰刀.tsx */
export const sheathFrom = b(31, 2.1);
/** 切到她正面：合眼、镡磕上鞘口、往下一沉，随后退到大全景看那道浪压到头顶 */
const sinkFrom = b(31, 2.85), waveFrom = b(31, 3.5);
/** 刀还露在鞘外几像素（刀自己的像素）：收进去越来越快，最后被拇指顶开两像素 */
export const bladeOut = (t: number): number => (t < clickAt ? 7 * (1 - easeInQuad(progress(t, sheathFrom - 0.12, clickAt))) : 2 * easeOutCubic(progress(t, thumbAt, thumbAt + 0.07)));
/** 右手握着柄，沿鞘的方向拉出 0、1、2……7 像素时右臂的四个角，照骨骼正解一格格解的 */
const drawnArms: readonly Arm[] = [[-29.7, 72.9, 2.1, 74.7], [-26.9, 65.4, -3.3, 75.1], [-29.1, 58.4, -5.4, 73.2], [-30.3, 51.1, -11, 68.9], [-36.1, 44.9, -13.6, 61.9], [-36.2, 35.6, -29.1, 51.8], [-47, 30.4, -33.7, 36.1], [-64.1, 25.5, -40.1, 8.4]];
const holding = (pose: FoxPose, out: number): FoxPose => {
  const x = clamp(out, 0, drawnArms.length - 1), i = Math.min(drawnArms.length - 2, Math.floor(x)), [p, q] = [drawnArms[i]!, drawnArms[i + 1]!];
  return { ...pose, armR: [0, 1, 2, 3].map((k) => lerp(p[k]!, q[k]!, x - i)) as unknown as Arm };
};
/** 左手攥着鞘口后面一截，给鞘口、刀镡让出地方 */
const gripSheath: Arm = [51.7, 5, 1, 39.5];
/** 站着收刀：侧身，低头看着鞘口 */
const noto: FoxPose = { ...foxPoses.noto, bend: 8, twist: 34, head: [-16, -24, 0], armL: gripSheath, legR: [12, 10, 7], legL: [-14, 10, 7] };
/** 刀往右下一甩：预备、收势 */
const flickWind: FoxPose = { ...foxPoses.guard, bend: -4, twist: 12, head: [2, -10, 0], armR: [-112, 24, 8, 58], armL: [16, 0, -18, 24], legR: [12, 12, 8], legL: [-14, 12, 8], aimR: [-0.34, 0.2, 0.92, 0.3, 0.9, 0] };
const flick: FoxPose = { ...foxPoses.guard, pitch: -4, bend: 8, twist: -30, head: [4, 28, 0], armR: [-14, -8, 52, 4], armL: [20, 0, -24, 20], legR: [22, 20, 10], legL: [-24, 14, 10], aimR: [0.78, 0.3, -0.55, 0.3, -0.85, -0.2] };
/** 居合的弓步：前腿深弯、后腿蹬直，脸冲着正东；右臂的四个角照骨骼正解解出来（手离柄在一毫米里） */
const lunge: FoxPose = foxStand(13.3, [7.7, 0.7], [-13.7, 1.7], { ...foxPoses.iai, pitch: -26, bend: 28, twist: 26, head: [55, -43, 0], armR: [-25.9, 72.5, -2, 74.6], armL: gripSheath });
/** 出刀前压到最低的那一下：拇指已经把镡顶开一截，右手跟着往前。世界斩从这个姿势甩出去 */
export const coiled: FoxPose = { ...lunge, armR: [-34.6, 59.4, 1.1, 73.2] };

// ── 柄上的符文环 ──
const silence = toCut.t - stopAt;
/** 转到几弧度：抽空那一小节别的都停了，只有它越转越快 */
export const runeTurn = (t: number): number => { const u = clamp(t - stopAt, -2, silence); return u <= 0 ? 0.6 * u : 0.6 * u + (12 * u ** 3) / (3 * silence ** 2); };
/** 四圈符文从里到外几时咬正：握着柄的那一镜里连咬三圈，最外一大圈留给最后一镜 */
export const runeLocks = [b(32, 1.68), b(32, 1.84), b(32, 2), b(32, 3.5)] as const;
/** 亮几成 */
export const runeLit = (t: number): number => lerp(0.3, 1, smoothstep01((t - stopAt - 0.1) / (silence - 0.35)));
/** 鞘口漏出来的星光几成：抽空以后慢慢渗出来，推镡那一下迸开，最后几帧亮到顶 */
export const starLeak = (t: number): number => (t < stopAt ? 0 : 0.34 * smoothstep01((t - stopAt - 0.05) / (silence * 0.7)) + (t < thumbAt ? 0 : 0.36 * easeOutCubic(progress(t, thumbAt, thumbAt + 0.07)) + 0.5 * easeInQuad(progress(t, b(32, 3.65), toCut.t))));

// ── 走位 ──
/** 离了她的镜头，悄悄挪回交接的位置 */
const herBack = b(32, 1.2);
/** 头一回往后退：先吓得一把窜出去（往东、往上几格），一边倒法术一边还在退 */
const bolt: V3 = [3.8, 0, 0.9], [hx, hy, hz] = toBrace.her;
/** 窜到几成：从不动起步，几帧里加到最快，再越飞越慢。演出系统照她的加速度算后仰，起步要是一帧就到全速，身子会一帧仰、一帧直 */
const bolted = (t: number) => smootherstep01(1 - (1 - progress(t, b(31, 0.16), b(31, 0.98))) ** 2);
const backing = moveTrack(lift([
  { t: b(31, 0.85), p: [hx + bolt[0], hy + bolt[1], hz + bolt[2]] },
  { t: stopAt, p: [hx + 6, hy, 5], ease: 'smooth' },
  { t: herBack, p: toCut.her, cut: true },
  { t: toCut.t, p: toCut.her },
]));
const herAt = (t: number): V3 => vMad(backing(t), bolt, bolted(t) - 1);
const foxAt = moveTrack(lift([{ t: toBrace.t, p: toBrace.fox }, { t: toCut.t, p: toCut.fox }]));
/** 被掀得往后飞：两条胳膊往外甩开，不挡脸，蛛腿全炸开 */
const flung = { ...stance({ torso: { bend: -16, turn: 8, side: 5 }, look: [0, 0], hand: [0.6, 0.16, 1.3], axis: [0.72, 0.3, 0.62], slide: 0.4, left: [-0.68, 0.02, 1.3], elbow: [0.4, -0.6, -0.8], elbowL: [-0.2, -0.8, -0.6], legs: [36, 30, 14, 44], tilt: [-8, 0] }), limbs: herPoses.startle.limbs };

// ── 光 ──
/** 法术的光从正面照着她：越近越亮，几种颜色抢着闪；一停就灭，只剩鞘口的冷光 */
const flicker = (t: number, k: number) => 0.72 + 0.28 * Math.sin(t * 47 * k + k * 5) * Math.sin(t * 31 * k);
const muzzleColors = ['#ff9a3c', '#b45cff', '#66e6ff', '#ffd45a', '#ff5a4a', '#7fb0ff'] as const;
const muzzle = (t: number): FxLight[] => {
  const beat = (Math.min(t, stopAt) - b(31, 0.5)) / 0.07, i = Math.floor(beat), pulse = 0.45 + 0.55 * Math.exp(-(beat - i) * 1.6), fade = t < stopAt ? 1 : 0.5, [x, y, z] = herAt(t);
  return ([[0, 0.9, 1.9], [3, -0.9, 0.9]] as const).map(([k, n, up]) => ({ at: [x - 1.25, y + n, z + up] as V3, color: muzzleColors[(i + k) % muzzleColors.length]!, intensity: 22 * pulse * fade, distance: 7 }));
};
const lights = (t: number): FxLight[] => {
  if (t < b(31) || t >= toCut.t) return [];
  const rush = smoothstep01((t - b(31, 0.8)) / (stopAt - b(31, 0.8))), left = t < stopAt ? 1 : Math.exp(-(t - stopAt) / 0.05), leak = starLeak(t), sweep = progress(t, closeUps.eyes, closeUps.thumb);
  return [
    ...(left > 0.01 ? [
      { at: near(3.4 - 1.3 * rush, -1.4, 1.9), color: '#ff9a4a', intensity: 40 * rush * left * flicker(t, 1), distance: 4 },
      { at: near(3.2 - 1.2 * rush, 1.6, 1.7), color: '#8fb4ff', intensity: 32 * rush * left * flicker(t, 0.8), distance: 4 },
      { at: near(1.6 - 0.4 * rush, 0.3, 3.3), color: '#c66bff', intensity: 28 * rush * left * flicker(t, 1.3), distance: 3.6 },
      // 砸在她身后的那些，一下一下从背后勾亮她的边
      { at: near(-2.8, -0.9 + 1.6 * Math.sin(Math.floor(t * 14) * 2.4), 0.9), color: muzzleColors[Math.floor(t * 14) % muzzleColors.length]!, intensity: 34 * smoothstep01((t - b(31, 1.9)) / 0.1) * (1 - smoothstep01((t - b(31, 3.4)) / 0.15)) * Math.exp(-((t * 14) % 1) * 1.8), distance: 8 },
    ] : []),
    // 她那边：一发一发出手的光抢着映在她身上
    ...(t > b(31, 0.5) && t < closeUps.nose ? muzzle(t) : []),
    // 大全景定住以后，冷光从镜头这边勾着她：天那么大，得找得到人
    ...(t >= stopAt && t < closeUps.nose ? ([[-1, -1.4, 1.5, '#cfe0ff', 24], [1.3, -0.9, 1.3, '#8ff0ea', 7]] as const).map(([e, n, up, color, intensity]) => ({ at: near(e, n, up), color, intensity: intensity * smoothstep01((t - stopAt - 0.04) / 0.2), distance: 3 })) : []),
    // 剑身上的青光映着她的脸；眼睛那一镜，符文环的光从下往上扫过去
    ...(t >= closeUps.nose && t < closeUps.ring ? [{ at: near(1, -0.35, 1.12), color: '#8ff0ea', intensity: 0.9, distance: 2.4 }] : []),
    ...(t >= closeUps.eyes && t < closeUps.thumb ? [{ at: near(1.05, lerp(0.95, -0.35, sweep), lerp(0.7, 1.25, sweep)), color: '#c6d6ff', intensity: 0.75 + 0.35 * Math.sin(Math.PI * sweep), distance: 2.2 }] : []),
    ...(leak > 0.01 ? [{ at: near(-0.1, 0.4, 0.82), color: '#bcd0ff', intensity: (t < closeUps.figure ? 0.32 : 0.2) * leak, distance: 1.6 }] : []),
  ];
};

/** 她背后垫一团光：隔着二十多格、夹在漫天法术中间也一眼找得到她 */
const glows = (t: number): GlowItem[] => {
  if (t < b(31, 1) || t >= closeUps.nose) return [];
  const [x, y, z] = herAt(t), k = smoothstep01((t - b(31, 1)) / 0.1), at: V3 = [x + 1.2, y, z + 1.1];
  return [new Glow(at, undefined, 2.7, [1, 0.36, 0.2], 0.55 * k, 0.15), new Glow(at, undefined, 1.35, [1, 0.8, 0.62], 0.5 * k, 0.3)];
};

/** 压过来的浪推着风走，从正东迎面吹，花瓣拉成一道道；一停就没 */
const front = (t: number) => (t < b(31, 1) ? 0 : lerp(3, 28, smoothstep01((t - b(31, 1.4)) / 0.6)));
const wind = (t: number): V3 => (t >= stopAt ? [0, 0, 0] : [-front(t), 0.8 * Math.sin(t * 17), 1]);
/** 她的头发、尾巴吃同一股风，往下沉的时候偏向她右肩那边：贴着背横飘的那一束会盖住腰上的刀柄。时间停住，头发和尾巴也就这么停在风里 */
const hairWind = (t: number): V3 => { const aside = smoothstep01((t - b(31, 3.05)) / 0.16); return [-front(t), lerp(0.8 * Math.sin(t * 17), -9, aside), lerp(1, 7, aside)]; };

// ── 声音 ──
// 倾泻时一层叠一层往上堆，第 32 小节第一拍全断；抽空那一小节歌没有鼓，心跳顶在拍子上，另外只剩刀鸣、咬环和推镡。响度是 Agent 取的，都压在歌（−16 LUFS）底下，用户没听过。
const one = (asset: string, sec: number, peakDb: number, name: string, o: Partial<SceneSound> = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `蓄势${name}`, ...o });
/** 停拍以前起的，到那一刻收干净 */
const cutOff = { end: { sec: stopAt + 0.02 }, fadeOutSec: 0.05 } as const;
/** 几十发里挑十来样出声：错开出手，火、电、冰、水、魂各有各的音色 */
const launches = [
  ['诡厄巫法/goety.prepare_spell.2', 0.5, -20], ['entity.wither.shoot', 0.8, -21], ['诡厄巫法/goety.shock_cast.2', 1, -20], ['entity.ghast.shoot', 1.2, -22], ['诡厄巫法/goety.corrupt_beam_start.1', 1.4, -20], ['诡厄巫法/goety.fire_breath_start', 1.6, -20],
  ['诡厄巫法/goety.water_jet', 1.8, -21], ['诡厄巫法/goety.ice_spike_cast', 2, -19], ['诡厄巫法/goety.trident_storm_pre.1', 2.2, -20], ['entity.evoker_fangs.attack', 2.45, -19], ['诡厄巫法/goety.thunderbolt.1', 2.7, -20], ['诡厄巫法/goety.soul_bolt_cast', 2.9, -20], ['诡厄巫法/goety.thunderbolt.3', 3.4, -19],
] as const;
const sounds: readonly SceneSound[] = [
  one('entity.ender_dragon.flap.3', b(31, 0.28), -16, '她往后窜', { 速率: 1.25, ...cutOff }),
  ...launches.map(([asset, beat, db], i) => one(asset, b(31, beat), db, `出手${i}`, cutOff)),
  one('epicfight.sfx.slam_light', b(31, 2.05), -15, '砸', cutOff), one('诡厄巫法/goety.wind_blast.1', b(31, 2.85), -15, '推', cutOff),
  one('诡厄巫法/goety.rumble.2', b(31, 0.8), -20, '轰响一', { 速率: 1.15, ...cutOff }), one('诡厄巫法/goety.rumble.3', b(31, 1.7), -19, '轰响二', cutOff), one('诡厄巫法/goety.rumble.1', b(31, 2.6), -15, '轰响三', { 速率: 0.85, ...cutOff }),
  // 越逼越近的风和一口憋上来的长音，正好在停拍那一刻到顶
  one('诡厄巫法/goety.wind_blast.1', stopAt - 1.25, -15, '浪头的风', cutOff), one('entity.warden.sonic_charge.1', stopAt - 1.56, -16, '憋气', cutOff),
  one('efn.whoosh_light_2', b(31, 1.15), -15, '甩刀'), one('efn.yamato_in', clickAt - 0.07, -10, '入鞘'),
  one('block.amethyst_block.hit.5', stopAt + 0.14, -24, '星芒', { 速率: 0.7 }), one('block.amethyst_block.hit.1', b(32, 0.5), -27, '刀鸣', { 速率: 0.5 }),
  ...[1, 2, 3].map((beat, i) => one(`entity.warden.heartbeat.${i + 1}`, b(32, beat), -19 + 1.5 * i, `心跳${beat}`, { 速率: 0.95, end: { sec: toCut.t }, fadeOutSec: 0.05 })),
  ...runeLocks.slice(0, 3).flatMap((sec, i) => [one(`block.amethyst_block.hit.${8 + i}`, sec, -24, `咬环${i}`, { 速率: 1.1 + 0.16 * i }), one(`create.wrench_rotate.${i + 1}`, sec - 0.06, -31, `咬合${i}`, { 速率: 1.6 })]),
  one('block.lever.click', thumbAt - 0.06, -20, '推镡', { 速率: 1.3 }), one('block.chain.hit.2', thumbAt, -20, '镡响', { 速率: 1.35 }), one('block.amethyst_block.hit.3', thumbAt + 0.01, -21, '刀口露光', { 速率: 1.25 }),
  one('诡厄巫法/goety.void_prepare_spell.3', b(32, 3.05), -25, '环越转越快', { 速率: 1.2, end: { sec: toCut.t }, fadeOutSec: 0.04 }),
];

export const brace: Act = {
  name: '蓄势', from: starts.brace, to: starts.worldCut,
  fox: {
    at: foxAt,
    poses: [
      key(b(31, 0.7), flickWind, 'out'), key(b(31, 1.18), flickWind), key(b(31, 1.4), flick, 'snap'), key(b(31, 1.62), flick),
      key(sheathFrom - 0.02, holding(noto, 7), 'inOut'), key(sheathFrom, (t) => holding(noto, bladeOut(t)), 'hold'), key(b(31, 3.04), (t) => holding(noto, bladeOut(t))),
      key(b(31, 3.44), lunge, 'inOut'), key(thumbAt, lunge), key(thumbAt + 0.07, coiled, 'out'), key(toCut.t, coiled),
    ],
    faces: [
      { t: b(31), face: 'focus' }, { t: b(31, 1.6), face: { ...foxFaces.cold, look: [0, -0.7], shade: 0.4, glow: 0 }, sec: 0.2 }, { t: b(31, 2.95), face: 'closed', sec: 0.14 },
      { t: closeUps.eyes + 0.06, face: { ...foxFaces.cold, lidR: 0.24, lidL: 0.24, glow: 1 }, sec: 0.13 },
    ],
    gear: (t) => (t < sheathFrom ? { hold: 'R', weapon: 'infinity', sheaths: true } : { hold: 'none', weapon: 'infinity', sheaths: false }),
    yaw: () => -90,
    // 收刀时手要贴着柄走，不加惯性；往下沉那一下照常压过头再收住
    inertia: (a) => 1 - smoothstep01(progress(a, b(31, 1.75), sheathFrom)) * (1 - smoothstep01(progress(a, clickAt, b(31, 3.2)))),
  },
  her: {
    at: herAt, bars: [], cuts: [herBack],
    moves: [
      { t: b(31), pose: 'free' }, { t: b(31, 0.1), pose: 'free' }, { t: b(31, 0.34), pose: flung, ease: 'snap' }, { t: b(31, 0.56), pose: flung },
      { t: b(31, 0.7), pose: 'spread', ease: 'snap' }, { t: b(31, 1.35), pose: 'spread' },
      // 砸、推两下不写招式名：按名字自动配的声音有尾巴，会拖进停拍以后的安静里，换成下面自己收口的
      { t: b(31, 1.8), pose: 'slamWind' }, { t: b(31, 2.05), pose: herPoses.slamEnd, ease: 'snap' }, { t: b(31, 2.5), pose: 'legCoil' }, { t: b(31, 2.9), pose: herPoses.push, ease: 'snap' }, { t: toCut.t, pose: herPoses.push },
    ],
    faces: [{ t: b(31), face: 'shock', sec: 0.05 }],
  },
  shots: [
    // 头一帧和接刀最后那个机位分毫不差，她的脸不跳；人一窜出去，镜头跟着拉开
    { name: '6-01', from: b(31), cam: (t) => { const k = smoothstep01(progress(t, b(31, 0.3), b(31, 1))), [x, y, z] = herAt(t); return cam([lerp(x - 1.75, x - 3.25, k), y - lerp(0.55, 0.8, k), z + lerp(1.15, 0.7, k)], [x, y + 0.12 * k, z + lerp(1.42, 1.62, k)], lerp(40, 76, k), -3); } },
    { name: '6-02', from: b(31, 1), cam: (t) => { const k = progress(t, b(31, 1), sheathFrom); return cam(near(-6.6 + 0.8 * k, -1.7 + 0.15 * k, 0.4), near(8, 0.35, 3.3), 42, 2); } },
    { name: '6-03', from: sheathFrom, cam: (t) => { const k = easeOutCubic(progress(t, sheathFrom, sinkFrom)); return cam(near(lerp(-1.75, -1.5, k), lerp(1.3, 1.2, k), 0.92), near(3, 0.5, 1.6), 54); } },
    { name: '6-03乙', from: sinkFrom, cam: (t) => { const k = progress(t, sinkFrom, waveFrom), drop = smoothstep01(progress(t, b(31, 3.06), b(31, 3.46))); return cam(near(2.5 - 0.35 * k, 1.05 - 0.1 * k, lerp(0.95, 0.62, drop)), near(lerp(0.05, 0.25, drop), 0.05, lerp(1.2, 0.92, drop)), 38); } },
    { name: '6-04', from: waveFrom, cam: (t) => { const k = progress(t, waveFrom, closeUps.nose), [x, y, z] = wallCam.pos; return cam([x - 0.55 + 0.7 * k, y - 0.35 + 0.45 * k, z - 0.05 + 0.1 * k], wallCam.tgt, wallCam.fov); } },
    { name: '6-05', from: closeUps.nose, cam: (t) => { const k = progress(t, closeUps.nose, closeUps.ring); return cam(near(1.55 - 0.05 * k, -1.15 + 0.07 * k, 1.1), near(0.74 - 0.03 * k, 0.12, 1.02), 37); } },
    { name: '6-06', from: closeUps.ring, cam: (t) => { const k = progress(t, closeUps.ring, closeUps.eyes); return cam(near(lerp(-0.68, -0.54, k), lerp(0.71, 0.74, k), lerp(1.13, 1.05, k)), near(-0.05, 0.2, 0.75), 42); } },
    { name: '6-07', from: closeUps.eyes, cam: (t) => { const k = progress(t, closeUps.eyes, closeUps.thumb); return cam(near(1.25 - 0.05 * k, 0.62 - 0.02 * k, 1.1), near(0.56, 0.13, 1.03), 19); } },
    { name: '6-08', from: closeUps.thumb, cam: (t) => { const k = progress(t, closeUps.thumb, closeUps.figure); return cam(near(-0.32 + 0.02 * k, 0.98 - 0.05 * k, 0.96), near(-0.08, 0.19, 0.76), 30, 24); } },
    { name: '6-09', from: closeUps.figure, cam: (t) => { const k = progress(t, closeUps.figure, toCut.t); return cam(near(1.9 + 0.08 * k, 2.4 + 0.1 * k, 0.3), near(0.62, 0, 1), 50); } },
  ],
  // 倾泻时一下比一下晃得厉害，到停拍那一刻正好晃完，之后一丝不动
  impacts: [{ sec: b(31, 1), strength: 0.012, durationSec: 0.35 }, { sec: b(31, 2), strength: 0.018, durationSec: 0.3 }, { sec: waveFrom, strength: 0.03, durationSec: stopAt - waveFrom, freq: 26 }],
  // maxScreen 99.5 等于不封顶。前后几段的冲击都带这一项，这里也给齐：一样的对象有的带小数、有的没有，渲染页的 V8 容易崩（见 冲击扭曲状态.ts 的 ShockLens）
  shocks: [{ at: near(0, 0, 1.4), sec: stopAt, radius: 9, implode: true, strength: 0.6, ringSec: 0.9, maxScreen: 99.5 }],
  // 甩刀那一下，细细一道弧从左上甩到右下，不挡远处的她
  ribbons: (t) => cutArc({ sec: b(31, 1.3), center: near(0.35, 0, 1.05), from: [0.2, 0.34, 0.92], axis: [1, 0, 0], sweepDeg: 145, radius: 1.45, width: 0.07, hue: hues.white, swing: 0.1, linger: 0.16 }, t),
  glows,
  lights,
  // 结界从外面一大圈「啪」地套回身上，收紧到三格；停拍时跟着暗下去；重拍那一刀劈过来，它齐着刀口断成两半
  cageMoves: [{ t: b(31, 2), act: 'wear', from: 9.5, size: 3, bright: 0.85 }, { t: stopAt, act: 'dim', bright: 0.4, sec: 0.2 }, { t: toCut.t, act: 'split', normal: [0, 1, 0] }],
  wind,
  hairWind,
  sounds,
};

/** 没主的东西（花瓣、头发、结界、流光）走的钟：抽空那一小节慢到几乎停住，重拍一到接着走 */
const crawl = 0.035;
export const spellSec = (t: number): number => {
  const held = (u: number) => stopAt + brake * (1 - Math.exp(-u / brake)) + crawl * u;
  return t <= stopAt ? t : t < toCut.t ? held(t - stopAt) : held(silence) + (t - toCut.t);
};
