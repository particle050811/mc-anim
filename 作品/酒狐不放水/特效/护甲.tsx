// 连着黑曜石柱时亚波伦身上那层护甲 `Armor`：紫色的电路纹罩在衣服外面，一边往上爬一边左右窜。这一刻多亮、哪里爆亮由 护甲项.ts 算，壳的几何在 护甲壳.ts。放在场景坐标那层、她本体后面。
// 照诡厄巫法 2.5.60.6 的 ApostleRenderer$MonolithLayer：贴图 apostle_aura，满亮、不受光、不吃雾，滚动照抄。下面几样和原版不同：
// - 只画最外面那层：她的袍子是好多条片互相叠着，层层都画，细线叠细线就成了实心块。所以每块画两遍，先只铺深度，再画纹。
// - 混合取最大值，原版是加色。重合的条片加色会加成死白；取最大值不会，红边、肤色也留得住。
// - 远处换成粗两倍、四倍的纹，不然缩到几十像素高就糊成一团粉。
// - 倍率按画面数值算（和游戏一样在 sRGB 上乘），着色器里换成线性再乘。
// 不放进泛光那一层（夜幕刀光/共用.tsx 的 bloomLayer）：那张离屏图没有场景深度，会从前面的人和柱子里透出来。
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { blendLayers } from '@engine/anim/基岩动画.ts';
import { lensToFov, type Cam } from '@engine/core/机位.ts';
import { clamp01, mulberry32, rad, smoothstep01 } from '@engine/core/数学.ts';
import { BedrockModelView, type BedrockModel, type BonePose } from '@engine/model/基岩模型.tsx';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { png } from '@engine/model/贴图.ts';
import { girlBendChains } from '@库/角色/亚波伦/连续关节.ts';
import { animSkeletonTable, GirlYaBoLunCreature, stand, type GirlYaBoLunProps } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import auraTexture from 'asset:贴图/法术/黑曜石巨柱/apostle_aura';
import type { ArmorLook } from './护甲项.ts';
import { armorModel, hatBone, hatShell, shellPoints, weaveSize, type ShellPoint } from './护甲壳.ts';

/** 一模型像素是多少格，也就是一贴图像素贴在她身上有多大 */
const unit = GirlYaBoLunCreature.definition.scale!;
/** 她从脚底到帽顶多高（格） */
const height = 44.6 * unit;
/** 盖在烟尘团（20）上面，烟里也透得出纹；流光（24 起）、光片（30）照样盖住它 */
const order = 22;
const hitSlots = 6, shardCount = 420;

type Shell = { model: BedrockModel; hat: THREE.BufferGeometry; points: ShellPoint[] };
let made: Shell | undefined;
/** 壳只做一次：弯曲链和几何都按模型对象缓存，每帧新做一份会很慢 */
const shell = (): Shell => {
  if (made) return made;
  const model: BedrockModel = { ...armorModel(GirlYaBoLunCreature.getModel(undefined)), texture: png(auraTexture) };
  return (made = { model, hat: hatShell(), points: shellPoints(model, shardCount, 3301) });
};

const pars = /* glsl */ `
varying vec3 vAt;
uniform vec2 uScroll;
uniform vec3 uLevel; // 这一档的纹放大几倍、下一档几倍、往下一档混几成
uniform float uHaze; // 线边上那一点晕，只有近景有
uniform float uFoot;
uniform vec4 uFront; // 亮到脚底以上几格、底下多亮、上头多亮、线上再加多少
uniform float uBoots;
uniform vec4 uHits[${hitSlots}]; // 落点、多重（0 = 这一格空着）
uniform float uAges[${hitSlots}];
uniform vec4 uCut; // 断面的朝向、离原点几格
uniform vec2 uPeel; // 断口亮起来以后几秒（负数 = 没断）、剥落了几成
const vec2 weave = vec2(${weaveSize[0]}.0, ${weaveSize[1]}.0);
// 格子里头是平的，只在格边留一个屏幕像素宽的过渡；一个屏幕像素盖住好几格的地方（侧着看的面）由 mipmap 抹匀，动起来不闪
vec3 cellAt(vec2 p, vec2 wide, vec2 dx, vec2 dy) {
  vec2 seam = floor(p + 0.5);
  return textureGrad(map, (seam + clamp((p - seam) / wide, -0.5, 0.5)) / weave, dx, dy).rgb;
}
vec3 weaveAt(vec2 rest, float size) {
  vec2 p = (rest / size + uScroll) * weave, wide = max(fwidth(rest) * weave / size, vec2(1e-5)), dx = dFdx(rest) / size, dy = dFdy(rest) / size;
  if (size < 1.5) return cellAt(p, wide, dx, dy);
  // 放粗的纹把线削掉三成：远处袍面窄，线占满了黑袍就成了紫袍
  vec2 e = vec2(0.15, -0.15);
  return min(min(cellAt(p + e.xx, wide, dx, dy), cellAt(p + e.xy, wide, dx, dy)), min(cellAt(p + e.yx, wide, dx, dy), cellAt(p + e.yy, wide, dx, dy)));
}
float bump(float x) { return exp(-x * x); }`;

const paint = /* glsl */ `
vec2 rest = vMapUv;
float high = vAt.y - uFoot, lit = 1.0 - smoothstep(-0.03, 0.03, high - uFront.x);
float m = mix(uFront.z, uFront.y, lit) + uFront.w * bump((high - uFront.x) / 0.1) + uBoots * lit * (1.0 - smoothstep(0.1, 0.55, high));
vec3 fill = vec3(0.0);
// 挨刀：落点爆亮，一圈亮环贴着身子往外跑
for (int i = 0; i < ${hitSlots}; i++) {
  float power = uHits[i].w, age = uAges[i], d = distance(vAt, uHits[i].xyz);
  float core = power * exp(-age / 0.1) * bump(d / 0.3), ring = 0.7 * power * exp(-age / 0.09) * bump((d - 0.12 - 7.0 * age) / 0.1);
  m += core + ring;
  fill += vec3(0.3, 0.02, 0.5) * core;
}
if (uPeel.x >= 0.0) {
  // 白线穿过去：两半的纹错开，断口发白，再从断口往两边一格格剥落
  float d = dot(vAt, uCut.xyz) - uCut.w;
  vec2 cell = floor(rest * weave / (2.0 * uLevel.x));
  rest.y += sign(d) * uLevel.x / weave.y;
  float left = 0.65 * min(abs(d) / 0.7, 1.0) + 0.35 * fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - uPeel.y;
  m = left < 0.0 ? 0.0 : m + 1.2 * smoothstep(0.12, 0.0, left) * step(0.001, uPeel.y);
  // 从白退到紫，不经过灰
  fill += left < 0.0 ? vec3(0.0) : pow(vec3(exp(-uPeel.x / 0.09) * bump(d / 0.06)), vec3(1.8, 3.0, 1.0));
}
// 压暗时往蓝紫里收：三色照同一个比例乘，浅的那种线会发灰、像贴了胶带；场子里到处是红光橙光，蓝留多一点纹才跳得出来
vec3 lines = pow(mix(weaveAt(rest, uLevel.x), weaveAt(rest, uLevel.y), uLevel.z), vec3(1.35)), haze = uHaze * textureLod(map, rest / uLevel.x + uScroll, 2.6).rgb;
diffuseColor.rgb = min(max((lines + haze) * pow(vec3(max(m, 0.0)), vec3(2.2, 2.2, 1.4)), fill), vec3(1.0));`;

/** 不过色调映射、不吃雾，叠在同一处的各层只留最亮的，画面的 alpha 不动 */
const glowing = {
  transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;

const makeWeave = () => {
  // 透明处的颜色清成黑：放大、缩小时要跟旁边的像素混，留着底色会渗出来
  const image = png(auraTexture), px = image.px.map((v, i) => (image.px[i - (i % 4) + 3]! < 128 ? 0 : v)), map = new THREE.DataTexture(px, image.w, image.h, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const uniforms = {
    uScroll: { value: new THREE.Vector2() }, uLevel: { value: new THREE.Vector3(1, 2, 0) }, uHaze: { value: 0 }, uFoot: { value: 0 }, uFront: { value: new THREE.Vector4() }, uBoots: { value: 0 },
    uHits: { value: Array.from({ length: hitSlots }, () => new THREE.Vector4()) }, uAges: { value: new Array<number>(hitSlots).fill(0) }, uCut: { value: new THREE.Vector4() }, uPeel: { value: new THREE.Vector2(-1, 1) },
  };
  // 两遍用同一个着色程序，算出来的深度才一丝不差
  const weaving = (more: THREE.MeshBasicMaterialParameters) => {
    const material = new THREE.MeshBasicMaterial({ map, ...glowing, ...more });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${pars}`).replace('#include <map_fragment>', paint);
    };
    material.customProgramCacheKey = () => 'apollyon-armor';
    return material;
  };
  return { material: weaving({}), depth: weaving({ colorWrite: false, depthWrite: true }), uniforms };
};

/** 剥下来的一格格：从壳上飞出去的紫方片，越飞越小 */
const Shards: React.FC<{ cut: NonNullable<ArmorLook['cut']>; pose: Readonly<Record<string, BonePose>>; place: THREE.Matrix4; size: number }> = ({ cut, pose, place, size }) => {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'color']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(shardCount * 6 * 3), 3));
    return { geometry: g, material: new THREE.MeshBasicMaterial({ vertexColors: true, ...glowing }) };
  }, []);
  const { model, points } = shell(), boneAt = boneMatrixTable(model.bones, points.map((p) => p.bone), pose), pos = geometry.getAttribute('position') as THREE.BufferAttribute, color = geometry.getAttribute('color') as THREE.BufferAttribute;
  const normal = new THREE.Vector3(...cut.normal), from = new THREE.Vector3(...cut.at), at = new THREE.Vector3(), out = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Euler(), corner = new THREE.Vector3();
  let n = 0;
  points.forEach((p, i) => {
    const rand = mulberry32(4400 + i), [r0, r1, r2, r3, r4] = [rand(), rand(), rand(), rand(), rand()];
    m.multiplyMatrices(place, boneAt(p.bone));
    at.copy(p.at).applyMatrix4(m);
    // 和着色器里那一格剥落的时刻同一个算法
    const d = normal.dot(corner.subVectors(at, from)), age = (cut.peel - 0.65 * Math.min(1, Math.abs(d) / 0.7) - 0.35 * r0) * cut.sec, life = 0.25 + 0.3 * r1;
    if (age < 0 || age >= life) return;
    out.copy(p.out).transformDirection(m);
    // 往两边散，不往上飘：上头是脸
    at.addScaledVector(out, age * (0.3 + 1.2 * r2)).addScaledVector(normal, Math.sign(d) * age * (0.6 + 2.4 * r3));
    at.z -= age * 0.5 * r4 + 2.2 * age * age;
    turn.set(9 * r1 * age + 6 * r2, 11 * r3 * age + 6 * r0, 7 * r4 * age);
    // 刚剥下来最亮，暗下去的时候往蓝紫里收，同着色器里的线
    const k = 1 - age / life, half = size * unit * (0.35 + 0.35 * r1) * (0.4 + 0.6 * k), dim = k ** 0.8;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      corner.set(x * half, y * half, 0).applyEuler(turn).add(at);
      pos.setXYZ(n, corner.x, corner.y, corner.z);
      color.setXYZ(n++, (r2 < 0.5 ? 0.6 : 0.75) * dim ** 2.2, (r2 < 0.5 ? 0 : 0.19) * dim ** 2.2, 0.96 * dim ** 1.4);
    }
  });
  pos.needsUpdate = color.needsUpdate = true;
  geometry.setDrawRange(0, n);
  return n > 0 ? <mesh geometry={geometry} material={material} renderOrder={order} frustumCulled={false} /> : null;
};

/** body 是她这一刻的样子（她的演出.ts 的 girlAt），rig 是这一刻的机位：远近决定纹的粗细。look 是 null 就不画 */
export const Armor: React.FC<{ look: ArmorLook | null; body: Pick<GirlYaBoLunProps, 'pose' | 'sec' | 'act' | 'bonePose'>; rig: Cam }> = ({ look, body, rig }) => {
  const ref = useRef<THREE.Group>(null), { material, depth, uniforms: u } = useMemo(makeWeave, []);
  // 模型组件给每块配的是受光、投影子的材质，每次提交后换掉，再在底下垫一块只写深度的。显隐一变会挂上新的 mesh、弯曲链每帧换几何，所以不写依赖、每次都跑
  useLayoutEffect(() => {
    const parts: THREE.Mesh[] = [];
    ref.current?.traverse((o) => { if (o instanceof THREE.Mesh && o.material !== depth) parts.push(o); });
    for (const part of parts) {
      let under = part.children[0] as THREE.Mesh | undefined;
      if (!under) part.add((under = new THREE.Mesh(part.geometry, depth)));
      under.geometry = part.geometry;
      under.renderOrder = order - 0.5;
      part.material = material;
      part.castShadow = part.receiveShadow = false;
      part.renderOrder = order;
    }
  });
  if (!look) return null;
  const { pose, sec, act = stand, bonePose } = body, loc = pose.loc as [number, number, number], yaw = rad(pose.yaw ?? 0);
  // 按 1080 行算：一格画多少像素、她占画面多高
  const away = Math.hypot(rig.pos[0] - loc[0], rig.pos[1] - loc[1], rig.pos[2] - loc[2] - height * 0.55), perBlock = 1080 / (2 * away * Math.tan(rad(lensToFov(rig.lens, 16 / 9)) / 2));
  // 一格纹不到两个半像素就换粗一倍的，刚过线的一小段两档混着换
  const texel = unit * perBlock, coarse = Math.max(0, Math.log2(2.5 / texel)), step = Math.floor(coarse), size = 2 ** step;
  // 远了线细，提亮一点才看得见
  const far = 1 + 0.2 * clamp01(Math.log2(432 / (height * perBlock)) / 2);
  u.uLevel.value.set(size, size * 2, smoothstep01((coarse - step) / 0.3));
  u.uHaze.value = 0.16 * clamp01((texel - 3) / 5);
  u.uScroll.value.set(look.scroll[0] % 1, look.scroll[1] % 1);
  u.uFoot.value = loc[2];
  u.uFront.value.set(look.front * height, look.gain * far, look.above * far, look.edge);
  u.uBoots.value = look.boots;
  u.uHits.value.forEach((slot, i) => { const hit = look.hits[i]; if (hit) slot.set(hit.at[0], hit.at[2], -hit.at[1], hit.power); else slot.set(0, 0, 0, 0); u.uAges.value[i] = hit?.age ?? 0; });
  const { cut } = look;
  u.uPeel.value.set(cut ? cut.age : -1, cut?.peel ?? 0);
  if (cut) u.uCut.value.set(cut.normal[0], cut.normal[2], -cut.normal[1], cut.normal[0] * cut.at[0] + cut.normal[1] * cut.at[1] + cut.normal[2] * cut.at[2]);
  const { model, hat } = shell(), bones = blendLayers([{ skeleton: animSkeletonTable(sec, act) }, { skeleton: bonePose ?? act.wandHoldPose }], 'TLM');
  const place = cut && new THREE.Matrix4().makeTranslation(...loc).multiply(new THREE.Matrix4().makeRotationZ(yaw)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).scale(new THREE.Vector3(unit, unit, unit));
  return (
    <>
      <group ref={ref} position={loc} rotation={[0, 0, yaw]}>
        <BedrockModelView model={model} scale={unit} pose={bones} bendChains={girlBendChains} attach={{ [hatBone]: <mesh geometry={hat} material={material} /> }} />
      </group>
      {cut && place && <Shards cut={cut} pose={bones} place={place} size={size} />}
    </>
  );
};
