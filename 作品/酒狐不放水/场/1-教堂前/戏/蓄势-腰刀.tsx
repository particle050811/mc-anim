// 腰上那把无尽拔刀剑，蓄势整段都插在鞘里：酒狐.tsx 那份的镡不能离开鞘口，所以这一段归这里画。只画鞘、柄和镡，刀身一丝不画（原模型的鞘套不到刀尖，照画会从鞘尾露出一截）。
// 末了左手拇指把镡顶开一条缝，缝里只有星光：沿口沿一圈亮边、往外射的细光、迸开那一下横着拉出去的一整条。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, rad } from '@engine/core/数学.ts';
import { objGeometry, type ObjGroup, type ObjModel } from '@engine/model/OBJ网格.tsx';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { png } from '@engine/model/贴图.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import raw from 'asset:模型/物品/无尽拔刀剑';
import skin from 'asset:贴图/物品/无尽拔刀剑';
import { foxBones, foxModelData, foxStance, infinitySheathSeat } from '../../../角色/酒狐.tsx';
import { foxBladeScale } from '../../../物品/双刀/握刀.tsx';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { actionSec, foxStateAt } from '../全场.ts';
import { starts, toCut } from './交接.ts';
import { gapAt, runeLit, starLeak, thumbAt } from './蓄势.ts';
import { shotFrom } from './蓄势-机位.ts';
import { cutIn } from './世界斩.ts';

/** 鞘挂在上身骨骼的左腰，同 酒狐.tsx 的 infinitySheath */
const mount = new THREE.Matrix4().makeTranslation(...infinitySheathSeat.at).multiply(new THREE.Matrix4().makeRotationY(rad(infinitySheathSeat.turn))).multiply(new THREE.Matrix4().makeRotationX(rad(infinitySheathSeat.tilt))).multiply(new THREE.Matrix4().makeScale(foxBladeScale, foxBladeScale, foxBladeScale));
/** 刀的坐标（握点原点、刀身 +Z，像素）→ 场景 */
export const waistMatrix = (t: number): THREE.Matrix4 => {
  const s = foxStateAt(actionSec(t)), stance = foxStance(s.loc, s.yaw, s.pose), [x, y, z] = stance.loc;
  return new THREE.Matrix4().makeTranslation(x!, y!, z!).multiply(new THREE.Matrix4().makeRotationZ(rad(s.yaw))).multiply(new THREE.Matrix4().makeRotationX(rad(s.pose.pitch)))
    .multiply(skeletonMatrix(foxModelData, 'UpperBody', foxBones(s.pose), JIUHU.scale)).multiply(mount);
};
/** 刀的坐标里（像素）：鞘口、刀镡背面离握点多远，口沿的中心和半宽 */
const lip = { mouth: 5.1, guard: 5.5, y: 0.26, rx: 0.52, ry: 0.72 } as const;

/** 刀那一组里整个落在镡这边的面：柄和镡。obj 沿 X 躺着、刀尖在 −X，换到刀的坐标同 无尽拔刀剑.tsx */
const hilt = (() => {
  const { pos, uv } = (raw as unknown as ObjModel).groups.blade!, unit = 0.0744, guardZ = 2.2, out: ObjGroup = { pos: [], uv: [] };
  for (let f = 0; f * 9 < pos.length; f++) if ([0, 3, 6].every((i) => guardZ - unit * pos[f * 9 + i]! < lip.guard + 0.15)) { out.pos.push(...pos.slice(f * 9, f * 9 + 9)); out.uv.push(...uv.slice(f * 6, f * 6 + 6)); }
  return { group: out, place: new THREE.Matrix4().makeTranslation(0, 0, guardZ).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(unit, unit, unit)) };
})();
let made: { shape: THREE.BufferGeometry; look: THREE.MeshStandardMaterial } | undefined;
const hiltParts = () => {
  if (made) return made;
  const image = png(skin), map = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return (made = { shape: objGeometry(hilt.group, hilt.place), look: new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.15, emissive: '#ffffff', emissiveMap: map, side: THREE.DoubleSide }) });
};

const cold: [number, number, number] = [0.5, 0.68, 1], white: [number, number, number] = [0.92, 0.96, 1];
/** 缝里漏出来的星光。gap 缝开几像素 */
const starlight = (m: THREE.Matrix4, t: number, leak: number, gap: number): Glow[] => {
  if (leak <= 0) return [];
  const put = (x: number, y: number, z: number): V3 => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray() as V3;
  const z = lip.mouth - Math.max(0.05, gap - (lip.guard - lip.mouth)) / 2, open = clamp01(gap / 1.7), out: Glow[] = [], rand = mulberry32(77), burst = Math.exp(-(t - thumbAt) / 0.09);
  const rim = (a: number, away: number): V3 => put(Math.cos(a) * (lip.rx + away), lip.y + Math.sin(a) * (lip.ry + away), z);
  // 缝里头亮成一片，贴着口沿一圈细亮边
  out.push(new Glow(put(0, lip.y, z), undefined, 0.04 + 0.035 * open, white, 0.9 * leak, 0.8, 0.08), new Glow(put(0, lip.y, z), undefined, 0.16, cold, 0.3 * leak, 0, 0.1));
  for (let i = 0; i < 14; i++) out.push(new Glow(rim((i / 14) * Math.PI * 2, 0.06), rim(((i + 1) / 14) * Math.PI * 2, 0.06), 0.0024 + 0.002 * open, white, Math.min(1, 1.3 * leak), 0.9, 0.03));
  // 一圈往外射的细光，长短不齐，慢慢地伸缩
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.25 * rand(), reach = (1.2 + 6 * rand() ** 3) * lerp(0.35, 1.7, open) * (0.85 + 0.15 * Math.sin(t * 9 + i * 1.7));
    out.push(new Glow(rim(a, 0.1), rim(a, 0.1 + reach), 0.0014 + 0.0016 * open, i % 3 ? cold : white, leak * (0.25 + 0.6 * rand()), 0.35, 0.03));
  }
  // 迸开那一下，光从缝里横着射出去，拉成一整条线，再收细了亮着
  const reach = 26 * easeOutCubic(clamp01((t - thumbAt) / 0.05)) * lerp(0.55, 1, burst);
  for (const [k, w, tint, alpha, hot] of [[1, 0.0026 + 0.006 * burst, white, 0.9, 0.9], [0.62, 0.012 + 0.02 * burst, cold, 0.34, 0.2], [0.2, 0.03 + 0.03 * burst, cold, 0.3, 0.4]] as const) for (const s of [1, -1]) out.push(new Glow(rim((s * Math.PI) / 2, 0), rim((s * Math.PI) / 2, reach * k), w, tint, alpha * Math.min(1, 0.35 + leak), hot, 0.05));
  // 光里飘出来的星屑
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2, life = 0.5 + 0.5 * rand(), u = (t - thumbAt) * (1.1 + rand()) - 0.35 * rand();
    if (u <= 0 || u >= life) continue;
    const p = rim(a, 0.3 + 5.5 * u * (0.4 + rand()));
    out.push(new Glow([p[0], p[1], p[2] + 0.12 * u], undefined, 0.0028 + 0.003 * rand(), rand() > 0.35 ? cold : white, leak * Math.sin((Math.PI * u) / life), 0.7, 0.02));
  }
  return out;
};

/** 推镡那一镜，长发和左边的侧发从肩上搭下来，正好盖着手和鞘口：这五十帧收起来不画。两头都踩在切镜上，前后两镜看不出来（主 Agent 12-24 定） */
export const clearOfHilt = (flow: Record<string, BonePose>, t: number): Record<string, BonePose> => (
  t < shotFrom.thumb || t >= cutIn ? flow : { ...flow, ...Object.fromEntries(['LongHair', 'LongLeftHair', 'LongRightHair', 'LeftSideHair'].map((bone) => [bone, { ...flow[bone], scale: 0.001 }])) }
);

export const WaistBlade: React.FC<{ t: number }> = ({ t }) => {
  if (t < starts.brace || t >= toCut.t) return null;
  const m = waistMatrix(t), gap = gapAt(t), leak = starLeak(t), { shape, look } = hiltParts();
  look.emissiveIntensity = 0.3 + 0.3 * leak;
  return (
    <>
      <group matrix={m} matrixAutoUpdate={false}>
        <InfinityBlade sheath blade={false} runes={runeLit(t)} runeTurn={5} glow={0.15} />
        <group position={[0, 0, -gap]}><mesh geometry={shape} material={look} /></group>
      </group>
      <GlowQuads items={starlight(m, t, leak, gap)} />
    </>
  );
};
