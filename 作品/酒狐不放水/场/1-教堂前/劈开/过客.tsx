// 「过很久」那一镜里一闪而过的下界生物：僵尸猪灵、岩浆怪、炽足兽，每只只露几帧，像延时摄影里路过的。模型、贴图是 1.20.1 原版（取材配方「下界过客」）。
// 依据（1.20.1 SRG 客户端 jar，javap）：僵尸猪灵 = PlayerModel 换掉头和身子（PiglinModel.addHead：头 10×8×8、鼻子、两颗獠牙、耷拉着的耳朵），两臂照 animateZombieArms 平举；
// 炽足兽走路照 StriderModel.setupAnim（步 ×1.5）；岩浆怪压扁拉长照 MagmaCubeRenderer.scale 和 LavaSlimeModel.prepareMobModel。
import React from 'react';
import { clamp01, lerpV, rad } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { EntityModel, type EntityModelData, type EntityPart, type PartPose } from '@engine/model/实体模型.tsx';
import { png } from '@engine/model/贴图.ts';
import raw from 'asset:模型/生物/下界过客';
import piglinSkin from 'asset:贴图/生物/下界过客/僵尸猪灵';
import cubeSkin from 'asset:贴图/生物/下界过客/岩浆怪';
import striderSkin from 'asset:贴图/生物/下界过客/炽足兽';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';

const models = (raw as unknown as { models: Record<'僵尸猪灵身子' | '岩浆怪' | '炽足兽', EntityModelData> }).models;
const cube = (uv: number[], from: number[], size: number[]) => ({ uv, from, size, grow: [0, 0, 0], mirror: false });
const ear = (name: string, uv: number[], from: number[], x: number, roll: number): EntityPart => ({ name, pose: { offset: [x, -6, 0], rot: [0, 0, roll] }, cubes: [cube(uv, from, [1, 5, 4])], children: [] });
const piglin: EntityModelData = (() => {
  const { texSize, root } = models['僵尸猪灵身子'];
  const head: EntityPart = {
    name: 'head', pose: { offset: [0, 0, 0], rot: [0, 0, 0] }, cubes: [cube([0, 0], [-5, -8, -4], [10, 8, 8]), cube([31, 1], [-2, -4, -5], [4, 4, 1]), cube([2, 4], [2, -2, -5], [1, 2, 1]), cube([2, 0], [-3, -2, -5], [1, 2, 1])],
    children: [ear('left_ear', [51, 6], [0, 0, -2], 4.5, -Math.PI / 6), ear('right_ear', [39, 6], [-1, 0, -2], -4.5, Math.PI / 6)],
  };
  return { texSize, root: { ...root, children: [head, ...root.children.filter((c) => !['head', 'hat', 'ear', 'cloak'].includes(c.name))] } };
})();
const skins = { piglin: png(piglinSkin), cube: png(cubeSkin), strider: png(striderSkin) };

type Kind = 'piglin' | 'cube' | 'strider';
/** step 走了几格（步态跟着走） */
const partsOf = (kind: Kind, step: number): Record<string, PartPose> => {
  if (kind === 'piglin') {
    const legs = Math.cos(step * 2.2) * 0.8, arm: PartPose = { rot: [-Math.PI / 2.25, 0, 0] }, r: PartPose = { rot: [legs, 0, 0] }, l: PartPose = { rot: [-legs, 0, 0] };
    return { right_arm: arm, right_sleeve: arm, left_arm: arm, left_sleeve: arm, right_leg: r, right_pants: r, left_leg: l, left_pants: l };
  }
  if (kind === 'strider') {
    const w = step * 1.9, s = 0.6;
    return { body: { rot: [0, 0, 0.1 * Math.sin(w) * 4 * s], offset: [0, 2 - 2 * Math.cos(w) * 2 * s, 0] }, right_leg: { rot: [Math.sin(w / 2 + Math.PI) * 2 * s, 0, 0] }, left_leg: { rot: [Math.sin(w / 2) * 2 * s, 0, 0] } };
  }
  // 岩浆怪：蹦起来一节节拉开
  const f = Math.max(0, Math.sin(step * Math.PI)) * 0.9;
  return Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`cube${i}`, { offset: [0, -(4 - i) * f * 1.7, 0] }]));
};
const Mob: React.FC<{ kind: Kind; at: V3; yaw: number; step: number; size?: number; opacity: number }> = ({ kind, at, yaw, step, size = 1, opacity }) => {
  const hop = kind === 'cube' ? Math.max(0, Math.sin(step * Math.PI)) : 0, f = 1 / (1 + 0.35 * hop), scale: V3 = kind === 'cube' ? [size * f, size * f, size / f] : [1, 1, 1];
  return (
    <group position={[at[0], at[1], at[2] + hop * 1.1]} rotation={[0, 0, rad(yaw) + Math.PI]} scale={scale}>
      <EntityModel model={kind === 'piglin' ? piglin : kind === 'cube' ? models['岩浆怪'] : models['炽足兽']} tex={skins[kind]} pose={partsOf(kind, step)} opacity={opacity} />
    </group>
  );
};
const y = -pillar.z;
/** 谁、过到几成时间时露面、露多久、从哪走到哪（离断口、离地都写在坐标里） */
const seen: readonly { kind: Kind; from: number; to: number; a: V3; b: V3; size?: number }[] = [
  { kind: 'piglin', from: 0.12, to: 0.18, a: [35.2, y + 1.4, 0], b: [41.5, y + 0.8, 0] },
  { kind: 'cube', from: 0.29, to: 0.35, a: [45.5, y + 1.6, 0], b: [38.6, y + 2.4, 0], size: 2 },
  { kind: 'strider', from: 0.47, to: 0.53, a: [37.5, y + 3.6, 0], b: [47, y + 1.4, 0] },
  { kind: 'piglin', from: 0.665, to: 0.71, a: [49, y + 1.2, 0], b: [44, y + 1.8, 0] },
  { kind: 'piglin', from: 0.68, to: 0.725, a: [50.5, y + 2.4, 0], b: [45.4, y + 3, 0] },
  { kind: 'cube', from: 0.86, to: 0.91, a: [36, y + 1.1, 0], b: [43, y + 0.9, 0], size: 1.4 },
];
/** age 过了几成（0～1）。每只后面拖两个淡影子：时间过得快，一帧里它已经走出好几步 */
export const Passersby: React.FC<{ age: number }> = ({ age }) => (
  <>
    {seen.flatMap((s, i) => {
      const k = (age - s.from) / (s.to - s.from);
      if (k < 0 || k >= 1) return [];
      const yaw = (Math.atan2(-(s.b[0] - s.a[0]), s.b[1] - s.a[1]) * 180) / Math.PI, far = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), fade = clamp01(Math.min(k, 1 - k) * 6);
      return [0, 1, 2].map((g) => { const u = clamp01(k - g * 0.13), p = lerpV(s.a, s.b, u); return <Mob key={`${i}-${g}`} kind={s.kind} at={[p[0], p[1], groundY]} yaw={yaw} step={far * u} size={s.size} opacity={[0.92, 0.4, 0.18][g]! * fade} />; });
    })}
  </>
);
