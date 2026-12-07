// 永冬暴风雪领域（天象锁定）+ 雪傀儡泰坦原创 6 招方块化雪冰魔法：
// 全部使用确定性纯函数 + InstancedMesh 批量体素渲染（无 Math.random），高量级（上千粒子/体素块）同时保持 4K60 渲染极速稳定！
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';
import { ReinforcedSnowGolem } from '../实体/雪傀儡.tsx';

const dummy = new THREE.Object3D();

// =========================================================================
// 一、领域被动：永冬暴风雪天气锁定（BlizzardDomain）
// =========================================================================
type FlakeSeed = { x0: number; y0: number; z0: number; speed: number; size: number; phase: number; streak: number; isBlue: boolean };

const buildBlizzardSeeds = (count: number): FlakeSeed[] => {
  const rng = mulberry32(88001207);
  const out: FlakeSeed[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x0: (rng() - 0.5) * 160,
      y0: (rng() - 0.5) * 160,
      z0: rng() * 90,
      speed: 24 + rng() * 34,
      size: 0.14 + rng() * 0.28,
      phase: rng() * Math.PI * 2,
      streak: 1.8 + rng() * 3.6,
      isBlue: rng() < 0.22,
    });
  }
  return out;
};

const flakeSeeds = buildBlizzardSeeds(1250);
const mistSeeds = Array.from({ length: 48 }, (_, i) => {
  const rng = mulberry32(3100 + i * 97);
  return { x0: (rng() - 0.5) * 130, y0: (rng() - 0.5) * 130, z0: 0.8 + rng() * 6, sx: 10 + rng() * 16, sy: 3.5 + rng() * 4.5, speed: 22 + rng() * 24 };
});
const cloudSeeds = Array.from({ length: 90 }, (_, i) => {
  const rng = mulberry32(6100 + i * 131);
  const ang = rng() * Math.PI * 2;
  const r = 14 + rng() * 75;
  return { ang, r, z: 62 + rng() * 22, sx: 8 + rng() * 14, sy: 8 + rng() * 14, sz: 3 + rng() * 4.5, speed: 0.35 + rng() * 0.45 };
});

export const BlizzardDomain: React.FC<{
  /** 暴风雪有效时钟（终战 0.4 秒暴雪骤停时外部锁死这个 sec 即可实现万千雪片悬停半空！） */
  simSec: number;
  /** 暴风雪烈度 0~1（0=无，0.25=开场温柔飘雪，1.0=泰坦降临永冬暴风雪狂啸！） */
  intensity: number;
  /** 暴雪空间中心（跟随主角或战场） */
  center?: [number, number, number];
  /** 是否开启天穹方块暴雪云涡与冰蓝干雷 */
  stormSky?: boolean;
  /** 终战天穹暴雪云层坍塌下砸进度 0~1 */
  skyCollapse?: number;
  /** 相机坐标（用于隐去距离相机过近的贴脸雪片，防止糊镜） */
  avoidCam?: [number, number, number];
}> = ({ simSec, intensity, center = [0, 0, 0], stormSky = false, skyCollapse = 0, avoidCam }) => {
  const k = clamp(intensity, 0, 1.3);
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const mistRef = useRef<THREE.InstancedMesh>(null);
  const cloudRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  const mats = useMemo(
    () => ({
      flake: new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: 0.88, toneMapped: false }),
      mist: new THREE.MeshBasicMaterial({ color: '#d8f1ff', transparent: true, opacity: 0.16, depthWrite: false }),
      cloud: getBlockMaterial('powderSnow', { color: '#9ec4e8', emissive: '#2c5b8c', emissiveIntensity: 0.35 }),
      lightning: new THREE.MeshBasicMaterial({ color: new THREE.Color('#80e8ff').multiplyScalar(2.4), toneMapped: false }),
    }),
    [],
  );

  const activeCount = Math.floor(flakeSeeds.length * clamp(k, 0, 1));

  useLayoutEffect(() => {
    const m = snowRef.current;
    if (!m) return;
    const windSpeedMult = lerp(0.18, 1.0, clamp(k, 0, 1));
    const stretchMult = lerp(0.35, 1.0, clamp(k, 0, 1));
    for (let i = 0; i < flakeSeeds.length; i++) {
      if (i >= activeCount) {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const f = flakeSeeds[i]!;
        const sp = f.speed * windSpeedMult;
        // 45° 斜刮暴雪：高速往 +X / -Y / -Z 方向呼啸切屏
        const x = ((((f.x0 + simSec * sp * 1.15) % 160) + 240) % 160) - 80 + center[0];
        const y = ((((f.y0 - simSec * sp * 0.48) % 160) + 240) % 160) - 80 + center[1];
        const z = ((((f.z0 - simSec * sp * 0.72) % 90) + 90) % 90) + center[2];
        const camDist = avoidCam ? Math.hypot(x - avoidCam[0], y - avoidCam[1], z - avoidCam[2]) : 99;
        if (camDist < 12) {
          dummy.position.set(0, 0, -9999);
          dummy.scale.set(0.001, 0.001, 0.001);
        } else {
          dummy.position.set(x, y, z);
          dummy.rotation.set(0.3, -0.58 * stretchMult, 0.2);
          dummy.scale.set(f.size * (1 + f.streak * stretchMult), f.size, f.size);
        }
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [simSec, activeCount, k, center[0], center[1], center[2], avoidCam?.[0], avoidCam?.[1], avoidCam?.[2]]);

  // 贴地翻滚白毛风雪雾
  useLayoutEffect(() => {
    const m = mistRef.current;
    if (!m) return;
    const showMist = smoothstep(0.4, 0.85, k);
    for (let i = 0; i < mistSeeds.length; i++) {
      if (showMist <= 0.01) {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const ms = mistSeeds[i]!;
        const x = ((((ms.x0 + simSec * ms.speed) % 130) + 195) % 130) - 65 + center[0];
        const y = ((((ms.y0 - simSec * ms.speed * 0.35) % 130) + 195) % 130) - 65 + center[1];
        dummy.position.set(x, y, ms.z0 + center[2]);
        dummy.rotation.set(0, 0, -0.28);
        dummy.scale.set(ms.sx * showMist, ms.sy * showMist, 1.4);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [simSec, k, center[0], center[1], center[2]]);

  // 天穹旋转方块暴风雪云涡（支持终战坍塌下砸）
  useLayoutEffect(() => {
    const m = cloudRef.current;
    if (!m) return;
    const showCloud = stormSky ? clamp(k, 0, 1) : 0;
    for (let i = 0; i < cloudSeeds.length; i++) {
      if (showCloud <= 0.01) {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const c = cloudSeeds[i]!;
        const a = c.ang + simSec * c.speed;
        const r = c.r * lerp(1, 0.38, skyCollapse);
        const z = c.z - skyCollapse * 42;
        dummy.position.set(center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, z);
        dummy.rotation.set(0, 0, a);
        dummy.scale.set(c.sx * showCloud, c.sy * showCloud, c.sz * showCloud);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [simSec, k, stormSky, skyCollapse, center[0], center[1]]);

  // 间歇性极寒冰蓝干雷
  const lightningFlash = stormSky && k > 0.7 && Math.sin(simSec * 7.3) > 0.92;
  const lightningX = center[0] + Math.sin(Math.floor(simSec * 2) * 19.3) * 35;

  return (
    <group>
      <instancedMesh ref={snowRef} args={[geom, mats.flake, flakeSeeds.length]} frustumCulled={false} />
      <instancedMesh ref={mistRef} args={[geom, mats.mist, mistSeeds.length]} frustumCulled={false} />
      <instancedMesh ref={cloudRef} args={[geom, mats.cloud, cloudSeeds.length]} frustumCulled={false} />
      {lightningFlash && (
        <group position={[lightningX, center[1] + 22, 36]}>
          <mesh rotation={[0, 0.14, 0]} material={mats.lightning}>
            <boxGeometry args={[1.3, 1.3, 68]} />
          </mesh>
          <pointLight color="#66e0ff" intensity={120} distance={140} />
        </group>
      )}
    </group>
  );
};

// =========================================================================
// 二、技能 1：巨型雪球连珠炮（TitanSnowballBarrage）
// =========================================================================
export const TitanSnowballBarrage: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  localSec: number;
  count?: number;
}> = ({ from, to, localSec, count = 10 }) => {
  if (localSec < 0 || localSec > 5.5) return null;
  const snowMat = getBlockMaterial('snow', { emissive: '#c8f0ff', emissiveIntensity: 0.4 });
  const iceMat = getBlockMaterial('blueIce', { emissive: '#44ccff', emissiveIntensity: 0.7 });

  const shots = useMemo(() => {
    const rng = mulberry32(44001);
    return Array.from({ length: count }, (_, i) => ({
      start: i * 0.24,
      flight: 0.55 + rng() * 0.15,
      ox: (rng() - 0.5) * 18,
      oz: (rng() - 0.5) * 14,
      tx: (rng() - 0.5) * 24,
      tz: (rng() - 0.5) * 18,
      radius: 2.2 + rng() * 1.4,
    }));
  }, [count]);

  return (
    <group>
      {shots.map((s, idx) => {
        const dt = localSec - s.start;
        if (dt < 0 || dt > s.flight + 0.75) return null;
        if (dt <= s.flight) {
          const u = dt / s.flight;
          const x = lerp(from[0] + s.ox, to[0] + s.tx, u);
          const y = lerp(from[1], to[1], u);
          const z = lerp(from[2] + s.oz, to[2] + s.tz, u) + Math.sin(u * Math.PI) * 5;
          return (
            <group key={`sb-${idx}`} position={[x, y, z]} rotation={[dt * 7, dt * 5, idx]}>
              {/* 体素复合巨型雪球 + 嵌入蓝冰尖刺 */}
              <mesh material={snowMat} castShadow>
                <boxGeometry args={[s.radius * 2, s.radius * 2, s.radius * 2]} />
              </mesh>
              <mesh material={snowMat}>
                <boxGeometry args={[s.radius * 2.4, s.radius * 1.35, s.radius * 1.35]} />
              </mesh>
              <mesh material={iceMat}>
                <boxGeometry args={[s.radius * 1.1, s.radius * 2.8, s.radius * 1.1]} />
              </mesh>
              <mesh material={iceMat}>
                <boxGeometry args={[s.radius * 1.1, s.radius * 1.1, s.radius * 2.8]} />
              </mesh>
              {/* 粗长雪白拖尾 */}
              <mesh position={[0, -s.radius * 2.6, 0]} material={snowMat}>
                <boxGeometry args={[s.radius * 0.9, s.radius * 4.5, s.radius * 0.9]} />
              </mesh>
            </group>
          );
        }
        // 命中爆炸：TNT 级体素雪块爆裂飞溅！
        const bt = (dt - s.flight) / 0.75;
        const bx = to[0] + s.tx;
        const by = to[1];
        const bz = to[2] + s.tz;
        const rng = mulberry32(9100 + idx * 53);
        return (
          <group key={`sb-boom-${idx}`} position={[bx, by, bz]}>
            {bt < 0.25 && <pointLight color="#9eeeff" intensity={70 * (1 - bt * 4)} distance={45} />}
            {Array.from({ length: 12 }, (_, k) => {
              const ang = rng() * Math.PI * 2;
              const spd = 8 + rng() * 14;
              const dz = (rng() - 0.25) * 14 * bt - 12 * bt * bt;
              const sc = (1 - bt) * (1.2 + rng() * 1.5);
              return (
                <mesh
                  key={`frag-${k}`}
                  position={[Math.cos(ang) * spd * bt, Math.sin(ang) * spd * bt - 2, dz]}
                  rotation={[bt * 6 + k, bt * 4, k]}
                  scale={[sc, sc, sc]}
                  material={k % 3 === 0 ? iceMat : snowMat}
                >
                  <boxGeometry args={[1.4, 1.4, 1.4]} />
                </mesh>
              );
            })}
          </group>
        );
      })}
    </group>
  );
};

// =========================================================================
// 三、技能 2：雪崩巨浪 · 覆世白潮（AvalancheTide，纯正雪魔法迎面轰碎血肉墙！）
// =========================================================================
type WaveBlock = { lx: number; ly: number; lz: number; sx: number; sy: number; sz: number; isIceTip: boolean };

const waveBlocks: WaveBlock[] = (() => {
  const rng = mulberry32(552211);
  const arr: WaveBlock[] = [];
  for (let i = 0; i < 340; i++) {
    const u = rng(); // 0=浪尾, 1=翻卷浪尖
    const lx = (rng() - 0.5) * 58;
    const curl = Math.sin(u * Math.PI * 0.85);
    const ly = lerp(-18, 12, u) + (u > 0.72 ? (u - 0.72) * 16 : 0);
    const lz = Math.pow(u, 0.72) * 26 * (0.78 + 0.32 * Math.cos((lx / 30) * 1.3)) + (rng() - 0.5) * 4.5 - (u > 0.85 ? (u - 0.85) * 22 : 0);
    const isIceTip = u > 0.76 && rng() < 0.45;
    arr.push({
      lx,
      ly,
      lz: Math.max(0.8, lz + curl * 2),
      sx: 2.2 + rng() * 3.4,
      sy: 2.4 + rng() * 3.8,
      sz: 2.2 + rng() * 3.6,
      isIceTip,
    });
  }
  return arr;
})();

export const AvalancheTide: React.FC<{
  /** 推进起点 Y 和终点 Y */
  startY: number;
  endY: number;
  /** 0~1 推进进度，>1 为撞击血肉墙炸散成滔天雪浪 */
  progress: number;
  sec: number;
}> = ({ startY, endY, progress, sec }) => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const iceRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const snowMat = getBlockMaterial('snow', { color: '#ffffff', emissive: '#cceeff', emissiveIntensity: 0.35 });
  const iceMat = getBlockMaterial('blueIce', { color: '#b8f0ff', emissive: '#48c8ff', emissiveIntensity: 0.72 });

  const rise = smoothstep(0, 0.25, progress);
  const advance = clamp(progress, 0, 1);
  const burst = Math.max(0, progress - 1);
  const curY = lerp(startY, endY, advance);

  useLayoutEffect(() => {
    const sm = snowRef.current;
    const im = iceRef.current;
    if (!sm || !im) return;
    for (let i = 0; i < waveBlocks.length; i++) {
      const b = waveBlocks[i]!;
      const visible = progress > 0.01 && burst < 1.2;
      const scatter = burst > 0 ? 1 + burst * 1.4 : 1;
      const fade = clamp(1 - burst * 0.9, 0, 1);
      const px = b.lx * scatter;
      const py = curY + b.ly * rise + (burst > 0 ? Math.sin(i * 3.1) * burst * 14 : 0);
      const pz = b.lz * rise + Math.sin(sec * 8 + i) * 0.6 + (burst > 0 ? burst * 18 - burst * burst * 16 : 0);

      if (visible && !b.isIceTip) {
        dummy.position.set(px, py, Math.max(0.5, pz));
        dummy.rotation.set(burst * 2 + (i % 3) * 0.2, burst * 1.5, 0);
        dummy.scale.set(b.sx * rise * fade, b.sy * rise * fade, b.sz * rise * fade);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      sm.setMatrixAt(i, dummy.matrix);

      if (visible && b.isIceTip) {
        dummy.position.set(px, py, Math.max(0.5, pz));
        dummy.rotation.set(0.35 + burst * 2.5, 0, (i % 5 - 2) * 0.15);
        dummy.scale.set(b.sx * 0.8 * rise * fade, b.sy * 1.5 * rise * fade, b.sz * 0.9 * rise * fade);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    sm.instanceMatrix.needsUpdate = true;
    im.instanceMatrix.needsUpdate = true;
  }, [progress, curY, rise, burst, sec]);

  if (progress <= 0.01 || burst >= 1.2) return null;
  return (
    <group>
      <instancedMesh ref={snowRef} args={[geom, snowMat, waveBlocks.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={iceRef} args={[geom, iceMat, waveBlocks.length]} castShadow frustumCulled={false} />
    </group>
  );
};

// =========================================================================
// 四、技能 3：暴雪塑军 · 强化雪傀儡军团（BlizzardGolemLegion）
// =========================================================================
export const BlizzardGolemLegion: React.FC<{
  center: [number, number, number];
  localSec: number;
}> = ({ center, localSec }) => {
  if (localSec < 0) return null;
  const units = useMemo(() => {
    const rng = mulberry32(661188);
    return Array.from({ length: 12 }, (_, i) => {
      const row = Math.floor(i / 6);
      const col = (i % 6) - 2.5;
      return {
        x: center[0] + col * 6.5 + (rng() - 0.5) * 1.8,
        y0: center[1] + row * 5.2 + (rng() - 0.5) * 1.5,
        delay: i * 0.09,
        speed: 4.5 + rng() * 2.2,
        phase: rng() * 6,
      };
    });
  }, [center[0], center[1]]);

  const iceMat = getBlockMaterial('blueIce', { emissive: '#66ddff', emissiveIntensity: 0.9 });

  return (
    <group>
      {units.map((u, idx) => {
        const t = localSec - u.delay;
        if (t <= 0) return null;
        const buildP = clamp(t / 0.55, 0, 1);
        const moveT = Math.max(0, t - 0.55);
        const curY = u.y0 + moveT * u.speed;
        const waddle = Math.sin(moveT * 9 + u.phase) * 9;
        // 冲锋齐射冰凌雪弹
        const volleyU = (moveT * 1.8 + idx * 0.17) % 1;
        return (
          <group key={`legion-${idx}`}>
            <ReinforcedSnowGolem loc={[u.x, curY, center[2]]} yaw={0} buildProgress={buildP} waddleRoll={waddle} armRaise={65 + Math.sin(moveT * 12) * 18} />
            {buildP >= 0.98 && (
              <mesh position={[u.x, curY + 2 + volleyU * 26, center[2] + 2.2 + Math.sin(volleyU * Math.PI) * 2.4]} material={iceMat}>
                <boxGeometry args={[0.7, 1.4, 0.7]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};

// =========================================================================
// 五、技能 4：百格体素雪龙卷（BlizzardVortex）
// =========================================================================
type VortexBlock = { hNorm: number; ang0: number; rJitter: number; size: number; speed: number; isIce: boolean };

const vortexBlocks: VortexBlock[] = (() => {
  const rng = mulberry32(773399);
  return Array.from({ length: 560 }, () => ({
    hNorm: rng(),
    ang0: rng() * Math.PI * 2,
    rJitter: (rng() - 0.5) * 6.5,
    size: 1.5 + rng() * 3.1,
    speed: 2.6 + rng() * 2.4,
    isIce: rng() < 0.32,
  }));
})();

export const BlizzardVortex: React.FC<{
  center: [number, number, number];
  sec: number;
  strength: number;
}> = ({ center, sec, strength }) => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const iceRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const snowMat = getBlockMaterial('snow', { color: '#f5fbff', emissive: '#bcebff', emissiveIntensity: 0.42 });
  const iceMat = getBlockMaterial('blueIce', { color: '#9ee8ff', emissive: '#38bcff', emissiveIntensity: 0.85 });

  const s = clamp(strength, 0, 1);

  useLayoutEffect(() => {
    const sm = snowRef.current;
    const im = iceRef.current;
    if (!sm || !im) return;
    for (let i = 0; i < vortexBlocks.length; i++) {
      const v = vortexBlocks[i]!;
      const h = ((v.hNorm + sec * 0.28) % 1) * 86 * s;
      const hRatio = h / 86;
      // 经典上宽下窄百格龙卷漏斗（刚好把 52 格原始血肉泰坦整座罩在中间！）
      const radius = lerp(16, 44, Math.pow(hRatio, 0.82)) + v.rJitter;
      const ang = v.ang0 + sec * v.speed * (1.3 - hRatio * 0.45) + hRatio * 5.2;
      const x = center[0] + Math.cos(ang) * radius;
      const y = center[1] + Math.sin(ang) * radius;
      const z = center[2] + h;

      if (s > 0.02 && !v.isIce) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(ang * 0.5, sec * 3 + i, ang);
        dummy.scale.set(v.size * s, v.size * s, v.size * s);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      sm.setMatrixAt(i, dummy.matrix);

      if (s > 0.02 && v.isIce) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(ang * 0.7, sec * 4 + i, ang);
        dummy.scale.set(v.size * 0.85 * s, v.size * 1.45 * s, v.size * 0.85 * s);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    sm.instanceMatrix.needsUpdate = true;
    im.instanceMatrix.needsUpdate = true;
  }, [center[0], center[1], center[2], sec, s]);

  if (s <= 0.02) return null;
  return (
    <group>
      <instancedMesh ref={snowRef} args={[geom, snowMat, vortexBlocks.length]} frustumCulled={false} />
      <instancedMesh ref={iceRef} args={[geom, iceMat, vortexBlocks.length]} frustumCulled={false} />
      <pointLight position={[center[0], center[1], center[2] + 32]} color="#78ddff" intensity={85 * s} distance={130} />
    </group>
  );
};

// =========================================================================
// 六、技能 5：霜脊钉岳（360° 放射状巨型体素雪山冰脊 + 冲击光环，凝雪巨拳砸地触发！）
// =========================================================================
export const PermafrostSlamSpikes: React.FC<{
  center: [number, number, number];
  progress: number;
}> = ({ center, progress }) => {
  const p = clamp(progress, 0, 1);
  if (p <= 0.01) return null;
  const snowMat = getBlockMaterial('snow', { emissive: '#c8f0ff', emissiveIntensity: 0.45 });
  const iceMat = getBlockMaterial('blueIce', { emissive: '#42c8ff', emissiveIntensity: 0.9 });
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#96f0ff').multiplyScalar(1.6), transparent: true, opacity: clamp(1 - p * 1.1, 0, 0.85), side: THREE.DoubleSide, toneMapped: false }),
    [Math.round(p * 30)],
  );

  const spikes = useMemo(() => {
    const arr: { ang: number; dist: number; h: number; tilt: number; w: number; ice: boolean }[] = [];
    const rng = mulberry32(900112);
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      arr.push({
        ang,
        dist: 12 + (i % 2) * 8 + rng() * 5,
        h: 18 + rng() * 18,
        tilt: 0.25 + rng() * 0.35,
        w: 3.2 + rng() * 2.2,
        ice: i % 2 === 0,
      });
    }
    return arr;
  }, []);

  const grow = smoothstep(0, 0.32, p);

  return (
    <group position={center}>
      {/* 接触点高速扩张冲击环 */}
      {p < 0.85 && (
        <mesh position={[0, 0, 1.5]} scale={[1 + p * 48, 1 + p * 48, 1]} material={ringMat}>
          <ringGeometry args={[0.78, 1.0, 32]} />
        </mesh>
      )}
      {/* 20 根 360° 斜刺苍穹的体素雪山冰脊 */}
      {spikes.map((sp, i) => {
        const curH = sp.h * grow;
        return (
          <group key={`spike-${i}`} rotation={[0, 0, sp.ang]}>
            <group position={[0, sp.dist, 0]} rotation={[sp.tilt, 0, 0]}>
              <mesh position={[0, 0, curH * 0.45]} material={sp.ice ? iceMat : snowMat} castShadow>
                <boxGeometry args={[sp.w, sp.w, curH]} />
              </mesh>
              <mesh position={[0, 0, curH * 0.92]} material={iceMat}>
                <boxGeometry args={[sp.w * 0.55, sp.w * 0.55, curH * 0.4]} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
};
