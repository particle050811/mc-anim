// 腰上那把无尽拔刀剑：从收刀起归这里画（酒狐.tsx 那份的刀身不能在鞘里进出）。刀和鞘、顶刀镡的拇指、鞘口漏出来的星光、套在刀镡上的符文环。
// 符文环的字用刀自己贴图上那一圈，原模型四圈歪着叠死在一起，这里一圈圈单独画：平时各歪各的慢慢转，抽空那一小节一圈接一圈咬正；最外面那一大圈退回全身那一镜才张开。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep01 } from '@engine/core/数学.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { png } from '@engine/model/贴图.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { vCross, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import bladeSkin from 'asset:贴图/物品/无尽拔刀剑';
import { foxBones, foxModelData, foxStance } from '../../../角色/酒狐.tsx';
import { foxBladeScale } from '../../../物品/双刀/握刀.tsx';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { actionSec, foxStateAt, shotAt } from '../全场.ts';
import { toCut } from './交接.ts';
import { bladeOut, closeUps, runeLit, runeLocks, runeTurn, sheathFrom, spellSec, starLeak, thumbAt } from './蓄势.ts';
import { stopAt } from './蓄势-法术阵项.ts';
import { cutIn } from './世界斩.ts';

/** 鞘挂在上身骨骼的左腰，同 酒狐.tsx 的 infinitySheath */
const mount = new THREE.Matrix4().makeTranslation(-4.6, -1.2, -2.6).multiply(new THREE.Matrix4().makeRotationY(rad(-10))).multiply(new THREE.Matrix4().makeRotationX(rad(24))).multiply(new THREE.Matrix4().makeScale(foxBladeScale, foxBladeScale, foxBladeScale));
/** 刀的坐标（握点原点、刀身 +Z，像素）→ 场景 */
const waistMatrix = (t: number): THREE.Matrix4 => {
  const s = foxStateAt(actionSec(t)), stance = foxStance(s.loc, s.yaw, s.pose), [x, y, z] = stance.loc;
  return new THREE.Matrix4().makeTranslation(x!, y!, z!).multiply(new THREE.Matrix4().makeRotationZ(rad(s.yaw))).multiply(new THREE.Matrix4().makeRotationX(rad(s.pose.pitch)))
    .multiply(skeletonMatrix(foxModelData, 'UpperBody', foxBones(s.pose), JIUHU.scale)).multiply(mount);
};
/** 刀的坐标里（像素）：鞘口、刀镡背面离握点多远，口沿的中心和半宽 */
const lip = { mouth: 5.1, guard: 5.5, y: 0.26, rx: 0.52, ry: 0.72 } as const;
const cold: [number, number, number] = [0.5, 0.68, 1], white: [number, number, number] = [0.92, 0.96, 1];

/** 鞘口漏出来的星光：沿口沿一圈细缝，从缝里往外射的细光，几颗星屑慢慢浮出来 */
const starlight = (m: THREE.Matrix4, t: number, leak: number, gap: number): Glow[] => {
  const put = (x: number, y: number, z: number): V3 => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray() as V3;
  const z = lip.mouth - Math.max(0.05, gap - (lip.guard - lip.mouth)) / 2, open = clamp01(gap / 2), out: Glow[] = [], rand = mulberry32(77), clock = spellSec(t), center = put(0, lip.y, z);
  const rim = (a: number, away: number): V3 => put(Math.cos(a) * (lip.rx + away), lip.y + Math.sin(a) * (lip.ry + away), z);
  for (let i = 0; i < 14; i++) out.push(new Glow(rim((i / 14) * Math.PI * 2, 0.06), rim(((i + 1) / 14) * Math.PI * 2, 0.06), 0.0022 + 0.002 * open, white, Math.min(1, 1.3 * leak), 0.9, 0.03));
  out.push(new Glow(center, undefined, 0.035 + 0.03 * open, cold, 0.3 * leak, 0, 0.08));
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.25 * rand(), reach = (1.2 + 6 * rand() ** 3) * lerp(0.35, 1.7, open) * (0.85 + 0.15 * Math.sin(t * 9 + i * 1.7));
    out.push(new Glow(rim(a, 0.1), rim(a, 0.1 + reach), 0.0014 + 0.0016 * open, i % 3 ? cold : white, leak * (0.25 + 0.6 * rand()), 0.35, 0.03));
  }
  // 推镡那一下，光从缝里横着射出去，拉成一整条线，再收细了亮着；退回全身那一镜换成下面的星芒
  if (t >= thumbAt && t < closeUps.figure) {
    const burst = Math.exp(-(t - thumbAt) / 0.09), reach = 26 * easeOutCubic(clamp01((t - thumbAt) / 0.05)) * lerp(0.55, 1, burst);
    for (const [k, w, tint, alpha, hot] of [[1, 0.0026 + 0.006 * burst, white, 0.9, 0.9], [0.62, 0.012 + 0.02 * burst, cold, 0.34, 0.2], [0.2, 0.03 + 0.03 * burst, cold, 0.3, 0.4]] as const) for (const s of [1, -1]) out.push(new Glow(rim((s * Math.PI) / 2, 0), rim((s * Math.PI) / 2, reach * k), w, tint, alpha * Math.min(1, 0.35 + leak), hot, 0.05));
  }
  for (let i = 0; i < 34; i++) {
    const a = rand() * Math.PI * 2, life = 0.5 + 0.5 * rand(), u = (t - stopAt) * (0.32 + 0.3 * rand()) - 0.55 * rand();
    if (u <= 0 || u >= life) continue;
    const p = rim(a, 0.3 + 5.5 * u * (0.4 + rand()));
    out.push(new Glow([p[0], p[1], p[2] + 0.12 * u], undefined, 0.0028 + 0.003 * rand(), rand() > 0.35 ? cold : white, leak * Math.sin((Math.PI * u) / life) * (0.6 + 0.4 * Math.sin(clock * 90 + i * 2.1)), 0.7, 0.02));
  }
  // 世界一停，她腰间先亮一下；末了退回全身那一镜，星芒越拉越长
  const glint = Math.exp(-(((t - stopAt - 0.16) / 0.09) ** 2)), last = t < closeUps.figure ? 0 : smoothstep01((t - closeUps.figure) / (toCut.t - closeUps.figure)), star = Math.max(1.3 * glint, 0.35 * last + (last > 0 ? 0.12 : 0));
  if (star > 0.02) {
    const { pos, tgt } = shotAt(t).cam(t), side = vNorm(vCross(vSub(tgt, pos), [0, 0, 1])), up = vNorm(vCross(side, vSub(tgt, pos))), bright = Math.min(1, 0.5 + star);
    for (const [d, reach] of [[side, 1], [up, 0.62]] as const) out.push(new Glow(vMad(center, d, -star * reach), vMad(center, d, star * reach), 0.0035 + 0.004 * glint, white, 0.55 * bright, 0.3, 0.4), new Glow(vMad(center, d, -0.3 * star * reach), vMad(center, d, 0.3 * star * reach), 0.007 + 0.012 * glint, cold, 0.8 * bright, 0.7, 0.4));
  }
  return out;
};

// ── 符文环 ──
/** 一圈：半径、套在刀轴上哪（刀的像素），散着时歪几度、歪向哪边，转起来比别的快几倍、往哪边 */
type RuneRing = { radius: number; z: number; tilt: number; aside: number; turn: number };
const runeRings: readonly RuneRing[] = [
  { radius: 2.05, z: 4.7, tilt: 34, aside: 0.4, turn: 1.6 },
  { radius: 2.8, z: 4, tilt: -46, aside: 2.1, turn: -1.1 },
  { radius: 3.75, z: 3.1, tilt: 52, aside: 3.6, turn: 0.8 },
  { radius: 6.4, z: 2.4, tilt: -40, aside: 5.2, turn: -0.55 },
];
/** 刀贴图上那一圈字：圆心和半径（uv），里圈在半径几成处 */
const runePrint = { u: 0.8422, v: 0.1172, r: 0.1135, inner: 0.74 } as const;
let runeParts: { ring: THREE.BufferGeometry; band: THREE.BufferGeometry; ink: (hidden: boolean) => THREE.MeshBasicMaterial; haze: () => THREE.MeshBasicMaterial } | undefined;
const partsOfRunes = () => {
  if (runeParts) return runeParts;
  const image = png(bladeSkin), map = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const ring = new THREE.RingGeometry(runePrint.inner, 1, 96, 1), at = ring.getAttribute('position'), uv = ring.getAttribute('uv');
  for (let i = 0; i < at.count; i++) uv.setXY(i, runePrint.u + at.getX(i) * runePrint.r, runePrint.v - at.getY(i) * runePrint.r);
  // 贴着字的一圈柔光：中间亮、里外两边淡到没有
  const band = new THREE.RingGeometry(0.68, 1.22, 96, 9), spots = band.getAttribute('position'), tint = new Float32Array(spots.count * 3);
  for (let i = 0; i < spots.count; i++) tint.fill(Math.max(0, Math.exp(-(((Math.hypot(spots.getX(i), spots.getY(i)) - 0.94) / 0.1) ** 2)) - 0.02), i * 3, i * 3 + 3);
  band.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const light = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false } as const;
  return (runeParts = {
    ring, band,
    ink: (hidden) => {
      const m = new THREE.MeshBasicMaterial({ ...light, map, depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth });
      // 特写里一圈字放大好几倍：边按屏幕像素重新收紧，不糊
      m.customProgramCacheKey = () => '符文环-收边';
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
          float ink = texture2D( map, vMapUv ).a, soft = max( fwidth( ink ), 1e-4 ), texels = length( fwidth( vMapUv * vec2( textureSize( map, 0 ) ) ) );
          diffuseColor.a *= mix( smoothstep( 0.42 - soft, 0.42 + soft, ink ), ink, smoothstep( 0.5, 1.1, texels ) );`);
      };
      return m;
    },
    haze: () => new THREE.MeshBasicMaterial({ ...light, vertexColors: true }),
  });
};
/** 咬正几成：到了那一刻猛地扳过去，过头一点再回来 */
const locked = (t: number, at: number) => { const u = clamp01((t - at) / 0.1) - 1; return 1 + 2.7 * u ** 3 + 1.7 * u ** 2; };
const Runes: React.FC<{ t: number }> = ({ t }) => {
  const { ring, band, ink, haze } = partsOfRunes();
  const looks = React.useMemo(() => runeRings.map(() => ({ seen: ink(false), hidden: ink(true), glow: haze() })), [ink, haze]);
  const lit = runeLit(t), turn = runeTurn(t), spread = clamp01((t - closeUps.figure) / 0.16);
  return (
    <>
      {runeRings.map((r, i) => {
        if (i === runeRings.length - 1 && spread <= 0) return null;
        const bite = locked(t, runeLocks[i]!), born = i === runeRings.length - 1 ? easeOutCubic(spread) : 1, flash = t < runeLocks[i]! ? 0 : Math.exp(-(t - runeLocks[i]!) / 0.07), look = looks[i]!, aside = r.aside + 0.5 * turn;
        look.seen.color.set('#8fcfff').lerp(new THREE.Color('#e6f5ff'), Math.min(1, 0.25 + 0.75 * flash));
        look.hidden.color.copy(look.seen.color);
        look.glow.color.set('#3d8cff');
        look.seen.opacity = Math.min(1, lit + 0.6 * flash);
        look.hidden.opacity = 0.2 * look.seen.opacity;
        look.glow.opacity = Math.min(0.8, 0.34 * lit + 0.5 * flash);
        return (
          <group key={i} position={[0, 0.34, r.z]} scale={r.radius * lerp(0.3, 1, born)} quaternion={new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(aside), Math.sin(aside), 0), rad(r.tilt) * (1 - bite))}>
            <group rotation={[0, 0, r.aside * 2 + r.turn * turn]}>
              <mesh geometry={ring} material={look.seen} renderOrder={27} />
              <mesh geometry={ring} material={look.hidden} renderOrder={27} />
              <mesh geometry={band} material={look.glow} renderOrder={27} />
            </group>
          </group>
        );
      })}
    </>
  );
};

/** 缝里露出来的那截刀，亮得发白 */
const bareSteel = new THREE.MeshBasicMaterial({ color: '#dfeaff', toneMapped: false, fog: false });
/** 左手拇指：模型的手是个方块，推镡要看得见那根拇指 */
const thumbSkin = new THREE.MeshStandardMaterial({ color: '#f2cdb9', roughness: 0.8 });
export const WaistBlade: React.FC<{ t: number }> = ({ t }) => {
  if (t < sheathFrom || t >= toCut.t) return null;
  const m = waistMatrix(t), out = bladeOut(t), leak = starLeak(t), pushing = t > stopAt;
  const back = lip.guard - (pushing ? out : 0), knuckle = 7;
  return (
    <>
      <group matrix={m} matrixAutoUpdate={false}>
        <InfinityBlade sheath blade={false} runes={0} glow={0.1} />
        <group position={[0, 0, -out]}><InfinityBlade runes={0} glow={0.1 + 0.4 * leak} />{t < cutIn && <Runes t={t} />}</group>
        {pushing && out > 0.5 && <mesh position={[0, lip.y, (back + lip.mouth) / 2]} material={bareSteel}><boxGeometry args={[0.44, 1.1, lip.mouth - back]} /></mesh>}
        <mesh position={[-0.35, 1.32, (back + knuckle) / 2]} material={thumbSkin}><boxGeometry args={[0.8, 0.72, knuckle - back]} /></mesh>
      </group>
      <GlowQuads items={starlight(m, t, leak, pushing ? out : 0)} />
    </>
  );
};
