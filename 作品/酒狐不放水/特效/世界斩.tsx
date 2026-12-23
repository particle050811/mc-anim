// 世界斩：一条白竖线从地到天，从中间撑开成一道星空的幕，收窄消失以后地上留下直通天边的竖槽，槽壁、槽底盖着星空，过很久才一格格褪掉、露出被劈开的方块。
// 时序照用户给的参考 BV19uCFzEEdk 70～72 秒那一刀：白线停约 0.35 秒，撑开约 0.3 秒，再 0.6 秒收掉，从出刀到裂谷干净约 1.5 秒。盖星空、过很久才露出方块是用户 12-22 要的。
// 坐标照教堂网格（Z 朝上），竖槽的位置在 地点/教堂外/战场.ts。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, easeInOutSine, easeOutCubic, lerp } from '@engine/core/数学.ts';
import { groundY, trench } from '../地点/教堂外/战场.ts';
import { cosmicMaterial } from './星空.ts';

export const worldSlash = { lineSec: 0.14, openSec: 0.34, holdSec: 0.16, closeSec: 0.75 } as const;
/** 地形在哪一刻换成劈开的那一版（出刀后几秒）：幕撑到最宽、两边都被它挡住的时候 */
export const cutAtSec = worldSlash.lineSec + worldSlash.openSec;
const farX = 2600;
const skyZ = 900;
const y0 = -trench.z;

/** 幕这一刻多宽（格）：先是一条线，撑到比竖槽宽一点，再收成零 */
export const curtainWidth = (sec: number) => {
  const { lineSec, openSec, holdSec, closeSec } = worldSlash;
  if (sec < 0) return 0;
  if (sec < lineSec) return 0.12;
  if (sec < lineSec + openSec) return lerp(0.12, trench.half * 2 + 0.3, easeOutCubic((sec - lineSec) / openSec));
  const close = clamp01((sec - lineSec - openSec - holdSec) / closeSec);
  return (trench.half * 2 + 0.3) * (1 - easeInOutSine(close));
};

const edgeMaterial = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** sec 出刀后几秒；cover 槽里的星空还剩多少（1 盖满，0 褪完）；clock 星空自己流动的钟 */
export const WorldSlash: React.FC<{ sec: number; cover?: number; clock?: number }> = ({ sec, cover = 1, clock = sec }) => {
  const [curtain, lining, core, halo] = useMemo(() => [cosmicMaterial({ size: 1.7, gain: 1.35 }), cosmicMaterial({ side: THREE.BackSide, size: 2.4 }), edgeMaterial('#ffffff'), edgeMaterial('#7fa8ff')], []);
  curtain!.uniforms.time!.value = clock * 5;
  lining!.uniforms.time!.value = clock * 5;
  lining!.uniforms.reveal!.value = 1 - cover;
  // 盒子的局部坐标原点在槽头、地面，一格一格对得上方块
  lining!.uniforms.span!.value.set(0, 190, 0);
  if (sec < 0) return null;
  const w = curtainWidth(sec), depth = groundY - trench.bottom, hot = sec < 1.4 ? 1 : 0, glow = 0.35 + 0.65 * Math.exp(-sec * 1.6);
  (core as THREE.MeshBasicMaterial).opacity = glow;
  (halo as THREE.MeshBasicMaterial).opacity = glow * 0.38;
  const line = 0.09 + 0.05 * Math.exp(-sec * 5), length = farX - trench.x0;
  return (
    <>
      {sec >= cutAtSec && cover > 0 && (
        <mesh material={lining} position={[trench.x0, y0, groundY]} frustumCulled={false}>
          <SlotGeometry length={length} half={trench.half - 0.015} depth={depth - 0.02} />
        </mesh>
      )}
      {hot > 0 && w > 0.02 && (
        <group position={[trench.x0, y0, 0]}>
          <mesh material={curtain} position={[length / 2, 0, (skyZ + trench.bottom) / 2]} frustumCulled={false}>
            <boxGeometry args={[length, w, skyZ - trench.bottom]} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <React.Fragment key={s}>
              <mesh material={core} position={[-0.02, (s * w) / 2, (skyZ + groundY) / 2]} frustumCulled={false}>
                <boxGeometry args={[line, line, skyZ - groundY]} />
              </mesh>
              <mesh material={halo} position={[-0.03, (s * w) / 2, (skyZ + groundY) / 2]} frustumCulled={false}>
                <boxGeometry args={[line, line * 6, skyZ - groundY]} />
              </mesh>
              <mesh material={core} position={[length / 2, (s * w) / 2, groundY + 0.05]} frustumCulled={false}>
                <boxGeometry args={[length, line, line]} />
              </mesh>
              <mesh material={halo} position={[length / 2, (s * w) / 2, groundY + 0.06]} frustumCulled={false}>
                <boxGeometry args={[length, line * 7, line]} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      )}
    </>
  );
};

/** 没有顶盖、东头敞开的槽：两壁、槽底、西头那面。面朝里（材质画背面） */
const SlotGeometry: React.FC<{ length: number; half: number; depth: number }> = ({ length, half, depth }) => {
  const g = useMemo(() => {
    const quad = (a: number[], b: number[], c: number[], d: number[]) => [...a, ...b, ...c, ...a, ...c, ...d];
    const L = length, h = half, D = -depth;
    const pos = [
      ...quad([0, h, D], [0, h, 0], [L, h, 0], [L, h, D]),
      ...quad([0, -h, 0], [0, -h, D], [L, -h, D], [L, -h, 0]),
      ...quad([0, -h, D], [0, h, D], [L, h, D], [L, -h, D]),
      ...quad([0, -h, 0], [0, h, 0], [0, h, D], [0, -h, D]),
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return geo;
  }, [length, half, depth]);
  return <primitive object={g} attach="geometry" />;
};
