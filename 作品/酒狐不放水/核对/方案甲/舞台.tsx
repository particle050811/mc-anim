// 头尾两截教堂前的三维镜头：人、姿势、表情、光照正片那两刻的，机位、终端屏幕和刀自己来。
// 开头推进到终端屏幕铺满画面，正好对上像素景的第一帧；结尾刀从像素画里那个角度原地接过来，落进她左手，别上腰，末帧机位姿势和正片下一段的头一帧一样。
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { ZUp } from '@engine/段/核对画面.tsx';
import { lerpRig, type Cam } from '@engine/core/机位.ts';
import { clamp01, easeInOutCubic, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { makeCamera, placeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png } from '@engine/model/贴图.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { PinkChurch } from '@库/地点/粉色教堂.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import handheldPng from 'asset:贴图/界面/AE终端/wireless_crafting_terminal';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { ChurchLamps } from '../../地点/教堂外/教堂灯.tsx';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { FightingFox, foxBones, foxStance } from '../../角色/酒狐.tsx';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import { foxBladeMatrix } from '../../物品/双刀/握刀.tsx';
import { InfinityBlade, infinityBlade } from '../../物品/无尽拔刀剑.tsx';
import { terminalMount, terminalScreen } from '../../物品/手持终端.tsx';
import { GroundMarks } from '../../特效/地痕.tsx';
import { PetalField } from '../../特效/花瓣.tsx';
import { barAt as b } from '../../配乐/雨爱.ts';
import { moodAt } from '../../场/1-教堂前/光色.ts';
import { foxAt, foxFaceAt, foxGear, foxStateAt, gusts, hairWindAt, impacts, lightsAt, marks, onStill, puffs, shotAt, stillSec, windAt } from '../../场/1-教堂前/全场.ts';
import { beltAt, catchAt } from '../../场/1-教堂前/锻刀/时刻.ts';
import { heldAt, inHand } from '../../场/1-教堂前/戏/接刀-画面.tsx';
import { toBrace } from '../../场/1-教堂前/戏/交接.ts';
import { aspect, cam } from '../../场/1-教堂前/戏/小工具.ts';
import { center, slope, spread } from './化刀.ts';
import { cue } from './共用.ts';
import { paintUi, uiSize } from './合成景.ts';
import { H, sheetOf, W } from './像素.ts';

const page = { w: 1280, h: 720 }, v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);

// ── 开头：镜头一头扎进终端屏幕 ──
/** 比正片那台再往上托一点，手只捏着下沿的壳，不挡「开始」 */
const mount = terminalMount.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.16, 0));
const screenMatrix = (t: number) => { const s = foxStateAt(t); return foxBladeMatrix(foxStance(s.loc, s.yaw, s.pose), foxBones(s.pose), 'L', mount.clone()); };
const pushFrom = b(20, 0.95), pushTo = cue.press;
/** 正对屏幕、屏幕上下沿正好顶满画面的机位 */
const facing = (t: number, from: Cam): Cam => {
  const m = screenMatrix(t), at = new THREE.Vector3(0, terminalScreen.y, 0).applyMatrix4(m), up = new THREE.Vector3().setFromMatrixColumn(m, 1), normal = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize(), size = terminalScreen.size * up.length(), fov = 40;
  if (normal.dot(v3(from.pos).sub(at)) < 0) normal.negate();
  const pos = at.clone().addScaledVector(normal, size / 2 / Math.tan((fov * Math.PI) / 360)), look = (roll: number) => cam(pos.toArray() as [number, number, number], at.toArray() as [number, number, number], fov, roll);
  const tilt = (roll: number) => { const c = makeCamera(look(roll), page.w, page.h, { near: 0.01, far: 100 }), q = projectToPicture(c, at.clone().addScaledVector(up, 0.1).toArray(), page.w, page.h); return Math.atan2(q.x - page.w / 2, page.h / 2 - q.y) * (180 / Math.PI); };
  const off = tilt(0);
  return look(Math.abs(tilt(off)) < Math.abs(tilt(-off)) ? off : -off);
};
/** 扎进屏幕扎到几成 */
const diving = (t: number) => clamp01((t - pushFrom) / (pushTo - pushFrom));
const openingCam = (t: number): Cam => { const film = shotAt(t).cam(t), k = diving(t); return k <= 0 ? shakeCam(film, t, impacts) : lerpRig(film, facing(t, film), easeInOutCubic(k)); };
const shell = [{ tex: png(handheldPng) }];
/** 终端屏幕：和像素世界里那台画的是同一张 */
const Terminal: React.FC<{ t: number }> = ({ t }) => {
  const own = useMemo(() => { const g = sheetOf(uiSize, uiSize), texture = new THREE.CanvasTexture(g.canvas); texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 8; texture.colorSpace = THREE.SRGBColorSpace; return { g, texture, material: new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }) }; }, []);
  paintUi(own.g, t); own.texture.needsUpdate = true;
  const place = useMemo(() => { const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(); mount.decompose(at, turn, size); return { at, turn, size }; }, []);
  return <group position={place.at} quaternion={place.turn} scale={place.size}><ItemSprite layers={shell} emissive={0.05} shadow={false} />{[0, 1].map((side) => <mesh key={side} position={[0, terminalScreen.y, side ? -0.034 : 0.034]} rotation={[0, side * Math.PI, 0]} material={own.material}><planeGeometry args={[terminalScreen.size, terminalScreen.size]} /></mesh>)}</group>;
};

// ── 结尾：刀悬在像素画里的角度，横过来落进她左手 ──
const filmEnd = shotAt(b(31) - 0.004).cam(toBrace.t), hang = cam([38.62, -127.32, 8.12], [36.4, -128.9, 8.42], 38), meet = cam([38.3, -127.2, 8.62], [36.42, -128.84, 8.2], 37);
const endingCam = (t: number): Cam => (t < cue.caught ? lerpRig(hang, meet, smoothstep01(clamp01((t - cue.crumble) / (cue.caught - cue.crumble)))) : lerpRig(meet, filmEnd, smoothstep01(clamp01((t - cue.caught) / (b(31) - cue.caught)))));
export const rigAt = (t: number): Cam => (t < b(25) ? openingCam(t) : shakeCam(endingCam(t), t, impacts));
const size = new THREE.Vector3(inHand, inHand, inHand);
/** 屏幕上和像素画里那把一样长、一样斜，侧面朝镜头 */
const hoverAt = (t: number) => {
  const c = endingCam(Math.min(t, cue.gone)), camera = makeCamera(c, page.w, page.h, { near: 0.01, far: 100 }), toWorld = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(camera.matrixWorld), tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
  const far = ((infinityBlade.tip - infinityBlade.pommel) * inHand) / ((spread / H) * 2 * tan), turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.sin(slope), Math.cos(slope), 0), new THREE.Vector3(-Math.cos(slope), -Math.sin(slope), 0));
  const at = new THREE.Vector3(((center[0] - W / 2) / H) * 2 * tan * far, -((center[1] - H / 2) / H) * 2 * tan * far, -far).applyMatrix4(toWorld), q = new THREE.Quaternion().setFromRotationMatrix(toWorld).multiply(new THREE.Quaternion().setFromRotationMatrix(turn));
  return { at: at.sub(new THREE.Vector3(0, 0, (inHand * (infinityBlade.tip + infinityBlade.pommel)) / 2).applyQuaternion(q)), turn: q };
};
/** 刀在画面里打着转落下来：先绕着镜头的方向转半圈，剩下的零头一路补上。直接取最短的转法刀会冲着镜头翻过去，缩成一小团 */
const swinging = (from: THREE.Quaternion, to: THREE.Quaternion, axis: THREE.Vector3, k: number) => {
  const flat = (q: THREE.Quaternion) => { const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return z.addScaledVector(axis, -z.dot(axis)).normalize(); }, a = flat(from), z = flat(to);
  let angle = Math.atan2(axis.dot(a.clone().cross(z)), a.dot(z)); if (angle < 0) angle += Math.PI * 2;
  const whole = new THREE.Quaternion().setFromAxisAngle(axis, angle).multiply(from), rest = to.clone().multiply(whole.invert());
  return new THREE.Quaternion().slerp(rest, k).multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle * k)).multiply(from);
};
/** 像素世界刚化开刀就开始往下落 */
const dropFrom = cue.crumble + 0.1;
/** 刀的正中，免得转的时候绕着柄头甩 */
const middle = new THREE.Vector3(0, 0, (inHand * (infinityBlade.tip + infinityBlade.pommel)) / 2);
const swordAt = (t: number): THREE.Matrix4 => {
  if (t >= catchAt) { const s = heldAt(t); return new THREE.Matrix4().compose(s.at, s.turn, size); }
  const from = hoverAt(t), to = heldAt(catchAt), k = clamp01((t - dropFrom) / (catchAt - dropFrom)), rig = endingCam(t), axis = v3(rig.pos).sub(v3(rig.tgt)).normalize(), turn = swinging(from.turn, to.turn, axis, smoothstep01(k) ** 1.15), a = from.at.clone().add(middle.clone().applyQuaternion(from.turn)), z = to.at.clone().add(middle.clone().applyQuaternion(to.turn));
  const at = a.lerp(z, k ** 2); at.z += 0.16 * Math.sin(Math.PI * Math.min(1, k * 1.25)) * (1 - k);
  return new THREE.Matrix4().compose(at.sub(middle.clone().applyQuaternion(turn)), turn, size);
};
const Rig: React.FC<{ rig: Cam; near: number }> = ({ rig, near }) => { const { camera, gl } = useThree(); gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = fieldExposure; placeCamera(camera as THREE.PerspectiveCamera, rig, aspect, { near, far: 4000 }); return null; };
/** 单画一层刀：像素世界还在的时候它是画面里唯一高清的东西 */
export const FloatingBlade: React.FC<{ t: number; power: number; opacity?: number }> = ({ t, power, opacity = 1 }) => (
  <AbsoluteFill style={{ opacity, transformOrigin: `${(center[0] / W) * 100}% ${(center[1] / H) * 100}%`, transform: `scale(${1 + 0.09 * power ** 1.6})`, filter: `brightness(${1 + 1.5 * power ** 2}) drop-shadow(0 0 ${6 + 26 * power}px rgba(205,225,255,0.95))` }}>
    <ThreeCanvas width={page.w} height={page.h} dpr={canvasDpr(1)} gl={{ antialias: true, alpha: true }}>
      <Rig rig={endingCam(Math.max(t, cue.crumble))} near={0.05} />
      <ambientLight intensity={2.2} />
      <ZUp><directionalLight position={[60, -100, 60]} intensity={2.4} color="#e8e4ff" /><group matrix={swordAt(Math.max(t, cue.crumble))} matrixAutoUpdate={false}><InfinityBlade sheath runes={0} glow={0.6 + power} /></group></ZUp>
    </ThreeCanvas>
  </AbsoluteFill>
);

const stillGusts = onStill(gusts), stillMarks = onStill(marks), stillPuffs = onStill(puffs);
export const Stage: React.FC<{ t: number }> = ({ t: now }) => {
  // 头一帧的秒有零头，会落到上一段去
  const t = Math.max(now, b(20) + 0.002);
  const rig = rigAt(t), s = foxStateAt(t), mood = moodAt(t), still = stillSec(t), opening = t < b(25), gear = foxGear(t), age = t - catchAt, worn = t >= beltAt;
  // 镜头贴上终端的时候把照脸的灯收掉，白壳子才不会晃眼
  const hush = opening ? 1 - 0.9 * smoothstep01(diving(t) * 1.4 > 1 ? 1 : diving(t) * 1.4) : 1;
  return (
    <AbsoluteFill>
      <ThreeCanvas width={page.w} height={page.h} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
        <FieldSky {...mood} sec={t} air={still} />
        <Rig rig={rig} near={opening ? 0.02 : 0.05} />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ZUp>
          <ChurchField /><PinkChurch /><ChurchLamps />
          <PetalField sec={still} gusts={stillGusts} wind={windAt} runs={(ago) => [foxAt(t - ago)]} marks={stillMarks} />
          <FightingFox loc={s.loc} yaw={s.yaw} pose={s.pose} {...gear} runes={[0.35 * smoothstep(beltAt, beltAt + 0.16, t), 5]} face={foxFaceAt(t)} flow={foxFlow(foxStateAt, t, hairWindAt)} tail={t * 1.4} attach={opening ? { LeftHandLocator: <Terminal t={t} /> } : undefined} />
          <ActorLights {...mood} rig={rig} actors={[{ at: s.loc, front: hush }]} />
          <GroundMarks items={marks} sec={t} />
          <DustPuffs puffs={stillPuffs} sec={still} />
          {!opening && !worn && <group matrix={swordAt(t)} matrixAutoUpdate={false}><InfinityBlade sheath runes={0} glow={1 + 0.8 * (age > 0 ? Math.exp(-age * 14) : 0)} /></group>}
          <FxLightPool lights={lightsAt(t).map((l) => ({ ...l, intensity: l.intensity * hush }))} />
        </ZUp>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
