// 世界斩那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（血条）。裂开的世界在 场景.tsx 里换场地，不在这里。
import React from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { guiScale, YaBoLunHealthBar } from '@库/界面/战斗界面.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { foxBladeScale, foxBoneMatrix } from '../../../物品/双刀/握刀.tsx';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { Monolith, MonolithLink } from '../../../物品/黑曜石柱.tsx';
import { foxBones, foxStance, infinitySheathSeat } from '../../../角色/酒狐.tsx';
import { pillar } from '../../../地点/教堂外/战场.ts';
import { CutAway } from '../../../特效/切齐.tsx';
import { CageBody } from '../../../特效/结界身.tsx';
import type { CageState } from '../../../特效/结界轨.ts';
import { BrokenHalo } from '../劈开/碎光环.tsx';
import { cutLine } from '../劈开/白线.ts';
import { BreakingWall } from '../劈开/法术碎.tsx';
import { DriftRocks } from '../劈开/漂着的石头.tsx';
import { OpeningBurst } from '../劈开/裂开那一下.tsx';
import { actionSec, foxStateAt, healthAt, shotAt } from '../全场.ts';
import { cageStateAt } from '../她的结界.ts';
import { b, toCut } from './交接.ts';
import { groundY } from './小工具.ts';
import { armorCut, backAt, bladeOut, engulfWidth, foxLeft, haloAt, herSpot, lineAt, lineGlow, pillarCut, shotFrom, swallowed } from './世界斩.ts';

/** 白线立在哪一列：出刀那一镜在酒狐身后、西边林子前头；她那一镜立在她身前；收刀那一镜从酒狐身后看，立在正东天边 */
const lineAtX = (t: number) => (t < shotFrom.pillar ? -24 : t < shotFrom.sheathe ? herSpot[0] - 0.95 : 420);
const Line: React.FC<{ t: number }> = ({ t }) => {
  const glow = lineGlow(t);
  if (glow <= 0) return null;
  const rig = shotAt(t).cam(t), wide = engulfWidth(t), x = lineAtX(t), y = herSpot[1], z = groundY + herSpot[2];
  // 镜头还在地底下的时候，那条线由 PillarCut 画
  if (rig.pos[2] < groundY) return null;
  const items: GlowItem[] = cutLine(rig, t, { from: x, glow, px: t < lineAt + 0.05 ? 3 : 1.7 });
  // 光漫出来盖住她：竖着一道，中间最亮，边上软
  if (wide > 0) items.push({ a: [x, y, z - 30], b: [x, y, z + 40], w: wide, color: [0.86, 0.93, 1], alpha: 1, hot: 1 }, { a: [x, y, z - 30], b: [x, y, z + 40], w: wide * 0.62, color: [1, 1, 1], alpha: 1, hot: 1 }, { a: [x, y, z - 30], b: [x, y, z + 40], w: wide * 2.1, color: [0.25, 0.42, 1], alpha: 0.5, hot: 0 });
  return <GlowQuads items={items} />;
};
/** 地底：白线从洞顶劈到湖里，正穿过柱子；柱子对半开、往两边倒，断口上的紫光慢慢熄；链子从柱头断开，断头被抽着往上走，一直抽到她脚底下 */
const cutY = -pillar.z, top = pillar.y + pillar.height;
const PillarCut: React.FC<{ t: number }> = ({ t }) => {
  if (t < shotFrom.pillar || t >= shotFrom.sheathe) return null;
  const age = t - pillarCut, feet = groundY + herSpot[2] + 0.05, items: GlowItem[] = [], flash = age < 0 ? 0 : 0.22 + 0.9 * Math.exp(-age / 0.09);
  if (flash > 0 && t < backAt - 0.12) for (const [w, alpha, hot] of [[0.016, 1, 1], [0.09, 0.5, 0], [0.42, 0.2, 0]] as const) items.push({ a: [pillar.x - 0.75, cutY, -40], b: [pillar.x - 0.75, cutY, groundY - 0.02], w: w * (1 + 2 * Math.exp(-Math.max(0, age) / 0.06)), color: [0.66, 0.8, 1], alpha: alpha * Math.min(1, flash), hot });
  // 断头：先弹起来一截，再一路抽上去
  const tail = age < 0 ? top : lerp(top, feet, clamp01(age / (armorCut - pillarCut)) ** 1.7);
  if (age >= 0) {
    const r = mulberry32(5);
    for (let i = 0; i < 90; i++) {
      const v: V3 = [(r() - 0.6) * 7, (r() - 0.5) * 9, (r() - 0.3) * 8], life = 0.3 + 0.7 * r(), from = pillar.y + r() * 5.6;
      if (age > life) continue;
      const go = (x: number) => 0.3 * (1 - Math.exp(-x / 0.3)), at = (x: number): V3 => [pillar.x - 0.3 + v[0] * go(x), cutY + v[1] * go(x), from + v[2] * go(x) - 2.5 * x * x];
      items.push({ a: at(Math.max(0, age - 0.04)), b: at(age), w: 0.018 + 0.02 * r(), color: [0.74, 0.36, 1], alpha: 1 - age / life, hot: 0.5 });
    }
  }
  const split = age < 0 ? 0 : 0.36 * (1 - Math.exp(-age / 0.42));
  return (
    <>
      {age >= 0 && t < backAt && <group position={[pillar.x, cutY, pillar.y]}><Monolith sec={t} split={split} glow={0.25 + 1.5 * Math.exp(-age / 0.22)} /></group>}
      {age >= 0 && t < armorCut && <MonolithLink from={[pillar.x, cutY, tail]} to={[herSpot[0], herSpot[1], feet]} sec={t * (1 + 2 * age)} strength={1 + 0.8 * Math.exp(-age / 0.15)} />}
      <GlowQuads items={items} />
    </>
  );
};
/** 她的结界：出刀那一下连它一起切成了两半，没了柱子就撑不住。镜头升到她跟前时，两半顺着白线分开、往两边倒下去、灭掉 */
const cageFrom = backAt - 0.42, cageSec = 0.95;
const CutCage: React.FC<{ t: number }> = ({ t }) => {
  const held = t >= cageFrom && t < cageFrom + cageSec ? cageStateAt(toCut.t - 0.001) : null;
  if (!held) return null;
  const stateAt = (sec: number): CageState => { const age = Math.max(0, sec - cageFrom); return { ...held, glow: lerp(0.9, 2.2, Math.exp(-10 * age)) * (1 - smoothstep(0.4, 1, age / cageSec)), alive: 0, stage: 'split', split: { age, progress: age / cageSec, normal: [0, 1, 0] } }; };
  return <CageBody stateAt={stateAt} beats={[]} sec={t} />;
};
const Halo: React.FC<{ t: number }> = ({ t }) => { const h = haloAt(t); return h && <BrokenHalo {...h} />; };
/** 收刀起腰上的刀和鞘。刀身进了鞘口的那一截不画：这把刀比鞘直，整把插进去后半截会从鞘旁边穿出来。mouth 是鞘口离握点几像素（刀的坐标） */
const mouth = 5.1;
const WaistBlade: React.FC<{ t: number }> = ({ t }) => {
  if (t < shotFrom.sheathe || t >= foxLeft) return null;
  const { loc, yaw, pose } = foxStateAt(actionSec(t)), { at, turn, tilt } = infinitySheathSeat, out = bladeOut(t);
  const m = foxBoneMatrix(foxStance(loc, yaw, pose), foxBones(pose), 'UpperBody').multiply(new THREE.Matrix4().makeTranslation(...at)).multiply(new THREE.Matrix4().makeRotationY(rad(turn))).multiply(new THREE.Matrix4().makeRotationX(rad(tilt))).scale(new THREE.Vector3(foxBladeScale, foxBladeScale, foxBladeScale));
  const lip = new THREE.Vector3(0, 0, mouth).applyMatrix4(m), hilt = new THREE.Vector3(0, 0, -1).transformDirection(m);
  return (
    <>
      <group matrix={m} matrixAutoUpdate={false}><InfinityBlade sheath blade={false} runes={0} /></group>
      <CutAway by={{ at: lip.toArray(), normal: hilt.toArray() }}>
        <group matrix={m} matrixAutoUpdate={false}><group position={[0, 0, -out / (foxBladeScale * JIUHU.scale)]}><InfinityBlade runes={0.25 * clamp01((out - 0.08) / 0.2)} /></group></group>
      </CutAway>
    </>
  );
};
export const Extra: React.FC<{ t: number }> = ({ t }) => (t < b(33) ? null : <><Line t={t} /><BreakingWall t={t} /><OpeningBurst t={t} /><DriftRocks t={t} /><PillarCut t={t} /><CutCage t={t} /><Halo t={t} /><WaistBlade t={t} /></>);

/** 她的血条：光盖住她的时候才亮出来（先让人看清脸），白线正好从中间穿过去，光一收它断成两半，各自歪着滑走、暗掉。停在几成就是几成，不归零 */
const barSpan = [swallowed - 0.32, shotFrom.sheathe] as const, barCut = swallowed + 0.04;
const CutBar: React.FC<{ t: number }> = ({ t }) => {
  if (t < barSpan[0] || t >= barSpan[1]) return null;
  const width = 1280, apart = Math.max(0, t - barCut), go = 1 - Math.exp(-apart / 0.28), dark = 1 - 0.92 * clamp01(apart / 0.62), bar = <YaBoLunHealthBar width={width} s={guiScale} healthRatio={healthAt(t)} opacity={clamp01((t - barSpan[0]) / 0.06)} />;
  return (
    <>
      {([-1, 1] as const).map((s) => (
        <div key={s} style={{ position: 'absolute', inset: 0, clipPath: s < 0 ? `inset(0 ${width / 2}px 0 0)` : `inset(0 0 0 ${width / 2}px)`, transform: `translate(${s * (150 * go + 60 * apart)}px, ${(s < 0 ? 8 : 34) * go + 70 * apart * apart}px) rotate(${s * 7 * go}deg)`, transformOrigin: `${width / 2 + s * 120}px 60px`, filter: `brightness(${dark})`, opacity: Math.min(1, dark * 1.6) }}>{bar}</div>
      ))}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = ({ t }) => <CutBar t={t} />;
