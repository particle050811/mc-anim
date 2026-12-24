// 抽刀那一段自己的画面，放在场景坐标那层：左手边的裂缝、扯下来甩出去的狐狸面具、正从洞里出来的刀上的光。几时有、在哪由 双刀-抽刀.ts 定；刀上缠的电和别的段一样在场景那边画，强弱问 DrawScene 的 spark。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { type BedrockModel, BedrockModelView, boneGeometry } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { vDot, vLen, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { bladeSpecs, dualBladeCenterY, sheathLength } from '../../../物品/双刀/刀位.ts';
import { foxBladeMatrix, foxBladeMount, foxBladeScale, foxBoneMatrix, foxHandBone } from '../../../物品/双刀/握刀.tsx';
import { foxBones, foxModelData, foxStance } from '../../../角色/酒狐.tsx';
import type { FoxMoment } from '../../../角色/酒狐飘动.ts';
import { Rifts } from '../../../特效/裂缝.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import { hues, type Hue } from '../../../特效/颜色.ts';
import { Band } from '../../../特效/逐帧件.ts';
import type { DrawScene } from './双刀-抽刀.ts';

type StateAt = (t: number) => FoxMoment;
/** 面具那根骨骼平时缩成 0，问它在哪的时候放开 */
const boneAt = ({ loc, yaw, pose }: FoxMoment, bone: string) => foxBoneMatrix(foxStance(loc, yaw, pose), { ...foxBones(pose), Mask: {} }, bone);

// ── 面具：扯的时候跟着左手走，手腕一翻，画着狐狸脸的那面朝镜头；离手以后打着转飞出去 ──
/** 只有面具那根骨骼的模型，关节就在原点；和它的正中（像素） */
const maskBone = foxModelData.bones.find((x) => x.name === 'Mask')!, maskOnly: BedrockModel = { ...foxModelData, bones: [{ ...maskBone, parent: undefined }] };
const middle = (() => { const g = boneGeometry(maskBone, foxModelData.texW, foxModelData.texH)!; g.computeBoundingBox(); return g.boundingBox!.getCenter(new THREE.Vector3()); })();
const partsOf = (m: THREE.Matrix4) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); m.decompose(p, q, new THREE.Vector3()); return { center: middle.clone().applyMatrix4(m), q }; };
const LooseMask: React.FC<{ t: number; scene: DrawScene; stateAt: StateAt }> = ({ t, scene: { when, mask, way }, stateAt }) => {
  if (t < when.rip || t > when.fling + 0.6) return null;
  const carried = boneAt(stateAt(Math.min(t, when.fling)), foxHandBone.L).multiply(boneAt(stateAt(when.rip), foxHandBone.L).invert()).multiply(boneAt(stateAt(when.rip), 'Mask'));
  const { center, q } = partsOf(carried), front = new THREE.Vector3(...way(mask.front)), up = new THREE.Vector3(...way(mask.up)), x = new THREE.Vector3().crossVectors(front, up).normalize(), y = new THREE.Vector3().crossVectors(x, front);
  // 面具自己的坐标：右 +X、上 +Y、脸朝 −Z
  q.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, front.clone().negate())), smoothstep(when.rip, when.fling, t));
  const age = Math.max(0, t - when.fling), move = mask.move(age);
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(front, mask.turn(age))).premultiply(new THREE.Quaternion().setFromAxisAngle(y, 0.35 * mask.turn(age)));
  center.add(new THREE.Vector3(...move));
  const size = JIUHU.scale, m = new THREE.Matrix4().compose(center, q, new THREE.Vector3(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(middle.clone().negate()));
  return <group matrix={m.multiply(skeletonMatrix(maskOnly, 'Mask', {}, size).invert())} matrixAutoUpdate={false}><BedrockModelView model={maskOnly} scale={size} /></group>;
};

// ── 往外抽的时候：刀身出来多少亮多少，洞面切着刀的地方一团光；刀尖脱出那一下最亮 ──
const { z: along } = bladeSpecs.vergil, rows = 10, aura: Hue = { ...hues.blue, core: hues.blue.body };
const bladeLight = (t: number, { act, when, rift, drawn }: DrawScene, stateAt: StateAt): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const out = t - when.out, k = smoothstep(0.12, 0.6, drawn(t)), blaze = out < -0.035 ? 0 : smoothstep(-0.035, 0, out) * Math.exp(-Math.max(0, out - 0.017) / 0.05);
  if (t < when.pull || out > 0.3 || k + blaze <= 0.02) return { ribbons: [], glows: [] };
  const { loc, yaw, pose } = stateAt(t), bones = foxBones(pose), { aimL } = pose;
  const blade = foxBladeMatrix(foxStance(loc, yaw, pose), bones, 'L', foxBladeMount('L', { aim: { tip: [aimL[0], aimL[1], aimL[2]], edge: [aimL[3], aimL[4], aimL[5]] }, bones }));
  // 顺着刀身的弧铺，刀尖还在洞那边就只铺到洞面
  const n = vNorm(rift.normal), path: V3[] = [], eye = act.shots[0]!.cam(t).pos;
  let before = 0;
  for (let i = 0; i <= rows; i++) {
    const z = lerp(along.habaki, along.tip, i / rows), p = new THREE.Vector3(0, dualBladeCenterY('vergil', z), z).applyMatrix4(blade).toArray() as V3, far = vDot(vSub(p, rift.at), n);
    if (far < 0 && out < 0) { if (i) path.push(lerpV(path[i - 1]!, p, before / (before - far))); break; }
    path.push(p);
    before = far;
  }
  if (path.length < 2) return { ribbons: [], glows: [] };
  const end = path[path.length - 1]!, fade = 1 - smoothstep(0.05, 0.3, out), blue = hues.blue.body;
  const off = (far: number) => path.map((p) => vMad(p, vNorm(vSub(eye, p)), far)), wide = (_: V3, i: number) => Math.min(1, 0.35 + i * 0.4), core = 0.034 * (1 + 1.3 * blaze);
  const ribbons: Ribbon[] = [
    // 刀身背后垫一圈青蓝的光，刀上的花纹照样看得见；到洞面那头收窄，不然切出一道直边
    new Band(off(-0.05), path.map((p, i) => 0.105 * wide(p, i) * Math.min(1, 0.25 + vLen(vSub(end, p)) / 0.2)), 'beam', aura, 0.85 * k * fade, 62, 0.9, 6),
    // 芯子往镜头这边挪一点，盖在刀身上，不然埋在刀里头
    new Band(off(0.04), path.map((p, i) => core * wide(p, i)), 'beam', hues.blue, Math.min(1, k * 0.55 * fade + 0.9 * blaze), 61, 0.9 + blaze, 6, 0.1),
  ];
  const glows: GlowItem[] = [new Glow(end, undefined, 0.1 + 0.28 * blaze, blue, Math.min(1, 0.75 * k * fade + blaze), 0.8, 0.15 + 0.45 * blaze)];
  // 刀尖上横着拉开一道细光
  if (blaze > 0.05) { const side: V3 = [Math.cos(rad(yaw)), Math.sin(rad(yaw)), 0], far = 0.95 * blaze; glows.push(new Glow(vMad(end, side, -1.2 * far), vMad(end, side, 0.25 * far), 0.011, blue, blaze, 0.9, 0.6)); }
  return { ribbons, glows };
};

// ── 裂缝合上：碎光从并拢的那道线上脱开，在她身后兜半圈落到左胯，凝成第二把鞘（这时镜头在她身后） ──
/** 左胯那把鞘挂在哪：同 角色/酒狐.tsx 的 sheathAt；鞘口在原点，往 +Z 是鞘尾 */
const sheathSeat = new THREE.Matrix4().makeTranslation(-4.3, -2.7, -1.6).multiply(new THREE.Matrix4().makeRotationY(rad(-14))).multiply(new THREE.Matrix4().makeRotationX(rad(28))).multiply(new THREE.Matrix4().makeScale(foxBladeScale * 0.92, foxBladeScale * 0.92, foxBladeScale * 0.92));
const shardCount = 26, sheathRows = 8, afterglow = 0.36;
const sheathLight = (t: number, { rift, sheathed, way }: DrawScene, stateAt: StateAt): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const age = t - sheathed, ribbons: Ribbon[] = [], glows: GlowItem[] = [];
  if (age < -0.12 || age > afterglow) return { ribbons, glows };
  const m = boneAt(stateAt(t), 'UpperBody').multiply(sheathSeat), end = sheathLength('vergil'), on = (k: number): V3 => new THREE.Vector3(0, dualBladeCenterY('vergil', k * end) * 0.6, k * end).applyMatrix4(m).toArray() as V3;
  const up = vNorm(rift.up), out = way([-0.45, -0.8, 0.35]);
  for (let i = 0; i < shardCount; i++) {
    const rand = mulberry32(1700 + i * 31), k = (i + 0.5) / shardCount, leave = -0.09 + 0.05 * rand(), land = lerp(-0.012, 0.045, k * 0.7 + 0.3 * rand()), u = (age - leave) / (land - leave);
    if (u <= 0 || u >= 1) continue;
    const from = vMad(rift.at, up, rift.tall * lerp(-0.95, 0.95, rand())), to = on(k), swell = 0.4 + 0.25 * rand();
    const at = (x: number): V3 => { const s = clamp01(x) ** 1.5; return vMad(lerpV(from, to, s), out, swell * Math.sin(Math.PI * s)); };
    ribbons.push(new Band([at(u - 0.34), at(u - 0.17), at(u)], [0, 0.026, 0.014], 'beam', hues.blue, 1, 1740 + i, 0.7, 0, 3));
  }
  // 鞘身从鞘口往鞘尾亮过去，再慢慢暗回本色
  const lit = age < 0 ? smoothstep(-0.035, 0, age) : (1 - age / afterglow) ** 1.6, reach = clamp01((age + 0.035) / 0.05);
  if (lit > 0.02 && reach > 0.05) {
    const line = Array.from({ length: sheathRows + 1 }, (_, i) => on((reach * i) / sheathRows));
    ribbons.push(new Band(line, 0.11, 'beam', hues.blue, 0.95 * lit, 1770, 1.2, 0, 2), new Band(line, 0.036, 'beam', hues.white, lit, 1771, 0.7, 0, 2.2));
    glows.push(new Glow(on(0.35), undefined, 0.2 + 0.45 * lit, hues.blue.body, 0.9 * lit, 0.7, 0.3));
  }
  return { ribbons, glows };
};

export const DrawExtra: React.FC<{ t: number; scene: DrawScene; stateAt: StateAt }> = ({ t, scene, stateAt }) => {
  const blade = bladeLight(t, scene, stateAt), sheath = sheathLight(t, scene, stateAt), ribbons = [...blade.ribbons, ...sheath.ribbons], glows = [...blade.glows, ...sheath.glows];
  return (
    <>
      <Rifts items={[scene.rift]} sec={t} />
      <LooseMask t={t} scene={scene} stateAt={stateAt} />
      <StreamRibbons items={ribbons} sec={t} renderOrder={26} />
      <GlowQuads items={glows} renderOrder={27} />
    </>
  );
};
