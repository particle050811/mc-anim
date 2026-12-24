// 三柱那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。从杖尖、手里出来的都在这儿：黑光束、骷髅群、抖和甩的链子。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp01, lerp, lerpV, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { MinecraftSpace, ModelPart, type EntityModelData } from '@库/法术/演出/零件/实体.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import witherPng from 'asset:贴图/法术/minecraft/entity/wither/wither';
import { toScene, wandLine } from '../../../角色/亚波伦骨架.ts';
import { MonolithLink } from '../../../物品/黑曜石柱.tsx';
import { hues } from '../../../特效/颜色.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { girlAt, wandTipAt } from '../她的演出.ts';
import { b, onGround, starts, westBlade } from './交接.ts';
import { lashedAt, skullAt, skulls, tapAt, vanish, type Skull } from './三柱-特效.ts';
import { pillarsCam } from './三柱-机位.ts';
import { beamSpot, cue, herAt, ownChains, pillarA, pillarB, pillarC, ringSec, slow } from './三柱-走位.ts';
import { groundY, row } from './小工具.ts';

const f = 1 / 60;
const handAt = (t: number): V3 => { const { bonePose, pose } = girlAt(t), bones = bonePose ?? {}; return toScene(wandLine(bones).left, bones, pose); };

// ── 黑光束 ──
/** 光束的头是平的：收在离地这么高，让地上那团光盖住。杖尖离地才一格出头，再高这个法术就朝天上走了 */
const bluntAt = (tip: number) => Math.min(0.25, Math.max(0, tip - groundY - 0.98));
/** 这个法术的光束朝目标上方 0.9 格走、到目标那个高度为止：把目标沿着光束拉近，就正好停在 beamSpot 那一点 */
const beamTarget = (t: number): V3 => {
  const from = wandTipAt(t), at = beamSpot(t), low = at[2] + bluntAt(from[2]), drop = from[2] - low, k = (drop - 0.9) / drop;
  return drop <= 0.02 || k <= 0.02 ? [at[0], at[1], at[2] - 0.9] : [lerp(from[0], at[0], k), lerp(from[1], at[1], k), low];
};
const Beam: React.FC<{ t: number }> = ({ t }) => (t < cue.beam || t >= cue.beamOff ? null : <SpellPerformance id="corruption" sec={t - cue.beam} from={wandTipAt(t)} target={beamTarget(t)} seed={171} />);
/** 光往杖尖收：从 from 攒到 to，攒满就放 */
const gather = (t: number, from: number, to: number, seed: number): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const u = (t - from) / (to - from);
  if (u <= 0 || u >= 1) return { ribbons: [], glows: [] };
  const tip = wandTipAt(t), ribbons = row(20, (i): Ribbon | null => {
    const rand = mulberry32(seed + i * 11), born = rand() * 0.75, age = (u - born) / 0.3, a = rand() * 6.3, h = rand() * 2 - 1, far = 0.7 + 0.9 * rand();
    if (age <= 0.08 || age >= 1) return null;
    const at = (k: number): V3 => { const r = far * (1 - k) ** 1.5, turn = a + 2 * k; return [tip[0] + Math.cos(turn) * r, tip[1] + Math.sin(turn) * r, tip[2] + h * r]; };
    return new Band(row(6, (k) => at(Math.max(0, age - 0.32 * (1 - k / 5)))), 0.04, i % 3 ? 'comet' : 'bolt', i % 3 ? hues.red : hues.soot, Math.sin(Math.PI * age), seed + i, 0.6);
  }).filter((r): r is Ribbon => r !== null);
  return { ribbons, glows: [new Glow(tip, undefined, 0.16 + 0.34 * u, [1, 0.14, 0.12], 0.75 * u, 0.1), new Glow(tip, undefined, 0.07 + 0.1 * u, [1, 0.55, 0.45], 0.8 * u, 0.5)] };
};
/** 光束打在地上那一点：一团红光、往外迸的火星 */
const plowGlow = (t: number): GlowItem[] => {
  if (t < cue.beam + f || t >= cue.yank) return [];
  const at = beamSpot(t), beat = 1 + 0.14 * Math.sin(t * 60);
  const sparks = row(26, (i): GlowItem | null => {
    const rand = mulberry32(900 + i * 13), life = 0.16 + 0.2 * rand(), born = cue.beam + (((i / 26) * (cue.yank - cue.beam) + rand() * 0.06)), age = t - born;
    if (age < 0 || age > life) return null;
    const o = beamSpot(born), a = rand() * 6.3, v = 2 + 5 * rand(), p = (s: number): V3 => [o[0] + Math.cos(a) * v * s, o[1] + Math.sin(a) * v * s, groundY + 0.1 + (4 + 4 * rand()) * 0 + 5.5 * s - 15 * s * s];
    return new Glow(p(Math.max(0, age - 0.03)), p(age), 0.022, [1, 0.42, 0.16], 1 - age / life, 0.4);
  }).filter((x): x is GlowItem => x !== null);
  // 挪到离镜头一半远、大小减半，看着一样大：贴着地画的话下半圈让地切掉，光束那个平头也露在前面
  const near = lerpV([at[0], at[1], at[2] + 0.08], pillarsCam(t).pos, 0.5);
  return [new Glow(near, undefined, 0.6 * beat, [1, 0.2, 0.1], 0.85, 0.1), new Glow(near, undefined, 0.31 * beat, [1, 0.62, 0.42], 1, 0.7), ...sparks];
};

// ── 骷髅群：原版凋灵之首，8×8×8 一个方盒，贴图在 (0,0)；挨刀以后上下各半个 ──
const boxOf = (z: number, high: number): EntityModelData => ({ texSize: [64, 64], root: { name: 'root', pose: { offset: [0, 0, 0], rot: [0, 0, 0] }, cubes: [], children: [{ name: 'head', pose: { offset: [0, 0, 0], rot: [0, 0, 0] }, cubes: [{ uv: [0, z], from: [-4, -8 + z, -4], size: [8, high, 8], grow: [0, 0, 0], mirror: false }], children: [] }] } });
const wholeHead = boxOf(0, 8), topHalf = boxOf(0, 4), lowHalf = boxOf(4, 4);
const Head: React.FC<{ at: V3; model: EntityModelData; yaw: number; roll: number; size: number }> = ({ at, model, yaw, roll, size }) => (
  <MinecraftSpace 位={at}><group rotation={[0, yaw, roll]}><group position={[0, -0.25 * size, 0]} scale={[-size, -size, size]}><ModelPart model={model} image={png(witherPng)} 画法="镂空" brightness={1} 色={[2.3, 1.7, 1.7]} partPoses={{ head: { rot: [0, 0, 0] } }} /></group></group></MinecraftSpace>
);
/** 脸朝着飞的方向（往西偏南），再往镜头这边转一点，看得见眼窝和牙 */
const skullYaw = Math.atan2(0.85, -0.53);
const SkullOne: React.FC<{ s: Skull; t: number; hand: V3 }> = ({ s, t, hand }) => {
  if (t < s.born || t > s.cut + 0.2) return null;
  const size = 1.05 * smoothstep01((t - s.born) / 0.12);
  if (t <= s.cut) return <Head at={skullAt(s, t, hand)} model={wholeHead} yaw={skullYaw} roll={0.16 * Math.sin(t * 8 + s.seed)} size={size} />;
  const age = t - s.cut, left = size * (1 - smoothstep01((age - 0.05) / 0.15));
  return <>{([1, -1] as const).map((h) => <Head key={h} at={skullAt(s, t, hand, h)} model={h > 0 ? topHalf : lowHalf} yaw={skullYaw + h * age * 2.4} roll={h * age * 5} size={left} />)}</>;
};
const skullFx = (t: number, hand: V3): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const ribbons: Ribbon[] = [], glows: GlowItem[] = [];
  for (const s of skulls) {
    if (t < s.born || t > s.cut + 0.3) continue;
    const grown = smoothstep01((t - s.born) / 0.12);
    if (t <= s.cut) {
      const at = skullAt(s, t, hand);
      glows.push(new Glow(at, undefined, 0.44 * grown, [1, 0.16, 0.1], 0.42 * grown, 0.05));
      if (t > s.go + 2 * f) ribbons.push(new Band(row(8, (k) => skullAt(s, Math.max(s.go, t - 0.16 * (1 - k / 7)), hand)), 0.26, 'fire', hues.red, 0.7, s.seed, 0.5, 6));
    } else {
      const age = t - s.cut, at = skullAt(s, s.cut, hand), k = 1 - age / 0.3;
      if (age < 0.1) glows.push(new Glow(at, undefined, 0.5, [0.5, 0.82, 1], 1 - age / 0.1, 0.8));
      for (const h of [1, -1] as const) glows.push(new Glow(skullAt(s, t, hand, h), undefined, 0.26 * k, [1, 0.3, 0.12], 0.5 * k, 0.1));
    }
  }
  return { ribbons, glows };
};

// ── 链子 ──
const tops = [pillarA, pillarB, pillarC].map((p): V3 => [p[0], p[1], p[2] + 1.5625]);
/** 一条弯的链子：沿着线一小截一小截拼 */
const Chain: React.FC<{ path: (s: number) => V3; count: number; t: number; strength: number }> = ({ path, count, t, strength }) => <>{row(count, (i) => <MonolithLink key={i} from={path(i / count)} to={path((i + 1) / count)} sec={t} strength={strength} />)}</>;
/** 刀磕在第一根柱子上：一个浪从柱子跑到她身上 */
const shaking = (t: number, to: V3) => (s: number): V3 => {
  const age = t - cue.tap, p = lerpV(tops[0]!, to, s), front = age / ringSec, near = Math.exp(-(((s - front) * 4) ** 2)), after = s < front ? Math.exp(-age * 7) : 0, sway = Math.sin(s * 15 - age * 46) * Math.sin(Math.PI * s);
  return [p[0], p[1] - 0.1 * sway * after, p[2] + 0.34 * near * Math.sin(Math.PI * clamp01(s)) + 0.2 * sway * after];
};
/** 柱子断了：那一头松开，整条甩起来往她背上抽；抽上去以后碎成几截落下 */
const whipping = (t: number, to: V3, i: number) => (s: number): V3 => {
  const u = clamp01((slow(t) - slow(cue.click)) / (slow(cue.lash) - slow(cue.click))), top = tops[i]!, reach = 1 - 0.68 * u ** 1.7, side = [0.5, 1, -0.8][i]!, swing = Math.sin(Math.PI * s * (1 + 0.9 * u) + 2.4 * u);
  const p = lerpV(to, top, s * reach), lift = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.5 + 1.1 * s);
  return [p[0] + 0.5 * side * swing * u, p[1] + 0.4 * swing * u, p[2] + lift * 1.1 + 0.3 * swing * u * (1 - u)];
};
const Chains: React.FC<{ t: number }> = ({ t }) => {
  if (!ownChains.some(([p, q]) => t >= p && t < q)) return null;
  const her = herAt(t), to: V3 = [her[0], her[1], her[2] + 1];
  if (t < cue.click) return <>{[tops[1]!, tops[2]!].map((p, i) => <MonolithLink key={i} from={p} to={to} sec={t} strength={1} />)}<Chain path={shaking(t, to)} count={18} t={t} strength={1 + 0.9 * Math.exp(-(t - cue.tap) * 9)} /></>;
  const after = t - cue.lash, left = 1 - clamp01(after / 0.2);
  if (left <= 0) return null;
  return <>{tops.map((_, i) => <Chain key={i} path={whipping(t, to, i)} count={14} t={t} strength={after < 0 ? 1.7 : 1.7 * left} />)}</>;
};
/** 刀磕上去：柱子边上一小点星，一道亮顺着链子跑到她身上 */
const tapGlow = (t: number): GlowItem[] => {
  const age = t - cue.tap;
  if (age < 0 || age > 0.34) return [];
  const her = herAt(t), to: V3 = [her[0], her[1], her[2] + 1], path = shaking(t, to), k = clamp01(age / ringSec), purple = [0.86, 0.34, 1] as const;
  return [
    ...(age < 0.12 ? [new Glow(tapAt, undefined, 0.24, [0.9, 0.95, 1], 1 - age / 0.12, 0.9)] : []),
    ...(k < 1 ? row(5, (i) => new Glow(path(Math.max(0, k - i * 0.05)), undefined, 0.26 - 0.03 * i, purple, 0.9 - 0.16 * i, 0.4)) : [new Glow(to, undefined, 0.9, purple, 0.6 * Math.max(0, 1 - (age - ringSec) / 0.2), 0.1)]),
  ];
};

/** 链子抽在她背上：白热一点，一把火星顺着链子抽的方向（往西南）迸开 */
const lashGlow = (t: number): GlowItem[] => {
  const age = t - cue.lash;
  if (age < 0 || age > 0.42) return [];
  const sparks = row(34, (i): GlowItem | null => {
    const rand = mulberry32(1200 + i * 7), life = 0.16 + 0.24 * rand();
    if (age > life) return null;
    const v: V3 = [-2.6 + 7 * (rand() - 0.5), -1.8 + 7 * (rand() - 0.5), 1 + 5 * (rand() - 0.35)], p = (s: number): V3 => [lashedAt[0] + v[0] * s, lashedAt[1] + v[1] * s, lashedAt[2] + v[2] * s - 7 * s * s];
    return new Glow(p(Math.max(0, age - 0.035)), p(age + 0.004), 0.028, i % 3 ? [1, 0.74, 0.3] : [0.86, 0.4, 1], 1 - age / life, 0.6);
  }).filter((x): x is GlowItem => x !== null);
  return [...(age < 0.09 ? [new Glow(lashedAt, undefined, 0.42, [1, 0.86, 0.55], 1 - age / 0.09, 0.9)] : []), ...sparks];
};

/** 西边地上那把剑：她看剑的时候在远处亮一颗星，隔着五十格，光靠剑身那点光看不见 */
const farStar = (t: number): GlowItem[] => {
  const k = clamp01((t - cue.close) / 0.05) * (1 - clamp01((t - cue.smirk) / 0.12));
  if (k <= 0) return [];
  const p = onGround(westBlade), at: V3 = [p[0], p[1], p[2] + 1.1], beat = k * (0.8 + 0.2 * Math.sin((t - cue.close) * 22)), arm = (y: number, z: number, w: number) => new Glow([at[0], at[1] - y, at[2] - z], [at[0], at[1] + y, at[2] + z], w, [0.62, 0.84, 1], beat, 0.7);
  return [new Glow(at, undefined, 0.8, [0.34, 0.62, 1], 0.7 * beat, 0.2), arm(0, 2, 0.1), arm(1.1, 0, 0.07)];
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < starts.trio - 0.1 || t > starts.dual + 0.2) return null;
  const hand = handAt(Math.min(t, cue.smoke - f)), first = gather(t, b(6, 3.75), cue.beam, 760), second = gather(t, b(8, 0.4), cue.lash, 800), heads = skullFx(t, hand);
  const ribbons = [...first.ribbons, ...second.ribbons, ...heads.ribbons];
  return (
    <>
      <Beam t={t} />
      {skulls.map((s, i) => <SkullOne key={i} s={s} t={t} hand={hand} />)}
      <Chains t={t} />
      {t > cue.smoke - 0.1 && <ParticleNearFade.Provider value={[0.7, 1.5]}><DustPuffs puffs={vanish} sec={t} /></ParticleNearFade.Provider>}
      {ribbons.length > 0 && <StreamRibbons items={ribbons} sec={t} />}
      <GlowQuads items={[...first.glows, ...second.glows, ...plowGlow(t), ...heads.glows, ...tapGlow(t), ...lashGlow(t), ...farStar(t)]} />
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
