// 风矢的画面 `WindArrowFx`：照 风矢计划.ts 的计划画弓前鼓风机（三种外观）、吸气、压缩光环、放箭气流锥、飞行的箭和它的螺旋风痕、尾迹、风套、贴地火花扬尘、被吹开的尘土幽匿粒子。
// 外观（look）：solid 实体（机械动力鼓风机原样贴图、受光，扇叶转快了糊成盘）；energy 能量虚影（外壳淡淡加色、发光轮廓、扇叶加色发亮、肚里一团光）；
//   hybrid 实体 + 细发光轮廓 + 叶尖光环（转起来像一圈光）。鼓风机模型、贴图见 库/物品/鼓风机.tsx（机械动力原样，用户定「原版和模组的东西照原样」）。
// 发光的都走 光片.tsx（加色、测深度）；扭曲 windArrowShocks、windArrowTubes 交给画布上的 ShockDistortion；动态光 windArrowLights 交给 FxLightPool；打中 windArrowImpact 交给打击反馈。
// 放在场景那层（场景坐标、Z 朝上）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../engine/core/坐标.ts';
import { Arrow } from '../物品/箭.tsx';
import { EncasedFan, FAN } from '../物品/鼓风机.tsx';
import { GlowQuads } from './光片.tsx';
import { hexRgb, type GlowItem } from './命中火花状态.ts';
import { ParticleQuads } from './粒子面片.tsx';
import { lerp } from '../../engine/core/数学.ts';
import { insetSegment, windArrowAt, windArrowDust, windArrowGlows, windArrowPuffs, windFanAt, type WindArrowPlan, type WindFanState, type WindGlowOptions } from './风矢计划.ts';
import { homingVec as v } from './追踪弹道.ts';

export type WindFanLook = 'solid' | 'energy' | 'hybrid';

// 软的圆斑（烟、尘）：自己做的东西要细腻（用户 11-10），线性过滤，不用像素颗粒的原版贴图
let softTex: THREE.DataTexture | null = null;
export const softPuffTexture = () => {
  if (!softTex) {
    const n = 64;
    const px = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = (x + 0.5) / n - 0.5;
        const dy = (y + 0.5) / n - 0.5;
        const r2 = (dx * dx + dy * dy) * 4;
        const a = r2 < 1 ? (1 - r2) ** 2 : 0;
        const i = (y * n + x) * 4;
        px[i] = px[i + 1] = px[i + 2] = 255;
        px[i + 3] = Math.round(255 * a);
      }
    softTex = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
    softTex.colorSpace = THREE.SRGBColorSpace;
    softTex.magFilter = THREE.LinearFilter;
    softTex.minFilter = THREE.LinearFilter;
    softTex.needsUpdate = true;
  }
  return softTex;
};

const EDGE = hexRgb('#b8f0ff');
const CORE = hexRgb('#e9fbff');

/** 鼓风机本地坐标（格，原点在中心，出风口朝 +Y）→ 场景 */
const fanToScene = (p: WindArrowPlan, [x, y, z]: V3): V3 => {
  const s = p.fanSize;
  return v.add(p.fanCenter, v.add(v.add(v.scale(p.side, x * s), v.scale(p.dir, y * s)), v.scale(p.up, z * s)));
};

/** 外壳的发光轮廓：外框 12 条棱、出风口内框、格栅十字和中间一圈、叶尖一圈（随转速变亮）。
 *  化出来、散掉（风矢计划 materialize）时棱从中点往两头长、往回缩（fan.build），亮一层（fan.forming） */
export const fanOutlineGlows = (p: WindArrowPlan, fan: WindFanState, look: WindFanLook): GlowItem[] => {
  if (look === 'solid' || fan.visible <= 0) return [];
  const strong = look === 'energy';
  const out: GlowItem[] = [];
  const boost = 1 + 1.2 * fan.forming;
  const line = (a0: V3, b0: V3, alpha: number, w0 = 0.006) => {
    if (fan.build <= 0.01) return;
    let [a, b] = [a0, b0];
    if (fan.build < 1) {
      const mid = lerpV3(a0, b0, 0.5);
      [a, b] = [lerpV3(mid, a0, fan.build), lerpV3(mid, b0, fan.build)];
    }
    const w = fan.forming > 0 ? w0 * (1 + 0.8 * fan.forming) : w0;
    const [a2, b2] = insetSegment(fanToScene(p, a), fanToScene(p, b), w);
    out.push({ a: a2, b: b2, w, color: EDGE, alpha: (fan.forming > 0 ? Math.min(1, alpha * boost) : alpha) * fan.visible, hot: 0.5 });
  };
  const h = 0.5;
  const edgeAlpha = strong ? 0.95 : 0.7;
  for (const a of [-h, h])
    for (const b of [-h, h]) {
      line([-h, a, b], [h, a, b], edgeAlpha);
      line([a, -h, b], [a, h, b], edgeAlpha);
      line([a, b, -h], [a, b, h], edgeAlpha);
    }
  const q = FAN.innerHalf;
  for (const y of [h, -h]) {
    line([-q, y, -q], [q, y, -q], edgeAlpha * 0.6, 0.004);
    line([q, y, -q], [q, y, q], edgeAlpha * 0.6, 0.004);
    line([q, y, q], [-q, y, q], edgeAlpha * 0.6, 0.004);
    line([-q, y, q], [-q, y, -q], edgeAlpha * 0.6, 0.004);
  }
  if (strong) {
    line([-0.375, FAN.grilleY, 0], [0.375, FAN.grilleY, 0], 0.45, 0.004);
    line([0, FAN.grilleY, -0.375], [0, FAN.grilleY, 0.375], 0.45, 0.004);
  }
  const circle = (y: number, r: number, alpha: number, w: number, n = 32) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      line([r * Math.cos(a0), y, r * Math.sin(a0)], [r * Math.cos(a1), y, r * Math.sin(a1)], alpha, w);
    }
  };
  if (strong) circle(FAN.grilleY, 0.12, 0.6, 0.004, 20);
  // 叶尖一圈：转得越快越亮（糊成盘以后读成一圈光）
  const spin = fan.speedFrac ** 2;
  if (spin > 0.02) circle(FAN.bladePlaneY, FAN.bladeRadius * 0.98, (strong ? 0.75 : 0.65) * spin, 0.007, 40);
  // 肚里一团光
  const center = fanToScene(p, [0, FAN.bladePlaneY, 0]);
  out.push({ a: center, w: p.fanSize * (strong ? 0.3 : 0.26), color: EDGE, alpha: (strong ? 0.12 + 0.15 * spin : 0.16 * spin) * fan.visible, hot: 0 });
  if (strong) out.push({ a: center, w: p.fanSize * 0.06, color: CORE, alpha: (0.3 + 0.3 * spin) * fan.visible, hot: 0.7 });
  return out;
};

const lerpV3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 鼓风机本体（三种外观）：显隐按 fan.bodyVisible（化出来时外壳比发光轮廓晚成形、早散） */
export const WindFan: React.FC<{ plan: WindArrowPlan; fan: WindFanState; look: WindFanLook; visibility?: number }> = ({ plan, fan, look, visibility = 1 }) => {
  const matrix = useMemo(() => {
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...plan.side), new THREE.Vector3(...plan.dir), new THREE.Vector3(...plan.up));
    m.setPosition(...plan.fanCenter);
    return m.multiply(new THREE.Matrix4().makeScale(plan.fanSize, plan.fanSize, plan.fanSize));
  }, [plan]);
  const vis = fan.bodyVisible * visibility;
  if (vis <= 0) return null;
  // 淡入淡出只在头尾那 0.2 秒：不透明度量化到 0.05 一档，免得每帧重建材质
  const op = Math.round(Math.min(1, vis) * 20) / 20;
  // 实体那层的扇叶满速时淡到三成半：一秒 40 圈、一帧转 240°，糊成的盘里总有一片实心的叶子每帧跳到别处（第三版二轮复看甲，闪烁检测 117 万分就是它）；
  //   盘读成一圈光靠的是叶尖光环（fanOutlineGlows），叶子淡了照样看得出在转
  const bladeOp = Math.round(op * lerp(1, 0.35, fan.speedFrac ** 2) * 20) / 20;
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      {look === 'energy' ? (
        <EncasedFan spin={fan.angleDeg} thickBlades bladeBlur={fan.blurDeg} ghost tint="#7fdcff" opacity={0.2 * op} blend="additive" blades={{ opacity: 0.4 * op, brightness: 0.15 }} />
      ) : (
        <EncasedFan spin={fan.angleDeg} thickBlades bladeBlur={fan.blurDeg} opacity={op} blades={look === 'hybrid' ? { opacity: bladeOp } : undefined} />
      )}
    </group>
  );
};

// 光片离镜头不到 0.2 格不画、0.5 格画全（光片.tsx 的 nearFade）：跟拍箭时尾迹、风套从镜头身边身后穿过去，一头在镜头后面的光片会撑成整屏
const GLOW_NEAR_FADE = [0.2, 0.5] as const;

/** 风矢整套：鼓风机、粒子、光（不含扭曲和动态光，见文件头）。arrow：要不要画飞着的箭（箭.tsx，跟着自转）；visibility 只管鼓风机本体（外壳、轮廓），飞行那一截不乘。
 *  nearFade：光片离镜头多近淡掉（格，默认 [0.2, 0.5]），跟拍时各拍按机位给大一点；glow：随镜头取的画法（风矢计划.ts 的 WindGlowOptions） */
export const WindArrowFx: React.FC<{ plan: WindArrowPlan; sec: number; look?: WindFanLook; arrow?: boolean; visibility?: number; nearFade?: readonly [number, number]; glow?: WindGlowOptions }> = ({ plan, sec, look = 'hybrid', arrow = true, visibility = 1, nearFade = GLOW_NEAR_FADE, glow }) => {
  const fan = windFanAt(plan, sec);
  const glows = [...windArrowGlows(plan, sec, glow), ...fanOutlineGlows(plan, { ...fan, visible: fan.visible * visibility }, look)];
  const puffs = [...windArrowPuffs(plan, sec), ...windArrowDust(plan, sec)].map((q) => ({ p: q.p, half: q.half, uv: [0, 0, 1, 1] as [number, number, number, number], color: [q.color[0], q.color[1], q.color[2]] as [number, number, number], alpha: q.alpha }));
  const flying = arrow ? windArrowAt(plan, sec) : undefined;
  return (
    <>
      <WindFan plan={plan} fan={fan} look={look} visibility={visibility} />
      {flying && <Arrow p={flying.p} dir={flying.dir} spin={flying.spin} onTopOrder={20} />}
      {puffs.length > 0 && <ParticleQuads tex={softPuffTexture()} items={puffs} translucent depthWrite={false} alphaTest={0.002} />}
      <GlowQuads items={glows} nearFade={nearFade} />
    </>
  );
};
