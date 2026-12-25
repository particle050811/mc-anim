// 聚合：界面退掉，部件从原来的屏幕位置炸散，被身后亮起的星河带着绕刀转。镜头贴近，刀身从柄头往刀尖一段段旋进来扣上，扣一段就长出那一截真刀；第 29 小节第一拍刀尖归位，光着的整把刀甩一圈亮给人看。
// 随后两排鞘一对对扣成两片真鞘，绕着刀旋半圈合严，绑在外边的短刀从背后甩上来；星河收进刀里，唱到「彩虹」整把刀连着鞘亮开。谁在哪在 聚合动作.ts，光在 聚合光.ts，星河在 星河.tsx。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { easeInCubic, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { itemMesh } from '@engine/model/物品贴图.tsx';
import type { Png } from '@engine/model/贴图.ts';
import { LensBloom } from '@engine/post/镜头泛光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { InfinityBlade, InfinityPiece, InfinityRunes } from '../../../物品/无尽拔刀剑.tsx';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { gatherGlows, inkAt, segmentInk, towards } from './聚合光.ts';
import { bladeGrown, halfSeat, heroRunes, heroSword, latchOf, lean, partAt, sheathGrown, startFov, swordSeat, twinGrown, twinSeat, viewAt, type Pose } from './聚合动作.ts';
import { bladeLatch, collapseAt, detachAt, flashAt, fuseAt, sheathShut, shineAt, twinFrom, twinLatch } from './时刻.ts';
import { DeepSky, Galaxy, RuneRing } from './星河.tsx';
import { spectrumGlsl } from './彩虹.ts';
import { outlineSprite, partSprite } from './部件图.ts';
import { parts } from './部件表.ts';

const skins = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
/** 刚从二维接过来的头半秒，暗部要垫回去几成 */
const keepAt = (t: number) => 1 - smoothstep(0, 0.45, t - detachAt);
/** 中性映射会把最暗的那一截再往下压，先垫回去，部件的颜色才和二维界面里一样；solid 是按面的朝向分出明暗，离开合成表以后像一根实心的料，不是一张纸片 */
const keepDarks = (skin: THREE.MeshBasicMaterial) => {
  const keep = (skin.userData.keep = { value: 1 }), solid = (skin.userData.solid = { value: 0 });
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.keep = keep;
    shader.uniforms.solid = solid;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 seen;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nseen=mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float keep, solid;\nvarying vec3 seen;\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nvec3 face=normalize(cross(dFdx(seen),dFdy(seen)));\ngl_FragColor.rgb*=mix(1.,(.42+.95*max(0.,dot(face,normalize(vec3(-.5,.55,.67)))))*(1.5-.45*max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b))),solid);\nfloat low=min(gl_FragColor.r,min(gl_FragColor.g,gl_FragColor.b));\ngl_FragColor.rgb+=keep*(low<.04?sqrt(low/6.25)-low:.04);');
  };
  skin.customProgramCacheKey = () => 'keepDarks';
};
/** 挤成一像素厚的物品片，不受光：亮度 1 时和二维界面里一个颜色。lit 是加色的（描边、扣上那一下的剪影） */
const Plate: React.FC<{ tex: Png; pose: Pose; scale?: number; flip?: boolean; color: Rgb; keep?: number; lit?: boolean; /** 几倍厚 */ thick?: number }> = ({ tex, pose, scale = 1, flip, color, keep = 0, lit = false, thick = 1 }) => {
  const made = itemMesh([{ tex }]);
  const skin = useMemo(() => {
    let base = skins.get(made.tex);
    if (!base) skins.set(made.tex, (base = new THREE.MeshBasicMaterial({ map: made.tex, alphaTest: 0.5, side: THREE.DoubleSide })));
    const own = base.clone();
    if (lit) { own.transparent = true; own.blending = THREE.AdditiveBlending; own.depthWrite = false; } else keepDarks(own);
    return own;
  }, [made.tex, lit]);
  skin.color.setRGB(color[0], color[1], color[2]);
  if (!lit) { (skin.userData.keep as { value: number }).value = keep; (skin.userData.solid as { value: number }).value = pose.loose; }
  const s = pose.size * scale;
  return <mesh geometry={made.g} material={skin} position={pose.at} quaternion={pose.turn} scale={[flip ? -s : s, s, s * 1.4 * thick]} />;
};
const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** 合成表上的部件：扣上那一下亮成自己颜色的剪影，随后由真刀、真鞘接着画。描边离镜头近了就收暗，露出原来的像素画 */
const Pieces: React.FC<{ t: number }> = ({ t }) => {
  const eye = new THREE.Vector3(...viewAt(t).eye);
  return <>
    {parts.map((p, i) => {
      const after = t - latchOf(p);
      if (after > 0.12) return null;
      const pose = partAt(i, t), ink = inkAt(i, t), flip = p.flip ?? false, rim = pose.loose * (0.34 + 0.6 * pose.dive) * lerp(0.4, 1, smoothstep(2.4, 5.5, eye.distanceTo(new THREE.Vector3(...pose.at)))), thick = 1 + 0.75 * pose.loose, struck = after >= 0 ? 1 - after / 0.12 : 0;
      return (
        <React.Fragment key={i}>
          {after < 0.034 && <Plate tex={partSprite(p.sheetRow, t)} pose={pose} flip={flip} color={[1, 1, 1]} keep={keepAt(t)} thick={thick} />}
          {after < 0 && rim > 0.02 && <Plate tex={outlineSprite(p.sheetRow)} pose={pose} scale={18 / 16} flip={flip} color={times(ink, rim)} lit thick={thick * 0.6} />}
          {struck > 0.04 && <Plate tex={outlineSprite(p.sheetRow, true)} pose={pose} scale={18 / 16} flip={flip} color={times(p.of === 'blade' ? ink : towards(ink, 0.7), 1.2 * struck * struck)} lit />}
        </React.Fragment>
      );
    })}
  </>;
};

const haloVertex = /* glsl */ `varying vec2 at; void main(){ at=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const haloPixel = /* glsl */ `
varying vec2 at;
uniform float radius, width, power;
${spectrumGlsl}
void main(){
  float x=(length(at)-radius)/width+.5;
  if(x<-.2||x>1.2) discard;
  float edge=smoothstep(-.2,.12,x)*(1.-smoothstep(.86,1.2,x));
  gl_FragColor=vec4(spectrum(clamp(x,0.,1.))*edge*power,1.);
}`;
/** 彩虹：成刀那一下从刀心荡开的一圈，停在刀外面慢慢淡 */
const Rainbow: React.FC<{ age: number }> = ({ age }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { radius: { value: 0 }, width: { value: 1 }, power: { value: 1 } }, vertexShader: haloVertex, fragmentShader: haloPixel }));
    m.position.z = -0.9;
    m.renderOrder = -5;
    return m;
  }, []);
  if (age < 0) return null;
  const u = (mesh.material as THREE.ShaderMaterial).uniforms, open = easeOutCubic(age / 0.42);
  u.radius!.value = lerp(0.7, 2.1, open) + 0.12 * age;
  u.width!.value = lerp(0.7, 0.42, open);
  u.power!.value = 0.14 + 0.8 * Math.exp(-age * 5.5) * smoothstep(0, 0.05, age);
  return <primitive object={mesh} />;
};

const Rig: React.FC<{ t: number }> = ({ t }) => {
  const three = useThree(), camera = three.camera as THREE.PerspectiveCamera, view = viewAt(t);
  // 中性映射不改中间调，部件从二维换成三维颜色不跳
  three.gl.toneMapping = THREE.NeutralToneMapping;
  camera.near = 0.05;
  camera.far = 200;
  camera.aspect = 16 / 9;
  camera.fov = view.fov;
  camera.position.set(...view.eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.look);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return null;
};

const both = [1, -1] as const;
const Weapon: React.FC<{ t: number }> = ({ t }) => {
  const age = t - flashAt;
  if (age >= 0) {
    // 头两三帧整把刀是白的，随后露出成刀
    const white = 12 * Math.exp(-age * 60);
    return <group matrix={heroSword(t)} matrixAutoUpdate={false}><InfinityBlade sheath runeTurn={heroRunes(t)} glow={1 + white} /></group>;
  }
  if (t < bladeLatch[0]!) return null;
  const last = bladeLatch.reduce((k, at, i) => (t >= at ? i : k), 0), hot = Math.exp(-(t - bladeLatch[last]!) * 6), shut = t - sheathShut, tied = t - twinLatch;
  // 光着的那一阵刀自己发亮；合了鞘压下来，憋到第 30 小节第一拍
  const lit = smoothstep(shineAt - 0.1, shineAt + 0.1, t), bare = lit * (1 - smoothstep(-0.25, 0.05, shut)), seat = swordSeat(t);
  return (
    <>
      <group matrix={seat} matrixAutoUpdate={false}>
        <InfinityPiece piece="blade" upTo={bladeGrown(t)} heat={0.75 * hot} tint={segmentInk(last, t)} glow={1 + 0.9 * bare} />
        <InfinityRunes turn={heroRunes(t)} lit={0.9 * lit} />
      </group>
      {t > fuseAt[0]! && shut < 0 && both.map((side) => <group key={side} matrix={halfSeat(side, t)} matrixAutoUpdate={false}><InfinityPiece piece="sheath" half={side} upTo={sheathGrown(t)} heat={0.7} tint={[0.8, 0.9, 1.4]} seam={0.7} glow={0.8} /></group>)}
      {shut >= 0 && <group matrix={seat} matrixAutoUpdate={false}><InfinityPiece piece="sheath" seam={1.7 * Math.exp(-shut * 10)} glow={0.7 + 1.1 * Math.exp(-shut * 16)} /></group>}
      {t > twinFrom && <group matrix={twinSeat(t)} matrixAutoUpdate={false}><InfinityPiece piece="twin" upTo={twinGrown(t)} heat={0.8 * Math.exp(-(t - twinFrom) * 7)} tint={[0.7, 0.9, 1.5]} glow={0.7 + (tied >= 0 ? 1.6 * Math.exp(-tied * 14) : 0)} /></group>}
    </>
  );
};

export const Gathering: React.FC<{ t: number }> = ({ t }) => {
  const age = t - detachAt, after = t - flashAt, camera = useMemo(() => new THREE.PerspectiveCamera(startFov, 16 / 9, 0.05, 200), []);
  const ripples = [...bladeLatch, sheathShut, twinLatch].filter((at) => t >= at && t - at < 1).slice(-6).map((at) => ({ at: (t - at) * 11, strength: 0.8 * Math.exp(-(t - at) * 3.2) }));
  const gather = easeInCubic((t - collapseAt) / (flashAt - collapseAt)), open = smoothstep(b(28, 2.7), b(29, 0.6), t), rings = after < 0 ? open * (1 - gather) : 0, dpr = canvasDpr(1);
  // 部件飞的时候星河压暗一点，眼睛跟着部件走；刀尖归位那一下重新亮开
  const hush = 1 - 0.42 * smoothstep(b(28, 1.6), b(28, 2.6), t) * (1 - smoothstep(bladeLatch[7]!, shineAt + 0.15, t));
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <ThreeCanvas width={1280} height={720} camera={camera} dpr={dpr} gl={{ antialias: false }}>
        <LensBloom strength={0.28 + (after >= 0 ? 0.06 * Math.exp(-after * 30) : 0)} exposure={1} />
        <Rig t={t} />
        <DeepSky reveal={smoothstep(0, 0.45, age) * (after >= 0 ? 1.25 : 1 - 0.6 * gather)} calm={after >= 0 ? 1 : 0.5} keep={keepAt(t)} />
        {/* 盘面朝镜头这边多仰一点：镜头不用掀得太高，刀不缩短，星河也铺得开 */}
        <group rotation={[0, 0, -lean]}><group rotation={[-0.34 * smoothstep(0, 0.9, age), 0, 0]}>
          <group scale={0.68}><Galaxy spin={0.85 * age + 0.5 * age * age + 3 * gather * gather} gather={gather} reveal={hush * smoothstep(0.02, 0.5, age) * (1 - smoothstep(0.3, 0.75, gather))} ripples={ripples} height={720 * dpr * 0.68} /></group>
          <group rotation={[-Math.PI / 2, 0, 0]} scale={5.4 * (1 - 0.8 * gather)}><RuneRing turn={t * 0.5} open={open} power={0.3 * rings} /></group>
        </group></group>
        <hemisphereLight args={['#dff0ff', '#5a4a9a', 1.5]} />
        <directionalLight position={[2.5, 3, 5]} intensity={2.4} color="#eef6ff" />
        <directionalLight position={[-4, -1, 2]} intensity={1.2} color="#8f7dff" />
        <Weapon t={t} />
        {after < 0 && <Pieces t={t} />}
        <Rainbow age={after} />
        {after >= 0 && <group position={[0, 0, -0.7]} scale={2.02}><RuneRing turn={t * 0.35} open={easeOutCubic(after / 0.35)} power={0.24} /></group>}
        <GlowQuads items={gatherGlows(t)} nearFade={[0.4, 1.2]} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
