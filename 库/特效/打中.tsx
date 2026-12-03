// 打中那一下的画（计划、时间、坐标见 打中计划.ts 文件头）：`<HitBursts plans sec cam />` 放进场景坐标（Z 朝上）的组里，和方块网格同一层。
// 画三样：闪光、星芒、光晕、火星用 GlowQuads 一次画完（加色、测深度）；闪光和光晕再进一份夜幕泛光那一路（bloomLayer，画布里有 NightfallBloom 才有用）；
//   碎屑方块一个 InstancedMesh（受光：FxLightPool 的灯照得到它们）；烟是原版 poof（VanillaParticles）。
// 不在这里的：灯（hitBurstLights 交给画布里唯一的 FxLightPool）、扭曲（plan.shocks 交给 ShockDistortion）、反色帧（反色帧.tsx）、屏幕裂纹（屏幕裂纹叠层.tsx）、震屏（plan.impacts 交给 shakeCam）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { rad } from '../../engine/core/数学.ts';
import { lensToFov, sightDir, type Cam } from '../../engine/core/机位.ts';
import { GlowQuads } from './光片.tsx';
import { VanillaParticles } from './原版粒子.tsx';
import { bloomLayer } from './夜幕刀光/共用.tsx';
import { activeBursts, hitBurstDebrisAt, hitBurstGlows, hitBurstHalos, hitBurstSmoke, type DebrisCube, type HitBurstPlan, type ViewAxes } from './打中计划.ts';
import { vCross, vNorm, vRotate } from './向量.ts';

/** 机位在画面上的右、上（场景坐标，算进 roll）：星芒贴着画面摆；给了宽高比再带上眼睛、视线、竖直半视角，闪光、火星按画面封顶（打中计划.ts 的 ViewAxes） */
export const viewAxesOf = (cam: Cam, aspect?: number): ViewAxes => {
  const forward = sightDir(cam);
  const right0 = vNorm(vCross(forward, [0, 0, 1]), [1, 0, 0]);
  const up0 = vCross(right0, forward);
  const axes = cam.roll ? { right: vRotate(right0, forward, -rad(cam.roll)), up: vRotate(up0, forward, -rad(cam.roll)) } : { right: right0, up: up0 };
  return aspect ? { ...axes, eye: cam.pos, forward, tanHalf: Math.tan(rad(lensToFov(cam.lens, aspect)) / 2) } : axes;
};

const box = new THREE.BoxGeometry(1, 1, 1);
const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpAxis = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();

/** 碎屑方块：单位方盒按实例摆，颜色按实例给；受场景光 */
export const DebrisCubes: React.FC<{ items: readonly DebrisCube[] }> = ({ items }) => {
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, items.length))));
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), cap);
    m.frustumCulled = false;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    return m;
  }, [cap]);
  useEffect(() => () => (mesh.material as THREE.Material).dispose(), [mesh]);
  items.forEach((c, i) => {
    tmpQuat.setFromAxisAngle(tmpAxis.set(c.axis[0], c.axis[1], c.axis[2]), c.angle);
    tmpMatrix.compose(tmpPos.set(c.p[0], c.p[1], c.p[2] + c.size / 2), tmpQuat, tmpScale.setScalar(Math.max(1e-4, c.size)));
    mesh.setMatrixAt(i, tmpMatrix);
    mesh.setColorAt(i, tmpColor.set(c.color));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return items.length ? <primitive object={mesh} /> : null;
};

/**
 * 几下打中这一刻的画。cam：这一帧的机位（星芒贴画面、贴脸的镜头闪光和火星按画面封顶）；bloom：光晕也进夜幕泛光（默认要）；
 * smoke：画落地、撞墙那几档的原版 poof（默认要）。原版 poof 不受光，暗场里是一块块纯白像素，尘另有出处的画布关掉（古城借刀：落地、撞墙的尘走烟尘计划）
 */
export const HitBursts: React.FC<{ plans: readonly HitBurstPlan[]; sec: number; cam?: Cam; bloom?: boolean; smoke?: boolean }> = ({ plans, sec, cam, bloom = true, smoke: withSmoke = true }) => {
  const aspect = useThree((s) => s.size.width / s.size.height);
  const live = activeBursts(plans, sec);
  const view = cam ? viewAxesOf(cam, aspect) : undefined;
  const glows = live.flatMap((p) => hitBurstGlows(p, sec, view));
  // 泛光那一路只放光晕（大、淡的圆点）：离屏图没有场景深度，细火星放进去会隔着身子透出来；泛光合成还会把它原样再加一遍，所以压到三成
  const soft = bloom ? live.flatMap((p) => hitBurstHalos(p, sec, view)).map((g) => ({ ...g, alpha: g.alpha * 0.3 })) : [];
  const debris = live.flatMap((p) => hitBurstDebrisAt(p, sec));
  const smoke = withSmoke ? hitBurstSmoke(live, sec) : [];
  return (
    <>
      <GlowQuads items={glows} />
      {soft.length > 0 && <GlowQuads items={soft} layer={bloomLayer} />}
      <DebrisCubes items={debris} />
      {smoke.length > 0 && <VanillaParticles spawns={smoke} sec={sec} size={1} />}
    </>
  );
};

