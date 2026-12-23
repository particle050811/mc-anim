// 战场的天和光。这里是地狱顶上：没有云、没有太阳、没有蓝天、没有星星（用户 12-23），四周还是樱花树，不要下界的暗红雾和绯红菌林（用户 12-22）。
// 天怎么画在 地狱天.ts，空气里的余烬在 余烬.tsx。要的是暗底子：法术和刀光才亮得出来，人要从背景里跳出来。
// 灯：地平线最旺的那一片火从西南偏西低低地扫过来，带长影子；影子里只剩头顶一点冷紫；底下岩浆往上映一点暗红。世界劈开以后换成裂口那边照过来的星光。
// 人另外打光（ActorLights）：背后一盏勾轮廓，镜头这边一盏托脸，只照人，不照地。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { azimuthToVec } from '@engine/light/环境.ts';
import { DirFogLayer, SelfLightLayer, ShadowMainLight } from '@engine/light/环境部件.tsx';
import { hellSkyGlsl, hellUniforms } from './地狱天.ts';
import { Embers } from './余烬.tsx';

/** 火光最旺的那一边：西南偏西，贴着地平线。往北看教堂时光从左手边扫过来，正立面的起伏、人的半边身子都吃得到；影子有身高的四倍多长 */
const fireFrom = azimuthToVec(238, 13);
/** 世界劈开以后星空的光：从裂口那边（正东）照过来 */
const riftFrom = azimuthToVec(82, 28);
export const fieldExposure = 1.05;

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4( ( modelMatrix * vec4( position, 0.0 ) ).xyz * 900.0 + cameraPosition, 1.0 );
  gl_Position = p.xyww;
  #ifdef RASTER_DEPTH
    gl_Position.z = 0.0;
  #endif
}`;
const fragmentShader = /* glsl */ `
varying vec3 vDir;
${hellSkyGlsl}
void main() {
  vec3 d = normalize( vDir );
  // 暗部渐变很缓，八位颜色会断成一圈圈，加半级抖动
  float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
  gl_FragColor = vec4( hellSky( d, max( length( fwidth( d ) ) * 0.7, 1e-5 ) ) + grain / 200.0, 1.0 );
}`;

const mixColor = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

export type FieldLight = {
  /** 压暗全场几成 */
  dim?: number;
  /** 火光多旺（0～1）；她张开结界以后是 1 */
  ember?: number;
  /** 世界劈开以后，星空照进来几成 */
  star?: number;
};
/** 火光一直在轻轻跳 */
const flicker = (t: number) => 1 + 0.035 * Math.sin(t * 5.1) + 0.022 * Math.sin(t * 11.7 + 1.3) + 0.03 * Math.sin(t * 1.9 + 4);

/** sec 场里的秒；air 空气里的东西飘到第几秒（抽空那一小节几乎停住），不给就用 sec；dome 给 false 就不画天，只留灯和雾（世界劈开以后天也裂成两半，由 场/1-教堂前/劈开/天壳.tsx 画） */
export const FieldSky: React.FC<FieldLight & { sec?: number; air?: number; shadowFar?: number; dome?: boolean }> = ({ dim = 0, ember = 0.3, star = 0, sec = 0, air = sec, shadowFar = 260, dome: whole = true }) => {
  const dome = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { ...hellUniforms }, userData: { rasterDepth: true } }),
    [],
  );
  hellUniforms.hellMood.value.set(dim, ember, star, air);
  hellUniforms.hellFire.value.set(fireFrom[0], fireFrom[1]).normalize();
  const light = 1 - 0.92 * dim, hot = clamp01((ember - 0.3) / 0.7), starry = star > 0;
  const haze = `#${new THREE.Color('#2b0f1a').lerp(new THREE.Color('#3d1016'), hot).lerp(new THREE.Color('#131a36'), star * 0.7).multiplyScalar(1 - 0.9 * dim).getHexString()}`;
  const key = starry ? { dir: riftFrom, color: '#a9c6ff', strength: 3.6 * star } : { dir: fireFrom, color: mixColor(mixColor('#ffbd98', '#ff9468', hot), '#c4607c', clamp01((dim - 0.3) / 0.5)), strength: lerp(5, 4.5, hot) * light * flicker(sec) };
  return (
    <>
      <SelfLightLayer k={0.05 * light} />
      <fogExp2 attach="fog" args={[haze, Math.sqrt(Math.LN2) / 210]} />
      <DirFogLayer opts={{ sunDir: [...fireFrom], color: mixColor('#5c2014', '#7c2412', hot), strength: 0.75 * (1 - 0.9 * dim) * (1 - star) }} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        {/* 天最后画：前面挡住的地方不用算 */}
        {whole && <mesh material={dome} frustumCulled={false} renderOrder={90}>
          <sphereGeometry args={[1, 64, 40]} />
        </mesh>}
        <ShadowMainLight lightDir={[...key.dir] as V3} normalize 色={key.color} strength={key.strength} shadowFar={shadowFar} splitDist={300} />
        <hemisphereLight args={[mixColor('#7a72c8', '#a9bcff', star), mixColor('#8c3a30', '#4a5aa8', star), lerp(0.78, 0.6, hot) * light + 0.55 * star]} position={[0, 0, 1]} />
        <ambientLight color={mixColor('#8a5c8c', '#8fa2e6', star)} intensity={0.24 * light + 0.22 * star} />
        <Embers time={air} amount={lerp(0.5, 1, hot) * (1 - 0.6 * star)} glow={lerp(0.8, 1.15, hot) * (1 - 0.55 * dim)} />
      </group>
    </>
  );
};

/** 给人打的灯用这个衰减指数当记号：战场的方块（战场材质.ts）认得它，不吃这几盏，地上才不会有一圈光斑跟着人走 */
export const actorDecay = 1.75;
/** 要打光的人：脚底在哪；black 一身黑的，轮廓光要给足 */
export type LitActor = { at: V3; black?: boolean };
/** 每个人两盏，跟着镜头换位置：背后斜上方勾出帽檐、肩头和头发的边，镜头这边托住脸。放在场景坐标那层，灯数固定 */
export const ActorLights: React.FC<FieldLight & { rig: Cam; actors: readonly LitActor[] }> = ({ rig, actors, dim = 0, ember = 0.3, star = 0 }) => {
  const hot = clamp01((ember - 0.3) / 0.7), left = clamp01(1 - dim * 0.75);
  const rim = mixColor(mixColor('#ffa884', '#ff7d58', hot), dim > 0.5 ? '#b69cff' : '#9dbcff', Math.max(star, clamp01((dim - 0.3) / 0.4)));
  const soft = mixColor('#ffd9c6', '#c9d6ff', Math.max(star, clamp01((dim - 0.3) / 0.5)));
  return (
    <>
      {actors.map(({ at, black }, i) => {
        const [dx, dy] = [rig.pos[0] - at[0], rig.pos[1] - at[1]], n = Math.hypot(dx, dy) || 1, f = [dx / n, dy / n] as const, r = [-f[1], f[0]] as const;
        // 主光从镜头哪一边来，轮廓光就从另一边绕过来
        const side = -Math.max(-1, Math.min(1, (r[0] * fireFrom[0] + r[1] * fireFrom[1]) * 3));
        return (
          <React.Fragment key={i}>
            <pointLight position={[at[0] - f[0] * 1.5 + r[0] * side * 1.9, at[1] - f[1] * 1.5 + r[1] * side * 1.9, at[2] + 2.1]} color={rim} intensity={(black ? 34 : 15) * left} distance={7} decay={actorDecay} />
            <pointLight position={[at[0] + f[0] * 2.3 - r[0] * side * 0.8, at[1] + f[1] * 2.3 - r[1] * side * 0.8, at[2] + 1.9]} color={soft} intensity={(black ? 9 : 5) * left} distance={7} decay={actorDecay} />
          </React.Fragment>
        );
      })}
    </>
  );
};
