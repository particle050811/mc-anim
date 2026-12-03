// 铁魔法「护盾术」（`ShieldSpell` → `ShieldEntity`）的护盾：照 irons_spellbooks-1.20.1-3.16.3.jar 反汇编（npm run 取材 -- 护盾术），位置、形状、贴图怎么取见 护盾术状态.ts。
// - 施放（`ShieldSpell.onCast`，瞬发）：从施法者眼睛沿视线打 3 格射线（碰方块就停），护盾放在命中点，朝向 = 施法者 xRot / yRot；血量 10 + 法术强度，存在 400 刻（20 秒）。
// - 外形（`ShieldRenderer.render`）：`ShieldModel` 7 块薄板拼成的阶梯八角形，`magicSwirl`（energy_swirl 着色器、加法混合、剔除背面、不写深度），贴图 shield/shield_overlay.png（64×32 蓝噪点）×0.65，
//   贴图坐标随时间漂移；再画 `ShieldTrimLayer` 的 16 根边框条（原版 energySwirl、两面都画，shield_trim.png 是一整块暗蓝 (18,54,91)，×0.65 加上去几乎看不见）。全亮，不受光。
//   原版就是这样一面加在画面上的蓝噪点阶梯八角片（核对-打击反馈「护盾原样」）；斜着看时边框条（1 像素见方、两面都画，几层面加在一起）亮得像玻璃棱，第一版看着像一块蓝玻璃就是这个。
//   外观照 jar 原样没改（12-02 核过），改的是挨打的反应。
// - 受击（原版）：30 个 electric_spark 粒子 + force_impact 音效；血量打完放 block.glass.break（音量 2、音高 0.65）消失。原版没有裂纹和碎片：裂纹从打中点往外爬、碎成发光碎片带光散开
//   是剧本要的演出（用户 12-02「打斗形状的交互」），按真实形状算，见 护盾裂纹.ts；挨打那一下整面亮一下（flash）。
// 坐标：场景坐标（Z 朝上），护盾「实体位置」在 at，朝向给施法者视线方向 dir。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../engine/model/parts.tsx';
import { type EntityModelData, ownPartGeometry } from '../../engine/model/实体模型.tsx';
import { png } from '../../engine/model/贴图.ts';
import raw from 'asset:模型/特效/护盾术';
import texOverlay from 'asset:贴图/特效/护盾术/护盾';
import texTrim from 'asset:贴图/特效/护盾术/边框';
import { GlowQuads } from './光片.tsx';
import type { GlowItem } from './命中火花状态.ts';
import { HitBursts } from './打中.tsx';
import { lookAngles, SHIELD, shieldBasis, shieldSwirlOffset } from './护盾术状态.ts';
import { shardUv, shieldCrackGlows, shieldShardStates, shieldShatteredAt, type ShieldDamagePlan } from './护盾裂纹.ts';
import type { Cam } from '../../engine/core/机位.ts';
import { smoothstep } from '../../engine/core/数学.ts';
import { ParticleNearFade } from './粒子面片.tsx';

export { lookAngles, SHIELD, shieldSwirlOffset } from './护盾术状态.ts';

const DATA = (raw as unknown as { models: { 护盾: EntityModelData; 边框: EntityModelData } }).models;

const texOf = (uri: string) => {
  const image = png(uri);
  const t = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace; // 原样的 sRGB 数值，着色器里按原版直接乘
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};
const TEX = { shield: texOf(texOverlay), trim: texOf(texTrim) };

// energy_swirl 着色器：颜色 = 贴图(uv + 偏移) × 顶点色，加法混合（在 sRGB 数值上加：three 直接画到画布时混合发生在编码之后，和游戏一样）
const VERT = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 offset;
varying vec2 vUv;
void main() {
  vUv = uv + offset;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;
const FRAG = `
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float tint;
uniform float fade;
varying vec2 vUv;
void main() {
  #include <logdepthbuf_fragment>
  vec4 c = texture2D(map, vUv);
  gl_FragColor = vec4(c.rgb * tint * fade, 1.0);
}
`;
const swirl = (map: THREE.Texture, side: THREE.Side) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, offset: { value: new THREE.Vector2() }, tint: { value: SHIELD.tint }, fade: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  });

// at：护盾实体位置（场景）；dir：施法者视线；秒：出现以后的时间（驱动漂移）；淡：0～1 整体亮度（原版没有淡入淡出，给镜头收尾用，默认 1）；
// flash：挨打那一下整面提亮的倍数（0 = 原版亮度），由 ShieldDamageFx 的 shieldFlash 算
export const MagicShield: React.FC<{ at: V3; dir: V3; sec: number; fade?: number; flash?: number }> = ({ at, dir, sec: sec, fade = 1, flash = 0 }) => {
  const mats = useMemo(() => ({ body: swirl(TEX.shield, THREE.FrontSide), trim: swirl(TEX.trim, THREE.DoubleSide) }), []);
  const [ox, oy] = shieldSwirlOffset(sec * 20);
  mats.body.uniforms.offset.value.set(ox, oy);
  mats.body.uniforms.fade.value = fade * (1 + flash);
  mats.trim.uniforms.fade.value = fade * (1 + flash);
  const { yRot, xRot } = lookAngles(dir);
  const modelScale = SHIELD.scale / 16;
  // 游戏 Ry(θ) = 场景绕 Z 转 θ，游戏 Rx(φ) = 场景绕 X 转 φ；模型空间（y 朝上，不翻）→ 场景 (x, −z, y)：绕 X 转 +90°
  return (
    <group position={at}>
      <group rotation={[0, 0, (-yRot * Math.PI) / 180]}>
        <group rotation={[(xRot * Math.PI) / 180, 0, 0]}>
          <group rotation={[Math.PI / 2, 0, 0]} scale={modelScale}>
            <mesh geometry={ownPartGeometry(DATA.护盾.root.children[0], DATA.护盾.texSize)} material={mats.body} renderOrder={5} />
            <mesh geometry={ownPartGeometry(DATA.边框.root.children[0], DATA.边框.texSize)} material={mats.trim} renderOrder={5} />
          </group>
        </group>
      </group>
    </group>
  );
};

// 施法时护盾放在哪：眼睛沿视线 3 格（碰到方块就停在方块上，这里不查方块，镜头自己保证 3 格内没有墙）
export const shieldPos = (eye: V3, dir: V3): V3 => {
  const dirLen = Math.hypot(...dir) || 1;
  return [eye[0] + (dir[0] / dirLen) * SHIELD.castRange, eye[1] + (dir[1] / dirLen) * SHIELD.castRange, eye[2] + (dir[2] / dirLen) * SHIELD.castRange];
};

/** 挨打那一下整面提亮多少（给 MagicShield 的 flash）：打中那一帧 +1.5，0.12 秒褪掉 */
export const shieldFlash = (p: ShieldDamagePlan, sec: number) => p.hits.reduce((m, h) => Math.max(m, sec >= h.sec - 1e-6 && sec < h.sec + 0.12 ? 1.5 * (1 - (sec - h.sec) / 0.12) : 0), 0);

// 碎片：每块一个网格（几块凸多边形扇形三角化，贴图坐标照原来那块薄板），材质同护盾本体（加色、漂移），亮度按碎片的 alpha × boost
const shardGeometry = (pieces: ShieldDamagePlan['shards'][number]['pieces'], center: [number, number]) => {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const piece of pieces) {
    for (let i = 1; i + 1 < piece.pts.length; i++) {
      for (const q of [piece.pts[0]!, piece.pts[i]!, piece.pts[i + 1]!]) {
        pos.push(q[0], q[1], 0);
        uv.push(...shardUv(piece.plate, q[0] + center[0], q[1] + center[1]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
};

// 实心碎片（护盾裂纹.ts 的 shards.solid）：不加色、写深度，挡得住后面的东西。底色是护盾那种蓝，贴图的蓝噪点照样漂；
// 正对镜头那面亮、侧过去暗（翻滚时一闪一闪），淡的时候整片变透明
const SOLID_VERT = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 offset;
varying vec2 vUv;
varying float vShade;
void main() {
  vUv = uv + offset;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vShade = abs(dot(normalize(normalMatrix * vec3(0.0, 0.0, 1.0)), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
`;
const SOLID_FRAG = `
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float fade;
uniform float boost;
varying vec2 vUv;
varying float vShade;
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = texture2D(map, vUv).rgb;
  gl_FragColor = vec4((vec3(0.1, 0.3, 0.62) + c * 0.9) * (0.45 + 0.75 * vShade) * boost, fade);
}
`;
const solidShard = (map: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, offset: { value: new THREE.Vector2() }, fade: { value: 1 }, boost: { value: 1 } },
    vertexShader: SOLID_VERT,
    fragmentShader: SOLID_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
  });

const tmpBasis = new THREE.Matrix4();
const tmpRot = new THREE.Matrix4();
const tmpAxis = new THREE.Vector3();
const tmpV = new THREE.Vector3();
// 碎片沿边的亮线（plan.shardGlow > 0 才描）：白芯 + 一圈蓝光，跟碎片一起淡；碎的头 0.15 秒（boost）更亮
const EDGE_CORE: [number, number, number] = [0.88, 0.97, 1];
const EDGE_HALO: [number, number, number] = [0.35, 0.78, 1];
const edgeGlows = (plan: ShieldDamagePlan, mesh: THREE.Mesh, index: number, alpha: number, boost: number, out: GlowItem[]) => {
  const k = plan.shardGlow * alpha * (0.7 + 0.45 * (boost - 1));
  if (k <= 0.01) return;
  for (const piece of plan.shards[index]!.pieces) {
    const pts = piece.pts.map((q) => {
      tmpV.set(q[0], q[1], 0).applyMatrix4(mesh.matrix);
      return [tmpV.x, tmpV.y, tmpV.z] as V3;
    });
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      out.push({ a, b, w: 0.018, color: EDGE_CORE, alpha: k, hot: 0.8, bias: 0.1 }, { a, b, w: 0.07, color: EDGE_HALO, alpha: 0.3 * k, hot: 0, bias: 0.1 });
    }
  }
};

/** cam 和画布的 ParticleNearFade 都有时，贴着镜头的碎片淡掉（一块碎片扫过镜头会成一道横贯画面的亮带，复看丙 12-03 7-碎盾 4659） */
export const ShieldShards: React.FC<{ plan: ShieldDamagePlan; sec: number; cam?: Cam }> = ({ plan, sec, cam }) => {
  const parts = useMemo(
    () =>
      plan.shards.map((s) => {
        const mat = s.solid ? solidShard(TEX.shield) : swirl(TEX.shield, THREE.DoubleSide);
        const mesh = new THREE.Mesh(shardGeometry(s.pieces, s.center), mat);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        // 碎片离自己中心最远的角（护盾面上的单位，乘基向量长度换成格）
        const reach = Math.max(0, ...s.pieces.flatMap((pc) => pc.pts.map((q) => Math.hypot(q[0], q[1]))));
        return { mesh, mat, reach };
      }),
    [plan],
  );
  const nearFade = useContext(ParticleNearFade);
  useEffect(
    () => () => {
      for (const p of parts) {
        p.mesh.geometry.dispose();
        p.mat.dispose();
      }
    },
    [parts],
  );
  const states = shieldShardStates(plan, sec);
  if (!states.length) return null;
  const { ex, ey, ez } = shieldBasis(plan.frame);
  tmpBasis.makeBasis(new THREE.Vector3(...ex), new THREE.Vector3(...ey), new THREE.Vector3(...ez));
  const unit = Math.hypot(ex[0], ex[1], ex[2]);
  const [ox, oy] = shieldSwirlOffset(sec * 20);
  const glows: GlowItem[] = [];
  return (
    <>
      {states.map((s) => {
        const { mesh, mat, reach } = parts[s.index]!;
        const near = cam && nearFade ? smoothstep(nearFade[0], nearFade[1], Math.hypot(s.center[0] - cam.pos[0], s.center[1] - cam.pos[1], s.center[2] - cam.pos[2]) - reach * unit) : 1;
        tmpRot.makeRotationAxis(tmpAxis.set(...s.axis), s.angle);
        mesh.matrix.multiplyMatrices(tmpRot, tmpBasis).setPosition(s.center[0], s.center[1], s.center[2]);
        mat.uniforms.offset.value.set(ox, oy);
        if (plan.shards[s.index]!.solid) {
          mat.uniforms.fade.value = s.alpha * near;
          mat.uniforms.boost.value = 0.85 + 0.25 * s.boost;
          mat.depthWrite = s.alpha * near > 0.6; // 淡到半透明就不写深度，免得挡住后面正在淡的碎片
        } else mat.uniforms.fade.value = s.alpha * s.boost * near;
        if (plan.shardGlow > 0 && near > 0.01) edgeGlows(plan, mesh, s.index, s.alpha * near, s.boost, glows);
        return <primitive key={s.index} object={mesh} />;
      })}
      {glows.length > 0 && <GlowQuads items={glows} />}
    </>
  );
};

/** 护盾挨打的全套：裂纹和波纹（光片）、每一下的打中效果（HitBursts）、碎了以后的碎片。护盾本体照旧用 MagicShield 画（碎了以后别再画它：shieldShatteredAt） */
export const ShieldDamageFx: React.FC<{ plan: ShieldDamagePlan; sec: number; at?: V3; dir?: V3; cam?: Cam }> = ({ plan, sec, at, dir, cam }) => (
  <>
    {!shieldShatteredAt(plan, sec) && <GlowQuads items={shieldCrackGlows(plan, sec, at && dir ? { at, dir } : plan.frame)} />}
    <HitBursts plans={plan.bursts} sec={sec} cam={cam} />
    <ShieldShards plan={plan} sec={sec} cam={cam} />
  </>
);
