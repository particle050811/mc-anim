// 接刀那一段自己的画面，画在画布里（场景坐标）：带鞘的刀从成刀的位置横过来落进酒狐左手，跟着手别到腰上；接住那一下荡开的一圈彩虹。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { foxBladeScale } from '../../../物品/双刀/握刀.tsx';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { foxBones, foxModelData, foxStance, infinitySheathSeat } from '../../../角色/酒狐.tsx';
import { foxStateAt } from '../全场.ts';
import { spectrum, spectrumGlsl } from '../锻刀/彩虹.ts';
import { backAt, beltAt, catchAt } from '../锻刀/时刻.ts';
import { bladeScale, heroRunes, heroSword, viewAt } from '../锻刀/聚合动作.ts';
import { catchBlade, palm } from './接刀.ts';
import { aspect } from './小工具.ts';

export const probe = new THREE.PerspectiveCamera(), inHand = foxBladeScale * JIUHU.scale, size = new THREE.Vector3(inHand, inHand, inHand);
/** 锻刀那座舞台 → 场景：摆在这一刻的镜头前，按刀在她手里的大小整个等比缩，画面上和成刀那一帧重合 */
const stageAt = (t: number) => {
  placeCamera(probe, catchBlade.shots[0]!.cam(t), aspect);
  return new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(probe.matrixWorld).scale(new THREE.Vector3().setScalar(inHand / bladeScale)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -viewAt(t).eye[2]));
};
type Seat = { at: THREE.Vector3; turn: THREE.Quaternion };
const seatOf = (m: THREE.Matrix4): Seat => { const at = new THREE.Vector3(), turn = new THREE.Quaternion(); m.decompose(at, turn, new THREE.Vector3()); return { at, turn }; };
const hip = new THREE.Matrix4().makeTranslation(...infinitySheathSeat.at).multiply(new THREE.Matrix4().makeRotationY(rad(infinitySheathSeat.turn))).multiply(new THREE.Matrix4().makeRotationX(rad(infinitySheathSeat.tilt)));
/** 这一刻她左手心在哪、刀别好了该在哪（照骨骼正解） */
const bodyAt = (t: number) => {
  const { loc, yaw, pose } = foxStateAt(t), bones = foxBones(pose), stance = foxStance(loc, yaw, pose);
  const body = new THREE.Matrix4().makeTranslation(stance.loc[0]!, stance.loc[1]!, stance.loc[2]!).multiply(new THREE.Matrix4().makeRotationZ(rad(yaw))).multiply(new THREE.Matrix4().makeRotationX(rad(pose.pitch)));
  const bone = (name: string) => body.clone().multiply(skeletonMatrix(foxModelData, name, bones, JIUHU.scale));
  return { hand: new THREE.Vector3().setFromMatrixPosition(bone('LeftHandLocator')), waist: seatOf(bone('UpperBody').multiply(hip)) };
};
/** 手攥在刀轴上第几像素：鞘口后面一截 */
const gripPx = 7.4;
/** 接住那一刻刀横成什么样：身子的坐标里，鞘尾朝后上、偏左，刃口朝下。还差一截才横平，跟着手往下带的时候再转完 */
const caughtTurn = (() => { const z = new THREE.Vector3(-0.72, 0.3, 0.42).normalize(), y = new THREE.Vector3(0, 0, 1); y.addScaledVector(z, -y.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); })();
/** 攥在手里：刀轴穿过手心；最后一帧收到腰上那个位置，和 酒狐.tsx 接着画的那把分毫不差 */
export const heldAt = (t: number): Seat => {
  const { hand, waist } = bodyAt(t), turn = caughtTurn.clone().slerp(waist.turn, smoothstep(catchAt - 0.05, beltAt - 0.09, t)), at = hand.sub(new THREE.Vector3(0, 0, gripPx * inHand).applyQuaternion(turn));
  return { at: at.lerp(waist.at, smoothstep(beltAt - 0.017, beltAt, t)), turn };
};
const caught = heldAt(catchAt);
/** 带鞘的刀这一刻在哪：换过来就开始往下落、横过来，越落越快，到她手里 */
const swordAt = (t: number): THREE.Matrix4 => {
  if (t >= catchAt) { const s = heldAt(t); return new THREE.Matrix4().compose(s.at, s.turn, size); }
  const k = clamp01((t - backAt) / (catchAt - backAt)), from = seatOf(stageAt(Math.min(t, backAt)).multiply(heroSword(t)));
  return new THREE.Matrix4().compose(from.at.lerp(caught.at, k ** 1.9), from.turn.slerp(caught.turn, k ** 1.5), size);
};
const Arriving: React.FC<{ t: number }> = ({ t }) => {
  if (t < backAt || t >= beltAt) return null;
  // 符文环在路上转到、暗到腰上那把的样子
  const k = smoothstep(backAt, beltAt, t), start = heroRunes(backAt) % (Math.PI * 2);
  return <group matrix={swordAt(t)} matrixAutoUpdate={false}><InfinityBlade sheath runeTurn={lerp(start, 5, k)} runes={lerp(1, 0.35, k)} glow={1} /></group>;
};
// ── 接住那一下 ──
const sheetVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vSeat;
void main(){
  vSeat=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
/** 一张只加光的面，颜色按片元里的 vSeat（就是 uv）算。画布用对数深度，着色器得自己带上那几段，不然只有天空那块看得见 */
const lightSheet = (geometry: THREE.BufferGeometry, body: string, uniforms: Record<string, { value: number }> = {}) => {
  const fragmentShader = `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 vSeat;\n${Object.keys(uniforms).map((name) => `uniform float ${name};`).join('')}\n${spectrumGlsl}\nvoid main(){\n#include <logdepthbuf_fragment>\n${body}\n}`;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: sheetVertex, fragmentShader, uniforms }));
  mesh.renderOrder = 14;
  return mesh;
};

/** 从手心荡开的一圈细彩虹，平躺着往四周铺，朝镜头这边斜一点 */
const Ring: React.FC<{ t: number }> = ({ t }) => {
  const age = t - catchAt, { mesh, u } = useMemo(() => {
    const u = { radius: { value: 0 }, width: { value: 1 }, power: { value: 1 } };
    const m = lightSheet(new THREE.PlaneGeometry(8, 8), 'float x=(length(vSeat-.5)*8.-radius)/width+.5; if(x<0.||x>1.) discard; gl_FragColor=vec4(spectrum(x)*smoothstep(0.,.15,x)*(1.-smoothstep(.8,1.,x))*power,1.);', u);
    m.position.set(...palm);
    m.rotation.set(rad(-8), rad(10), 0);
    return { mesh: m, u };
  }, []);
  if (age < 0 || age > 0.3) return null;
  const open = easeOutCubic(age / 0.3);
  u.radius.value = lerp(0.3, 2.3, open);
  u.width.value = lerp(0.12, 0.4, open);
  u.power.value = 0.75 * (1 - age / 0.3) ** 1.4;
  return <primitive object={mesh} />;
};

/** 刀尖扫过的那片面：外边红、里边紫的一道彩虹，越旧越淡；接住以后留在空中，从旧的那头收掉 */
const wakeSec = 0.17, wakeRows = 20, wakePx = [17.2, 24] as const;
const Wake: React.FC<{ t: number }> = ({ t }) => {
  const { mesh, at, seat } = useMemo(() => {
    const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array((wakeRows + 1) * 6), 3), seat = new THREE.BufferAttribute(new Float32Array((wakeRows + 1) * 4), 2);
    g.setAttribute('position', at);
    g.setAttribute('uv', seat);
    g.setIndex(Array.from({ length: wakeRows }, (_, k) => [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 3, 2 * k + 2, 2 * k + 1]).flat());
    const m = lightSheet(g, 'gl_FragColor=vec4(spectrum(vSeat.x)*smoothstep(0.,.3,vSeat.x)*(1.-smoothstep(.93,1.,vSeat.x))*pow(vSeat.y,1.5)*.6,1.);');
    m.frustumCulled = false;
    return { mesh: m, at, seat };
  }, []);
  const newest = Math.min(t, catchAt), oldest = Math.max(backAt, t - wakeSec);
  if (newest - oldest < 0.004) return null;
  for (let k = 0; k <= wakeRows; k++) {
    const u = k / wakeRows, sec = lerp(oldest, newest, u), sword = swordAt(Math.min(sec, catchAt - 1e-4));
    wakePx.forEach((px, i) => { at.setXYZ(2 * k + i, ...new THREE.Vector3(0, 0, px).applyMatrix4(sword).toArray()); seat.setXY(2 * k + i, i, (1 - (t - sec) / wakeSec) * smoothstep(0, 0.4, u)); });
  }
  at.needsUpdate = seat.needsUpdate = true;
  return <primitive object={mesh} />;
};

/** 手心里一亮，迸开一小把彩色的火星：小，别盖住手和刀 */
const sparks = (() => { const rand = mulberry32(3060); return Array.from({ length: 46 }, () => { const a = rand() * Math.PI * 2, h = rand() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - h * h)); return { dir: [Math.cos(a) * q, Math.sin(a) * q, h] as V3, speed: 1.2 + 4.2 * rand() ** 1.6, life: 0.12 + 0.22 * rand(), size: 0.003 + 0.005 * rand(), hue: rand() }; }); })();
const caughtGlow = (t: number): Glow[] => {
  const age = t - catchAt;
  if (age < 0 || age > 0.34) return [];
  const out = [new Glow(palm, undefined, 0.34, [0.5, 0.85, 1.2], 0.5 * Math.exp(-age * 22)), new Glow(palm, undefined, 0.09, [1.2, 1.5, 1.8], 1.1 * Math.exp(-age * 30), 0.6)];
  for (const s of sparks) {
    if (age > s.life) continue;
    const go = (sec: number): V3 => { const r = 0.05 + (s.speed * (1 - Math.exp(-7 * sec))) / 7; return [palm[0] + s.dir[0] * r, palm[1] + s.dir[1] * r, palm[2] + s.dir[2] * r - 2 * sec * sec]; };
    out.push(new Glow(go(Math.max(0, age - 0.02)), go(age), s.size, spectrum(s.hue, 1.3), 1.4 * (1 - age / s.life), 0.4));
  }
  return out;
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < backAt || t > beltAt + 0.4) return null;
  return (
    <>
      <Arriving t={t} />
      <Ring t={t} />
      <Wake t={t} />
      <GlowQuads items={caughtGlow(t)} />
    </>
  );
};
