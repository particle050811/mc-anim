// 三渲二手书透视画布：专供本作品，精准复刻 BV1TkhX6VEvz（我是侯鸟呀三渲二雪傀儡）画风，不碰 engine/三渲二 旧段指纹。
// 单帧确定性 GPU 双 Pass 渲染：
// 1. 场景渲染到带 DepthTexture 的浮点/RGBA FBO（保留清晰像素贴图、点光/主光照明与强烈自发光）；
// 2. 全屏后处理合成：
//    - 深度边缘粗黑漫画描边（Sobel Depth + 近距加强，前景主角/地面/巨兽轮廓清晰利落，远处柔和不糊黑）；
//    - 基于焦平面与焦深的平滑圆盘景深虚化（DOF Bokeh，第一幕营造大光圈手书感，决战幕适度收浅看清体素奇观）；
//    - 多环宽柔单色戏剧泛光（Bloom，雪傀儡圣洁白光 / 血肉紫核 / 毒绿胃酸 / 冰蓝霜焰）；
//    - 暗角 + 暴风雪冰霜镜框暗角（frostVignette）+ 终战 3 帧极高对比黑白剪影 & RGB 撕裂 Impact Frame！
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';

export type ToonPostConfig = {
  /** 焦平面距相机距离（格） */
  focusDist: number;
  /** 清晰景深半宽（格） */
  focusRange: number;
  /** 景深最大模糊半径（成片基准像素，0=关闭） */
  dofBlur: number;
  /** 漫画黑边宽度（基准像素，按分辨率自动缩放） */
  outlinePx: number;
  /** 描边最大有效深度（超出后平滑衰减，避免远景噪成一团黑） */
  outlineMaxDist: number;
  /** 漫画黑边颜色（十六进制） */
  outlineColor?: string;
  /** 泛光触发亮度阈值 */
  bloomThreshold: number;
  /** 泛光强度 */
  bloomIntensity: number;
  /** 四周暗角强度（0~1） */
  vignette: number;
  /** 镜头边缘冰霜暗角（暴风雪锁定开启时 0~1） */
  frostVignette?: number;
  /** 黑白剪影冲击帧强度（0=正常，1=极致黑白反差 + RGB 色差撕裂） */
  impactFrame?: number;
  /** WinterElegy 0 灰度三段二值极性反相冲击帧（0=关闭，+1=白空黑体正相，-1=黑空白体反相） */
  impactPolarity?: 0 | 1 | -1;
  /** 水平甩镜动态模糊强度（0~1，用于 BV1TkhX6VEvz 切景甩镜） */
  whipBlur?: number;
  /** 径向缩放动态模糊强度（0~1，用于 BV1gjaU6qELg A/B 碎切撞击与砸镜） */
  radialBlur?: number;
  /** 桶形鱼眼畸变强度（0~1，用于 bv2 泰坦亮相吸镜与 WinterElegy 极广角压迫） */
  fisheye?: number;
  /** 全局去饱和黑白滤镜（0=全彩，1=纯黑白高反差） */
  desaturate?: number;
  /** 全局色调微调（如暗红恐怖、极寒蔚蓝） */
  colorGrade?: [number, number, number];
  /** 整体曝光倍率 */
  exposure?: number;
  /** 闪白/闪暗叠层（+1 叠 uFlashColor 且位于暗角层之下保留柔边，-1 纯黑真空） */
  flash?: number;
  /** 正向闪光颜色（默认 #ffffff，支持 #e00000 血红警告闪、#d8fbff 冰青爆发闪） */
  flashColor?: string;
};

const postVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// 深度感知可分离 9-tap 高斯模糊 Pass（半分辨率水平 + 垂直双 Pass）：
// 彻底取代旧版稀疏 12 点大圆盘采样——杜绝 4K 下背景网点重影发糊、帧间沸腾闪烁以及前景白边渗色！
const dofBlurFragmentShader = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform vec2 uDir;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uFocusRange;
uniform float uBlurScale;

float linearDepth(vec2 uv) {
  float d = texture2D(tDepth, clamp(uv, 0.001, 0.999)).r;
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

float calcCoc(float depth) {
  return clamp((abs(depth - uFocusDist) - uFocusRange) / max(2.5, uFocusRange * 1.4), 0.0, 1.0);
}

void main() {
  vec3 center = texture2D(tInput, vUv).rgb;
  float centerDepth = linearDepth(vUv);
  float centerCoc = calcCoc(centerDepth);
  if (centerCoc <= 0.01 || uBlurScale <= 0.01) {
    gl_FragColor = vec4(center, 1.0);
    return;
  }

  // 标准连续 9-tap 高斯核权重（4 步对称展开，无断层网点重影）
  float weights[5];
  weights[0] = 0.2270270;
  weights[1] = 0.1945946;
  weights[2] = 0.1216216;
  weights[3] = 0.0540541;
  weights[4] = 0.0162162;

  vec2 stepUv = uDir * uTexel * uBlurScale * centerCoc;
  vec3 acc = center * weights[0];
  float wSum = weights[0];

  for (int i = 1; i <= 4; i++) {
    vec2 off = stepUv * float(i);
    vec2 uvA = clamp(vUv + off, 0.001, 0.999);
    vec2 uvB = clamp(vUv - off, 0.001, 0.999);
    float dA = linearDepth(uvA);
    float dB = linearDepth(uvB);
    // 严格防止前景焦内主体被吸进背景虚化形成白晕
    float wA = weights[i] * ((dA + 0.45 >= centerDepth) ? 1.0 : calcCoc(dA));
    float wB = weights[i] * ((dB + 0.45 >= centerDepth) ? 1.0 : calcCoc(dB));
    acc += texture2D(tInput, uvA).rgb * wA;
    acc += texture2D(tInput, uvB).rgb * wB;
    wSum += wA + wB;
  }
  gl_FragColor = vec4(acc / max(0.001, wSum), 1.0);
}
`;

// 1/4 分辨率阈值提取 + 9-tap 可分离高斯泛光 Pass：
// 彻底消灭旧版 8 点稀疏大环采样在强发光雪傀儡周围印出的“8 个重影模糊方块”，
// 保证雪傀儡主体轮廓 100% 锐利清晰，同时获得丝滑柔和的电影圣光光晕！
const bloomBlurFragmentShader = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tInput;
uniform vec2 uTexel;
uniform vec2 uDir;
uniform float uThreshold;
uniform float uExtract;

void main() {
  float weights[5];
  weights[0] = 0.2270270;
  weights[1] = 0.1945946;
  weights[2] = 0.1216216;
  weights[3] = 0.0540541;
  weights[4] = 0.0162162;

  vec3 acc = vec3(0.0);
  for (int i = -4; i <= 4; i++) {
    int idx = i < 0 ? -i : i;
    vec2 su = clamp(vUv + uDir * uTexel * float(i), 0.001, 0.999);
    vec3 c = texture2D(tInput, su).rgb;
    if (uExtract > 0.5) {
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float over = smoothstep(uThreshold, uThreshold + 0.45, lum);
      c *= over;
    }
    acc += c * weights[idx];
  }
  gl_FragColor = vec4(acc, 1.0);
}
`;

const postFragmentShader = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform sampler2D tColor;
uniform sampler2D tBlur;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;

uniform float uFocusDist;
uniform float uFocusRange;
uniform float uDofBlur;
uniform float uOutlinePx;
uniform float uOutlineMaxDist;
uniform vec3 uOutlineColor;
uniform float uBloomThreshold;
uniform float uBloomIntensity;
uniform float uVignette;
uniform float uFrostVignette;
uniform float uImpactFrame;
uniform float uImpactPolarity;
uniform float uWhipBlur;
uniform float uRadialBlur;
uniform float uFisheye;
uniform float uDesaturate;
uniform vec3 uColorGrade;
uniform float uExposure;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform float uSec;

float linearDepth(vec2 uv) {
  float d = texture2D(tDepth, clamp(uv, 0.001, 0.999)).r;
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// 丝滑连续高斯景深混合（取用双 Pass 半分辨率高斯模糊缓冲，零网点重影与帧间沸腾）
vec3 sampleDof(vec2 uv, float centerDepth) {
  vec3 sharp = texture2D(tColor, uv).rgb;
  if (uDofBlur <= 0.05) return sharp;
  float coc = clamp((abs(centerDepth - uFocusDist) - uFocusRange) / max(2.5, uFocusRange * 1.4), 0.0, 1.0);
  if (coc <= 0.01) return sharp;
  vec3 blurred = texture2D(tBlur, uv).rgb;
  float blend = smoothstep(0.0, 1.0, coc) * clamp(uDofBlur / 2.6, 0.0, 0.82);
  return mix(sharp, blurred, blend);
}

// 单点深度外轮廓计算（平缓抗锯齿过渡 + 仅近景 ≤9m 保留折角线，避免中远景细骨刺与方块斜坡 1px 锯齿爬行闪烁）
float outlineAt(vec2 uv, float pixelScale) {
  float centerDepth = linearDepth(uv);
  float distFade = 1.0 - smoothstep(uOutlineMaxDist * 0.5, uOutlineMaxDist, centerDepth);
  if (distFade <= 0.01) return 0.0;

  float stepPx = uOutlinePx * pixelScale * mix(0.62, 1.1, 1.0 - smoothstep(3.0, 26.0, centerDepth));
  vec2 texel = stepPx / uResolution;

  float dL = linearDepth(uv + vec2(-texel.x, 0.0));
  float dR = linearDepth(uv + vec2( texel.x, 0.0));
  float dU = linearDepth(uv + vec2(0.0,  texel.y));
  float dD = linearDepth(uv + vec2(0.0, -texel.y));
  float dLU = linearDepth(uv + vec2(-texel.x,  texel.y) * 0.75);
  float dRD = linearDepth(uv + vec2( texel.x, -texel.y) * 0.75);
  float dRU = linearDepth(uv + vec2( texel.x,  texel.y) * 0.75);
  float dLD = linearDepth(uv + vec2(-texel.x, -texel.y) * 0.75);

  float minD = min(min(min(dL, dR), min(dU, dD)), min(min(dLU, dRD), min(dRU, dLD)));
  float relJump = (centerDepth - minD) / max(0.85, minD);

  // 柔和过渡斜坡避免 1-bit 锯齿在镜推时逐帧跳闪；仅近景 (<=9m) 保留方块折角线
  float outerEdge = smoothstep(0.11, 0.27, relJump);
  float creaseEdge = 0.0;
  if (centerDepth < 9.5) {
    float lap = abs(log(max(0.1, dL)) + log(max(0.1, dR)) - 2.0 * log(max(0.1, centerDepth)))
              + abs(log(max(0.1, dU)) + log(max(0.1, dD)) - 2.0 * log(max(0.1, centerDepth)));
    creaseEdge = smoothstep(0.36, 0.62, lap) * (1.0 - smoothstep(3.0, 9.5, centerDepth));
  }
  float cocFade = 1.0 - 0.78 * clamp((abs(minD - uFocusDist) - uFocusRange) / max(2.5, uFocusRange * 1.4), 0.0, 1.0);
  return clamp(max(outerEdge, creaseEdge * 0.68) * distFade * cocFade, 0.0, 1.0);
}

// 5 点十字抗锯齿漫画外轮廓（消除单采样 depthRT 1px 硬边在慢推镜时的锯齿爬行闪烁！）
float computeOutline(vec2 uv, float pixelScale) {
  if (uOutlinePx <= 0.01) return 0.0;
  vec2 aa = (0.65 * pixelScale) / uResolution;
  float e = outlineAt(uv, pixelScale) * 0.44
          + outlineAt(uv + vec2( aa.x, 0.0), pixelScale) * 0.14
          + outlineAt(uv + vec2(-aa.x, 0.0), pixelScale) * 0.14
          + outlineAt(uv + vec2(0.0,  aa.y), pixelScale) * 0.14
          + outlineAt(uv + vec2(0.0, -aa.y), pixelScale) * 0.14;
  return clamp(e, 0.0, 1.0);
}

void main() {
  float pixelScale = uResolution.y / 720.0;

  // 鱼眼鼓包吸镜（bv2 泰坦亮相 / WinterElegy 极广角速度感）
  vec2 uv = vUv;
  if (uFisheye > 0.001) {
    vec2 p = uv - 0.5;
    float d2 = dot(p, p);
    uv = clamp(0.5 + p * (1.0 + uFisheye * 1.45 * d2) / (1.0 + uFisheye * 0.36), 0.001, 0.999);
  }

  float centerDepth = linearDepth(uv);

  // 基础景深融合（平滑可分离高斯）
  vec3 col = sampleDof(uv, centerDepth);

  // 叠加抗锯齿漫画粗黑外轮廓（先于泛光，让圣光能从黑线外缘柔和晕出）
  float edge = computeOutline(uv, pixelScale);
  col = mix(col, uOutlineColor, edge * 0.88);

  // 叠加双轮可分离高斯戏剧泛光（丝滑无重影，绝不糊掉雪傀儡主体轮廓！）
  if (uBloomIntensity > 0.001) {
    col += texture2D(tBloom, uv).rgb * uBloomIntensity * 1.38;
  }

  // 水平甩镜动态模糊（BV1TkhX6VEvz 换景前 4–5 帧高速横甩）
  if (uWhipBlur > 0.005) {
    vec3 acc = col;
    float span = uWhipBlur * 0.068;
    for (int i = 1; i <= 4; i++) {
      float t = float(i) * 0.25 * span;
      acc += texture2D(tColor, clamp(uv + vec2(t, 0.0), 0.001, 0.999)).rgb;
      acc += texture2D(tColor, clamp(uv - vec2(t, 0.0), 0.001, 0.999)).rgb;
    }
    col = mix(col, acc / 9.0, clamp(uWhipBlur * 1.15, 0.0, 1.0));
  }

  // 径向缩放模糊（BV1gjaU6qELg A/B 碎切爆冲与 bv2 砸镜）
  if (uRadialBlur > 0.005) {
    vec3 acc = col;
    vec2 dir = (uv - 0.5) * uRadialBlur * 0.11;
    for (int i = 1; i <= 6; i++) {
      float k = float(i) / 6.0;
      acc += texture2D(tColor, clamp(uv - dir * k, 0.001, 0.999)).rgb;
    }
    col = mix(col, acc / 7.0, clamp(uRadialBlur * 1.1, 0.0, 1.0));
  }

  // 色调微调与轻微胶片对比曲线
  col *= uColorGrade * uExposure;
  col = col / (col + vec3(0.85)) * 1.65;

  // 可选黑白高反差（bv2 弱小绝境期用，切满彩时直接 0 帧归零）
  if (uDesaturate > 0.001) {
    float g = dot(col, vec3(0.299, 0.587, 0.114));
    g = smoothstep(0.06, 0.92, g);
    col = mix(col, vec3(g), clamp(uDesaturate, 0.0, 1.0));
  }

  // 正向闪光（白闪 / 血红警告闪 / 冰青爆发闪）压在永久暗角层「之下」：
  // 精准还原 BV1TkhX6VEvz 白闪四角带浅灰柔边、绝不死白刺眼的电影质感！
  if (uFlash > 0.001) {
    col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
  }

  // 四周永久电影暗角（位于白闪层之上！）
  vec2 centered = (vUv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
  float r2 = dot(centered, centered);
  if (uVignette > 0.001) {
    float vig = 1.0 - smoothstep(0.32, 1.05, r2) * uVignette;
    col *= clamp(vig, 0.08, 1.0);
  }

  // 暴风雪锁定时的屏幕边缘晶莹霜纹暗角（柔光冰蓝寒雾 + 细腻微晶雪霜，克制收边不抢主体）
  if (uFrostVignette > 0.001) {
    vec2 edgeD = abs(vUv - 0.5) * 2.0;
    float radial = length(centered);
    float border = max(smoothstep(0.78, 1.08, max(edgeD.x, edgeD.y)), smoothstep(0.68, 1.14, radial));
    float fineFrost = hash21(floor(vUv * vec2(320.0, 180.0))) * 0.55 + hash21(floor(vUv * vec2(160.0, 90.0))) * 0.45;
    float crystal = smoothstep(0.36, 0.98, border * (0.7 + fineFrost * 0.5));
    vec3 frostCol = mix(vec3(0.46, 0.82, 1.0), vec3(0.92, 0.98, 1.0), fineFrost);
    col = mix(col, frostCol, crystal * uFrostVignette * 0.34);
  }

  // WinterElegy 教科书级 0 灰度二值极性反相冲击帧（+1 白空黑体正相 / -1 黑空白体反相！）
  if (abs(uImpactPolarity) > 0.1) {
    float isSky = step(uFar * 0.82, centerDepth);
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float bin = max(isSky, step(0.76, lum));
    bin = clamp(bin - edge * 0.95, 0.0, 1.0);
    if (uImpactPolarity < 0.0) {
      bin = 1.0 - bin;
    }
    vec2 split = vec2(0.010, 0.002);
    float lumR = dot(texture2D(tColor, clamp(uv + split, 0.001, 0.999)).rgb, vec3(0.333));
    float lumB = dot(texture2D(tColor, clamp(uv - split, 0.001, 0.999)).rgb, vec3(0.333));
    vec3 binCol = vec3(bin);
    if (uImpactFrame > 0.05) {
      float rRim = max(0.0, step(0.70, lumR) - step(0.70, lum));
      float bRim = max(0.0, step(0.70, lumB) - step(0.70, lum));
      binCol = clamp(binCol + vec3(rRim * 0.9, bRim * 0.45, bRim * 1.0), 0.0, 1.0);
    }
    col = binCol;
  } else if (uImpactFrame > 0.01) {
    vec2 split = vec2(0.012, 0.003) * uImpactFrame;
    float lumC = dot(col, vec3(0.299, 0.587, 0.114));
    float lumR = dot(texture2D(tColor, clamp(uv + split, 0.001, 0.999)).rgb, vec3(0.333));
    float lumB = dot(texture2D(tColor, clamp(uv - split, 0.001, 0.999)).rgb, vec3(0.333));
    float bw = smoothstep(0.28, 0.34, lumC);
    vec3 bwCol = vec3(bw);
    float rimR = smoothstep(0.26, 0.33, lumR) - bw;
    float rimB = smoothstep(0.26, 0.33, lumB) - bw;
    bwCol += vec3(max(0.0, rimR) * 0.95, max(0.0, rimB) * 0.55, max(0.0, rimB) * 1.1);
    col = mix(col, clamp(bwCol, 0.0, 1.0), uImpactFrame);
  }

  // 黑屏真空骤停（位于最顶层确保纯黑 luma=0）
  if (uFlash < -0.001) {
    col = mix(col, vec3(0.0), clamp(-uFlash, 0.0, 1.0));
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}
`;

const PostRig: React.FC<{ cam: Cam; post: ToonPostConfig; sec: number; near: number; far: number }> = ({ cam, post, sec, near, far }) => {
  const { gl, scene, camera, size } = useThree();
  // 在 React 同步渲染阶段立即摆好相机矩阵与投影，保证同帧下游 <VoxelWorld> 挑区段时视锥体与地形加载计划 100% 一致！
  placeCamera(camera as THREE.PerspectiveCamera, cam, size.width / size.height, { near, far });
  const dpr = gl.getPixelRatio();
  const w = Math.max(2, Math.round(size.width * dpr));
  const h = Math.max(2, Math.round(size.height * dpr));
  const bw = Math.max(2, Math.floor(w / 2));
  const bh = Math.max(2, Math.floor(h / 2));
  const bw4 = Math.max(2, Math.floor(w / 4));
  const bh4 = Math.max(2, Math.floor(h / 4));
  const samples = Math.min(4, gl.capabilities.maxSamples);

  const targets = useMemo(() => {
    // 1. 主颜色目标：开启 WebGL2 4× MSAA 且关闭深度解析（规避 Apple Metal/ANGLE 在 MSAA 深度 blit 时的细虚线破损伪影！）
    const main = new THREE.WebGLRenderTarget(w, h, {
      samples,
      resolveDepthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });
    // 2. 纯净深度目标（samples=0 + NearestFilter）：专供抗锯齿描边与景深采样，完整保留草叶 alphaTest 镂空且零伪影
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.format = THREE.DepthFormat;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;
    const depthRT = new THREE.WebGLRenderTarget(w, h, {
      samples: 0,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture,
    });
    const blurOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
    };
    const blurH = new THREE.WebGLRenderTarget(bw, bh, blurOpts);
    const blurV = new THREE.WebGLRenderTarget(bw, bh, blurOpts);
    const bloomA = new THREE.WebGLRenderTarget(bw4, bh4, blurOpts);
    const bloomB = new THREE.WebGLRenderTarget(bw4, bh4, blurOpts);
    return { main, depthRT, blurH, blurV, bloomA, bloomB };
  }, [w, h, bw, bh, bw4, bh4, samples]);

  const quad = useMemo(() => {
    const postScene = new THREE.Scene();
    const blurScene = new THREE.Scene();
    const bloomScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const blurMat = new THREE.ShaderMaterial({
      vertexShader: postVertexShader,
      fragmentShader: dofBlurFragmentShader,
      uniforms: {
        tInput: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2(1 / bw, 1 / bh) },
        uDir: { value: new THREE.Vector2(1, 0) },
        uNear: { value: near },
        uFar: { value: far },
        uFocusDist: { value: post.focusDist },
        uFocusRange: { value: post.focusRange },
        uBlurScale: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const bloomMat = new THREE.ShaderMaterial({
      vertexShader: postVertexShader,
      fragmentShader: bloomBlurFragmentShader,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / bw4, 1 / bh4) },
        uDir: { value: new THREE.Vector2(1, 0) },
        uThreshold: { value: post.bloomThreshold },
        uExtract: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const mat = new THREE.ShaderMaterial({
      vertexShader: postVertexShader,
      fragmentShader: postFragmentShader,
      uniforms: {
        tColor: { value: null },
        tBlur: { value: null },
        tBloom: { value: null },
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(w, h) },
        uNear: { value: near },
        uFar: { value: far },
        uFocusDist: { value: post.focusDist },
        uFocusRange: { value: post.focusRange },
        uDofBlur: { value: post.dofBlur },
        uOutlinePx: { value: post.outlinePx },
        uOutlineMaxDist: { value: post.outlineMaxDist },
        uOutlineColor: { value: new THREE.Color(post.outlineColor ?? '#110d14') },
        uBloomThreshold: { value: post.bloomThreshold },
        uBloomIntensity: { value: post.bloomIntensity },
        uVignette: { value: post.vignette },
        uFrostVignette: { value: post.frostVignette ?? 0 },
        uImpactFrame: { value: post.impactFrame ?? 0 },
        uImpactPolarity: { value: post.impactPolarity ?? 0 },
        uWhipBlur: { value: post.whipBlur ?? 0 },
        uRadialBlur: { value: post.radialBlur ?? 0 },
        uFisheye: { value: post.fisheye ?? 0 },
        uDesaturate: { value: post.desaturate ?? 0 },
        uColorGrade: { value: new THREE.Vector3(...(post.colorGrade ?? [1, 1, 1])) },
        uExposure: { value: post.exposure ?? 1.0 },
        uFlash: { value: post.flash ?? 0 },
        uFlashColor: { value: new THREE.Color(post.flashColor ?? '#ffffff') },
        uSec: { value: sec },
      },
      depthTest: false,
      depthWrite: false,
    });
    const geom = new THREE.PlaneGeometry(2, 2);
    postScene.add(new THREE.Mesh(geom, mat));
    blurScene.add(new THREE.Mesh(geom, blurMat));
    bloomScene.add(new THREE.Mesh(geom, bloomMat));
    return { postScene, blurScene, bloomScene, postCam, mat, blurMat, bloomMat, geom };
  }, []);

  useEffect(() => {
    return () => {
      targets.main.dispose();
      targets.depthRT.depthTexture?.dispose();
      targets.depthRT.dispose();
      targets.blurH.dispose();
      targets.blurV.dispose();
      targets.bloomA.dispose();
      targets.bloomB.dispose();
    };
  }, [targets]);

  useEffect(() => {
    return () => {
      quad.geom.dispose();
      quad.mat.dispose();
      quad.blurMat.dispose();
      quad.bloomMat.dispose();
    };
  }, [quad]);

  useFrame(() => {
    const persp = camera as THREE.PerspectiveCamera;
    placeCamera(persp, cam, size.width / size.height, { near, far });

    // 1. 先渲染 4× MSAA 3D 场景纯色到主离屏 FBO
    gl.setRenderTarget(targets.main);
    gl.clear();
    gl.render(scene, persp);

    // 1b. 关闭颜色写入渲染单采样纯净深度 Pass（规避 MSAA depth blit 虚线伪影，同时完整保留草叶 alphaTest 深度！）
    const rawGl = gl.getContext();
    gl.setRenderTarget(targets.depthRT);
    rawGl.colorMask(false, false, false, false);
    gl.clearDepth();
    gl.render(scene, persp);
    rawGl.colorMask(true, true, true, true);

    // 2. 仅当需要柔焦景深时，跑水平 + 垂直双 Pass 可分离高斯模糊（丝滑无重影、零额外开销）
    let blurTex: THREE.Texture = targets.main.texture;
    if (post.dofBlur > 0.05) {
      const pixelScale = h / 720;
      const bu = quad.blurMat.uniforms;
      bu.tDepth.value = targets.depthRT.depthTexture;
      bu.uTexel.value.set(1 / bw, 1 / bh);
      bu.uNear.value = near;
      bu.uFar.value = far;
      bu.uFocusDist.value = post.focusDist;
      bu.uFocusRange.value = post.focusRange;
      bu.uBlurScale.value = Math.min(2.6, post.dofBlur * 0.65) * pixelScale;

      bu.tInput.value = targets.main.texture;
      bu.uDir.value.set(1, 0);
      gl.setRenderTarget(targets.blurH);
      gl.render(quad.blurScene, quad.postCam);

      bu.tInput.value = targets.blurH.texture;
      bu.uDir.value.set(0, 1);
      gl.setRenderTarget(targets.blurV);
      gl.render(quad.blurScene, quad.postCam);
      blurTex = targets.blurV.texture;
    }

    // 2b. 1/4 分辨率两轮可分离高斯泛光（零 8 点重影方块，让发光雪傀儡边缘刀刻锐利 + 圣光柔和自然！）
    let bloomTex: THREE.Texture = targets.bloomB.texture;
    if (post.bloomIntensity > 0.001) {
      const bl = quad.bloomMat.uniforms;
      bl.uThreshold.value = post.bloomThreshold;
      bl.uTexel.value.set(1 / bw4, 1 / bh4);

      // 第 1 轮：高亮阈值提取 + 水平高斯 → 垂直高斯
      bl.tInput.value = targets.main.texture;
      bl.uExtract.value = 1.0;
      bl.uDir.value.set(1.2, 0);
      gl.setRenderTarget(targets.bloomA);
      gl.render(quad.bloomScene, quad.postCam);

      bl.tInput.value = targets.bloomA.texture;
      bl.uExtract.value = 0.0;
      bl.uDir.value.set(0, 1.2);
      gl.setRenderTarget(targets.bloomB);
      gl.render(quad.bloomScene, quad.postCam);

      // 第 2 轮：更宽柔的水平 + 垂直高斯，彻底丝滑扩散
      bl.tInput.value = targets.bloomB.texture;
      bl.uDir.value.set(2.4, 0);
      gl.setRenderTarget(targets.bloomA);
      gl.render(quad.bloomScene, quad.postCam);

      bl.tInput.value = targets.bloomA.texture;
      bl.uDir.value.set(0, 2.4);
      gl.setRenderTarget(targets.bloomB);
      gl.render(quad.bloomScene, quad.postCam);
      bloomTex = targets.bloomB.texture;
    }

    // 3. 更新最终合成 Uniform 并输出到主画布
    const u = quad.mat.uniforms;
    u.tColor.value = targets.main.texture;
    u.tBlur.value = blurTex;
    u.tBloom.value = bloomTex;
    u.tDepth.value = targets.depthRT.depthTexture;
    u.uResolution.value.set(w, h);
    u.uNear.value = near;
    u.uFar.value = far;
    u.uFocusDist.value = post.focusDist;
    u.uFocusRange.value = post.focusRange;
    u.uDofBlur.value = post.dofBlur;
    u.uOutlinePx.value = post.outlinePx;
    u.uOutlineMaxDist.value = post.outlineMaxDist;
    (u.uOutlineColor.value as THREE.Color).set(post.outlineColor ?? '#110d14');
    u.uBloomThreshold.value = post.bloomThreshold;
    u.uBloomIntensity.value = post.bloomIntensity;
    u.uVignette.value = post.vignette;
    u.uFrostVignette.value = post.frostVignette ?? 0;
    u.uImpactFrame.value = post.impactFrame ?? 0;
    u.uImpactPolarity.value = post.impactPolarity ?? 0;
    u.uWhipBlur.value = post.whipBlur ?? 0;
    u.uRadialBlur.value = post.radialBlur ?? 0;
    u.uFisheye.value = post.fisheye ?? 0;
    u.uDesaturate.value = post.desaturate ?? 0;
    (u.uColorGrade.value as THREE.Vector3).set(...(post.colorGrade ?? [1, 1, 1]));
    u.uExposure.value = post.exposure ?? 1.0;
    u.uFlash.value = post.flash ?? 0;
    (u.uFlashColor.value as THREE.Color).set(post.flashColor ?? '#ffffff');
    u.uSec.value = sec;

    gl.setRenderTarget(null);
    gl.render(quad.postScene, quad.postCam);
  }, 1);

  return null;
};

export type ToonHandDrawnCanvasProps = {
  width: number;
  height: number;
  cam: Cam;
  sec: number;
  skyColor: string;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  near?: number;
  far?: number;
  post: ToonPostConfig;
  /** 古城重做同款屏幕空间折射冲击环列表（在三渲二后处理完成之后叠加！） */
  shocks?: readonly Shock[];
  /** 古城重做同款管状射线空间扭曲列表 */
  shockTubes?: readonly ShockTube[];
  /** 古城重做同款动态点光池（点亮周围真实雪山、血肉墙与角色！） */
  fxLights?: readonly FxLight[];
  children: React.ReactNode;
};

const emptyShocks: readonly Shock[] = [];
const emptyTubes: readonly ShockTube[] = [];
const emptyLights: readonly FxLight[] = [];
const nearFadeRange = [1.2, 3.0] as const;

/** 三渲二手书主画布：内嵌 Z-up → Three Y-up 坐标变换、阴影、大气雾效、4×MSAA + 可分离高斯景深/漫画描边/泛光后处理 */
export const ToonHandDrawnCanvas: React.FC<ToonHandDrawnCanvasProps> = ({
  width,
  height,
  cam,
  sec,
  skyColor,
  fogColor,
  fogNear = 18,
  fogFar = 220,
  near = 0.25,
  far = 680,
  post,
  shocks = emptyShocks,
  shockTubes = emptyTubes,
  fxLights = emptyLights,
  children,
}) => {
  return (
    <ThreeCanvas
      width={width}
      height={height}
      dpr={canvasDpr(1)}
      shadows
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 45, near, far }}
    >
      <color attach="background" args={[skyColor]} />
      {fogColor && <fog attach="fog" args={[fogColor, fogNear, fogFar]} />}
      <PostRig cam={cam} post={post} sec={sec} near={near} far={far} />
      {(shocks.length > 0 || shockTubes.length > 0) && (
        <ShockDistortion shocks={shocks} tubes={shockTubes} sec={sec} drawsScene={false} />
      )}
      <ParticleNearFade.Provider value={nearFadeRange}>
        <group rotation={[-Math.PI / 2, 0, 0]}>
          {fxLights.length > 0 && <FxLightPool lights={fxLights} />}
          {children}
        </group>
      </ParticleNearFade.Provider>
    </ThreeCanvas>
  );
};
