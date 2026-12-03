// 冲击扭曲 `ShockDistortion`：屏幕空间的后期。场景画完（这里自己画，或 PostFx、NightfallBloom 画完、拷回画布）以后把画布拷一份，按冲击中心投到屏幕上的位置、
// 「那个深度上一格多少像素」逐像素偏移取样（剖面、时间模型见 冲击扭曲状态.ts），偏得多的地方三个通道偏得不一样（色散），命中瞬间可加径向模糊。
// 为什么不用透射材质：three 的透射要另画一遍不透明物体进透射图、只看得到不透明的，折射量也难按「画面上推几像素」控；屏幕空间做，环宽、偏移、色散都按像素定，几个冲击只是一遍全屏取样。
// 代价：没有深度，冲击点前面的东西也被扭（近景打斗里扭的是接触点附近的手脚，参考片也是整块画面扭）。
//   中心投在画面外远处时，扫进画面的环带几乎是直的、整片同向偏，几百像素加色散就成了一排彩虹竖条（12-03 看片丁，7-交手「跃起」）：画面外超过一成起渐渐封顶，
//   到三成半只留画面高 1.2% 的细波纹。中心贴着镜头平面（深度不到 0.9 格）整个淡掉：「一格多少像素」按 0.3 格算、投影又跑到无穷远，整帧拉成竖条、RGB 分家（看片甲，6-风矢借道「冲」）。
//   中心在画面里的照原样扭，镜头离得再近也不封（近景整块画面扭是要的）。
//   取样点被推出画框的，照画框边镜像取回来：贴图夹边会把最边上那一行像素拉成一条竖拉丝带（复看甲 12-03，6-风矢借道 起转画顶 25 像素）。
// 画面不变：这一帧没有冲击就什么都不做（drawsScene 时就只有 R3F 原来那一遍 gl.render）；有冲击时偏移为 0 的像素原样拷回。取样的是画好的画面数值，不改雾、色调映射、明暗。
// 挂法：放在 ThreeCanvas 里任意处（只用 useFrame）。画布上没别人画场景时用默认 drawsScene（优先级 0.75 画场景）；和 PostFx（0.5、1.5）、NightfallBloom（1、2）一起挂时
//   传 drawsScene={false} 由它们画，这里在 2.5（全都画完、拷回画布以后）扭。R3F 见到正优先级就不自己画了：drawsScene={false} 又没人画场景，画面是黑的。
// 坐标：场景坐标（Z 朝上），按根节点绕 X 转 −90°（AncientCity4xCanvas、ZUp 都是）换到 three。
import { useFrame } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sceneToThree } from '../../engine/core/three换算.ts';
import { smoothstep } from '../../engine/core/数学.ts';
import { trialOff } from '../../engine/core/试看.ts';
import { shockLensesAt, tubeLensAt, type Shock, type ShockLens, type ShockTube, type TubeLens } from './冲击扭曲状态.ts';

const MAX_SHOCKS = 8;
// 中心在画面外多远开始封顶、封满（画面宽、高的几成），封顶时最多推画面高的几成；中心离镜头平面多近淡掉（格）。见文件头
const OFFSCREEN = [0.1, 0.35] as const;
const OFFSCREEN_PEAK = 0.012;
const NEAR_DEPTH = [0.3, 0.9] as const;
// 剖面 4x(1 − x²) 在 0～1 上的峰值：最大偏移 = 1.54 × 幅度 × 一格多少像素
const PROFILE_PEAK = 1.54;
const MAX_TUBES = 2;
const BLUR_TAPS = 16;

const VS = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FS = /* glsl */ `
uniform sampler2D tScreen;
uniform vec2 uSize;
uniform int uShockCount;
uniform vec4 uShockA[${MAX_SHOCKS}];
uniform vec4 uShockB[${MAX_SHOCKS}];
uniform float uShockBlurR[${MAX_SHOCKS}];
uniform vec3 uShockRim[${MAX_SHOCKS}];
uniform int uTubeCount;
uniform vec4 uTubeA[${MAX_TUBES}];
uniform vec4 uTubeB[${MAX_TUBES}];
uniform vec2 uTubeAmp[${MAX_TUBES}];
// uShockA：中心 x、y（像素，左下原点）、这个深度上一格多少像素 k、剖面中心 m（格）；uShockB：半宽 h（格）、幅度（格）、色散、模糊；uShockRim：亮边颜色 × 亮度
// uTubeA：两头 x、y（像素）；uTubeB：两头一格多少像素、半宽（格）、色散；uTubeAmp：两头幅度（格）
// 取样点（像素）照画框四边镜像回画里，再换成贴图坐标；偏移不会超过一整个画面
vec2 inFrame(vec2 q) {
  q = abs(q);
  q = uSize - abs(uSize - q);
  return clamp(q, vec2(0.5), uSize - 0.5) / uSize;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 offG = vec2(0.0);
  vec2 offR = vec2(0.0);
  vec2 offB = vec2(0.0);
  vec2 blurV = vec2(0.0);
  vec3 rimAdd = vec3(0.0);
  for (int i = 0; i < ${MAX_SHOCKS}; i++) {
    if (i >= uShockCount) break;
    vec4 A = uShockA[i];
    vec4 B = uShockB[i];
    vec2 d = p - A.xy;
    float bpx = length(d);
    float b = bpx / A.z;
    float x = (b - A.w) / B.x;
    if (abs(x) < 1.0 && bpx > 1e-3) {
      // 往外推 s 像素 = 往中心方向 s 像素处取样
      vec2 o = -d / bpx * (4.0 * B.y * x * (1.0 - x * x) * A.z);
      offG += o;
      offR += o * (1.0 - B.z);
      offB += o * (1.0 + B.z);
      // 亮边：剖面外沿 x ≈ 0.77 最亮，x³(1 − x²) 归一
      if (x > 0.0) rimAdd += uShockRim[i] * (x * x * x * (1.0 - x * x) / 0.186);
    }
    if (B.w > 0.0) blurV -= d * B.w * (1.0 - smoothstep(0.5, 1.0, b / uShockBlurR[i]));
  }
  for (int i = 0; i < ${MAX_TUBES}; i++) {
    if (i >= uTubeCount) break;
    vec2 a = uTubeA[i].xy;
    vec2 ab = uTubeA[i].zw - a;
    float l2 = dot(ab, ab);
    float t = l2 > 1e-6 ? clamp(dot(p - a, ab) / l2, 0.0, 1.0) : 0.0;
    vec2 d = p - (a + ab * t);
    float dpx = length(d);
    float k = mix(uTubeB[i].x, uTubeB[i].y, t);
    float x = dpx / k / uTubeB[i].z;
    if (x < 1.0 && dpx > 1e-3) {
      vec2 o = -d / dpx * (4.0 * mix(uTubeAmp[i].x, uTubeAmp[i].y, t) * x * (1.0 - x * x) * k);
      offG += o;
      offR += o * (1.0 - uTubeB[i].w);
      offB += o * (1.0 + uTubeB[i].w);
    }
  }
  vec4 here = texelFetch(tScreen, ivec2(p), 0);
  bool blurred = dot(blurV, blurV) > 0.25;
  bool lit = dot(rimAdd, rimAdd) > 1e-8;
  if (!blurred && dot(offR, offR) + dot(offB, offB) < 1e-6) {
    gl_FragColor = lit ? vec4(clamp(here.rgb + rimAdd, 0.0, 1.0), here.a) : here;
    return;
  }
  vec3 g = texture2D(tScreen, inFrame(p + offG)).rgb;
  // 色散：红、蓝通道各按自己的偏移取
  vec3 c = vec3(texture2D(tScreen, inFrame(p + offR)).r, g.g, texture2D(tScreen, inFrame(p + offB)).b);
  if (blurred) {
    // 径向模糊每个取样点只取一次三通道（按绿通道的偏移），色散照不糊那一点的加回去；取样点按像素错开（交错梯度噪声，只看像素坐标，每帧一样），糊得长时不出一道道台阶
    float jitter = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    vec3 sum = vec3(0.0);
    for (int j = 0; j < ${BLUR_TAPS}; j++) sum += texture2D(tScreen, inFrame(p + offG + blurV * ((float(j) + jitter) / ${BLUR_TAPS.toFixed(1)}))).rgb;
    c += sum / ${BLUR_TAPS.toFixed(1)} - g;
  }
  gl_FragColor = vec4(clamp(c + rimAdd, 0.0, 1.0), here.a);
}`;

type Lenses = { shocks: ShockLens[]; tubes: TubeLens[] };

const view = new THREE.Vector3();
const clip = new THREE.Vector4();
// 场景点 → 屏幕像素（左下原点）和深度（镜头前为正）
const toScreen = (camera: THREE.Camera, at: readonly number[], width: number, height: number) => {
  view.copy(sceneToThree(at)).applyMatrix4(camera.matrixWorldInverse);
  const depth = -view.z;
  clip.set(view.x, view.y, view.z, 1).applyMatrix4(camera.projectionMatrix);
  return { x: (clip.x / clip.w / 2 + 0.5) * width, y: (clip.y / clip.w / 2 + 0.5) * height, depth };
};
// 这个深度上一格多少像素（按竖直方向的投影比例，望远时跟着放大）
const pixelsPerBlock = (camera: THREE.Camera, depth: number, height: number) => (camera.projectionMatrix.elements[5]! * height) / 2 / Math.max(depth, 0.3);
// 透镜封顶（ShockLens.maxScreen）：按整帧的视角量跑满时占画面高多少（望远只改投影、fov 不变，望远前后缩得一样），超了整个透镜按比例缩
const fitScale = (camera: THREE.Camera, lens: ShockLens, depth: number) => {
  if (!lens.maxScreen || !(camera instanceof THREE.PerspectiveCamera)) return 1;
  const screenHeight = 2 * Math.max(depth, 0.3) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.min(1, (lens.maxScreen * screenHeight) / lens.radius);
};

export const ShockDistortion: React.FC<{ sec: number; shocks?: readonly Shock[]; tubes?: readonly ShockTube[]; drawsScene?: boolean }> = ({ sec, shocks = [], tubes = [], drawsScene = true }) => {
  const lenses = useRef<Lenses>({ shocks: [], tubes: [] });
  lenses.current = { shocks: shockLensesAt(shocks, sec), tubes: tubes.flatMap((t) => tubeLensAt(t, sec) ?? []) };
  const parts = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: {
        tScreen: { value: null },
        uSize: { value: new THREE.Vector2(1, 1) },
        uShockCount: { value: 0 },
        uShockA: { value: Array.from({ length: MAX_SHOCKS }, () => new THREE.Vector4()) },
        uShockB: { value: Array.from({ length: MAX_SHOCKS }, () => new THREE.Vector4(1, 0, 0, 0)) },
        uShockBlurR: { value: new Array<number>(MAX_SHOCKS).fill(1) },
        uShockRim: { value: Array.from({ length: MAX_SHOCKS }, () => new THREE.Vector3()) },
        uTubeCount: { value: 0 },
        uTubeA: { value: Array.from({ length: MAX_TUBES }, () => new THREE.Vector4()) },
        uTubeB: { value: Array.from({ length: MAX_TUBES }, () => new THREE.Vector4(1, 1, 1, 0)) },
        uTubeAmp: { value: Array.from({ length: MAX_TUBES }, () => new THREE.Vector2()) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    return { material, quad, quadScene, camera: new THREE.OrthographicCamera(), screen: new THREE.FramebufferTexture(1, 1), bufSize: new THREE.Vector2() };
  }, []);
  useEffect(
    () => () => {
      parts.material.dispose();
      parts.quad.geometry.dispose();
      parts.screen.dispose();
    },
    [parts],
  );

  useFrame(({ gl, scene, camera }) => {
    if (drawsScene) gl.render(scene, camera);
  }, 0.75);

  useFrame(({ gl, camera }) => {
    const { shocks: shockLenses, tubes: tubeLenses } = lenses.current;
    if ((!shockLenses.length && !tubeLenses.length) || trialOff('冲击扭曲')) return;
    gl.getDrawingBufferSize(parts.bufSize);
    const width = Math.max(1, Math.floor(parts.bufSize.x));
    const height = Math.max(1, Math.floor(parts.bufSize.y));
    const u = parts.material.uniforms;
    // 冲击：投到屏幕上，画面外够不着的、贴着镜头平面淡没了的不算；超过上限留画面上推得最多的
    const placed = shockLenses
      .map((lens) => {
        const s = toScreen(camera, lens.at, width, height);
        const k = pixelsPerBlock(camera, s.depth, height) * fitScale(camera, lens, s.depth);
        const reach = (lens.m + lens.h + lens.blur * lens.blurRadius) * k;
        const off = Math.max(Math.abs(s.x - width / 2) / width - 0.5, Math.abs(s.y - height / 2) / height - 0.5, 0);
        const away = smoothstep(OFFSCREEN[0], OFFSCREEN[1], off);
        const peak = PROFILE_PEAK * lens.amp * k;
        const capped = peak > 0 ? Math.min(1, (OFFSCREEN_PEAK * height) / peak) : 1;
        const fade = (1 - away + away * capped) * smoothstep(NEAR_DEPTH[0], NEAR_DEPTH[1], s.depth);
        return { lens, s, k, reach, fade, weight: lens.amp * k * fade };
      })
      .filter(({ s, reach, fade }) => fade > 1e-3 && s.depth > 0.05 && s.x > -reach && s.x < width + reach && s.y > -reach && s.y < height + reach)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, MAX_SHOCKS);
    placed.forEach(({ lens, s, k, fade }, i) => {
      (u.uShockA!.value as THREE.Vector4[])[i]!.set(s.x, s.y, k, lens.m);
      (u.uShockB!.value as THREE.Vector4[])[i]!.set(Math.max(lens.h, 1e-4), lens.amp * fade, lens.chroma, lens.blur * fade);
      (u.uShockBlurR!.value as number[])[i] = Math.max(lens.blurRadius, 1e-3);
      (u.uShockRim!.value as THREE.Vector3[])[i]!.set(lens.rim[0] * fade, lens.rim[1] * fade, lens.rim[2] * fade);
    });
    u.uShockCount!.value = placed.length;
    // 管子：两头都在镜头后面就不画；一头在后面就沿管子挪到镜头前 0.1 格
    let tubeCount = 0;
    for (const tube of tubeLenses) {
      if (tubeCount >= MAX_TUBES) break;
      let a = toScreen(camera, tube.from, width, height);
      let b = toScreen(camera, tube.to, width, height);
      if (a.depth <= 0.1 && b.depth <= 0.1) continue;
      let [from, to, ampFrom, ampTo] = [tube.from, tube.to, tube.ampFrom, tube.ampTo];
      if (a.depth <= 0.1 || b.depth <= 0.1) {
        const k = (0.1 - a.depth) / (b.depth - a.depth);
        const cut = from.map((v, j) => v + (to[j]! - v) * k);
        const ampCut = ampFrom + (ampTo - ampFrom) * k;
        if (a.depth <= 0.1) [from, ampFrom] = [cut as typeof from, ampCut];
        else [to, ampTo] = [cut as typeof to, ampCut];
        a = toScreen(camera, from, width, height);
        b = toScreen(camera, to, width, height);
      }
      (u.uTubeA!.value as THREE.Vector4[])[tubeCount]!.set(a.x, a.y, b.x, b.y);
      (u.uTubeB!.value as THREE.Vector4[])[tubeCount]!.set(pixelsPerBlock(camera, a.depth, height), pixelsPerBlock(camera, b.depth, height), Math.max(tube.h, 1e-4), tube.chroma);
      (u.uTubeAmp!.value as THREE.Vector2[])[tubeCount]!.set(ampFrom, ampTo);
      tubeCount++;
    }
    u.uTubeCount!.value = tubeCount;
    if (!placed.length && !tubeCount) return;
    if (parts.screen.image.width !== width || parts.screen.image.height !== height) {
      parts.screen.dispose();
      parts.screen = new THREE.FramebufferTexture(width, height);
    }
    parts.screen.minFilter = THREE.LinearFilter;
    parts.screen.magFilter = THREE.LinearFilter;
    u.tScreen!.value = parts.screen;
    (u.uSize!.value as THREE.Vector2).set(width, height);
    gl.copyFramebufferToTexture(parts.screen);
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.render(parts.quadScene, parts.camera);
    gl.autoClear = autoClear;
  }, 2.5);
  return null;
};
