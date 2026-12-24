// 交手那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维，反色帧、屏幕裂纹这类）。别的段用不到的特效、道具写在这里。
// 从杖尖出手、照着杖和蛛腿真实位置画的都在这儿：纯数据那边拿不到骨骼。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp, lerpV, mulberry32 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { faceMaterial } from '@库/法术/演出/零件/材质.ts';
import { MinecraftSpace, ModelPart, type EntityModelData } from '@库/法术/演出/零件/实体.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { InvertState } from '@库/特效/打中计划.ts';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { DustPuffs, FirePuffs, fireBurst } from '@库/特效/烟尘团.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { vAdd, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import swordPng from 'asset:贴图/法术/minecraft/item/diamond_sword';
import witherPng from 'asset:贴图/法术/minecraft/entity/wither/wither';
import { groundY } from '../../../地点/教堂外/战场.ts';
import { foxBladeAt } from '../../../角色/酒狐.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { hues, type Hue } from '../../../特效/斩光.ts';
import { UnhurtHits } from '../../../特效/没伤.tsx';
import { limbTipsAt, wandAt, wandTipAt } from '../她的演出.ts';
import { actionSec, foxStateAt, shotAt } from '../全场.ts';
import { b } from './交接.ts';
import { cue as opening } from './开头.ts';
import { Band, beamEnd, beamTarget, contact, heelFires, landedRocks, unhurt, vanishSmoke } from './交手-特效.ts';
import { cue, foxAt, herAt, skullAt, skullFrom } from './交手-走位.ts';
import { row } from './小工具.ts';

/** 她的招式扫过去留下的暗红 */
const crimson: Hue = { core: [1, 0.86, 0.8], body: [1, 0.2, 0.2], edge: [0.55, 0, 0.1] };
const ghostly: Hue = { core: [0.9, 1, 1], body: [0.3, 0.62, 1], edge: [0.05, 0.14, 0.9] };

// ── 飞剑：从杖尖飞来，被拨开以后打着转弹出去 ──
type Sword = { sec: number; hit: number; to: V3; /** 拨开以后往哪飞（格/秒） */ away: V3 };
const swords: readonly Sword[] = [
  { sec: cue.flickA - 0.3, hit: cue.flickA, to: contact.flickA, away: [-9, -14, 13] },
  { sec: cue.flickB - 0.26, hit: cue.flickB, to: contact.flickB, away: [13, 10, 11] },
  // 没拨的一把：擦着她左边过去，扎进镜头后面的地里
  { sec: cue.flickA - 0.12, hit: cue.flickA + 0.2, to: vAdd(foxAt(cue.flickA + 0.12), [-2.6, -2.2, 0.7]), away: [8, -26, -6] },
];
const swordAt = (s: Sword, t: number): V3 => (t < s.hit ? lerpV(wandTipAt(s.sec), s.to, clamp01((t - s.sec) / (s.hit - s.sec))) : vMad(vMad(s.to, s.away, t - s.hit), [0, 0, -1], 11 * (t - s.hit) ** 2));
/** 贴图里剑身是左下到右上的斜线，先转平，再对到飞的方向上 */
const FlyingSword: React.FC<{ at: V3; along: V3; turn: number }> = ({ at, along, turn }) => {
  const material = useMemo(() => faceMaterial(png(swordPng), { blend: '镂空' }), []);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...vNorm(along))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), turn - Math.PI / 4));
  return <mesh position={at} quaternion={q} scale={[1.05, -1.05, 1.05]} material={material} frustumCulled={false}><planeGeometry args={[1, 1]} /></mesh>;
};
const Swords: React.FC<{ t: number }> = ({ t }) => {
  const live = swords.filter((s) => t >= s.sec && t < s.hit + 0.5);
  const tails = live.map((s, i): Ribbon => new Band(row(9, (k) => swordAt(s, Math.max(s.sec, t - 0.13 * (1 - k / 8)))), t < s.hit ? 0.2 : 0.13, 'comet', hues.blue, t < s.hit ? 0.95 : 1 - (t - s.hit) / 0.5, 500 + i));
  return (
    <>
      {live.map((s, i) => { const spun = Math.max(0, t - s.hit); return <FlyingSword key={i} at={swordAt(s, t)} along={spun > 0 ? s.away : vSub(s.to, wandTipAt(s.sec))} turn={-spun * 26} />; })}
      <StreamRibbons items={tails.filter((r) => r.path.length > 1)} sec={t} />
    </>
  );
};

// ── 骷髅头：飞过来、挨一刀背、原路回去 ──
/** 原版凋灵之首：8×8×8 一个方盒，贴图在 (0,0) */
const skullModel: EntityModelData = { texSize: [64, 64], root: { name: 'root', pose: { offset: [0, 0, 0], rot: [0, 0, 0] }, cubes: [], children: [{ name: 'head', pose: { offset: [0, 0, 0], rot: [0, 0, 0] }, cubes: [{ uv: [0, 0], from: [-4, -8, -4], size: [8, 8, 8], grow: [0, 0, 0], mirror: false }], children: [] }] } };
const Skull: React.FC<{ t: number }> = ({ t }) => {
  if (t < skullFrom || t >= cue.skullBack) return null;
  // 去的时候脸朝东对着酒狐，被抽回来以后打着滚、脸冲着亚波伦
  const at = skullAt(t), returned = t >= cue.bat, spin = returned ? (t - cue.bat) * 24 : 0;
  const tail = new Band(row(10, (k) => skullAt(Math.max(returned ? cue.bat : skullFrom, t - 0.17 * (1 - k / 9)))), 0.46, 'fire', ghostly, 1, 520, 9);
  const aura = [new Glow(at, undefined, 0.62, [0.24, 0.5, 1], 0.6, 0.2), new Glow(at, undefined, 0.34, [0.5, 0.8, 1], 0.35, 0.5)];
  return (
    <>
      <MinecraftSpace 位={at}><group rotation={[0, 0, returned ? spin : 0]}><group position={[0, -0.32, 0]} scale={[-1.28, -1.28, 1.28]}><ModelPart model={skullModel} image={png(witherPng)} 画法="镂空" brightness={1} 色={[2.6, 3, 4.2]} partPoses={{ head: { rot: [0, returned ? Math.PI / 2 : -Math.PI / 2, 0] } }} /></group></group></MinecraftSpace>
      <GlowQuads items={aura} />
      {t > skullFrom + 0.03 && Math.abs(t - cue.bat) > 0.02 && <StreamRibbons items={[tail]} sec={t} />}
    </>
  );
};

// ── 黑光束：起点跟着杖尖走，从北往南横扫 ──
const Beam: React.FC<{ t: number }> = ({ t }) => (t < cue.beam + 0.012 || t >= beamEnd + 0.05 ? null : <SpellPerformance id="corruption" sec={t - cue.beam} from={wandTipAt(t)} target={beamTarget(t)} seed={171} />);

// ── 酒狐脚后跟那一溜蓝火：只画在断柱那一镜里 ──
const HeelFires: React.FC<{ t: number }> = ({ t }) => (Math.abs(t - cue.pillarA) >= 0.19 ? null : <>{heelFires.map((c, i) => <SpellPerformance key={i} id={c.id} sec={t - c.sec} from={wandTipAt(c.sec)} target={c.target} seed={c.seed} />)}</>);

// ── 爆开的火 ──
const fires = [
  ...landedRocks.flatMap((r) => fireBurst({ sec: r.t, at: vAdd(r.spot, [0, 0, 0.4]), radius: 0.8 + 0.7 * r.size, count: 22, floor: groundY, seed: r.seed })),
  ...fireBurst({ sec: cue.skullBack, at: contact.skullBack, radius: 1.7, count: 30, seed: 32 }),
];

// ── 她的杖和蛛腿扫过去的痕 ──
/** 杖从 from 挥到 to：杖尖那半截扫过的面，挥完从尾巴往头烧掉 */
const staffSweep = (from: number, to: number, t: number, hue: Hue): Ribbon[] => {
  if (t <= from + 0.01 || t >= to + 0.2) return [];
  const newest = Math.min(t, to), burn = clamp01((t - to) / 0.2), poses = row(17, (i) => wandAt(lerp(from, newest, i / 16)));
  return [new Band(poses.map((w) => lerpV(w.tail, w.tip, 0.84)), poses.map((_, i) => 0.26 * (i / 16) ** 0.6), 'blade', hue, 1 - burn ** 2, Math.round(from * 60), undefined, poses.map((w) => vSub(w.tip, w.tail)), 0.95 * burn)];
};
const mid = (p: V3, q: V3) => lerpV(p, q, 0.5);
const clawAt = (t: number): V3 => { const tips = limbTipsAt(t); return mid(mid(tips.L.outer, tips.R.outer), mid(tips.L.middle, tips.R.middle)); };
const clawTrails = (t: number): Ribbon[] => cue.stabs.flatMap((hit, i): Ribbon[] => {
  const from = hit - 0.06, burn = clamp01((t - hit) / 0.14);
  return t <= from + 0.012 || burn >= 1 ? [] : [new Band(row(8, (k) => clawAt(lerp(from, Math.min(t, hit), k / 7))), 0.2, 'comet', crimson, 1 - burn ** 2, 540 + i)];
});
/** 掌风：一缕缕从她手心往西喷出去 */
const palmWind = (t: number): Ribbon[] => {
  const age = t - cue.blast;
  if (age <= 0 || age > 0.34) return [];
  return row(16, (i): Ribbon => {
    const rand = mulberry32(560 + i * 13), a = rand() * Math.PI * 2, wide = 0.25 + 0.75 * rand(), fast = 24 + 22 * rand(), head = fast * age * (1 - age), tail = Math.max(0, head - 2.2 - 2 * rand());
    const at = (s: number): V3 => [contact.blast[0] - s, contact.blast[1] + Math.cos(a + s * 0.35) * wide * (0.35 + s * 0.16), contact.blast[2] + Math.sin(a + s * 0.35) * wide * (0.3 + s * 0.12)];
    return new Band(row(7, (k) => at(lerp(tail, head, k / 6))), 0.05 + 0.09 * rand(), 'wind', hues.white, 0.85 * (1 - age / 0.34), 580 + i);
  });
};

// ── 举到顶，刀尖亮一下 ──
const glintSec = b(6, 3.35);
const glint = (t: number): GlowItem[] => {
  const u = (t - glintSec) / 0.2;
  if (u <= 0 || u >= 1) return [];
  const s = foxStateAt(actionSec(t)), { root, tip } = foxBladeAt(s.loc, s.yaw, s.pose, 'R'), at = lerpV(root as V3, tip as V3, 0.55 + 0.45 * u), k = Math.sin(Math.PI * u), color = [0.86, 0.7, 1] as const;
  const ray = (d: V3, long: number) => new Glow(vMad(at, d, -long * k), vMad(at, d, long * k), 0.03 * k, color, 1, 0.9);
  return [new Glow(at, undefined, 0.3 * k, color, 0.8, 0.6), ray([0, 0, 1], 1.3), ray([1, 0, 0], 0.9), ray(vScale([0.7, 0, 0.7], 1), 0.4), ray(vScale([0.7, 0, -0.7], 1), 0.4)];
};

/** 举刀的时候四面的光往刀上收 */
const gather = (t: number): { glows: GlowItem[]; ribbons: Ribbon[] } => {
  const from = b(6, 2.75), to = b(6, 3.6), u = (t - from) / (to - from);
  if (u <= 0 || u >= 1.06) return { glows: [], ribbons: [] };
  const s = foxStateAt(actionSec(t)), { root, tip } = foxBladeAt(s.loc, s.yaw, s.pose, 'R'), on = (k: number) => lerpV(root as V3, tip as V3, k), strong = clamp01(u * 1.3);
  const ribbons = row(26, (i): Ribbon | null => {
    const rand = mulberry32(700 + i * 11), born = rand() * 0.72, age = (u - born) / 0.28, aim = on(0.25 + 0.75 * rand()), a = rand() * Math.PI * 2, h = rand() * 2 - 1, far = 1.5 + 1.3 * rand();
    if (age <= 0.05 || age >= 1) return null;
    const at = (k: number): V3 => { const r = far * (1 - k) ** 1.6, turn = a + 2.2 * k; return [aim[0] + Math.cos(turn) * r, aim[1] + Math.sin(turn) * r, aim[2] + h * r]; };
    return new Band(row(6, (k) => at(Math.max(0, age - 0.3 * (1 - k / 5)))), 0.045, 'comet', hues.purple, Math.sin(Math.PI * age), 720 + i);
  }).filter((r): r is Ribbon => r !== null);
  return { ribbons, glows: [new Glow(on(0.05), on(1), 0.05 + 0.09 * strong, [0.72, 0.36, 1], 0.75 * strong, 0.35)] };
};
/** 化烟的时候从烟里窜出来的暗红、紫的光点 */
const motes = (t: number): GlowItem[] => {
  const age = t - cue.vanish;
  if (age < -0.07 || age > 0.75) return [];
  const at = herAt(cue.vanish - 0.01);
  // 她头朝南仰躺着：从整个身子上冒出来，不是从一个点上喷
  return row(90, (i): GlowItem | null => {
    const rand = mulberry32(760 + i * 7), born = 0.2 * rand() - 0.07, life = 0.25 + 0.4 * rand(), own = age - born, a = rand() * Math.PI * 2, out = 0.6 + 2.6 * rand(), up = 0.6 + 3.4 * rand(), curl = (rand() - 0.5) * 7, from: V3 = [at[0] + (rand() - 0.5) * 0.7, at[1] + 0.6 - 1.5 * rand(), at[2] + 0.15 + 0.8 * rand()];
    if (own < 0 || own > life) return null;
    const p = (s: number): V3 => { const r = (out / 3) * (1 - Math.exp(-3 * s)); return [from[0] + Math.cos(a + curl * s) * r, from[1] + Math.sin(a + curl * s) * r, from[2] + up * s - 1.5 * s * s]; };
    return new Glow(p(Math.max(0, own - 0.035)), p(own), 0.012 + 0.012 * rand(), i % 3 ? [0.72, 0.3, 1] : [1, 0.22, 0.3], Math.min(1, own / 0.04) * (1 - own / life), 0.35);
  }).filter((g): g is GlowItem => g !== null);
};

/** 升到半空放箭雨、放陨石：背后一团暗红的火光，黑衣服在黑天里才看得出轮廓 */
const aura = (t: number): GlowItem[] => {
  const k = clamp01((t - cue.ascend - 0.12) / 0.16) * clamp01((cue.steps[1] - t) / 0.3);
  if (k <= 0) return [];
  const her = herAt(t), fox = foxAt(t), d = vNorm([her[0] - fox[0], her[1] - fox[1], her[2] - fox[2]]), at = vMad([her[0], her[1], her[2] + 1.1], d, 1.4), beat = 1 + 0.08 * Math.sin(t * 31);
  return [new Glow(at, undefined, 2.5 * beat, [1, 0.16, 0.08], 0.5 * k), new Glow(at, undefined, 1.25 * beat, [1, 0.42, 0.16], 0.45 * k, 0.1)];
};

/** 最重那下定住的头三帧：按亮度过成黑白两色，两个人身后垫一团白，只剩剪影。星芒等这三帧过了再炸，不然整个糊成一团 */
const impactFrames: readonly InvertState[] = [{ mode: 'threshold', threshold: 0.86 }, { mode: 'invert', threshold: 0.86 }, { mode: 'threshold', threshold: 0.86 }];
const impactFrame = (t: number) => impactFrames[Math.floor((t - cue.skyCut) * 60 + 1e-6)] ?? null;
const backlight = (t: number): GlowItem[] => {
  if (!impactFrame(t)) return [];
  const eye = shotAt(t).cam(t).pos, at = contact.skyCut;
  const behind = vMad(at, vNorm(vSub(at, eye)), 2.2);
  return [7, 4.5].map((w) => new Glow(behind, undefined, w, [1, 1, 1], 1, 1));
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < opening.end || t >= b(8)) return null;
  const charge = gather(t);
  const sweeps = [...charge.ribbons, ...staffSweep(cue.sweep - 0.05, cue.sweep + 0.12, t, crimson), ...staffSweep(cue.stomp - 0.06, cue.stomp + 0.01, t, crimson), ...clawTrails(t), ...palmWind(t)];
  return (
    <>
      <Swords t={t} />
      <Skull t={t} />
      <Beam t={t} />
      <HeelFires t={t} />
      <FirePuffs puffs={fires} sec={t} />
      <ParticleNearFade.Provider value={[0.3, 0.9]}><DustPuffs puffs={vanishSmoke} sec={t} /></ParticleNearFade.Provider>
      {sweeps.length > 0 && <StreamRibbons items={sweeps} sec={t} />}
      <GlowQuads items={[...aura(t), ...charge.glows, ...glint(t), ...motes(t), ...backlight(t)]} />
      <UnhurtHits items={unhurt} sec={t} faces={[vAdd(herAt(t), [0, 0, 1.5])]} />
      <InvertFlash state={impactFrame(t)} />
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
