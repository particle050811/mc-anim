// 三渲二画布的渲染流程：一帧里场景画三遍（彩色、辅助、叠加），其余是全屏遍。
//   彩色遍 4 倍多重采样 HDR → 辅助遍（深度、物体号、法线）→ 遮蔽、描边 → 合成（雾、风雪、描边）→ 景深 → 叠加遍（半透明的粒子、光效，按辅助遍的深度遮挡）→ 泛光 → 调色出片。
// 彩色遍的多重采样目标不带深度贴图：Metal 上解析多重采样深度会出错（画面/three-toon-rendering-pitfalls.md），深度另走不带多重采样的辅助遍。
// 叠加遍在景深之后画，粒子自己带软边；辅助遍的深度贴图同时挂在叠加目标上，只当附件不采样。
import * as THREE from 'three';
import { lensToFov } from '@engine/core/机位.ts';
import { sceneToThree } from '@engine/core/three换算.ts';
import { trialParams } from '@engine/core/试看.ts';
import type { Look } from './布光.ts';
import { gustAt, gustSec } from './摆动.ts';
import { stormReach, type StormGrid } from './镜头.ts';
import { auxVariant, derivable, heaveUniforms, inkFade, lightUniforms, maxLamps, toneVariant, type InkTag } from './受光.ts';
import {
  bloomDownShader,
  bloomUpShader,
  composeShader,
  focusDownShader,
  focusShader,
  gaussShader,
  gradeShader,
  occlusionBlurShader,
  occlusionShader,
  quadVertex,
  seedShader,
  skyShader,
  spreadShader,
} from './后期着色.ts';

/** 挂在 userData.ink 上，子物体继承；不挂的按地形算 */
export const terrainInk: InkTag = { id: 1, weight: 0.85, reach: 1, unit: 1 };
const nothing = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });

const linear = (hex: string, strength = 1, out = new THREE.Vector3()) => {
  const c = new THREE.Color(hex);
  return out.set(c.r * strength, c.g * strength, c.b * strength);
};
/** 调色在 sRGB 数值上做，颜色照十六进制原值给 */
const plain = (hex: string, out: THREE.Vector3) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return out.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

type Uniforms = Record<string, THREE.IUniform>;
const quadPass = (fragmentShader: string, uniforms: Uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

const noStorm = trialParams<boolean>('去风雪') === true;
const applyStorm = (storm: Look['storm'], c: Uniforms, sec: number, camera: THREE.PerspectiveCamera, eyeY: number, grid?: StormGrid) => {
  c.uStorm!.value.set(storm?.density ?? 0, storm?.wind ?? 0, storm?.fall ?? 0, storm?.streak ?? 0);
  if (!storm) return;
  const surge = storm.surge ?? 0.5;
  linear(storm.color, storm.strength, c.uStormColor!.value);
  if (storm.deep) linear(storm.deep, 1, c.uStormDeep!.value);
  else c.uStormDeep!.value.copy(c.uStormColor!.value).multiply(new THREE.Vector3(0.035, 0.085, 0.24));
  c.uStormFog!.value.set(storm.clear ?? 0, stormReach(storm), storm.veil ?? 1 - Math.exp(-2.35 * storm.density), 0.5 * surge * gustAt(sec));
  // 层距：最近一层多远、一层比一层远几倍。长焦镜头把各层整个推远，画面上的雪粒大小、疏密不随焦距变
  const fov = grid ? lensToFov(grid.lens, camera.aspect) : camera.fov;
  const zoom = 0.4 / Math.tan((fov * Math.PI) / 360), near = 3.6 * zoom, far = grid?.far ?? (storm.clear ?? 0) + stormReach(storm) * 2.4;
  c.uStormGrid!.value.set(near, Math.max(far / near, 14) ** (1 / 8), zoom, grid?.high ?? eyeY);
  c.uStormGust!.value.set((grid?.speed ?? Math.hypot(storm.wind, storm.fall)) * gustSec(sec, 0.72 * surge), storm.low?.base ?? 0, storm.low?.height ?? 1, storm.low?.amount ?? 0);
  const eye = storm.eye;
  if (eye) {
    const at = sceneToThree(eye.center);
    c.uStormEye!.value.set(at.x, at.y, at.z, eye.radius);
    c.uStormSpin!.value.set(eye.flare, eye.height, eye.spin * gustSec(sec, 0.72 * surge), eye.amount);
  } else c.uStormSpin!.value.set(0, 0, 0, 0);
};

const bloomLevels = 6;
/** 出片着色器里按这个次序编号，从 1 起 */
const wipeKinds = ['slab', 'chunks', 'burst', 'gale', 'haze', 'jaws'] as const satisfies readonly NonNullable<Look['wipe']>['kind'][];

type SwapMode = 'tone' | 'aux' | 'overlay';
const isOverlay = (m: THREE.Material) => m.transparent;

export const createHandPipeline = (gl: THREE.WebGLRenderer) => {
  const size = gl.getDrawingBufferSize(new THREE.Vector2());
  const [W, H] = [size.x, size.y];
  const target = (w: number, h: number, options: THREE.RenderTargetOptions = {}) =>
    new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...options });
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
  const depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  const color = target(W, H, { samples: 4, depthBuffer: true, resolveDepthBuffer: false, ...nearest });
  // 存纵深的三张用 32 位：16 位的在 80 米外一档 6 厘米，台阶的落差跟着抖，描边时有时无
  const aux = target(W, H, { type: THREE.FloatType, depthBuffer: true, depthTexture: depth, ...nearest });
  const seed = target(W, H, { type: THREE.FloatType, format: THREE.RGFormat, ...nearest });
  const spread = target(W, H, { type: THREE.FloatType, format: THREE.RGFormat, ...nearest });
  const ink = target(W, H, { format: THREE.RGFormat, type: THREE.UnsignedByteType });
  const halo = [0, 1].map(() => target(W / 4, H / 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType }));
  const occ = [0, 1].map(() => target(W / 2, H / 2, { format: THREE.RedFormat, type: THREE.UnsignedByteType }));
  const composed = target(W, H);
  const blurFar = [0, 1].map(() => target(W / 4, H / 4));
  const blurNear = [0, 1].map(() => target(W / 4, H / 4));
  const final = target(W, H, { depthBuffer: true, depthTexture: depth });
  const down = Array.from({ length: bloomLevels }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1)));
  const up = Array.from({ length: bloomLevels - 1 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1)));
  const targets = [color, aux, seed, spread, ink, ...halo, ...occ, composed, ...blurFar, ...blurNear, final, ...down, ...up];

  const tan = { value: new THREE.Vector2() };
  const toWorld = { value: new THREE.Matrix3() };
  const eye = { value: new THREE.Vector3() };
  const lamps = { hdLampN: lightUniforms.hdLampN, hdLampPos: lightUniforms.hdLampPos, hdLamp: lightUniforms.hdLamp };
  const fog = { hdFog: lightUniforms.hdFog, hdFogRange: lightUniforms.hdFogRange, hdFogLow: lightUniforms.hdFogLow };
  const tAux = { value: aux.texture };
  const v2 = () => ({ value: new THREE.Vector2() });
  const v3 = () => ({ value: new THREE.Vector3() });
  const v4 = () => ({ value: new THREE.Vector4() });
  const num = (value = 0) => ({ value });
  const tex = (t: THREE.WebGLRenderTarget | null) => ({ value: t?.texture ?? null });
  const storm = v4(), stormFog = v4();
  const mats = {
    seed: quadPass(seedShader, { tAux, uTan: tan }),
    spread: quadPass(spreadShader, { tAux, uTan: tan, tSeed: tex(null), uRadius: num(1), uFinal: { value: false }, uCrease: num(), uStorm: storm, uStormFog: stormFog }),
    occ: quadPass(occlusionShader, { tAux, uTan: tan, uReach: num(0.8) }),
    occBlur: quadPass(occlusionBlurShader, { tAux, uTan: tan, tOcc: tex(occ[0]!) }),
    compose: quadPass(composeShader, {
      tAux, uTan: tan, tColor: tex(color), tOcc: tex(occ[1]!), tInk: tex(ink), tHalo: tex(halo[0]!), ...fog, ...lamps,
      uOcc: num(), uInk: v3(), uCrease: num(), uHalo: num(), uToWorld: toWorld, uEye: eye, uShade: v3(), uFocus: v4(), uStorm: storm, uStormColor: v3(), uStormRight: v3(), uStormFog: stormFog, uStormGust: v4(), uStormGrid: v4(), uStormDeep: v3(), uStormEye: v4(), uStormSpin: v4(), uLampGlow: { value: new Array<number>(maxLamps).fill(0) }, uSec: num(),
    }),
    focusDown: quadPass(focusDownShader, { tSrc: tex(composed), uNear: { value: false } }),
    gauss: quadPass(gaussShader, { tSrc: tex(null), uStep: v2(), uSigma: num(1), uTarget: v2() }),
    focus: quadPass(focusShader, { tSrc: tex(composed), tFar: tex(blurFar[0]!), tNear: tex(blurNear[0]!) }),
    bloomDown: quadPass(bloomDownShader, { tSrc: tex(null), uFirst: { value: false }, uThreshold: num(1) }),
    bloomUp: quadPass(bloomUpShader, { tSrc: tex(null), tSmall: tex(null), uMix: num(0.6) }),
    grade: quadPass(gradeShader, {
      tSrc: tex(final), tBloom: tex(up[0]!), uBloom: v3(), uExposure: num(1), uContrast: num(1), uSaturation: num(1), uShadowTint: v3(), uLightTint: v3(), uVignette: num(), uAberration: num(), uBlack: num(),
      uRays: v4(), uRaysColor: v4(), uFlash: v4(), uFlashAt: v3(), uAspect: num(W / H),
      uWhip: v4(), uWipe: v4(), uWipeWay: v4(), uWipeEdge: num(), uWipeTone: { value: [0, 1, 2].map(() => new THREE.Vector3()) },
    }),
  };
  const skyMaterial = quadPass(skyShader, {
    uTan: tan, uSize: { value: new THREE.Vector2(W, H) }, uToWorld: toWorld, uEye: eye, uTop: v3(), uHorizon: v3(), uBottom: v3(), uSpread: num(0.4), uStars: num(), uMoon: v4(), uMoonColor: v3(), uClouds: v4(), uCloudColor: v3(), uSec: num(),
  });
  const plane = new THREE.PlaneGeometry(2, 2);
  const sky = new THREE.Mesh(plane, skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -1e6;
  const quad = new THREE.Mesh(plane, mats.seed);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const run = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = material;
    gl.setRenderTarget(to);
    gl.render(quadScene, quadCamera);
  };
  const set = (material: THREE.ShaderMaterial, name: string) => material.uniforms[name]!;

  // 把场景里的材质换成这一遍要的，返回还原
  const swap = (scene: THREE.Object3D, mode: SwapMode) => {
    const restores: (() => void)[] = [];
    const materialFor = (m: THREE.Material, tag: InkTag): THREE.Material => {
      if (!m.visible) return m;
      if (isOverlay(m)) return mode === 'overlay' ? (derivable(m) ? toneVariant(m, tag.still) : m) : nothing;
      if (mode === 'overlay') return nothing;
      if (mode === 'tone') return derivable(m) ? toneVariant(m, tag.still) : m;
      return derivable(m) ? auxVariant(m, tag) : ((m.userData.auxMaterial as THREE.Material | undefined) ?? nothing);
    };
    const walk = (object: THREE.Object3D, inherited: InkTag) => {
      if (!object.visible) return;
      const own = object.userData.ink as Partial<InkTag> | undefined;
      const tag = own ? { ...inherited, ...own } : inherited;
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        const original = mesh.material;
        mesh.material = Array.isArray(original) ? original.map((m) => materialFor(m, tag)) : materialFor(original, tag);
        restores.push(() => (mesh.material = original));
      } else if (((object as THREE.Points).isPoints || (object as THREE.Line).isLine || (object as THREE.Sprite).isSprite) && mode !== 'overlay') {
        object.visible = false;
        restores.push(() => (object.visible = true));
        return;
      }
      for (const child of object.children) walk(child, tag);
    };
    walk(scene, terrainInk);
    return () => restores.forEach((f) => f());
  };

  const applyLook = (look: Look, camera: THREE.PerspectiveCamera, sec: number, px: number, stormGrid?: StormGrid) => {
    const u = lightUniforms;
    tan.value.set(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, Math.tan((camera.fov * Math.PI) / 360));
    toWorld.value.setFromMatrix4(camera.matrixWorld);
    eye.value.setFromMatrixPosition(camera.matrixWorld);
    u.hdSunDir.value.copy(sceneToThree(look.sun.dir)).normalize();
    linear(look.sun.color, look.sun.strength, u.hdSun.value);
    linear(look.shade.up, look.shade.strength, u.hdShadeUp.value);
    linear(look.shade.down, look.shade.strength, u.hdShadeDown.value);
    if (look.kick) {
      u.hdKickDir.value.copy(sceneToThree(look.kick.dir)).normalize();
      linear(look.kick.color, look.kick.strength, u.hdKick.value);
    } else u.hdKick.value.set(0, 0, 0);
    const lampList = look.lamps ?? [];
    if (lampList.length > maxLamps) throw new Error(`布光：点光最多 ${maxLamps} 盏，给了 ${lampList.length} 盏`);
    u.hdLampN.value = lampList.length;
    lampList.forEach((lamp, i) => {
      const at = sceneToThree(lamp.pos), c = linear(lamp.color, lamp.strength);
      u.hdLampPos.value[i]!.set(at.x, at.y, at.z, lamp.radius);
      u.hdLamp.value[i]!.set(c.x, c.y, c.z, lamp.wrap ?? 0.25);
    });
    const d = look.dapple;
    const heave = look.heave, hu = heaveUniforms;
    hu.hdHeaveShift.value.set(0, 0, 0);
    hu.hdHeaveRange.value.set(0, 1, 0);
    if (heave) {
      const at = sceneToThree(heave.at);
      hu.hdHeaveAt.value.set(at.x, at.y, at.z, heave.tall);
      hu.hdHeaveShift.value.copy(sceneToThree(heave.shift));
      hu.hdHeaveRange.value.set(heave.inner, heave.outer, heave.swell);
    }
    u.hdDapple.value.set(d?.amount ?? 0, d?.scale ?? 1, d?.edge?.soft ?? 0);
    if (d?.edge) {
      u.hdDappleAt.value.copy(sceneToThree(d.edge.at));
      u.hdDappleDir.value.copy(sceneToThree(d.edge.dir)).normalize();
    }
    linear(look.fog.color, look.fog.strength, u.hdFog.value);
    u.hdFogRange.value.set(look.fog.near, look.fog.far, look.fog.max);
    u.hdFogLow.value.set(look.fog.low?.base ?? 0, look.fog.low?.height ?? 1, look.fog.low?.density ?? 0);
    u.hdSec.value = sec;
    inkFade.value.set(look.ink.fadeFrom, look.ink.fadeTo, 540 / Math.tan((camera.fov * Math.PI) / 360) / Math.max(look.ink.width, 0.1));

    const s = skyMaterial.uniforms;
    linear(look.sky.top, look.sky.strength, s.uTop!.value);
    linear(look.sky.horizon, look.sky.strength, s.uHorizon!.value);
    linear(look.sky.bottom, look.sky.strength, s.uBottom!.value);
    s.uSpread!.value = look.sky.spread;
    s.uStars!.value = look.sky.stars ?? 0;
    const moon = look.sky.moon;
    if (moon) {
      const dir = sceneToThree(moon.dir).normalize();
      s.uMoon!.value.set(dir.x, dir.y, dir.z, moon.size);
      linear(moon.color, moon.strength, s.uMoonColor!.value);
    } else s.uMoon!.value.set(0, 1, 0, 0);
    const clouds = look.sky.clouds;
    s.uClouds!.value.set(clouds?.cover ?? 0, clouds?.drift ?? 0, 0, 0);
    if (clouds) linear(clouds.color, clouds.strength, s.uCloudColor!.value);
    s.uSec!.value = sec;

    const c = mats.compose.uniforms;
    c.uOcc!.value = look.occlusion;
    linear(look.ink.color, 1, c.uInk!.value);
    c.uCrease!.value = look.ink.crease;
    c.uHalo!.value = look.ink.halo;
    // 遮蔽压暗时往影子色偏，不压成灰
    const shade = linear(look.shade.down, 1);
    c.uShade!.value.copy(shade.multiplyScalar(1 / Math.max(shade.x, shade.y, shade.z, 1e-3)));
    c.uFocus!.value.set(look.focus.dist, look.focus.depth, look.focus.blur > 0 ? 1 : 0, (look.focus.nearBlur ?? 0) > 0 ? 1 : 0);
    applyStorm(noStorm ? undefined : look.storm, c, sec, camera, eye.value.y, stormGrid);
    lampList.forEach((lamp, i) => ((c.uLampGlow!.value as number[])[i] = lamp.glow ?? 0));
    // 横风沿画面右方吹，压平到水平面；镜头俯仰不影响
    c.uStormRight!.value.set(1, 0, 0).applyMatrix3(toWorld.value).setY(0).normalize();
    c.uSec!.value = sec;
    set(mats.spread, 'uRadius').value = look.ink.width * px;
    set(mats.spread, 'uCrease').value = look.ink.crease;

    const g = mats.grade.uniforms;
    linear(look.bloom.tint ?? '#ffffff', look.bloom.strength, g.uBloom!.value);
    g.uExposure!.value = look.grade.exposure;
    g.uContrast!.value = look.grade.contrast;
    g.uSaturation!.value = look.grade.saturation;
    plain(look.grade.shadowTint, g.uShadowTint!.value);
    plain(look.grade.lightTint, g.uLightTint!.value);
    g.uVignette!.value = look.grade.vignette;
    g.uAberration!.value = look.grade.aberration;
    g.uBlack!.value = look.grade.black;
    const flash = plain(look.flash?.color ?? '#ffffff', new THREE.Vector3());
    g.uFlash!.value.set(flash.x, flash.y, flash.z, look.flash?.amount ?? 0);
    const [fx, fy] = look.flash?.at ?? [0.5, 0.5];
    g.uFlashAt!.value.set(fx, 1 - fy, look.flash?.reach ?? 0);
    const rays = look.rays;
    if (rays) {
      const c = plain(rays.color, new THREE.Vector3());
      g.uRays!.value.set(rays.center[0], 1 - rays.center[1], rays.inner, rays.seed);
      g.uRaysColor!.value.set(c.x, c.y, c.z, rays.amount);
    } else g.uRaysColor!.value.set(0, 0, 0, 0);
    const { whip, wipe } = look;
    g.uWhip!.value.set(...(whip?.shift ?? [0, 0]), ...(whip?.smear ?? [0, 0]));
    g.uWipe!.value.set(wipe ? wipeKinds.indexOf(wipe.kind) + 1 : 0, wipe?.front ?? 0, wipe?.back ?? 0, wipe?.seed ?? 0);
    if (wipe) {
      g.uWipeWay!.value.set(...wipe.way, wipe.grid, wipe.rag);
      g.uWipeEdge!.value = Math.max(wipe.soft, 1e-3);
      wipe.tones.forEach((tone, i) => plain(tone, (g.uWipeTone!.value as THREE.Vector3[])[i]!));
    }
    set(mats.bloomDown, 'uThreshold').value = look.bloom.threshold;
  };

  // σ 按源图像素
  const gauss = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, stepX: number, stepY: number, sigma: number) => {
    set(mats.gauss, 'tSrc').value = from.texture;
    set(mats.gauss, 'uStep').value.set(stepX, stepY);
    set(mats.gauss, 'uSigma').value = Math.max(0.01, sigma);
    set(mats.gauss, 'uTarget').value.set(to.width, to.height);
    run(mats.gauss, to);
  };
  const blur = (pair: THREE.WebGLRenderTarget[], sigma: number) => {
    gauss(pair[0]!, pair[1]!, 1, 0, sigma);
    gauss(pair[1]!, pair[0]!, 0, 1, sigma);
  };

  const render = (scene: THREE.Scene, camera: THREE.PerspectiveCamera, look: Look, sec: number, stormGrid?: StormGrid) => {
    // 像素数按 1080P 写
    const px = H / 1080;
    applyLook(look, camera, sec, px, stormGrid);
    const savedAutoClear = gl.autoClear, savedShadow = gl.shadowMap.autoUpdate, savedAlpha = gl.getClearAlpha();
    const savedClear = gl.getClearColor(new THREE.Color());
    const savedBackground = scene.background;
    scene.background = null;
    gl.toneMapping = THREE.NoToneMapping;
    gl.setClearColor(0x000000, 0);

    gl.autoClear = true;
    scene.add(sky);
    let restore = swap(scene, 'tone');
    gl.shadowMap.autoUpdate = true;
    gl.setRenderTarget(color);
    gl.render(scene, camera);
    restore();
    scene.remove(sky);

    gl.shadowMap.autoUpdate = false;
    restore = swap(scene, 'aux');
    gl.setRenderTarget(aux);
    gl.render(scene, camera);
    restore();

    gl.autoClear = false;
    if (look.occlusion > 0) {
      run(mats.occ, occ[0]!);
      run(mats.occBlur, occ[1]!);
    }
    run(mats.seed, seed);
    set(mats.spread, 'tSeed').value = seed.texture;
    set(mats.spread, 'uFinal').value = false;
    run(mats.spread, spread);
    set(mats.spread, 'tSeed').value = spread.texture;
    set(mats.spread, 'uFinal').value = true;
    run(mats.spread, ink);
    // 暗晕：描边缩到四分之一再糊开，约 9 个 1080P 像素宽
    gauss(ink, halo[1]!, 1, 0, 9 * px);
    gauss(halo[1]!, halo[0]!, 0, 1, (9 * px) / 4);

    run(mats.compose, composed);
    // 虚焦在四分之一分辨率上做，σ 按 1080P 像素给
    set(mats.focusDown, 'uNear').value = false;
    run(mats.focusDown, blurFar[0]!);
    blur(blurFar, (look.focus.blur * px) / 4);
    set(mats.focusDown, 'uNear').value = true;
    run(mats.focusDown, blurNear[0]!);
    blur(blurNear, ((look.focus.nearBlur ?? 0) * px) / 4);
    run(mats.focus, final);

    restore = swap(scene, 'overlay');
    gl.setRenderTarget(final);
    gl.render(scene, camera);
    restore();

    let source: THREE.WebGLRenderTarget = final;
    down.forEach((to, i) => {
      set(mats.bloomDown, 'tSrc').value = source.texture;
      set(mats.bloomDown, 'uFirst').value = i === 0;
      run(mats.bloomDown, to);
      source = to;
    });
    for (let i = bloomLevels - 2; i >= 0; i--) {
      set(mats.bloomUp, 'tSrc').value = down[i]!.texture;
      set(mats.bloomUp, 'tSmall').value = source.texture;
      set(mats.bloomUp, 'uMix').value = 0.7;
      run(mats.bloomUp, up[i]!);
      source = up[i]!;
    }
    run(mats.grade, null);

    gl.autoClear = savedAutoClear;
    gl.shadowMap.autoUpdate = savedShadow;
    gl.setClearColor(savedClear, savedAlpha);
    scene.background = savedBackground;
  };

  const dispose = () => {
    for (const t of targets) t.dispose();
    depth.dispose();
    plane.dispose();
    skyMaterial.dispose();
    for (const m of Object.values(mats)) m.dispose();
  };
  return { render, dispose, size: [W, H] as const };
};
