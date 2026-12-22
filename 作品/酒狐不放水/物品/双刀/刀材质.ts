// 双刀的材质：three 的标准材质上接三样东西。
// 一、摄影棚：场景里没有环境贴图，金属会是一片黑，这里在着色器里现算一个反射环境（天地渐变、主柔光箱、侧条灯、背后的轮廓光、一点本色反光），只照刀。
//   棚跟着世界的上下和机位的朝向走，亮度和一部分颜色按场景里的灯折算（syncStudio），太暗的场景留一个下限，刀不会黑掉。做法同 库/物品/拔刀剑.tsx。
// 二、花纹：刃文、地肌、丝绳的编织、鱼子地、梨地的金粉、星空……都是按刀上的坐标（aux，单位 MC 像素）现算的，放多大都清楚；画面里太小看不清的自动淡掉，不闪。
// 三、刀身的光：刀面在长度方向当成微凸的镜子（sheen），机位身后那块窄灯被反射成一段高光，刀一转它就沿刀身走。
import * as THREE from 'three';
import { clamp } from '@engine/core/数学.ts';

/** 料：钢、金、深色的地（泪之华是黑紫的赤铜，閻魔刀是黑铁）、丝绳、鲛皮、漆、宝石、星空 */
export type Cloth = 'steel' | 'gold' | 'dark' | 'silk' | 'same' | 'lacquer' | 'gem' | 'stars';

/** 花纹编号（aux.w） */
export const pattern = {
  none: 0,
  /** 金：斜的细锉纹（鎺） */
  file: 1,
  /** 金、铁：一圈小珠（线脚） */
  beads: 2,
  /** 赤铜：鱼子地 */
  nanako: 3,
  /** 金、铁：锤目 */
  hammer: 4,
  /** 丝：扁平的编带（柄卷），圆的编绳，散开的穗 */
  braidFlat: 5,
  braidRound: 6,
  threads: 7,
  /** 金：斜绞的绳边 */
  rope: 8,
} as const;

type Finish = {
  metal: number;
  rough: number;
  /** 反射天、地、柔光箱、轮廓光各乘几 */
  studio: readonly [number, number, number, number];
  /** 从斜下方反上来的本色乘几：金件给多了暗面会发粉、发绿 */
  accent: number;
  /** 环境漫射乘几（丝、鲛皮这些不反光的料靠它不死黑） */
  fill: number;
  /**
   * 灯：柔光箱的边多软、灯面最下沿剩几成亮、侧条灯乘几。漆面是一根长圆筒，灯面上下一样亮就是一条贴上去的灰带，要上沿利、往下化开；
   * 侧条灯照在磨圆的宝石上会缩成一道细线，像划痕，宝石不要它
   */
  lamp?: readonly [number, number, number];
};
const finishes: Record<Cloth, Finish> = {
  steel: { metal: 1, rough: 0.16, studio: [0.46, 0.9, 0.3, 0.5], accent: 0.015, fill: 0.5 },
  gold: { metal: 1, rough: 0.2, studio: [1.2, 1.15, 1.1, 0.9], accent: 0.03, fill: 1 },
  dark: { metal: 0.92, rough: 0.3, studio: [1.05, 0.7, 1.4, 1.5], accent: 0.42, fill: 1 },
  silk: { metal: 0, rough: 0.6, studio: [0.55, 0.35, 0.16, 0.45], accent: 0.25, fill: 0.34 },
  same: { metal: 0, rough: 0.28, studio: [1, 0.5, 1.6, 0.7], accent: 0.4, fill: 0.3 },
  lacquer: { metal: 0, rough: 0.09, studio: [1, 0.45, 4.2, 1.3], accent: 1, fill: 0.12, lamp: [0.1, 0.02, 1] },
  gem: { metal: 0, rough: 0.06, studio: [1.1, 0.5, 2.6, 0.7], accent: 0.5, fill: 0.1, lamp: [0.035, 0.45, 0] },
  stars: { metal: 0, rough: 0.05, studio: [1.1, 0.4, 2.0, 1.2], accent: 0.5, fill: 0, lamp: [0.035, 0.45, 0] },
};

// ── 场景的灯 → 棚的亮度 ──
// 参照：engine/段/核对画面.tsx 的 NeutralLights（环境光 0.55π、平行光 0.6π）下定的数
const referenceLight = { ambient: 0.55 * Math.PI, key: 0.6 * Math.PI };
const studioColor = { sky: new THREE.Color('#dfe3ea'), ground: new THREE.Color('#77757c'), key: new THREE.Color('#fffaf2') };
/** 折算出来的倍数限在这个范围：夜里、熔岩光里的刀也读得出是亮银，很亮的场景不冲成白条 */
const studioRange = { fill: [0.62, 1.12], key: [0.7, 1.12] } as const;
/** 颜色跟场景走几成 */
const studioHue = 0.35;

type StudioUniforms = Record<'dbSky' | 'dbGround' | 'dbKey', { value: THREE.Color }> & { dbKeySide: { value: THREE.Vector2 } };
const studioUniforms: StudioUniforms = {
  dbSky: { value: studioColor.sky.clone() },
  dbGround: { value: studioColor.ground.clone() },
  dbKey: { value: studioColor.key.clone() },
  dbKeySide: { value: new THREE.Vector2(-0.3, 0) },
};
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const tint = (out: THREE.Color, base: THREE.Color, light: THREE.Color, reference: number, range: readonly [number, number]) => {
  const l = luminance(light);
  const k = clamp(l / reference, range[0], range[1]);
  const hue = l > 1e-4 ? studioHue : 0;
  const mix = (c: number) => k * (1 + hue * (c / Math.max(l, 1e-4) - 1));
  out.setRGB(base.r * mix(light.r), base.g * mix(light.g), base.b * mix(light.b));
};
type AnyLight = THREE.Light & { isSunLight?: boolean; isDirectionalLight?: boolean; isHemisphereLight?: boolean; isAmbientLight?: boolean; groundColor?: THREE.Color; target?: THREE.Object3D };
const synced = { frame: -1, scene: null as THREE.Object3D | null, camera: null as THREE.Camera | null };
const [above, below, key, one] = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
const [keyDir, at] = [new THREE.Vector3(), new THREE.Vector3()];
/** 画刀前扫一遍场景里的灯；同一次 render 里只算一次 */
export const syncStudio = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
  const frame = renderer.info.render.frame;
  if (synced.frame === frame && synced.scene === scene && synced.camera === camera) return;
  Object.assign(synced, { frame, scene, camera });
  for (const c of [above, below, key]) c.setRGB(0, 0, 0);
  let strongest = 0;
  keyDir.set(-0.3, 0.5, 1);
  scene.traverseVisible((o) => {
    const light = o as AnyLight;
    if (!light.isLight) return;
    one.copy(light.color).multiplyScalar(light.intensity);
    if (light.isDirectionalLight || light.isSunLight) {
      key.add(one);
      if (luminance(one) > strongest) {
        strongest = luminance(one);
        keyDir.setFromMatrixPosition(light.matrixWorld);
        if (light.isDirectionalLight && light.target) keyDir.sub(at.setFromMatrixPosition(light.target.matrixWorld));
        keyDir.normalize().transformDirection(camera.matrixWorldInverse);
      }
    } else if (light.isHemisphereLight) {
      above.add(one);
      below.add(one.copy(light.groundColor!).multiplyScalar(light.intensity));
    } else if (light.isAmbientLight) {
      above.add(one);
      below.add(one);
    }
  });
  // 平行光也算一部分天光：只有平行光的场景，刀的反射不能全黑
  above.add(one.copy(key).multiplyScalar(0.3));
  below.add(one.copy(key).multiplyScalar(0.12));
  tint(studioUniforms.dbSky.value, studioColor.sky, above, referenceLight.ambient + 0.3 * referenceLight.key, studioRange.fill);
  tint(studioUniforms.dbGround.value, studioColor.ground, below, referenceLight.ambient + 0.12 * referenceLight.key, studioRange.fill);
  tint(studioUniforms.dbKey.value, studioColor.key, key, referenceLight.key, studioRange.key);
  studioUniforms.dbKeySide.value.set(clamp(keyDir.x, -0.8, 0.8), clamp(keyDir.y, -0.5, 0.8));
};

// ── 着色器 ──
const noiseGlsl = /* glsl */ `
float dbHash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float dbHash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 dbHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float dbNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dbHash2(i), dbHash2(i + vec2(1, 0)), f.x), mix(dbHash2(i + vec2(0, 1)), dbHash2(i + vec2(1, 1)), f.x), f.y);
}
float dbFbm(vec2 p) { return 0.5 * dbNoise(p) + 0.27 * dbNoise(p * 2.03 + 7.1) + 0.15 * dbNoise(p * 4.1 + 3.7) + 0.08 * dbNoise(p * 8.3 + 1.3); }
// 一个屏幕像素盖住几个刀像素：越大说明刀在画面里越小，细节要淡出
float dbFoot() { return length(fwidth(vViewPosition)) / vUnit; }
// 花纹的周期是 size 时还看得清几成
float dbSeen(float size) { return 1.0 - smoothstep(0.18, 0.5, dbFoot() / size); }`;

// 棚：视空间的反射方向 → 光。x 右、y 世界的上、z 朝机位
const studioGlsl = /* glsl */ `
uniform vec3 dbSky;
uniform vec3 dbGround;
uniform vec3 dbKey;
uniform vec2 dbKeySide;
uniform vec3 dbAccent;
uniform float dbAccentMix;
uniform vec4 dbStudioMix;
uniform vec3 dbLamp;
vec3 dbToStudio(vec3 r) {
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  up = normalize(mix(up, vec3(0.0, 1.0, 0.0), smoothstep(0.8, 0.97, abs(up.z))));
  vec3 right = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
  return vec3(dot(r, right), dot(r, up), dot(r, cross(right, up)));
}
// 一块矩形的灯：朝 c 的方向，横、竖半宽 half2，边软 soft；料越粗越散，总能量不变
float dbPanel(vec3 d, vec3 c, vec2 half2, float soft) {
  float z = dot(d, c);
  if (z <= 0.02) return 0.0;
  vec3 ax = normalize(cross(vec3(0.0, 1.0, 0.0), c));
  vec2 q = vec2(dot(d, ax), dot(d, cross(c, ax))) / z;
  vec2 e = 1.0 - smoothstep(max(half2 - soft, vec2(0.0)), half2 + soft, abs(q));
  // 灯面上亮下暗，光亮的漆、宝石上反出来才像窗光，不是一条死白
  float fall = mix(1.0, dbLamp.y, 0.5 - 0.5 * clamp(q.y / half2.y, -1.0, 1.0));
  return fall * e.x * e.y * (half2.x * half2.y) / ((half2.x + 0.5 * soft) * (half2.y + 0.5 * soft));
}
vec3 dbEnv(vec3 rv, float rough) {
  vec3 d = dbToStudio(rv);
  float a = rough * rough;
  float soft = dbLamp.x + 1.7 * a;
  vec3 sky = dbSky * mix(1.0, 0.62, smoothstep(0.25, 1.0, d.y));
  vec3 ground = dbGround * mix(0.42, 1.0, smoothstep(0.05, 0.9, -d.y));
  vec3 col = mix(ground * dbStudioMix.y, sky * dbStudioMix.x, smoothstep(-0.14 - a, 0.24 + a, d.y));
  vec3 keyAt = normalize(vec3(-0.42 + 0.4 * dbKeySide.x, 0.66 + 0.2 * dbKeySide.y, 0.62));
  col += dbKey * vec3(0.94, 0.98, 1.08) * 4.6 * dbStudioMix.z * dbPanel(d, keyAt, vec2(0.62, 0.2), soft);
  col += dbKey * 1.5 * dbStudioMix.z * dbLamp.z * dbPanel(d, normalize(vec3(0.95, 0.12, 0.3)), vec2(0.07, 0.75), soft);
  // 背后两侧：边缘一道亮线，把黑料从背景里分出来
  float back = smoothstep(0.2 - a, 0.9, -d.z) * (1.0 - smoothstep(0.35, 0.85, abs(d.y)));
  col += dbSky * 1.5 * dbStudioMix.w * back;
  // 本色从斜下方反上来
  col += dbAccent * 0.8 * dbAccentMix * smoothstep(0.15 - a, 0.95, dot(d, normalize(vec3(0.45, -0.75, 0.1))));
  return col;
}`;

// 按 (u, v) 上的坡度掰法线。坡度是解析算的，只有切向从屏幕导数来，近看没有 2×2 的块
const tiltGlsl = /* glsl */ `
vec3 dbTilt(vec3 n, vec2 uv, vec2 slope) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  return normalize(n - (t * slope.x + s * slope.y) * k);
}`;

/** 每类料自己的一段：读 aux，改 dbColor、dbRough、dbMetal、dbOpen（露出程度）、dbSlope（法线坡度）、dbEmit（自发光） */
const surfaceGlsl: Record<Cloth, string> = {
  steel: /* glsl */ `
uniform float dbGlow;
uniform float dbVergil;
uniform float dbYokote;
uniform vec2 dbInlay;
float dbFrost = 0.0;
// 机位身后那道光照上来乘几：磨砂的刃只要一片柔的
float dbFlash = 1.0;
// 反光亮到多少封顶：地再怎么照也比刃暗一档，刃也有个顶（太亮了柔光会溢过来盖住），刀面正对着灯时刃文才不会冲没
float dbRoof = 1.4;
// 泪之华的刃文：一片叠一片的花瓣，两肩鼓、瓣尖收尖（和镡上的瓣一个形），三瓣一组、中间高两边低，整条线还慢慢起伏。圆头的瓣像云、瘦高的像一排手指，都试过
const vec4 dbPetals = vec4(0.15, 0.41, 0.68, 0.93);
float dbPetalCell(float s) { return (s + 0.09 * sin(s * 2.3) + 0.04 * sin(s * 6.1 + 1.0)) / 0.86; }
float dbPetalSwell(float s) { return 0.84 + 0.32 * dbNoise(vec2(s * 0.7, 21.0)); }
// 第 i 组第 k 瓣在 x（组内 0～1）处顶到多高（满高是 1）
float dbPetal(float i, int k, float x, float swell) {
  float fk = float(k);
  float r = dbHash(i * 5.0 + fk + 303.0);
  float tall = (k == 1 ? 1.0 : k == 3 ? 0.42 : 0.7) * (0.84 + 0.28 * dbHash(i + fk * 37.0 + 311.0)) * swell;
  float q = abs(x - dbPetals[k] - 0.05 * (r - 0.5)) / (0.19 * (0.86 + 0.34 * r));
  return tall * pow(max(0.0, 1.0 - pow(q, 1.3)), 0.72);
}
const float dbPetalFoot = 0.13, dbPetalRise = 0.23;
float dbPetalLine(float s, float w) {
  float t = dbPetalCell(s), cell = floor(t), swell = dbPetalSwell(s);
  float sum = 1.0;
  for (int c = -1; c <= 1; c++) for (int k = 0; k < 4; k++) sum += exp(26.0 * dbPetal(cell + float(c), k, t - cell - float(c), swell)) - 1.0;
  return w * (dbPetalFoot + dbPetalRise * log(sum) / 26.0);
}
// 瓣和瓣叠着的地方，被压在底下那瓣的边还隐隐透出一段
float dbPetalVeins(float s, float h, float w, float line) {
  float t = dbPetalCell(s), cell = floor(t), swell = dbPetalSwell(s);
  float sum = 0.0;
  for (int c = -1; c <= 1; c++) for (int k = 0; k < 4; k++) {
    float up = dbPetal(cell + float(c), k, t - cell - float(c), swell);
    float at = w * (dbPetalFoot + dbPetalRise * up);
    if (up > 0.02) sum += exp(-pow((h - at) / 0.008, 2.0)) * smoothstep(0.01, 0.03, line - at) * exp(-(line - at) / 0.06);
  }
  return min(1.0, sum);
}
// 閻魔刀的刃文：大浪一样的火舌，往刀尖倒，浪背上带细齿
float dbFlameLine(float s, float w) {
  float t = (s + 0.26 * sin(s * 0.9) + 0.09 * sin(s * 2.9 + 2.0)) / 1.3;
  float i = floor(t), x = t - i;
  float big = pow(max(0.0, sin(3.14159 * pow(x, 1.5))), 1.35);
  float small = pow(max(0.0, sin(3.14159 * fract(x * 3.0))), 1.6);
  return w * (0.13 + (0.19 + 0.15 * dbHash(i + 7.0)) * big + 0.04 * small * (1.0 - 0.4 * big));
}
float dbLine(vec2 p, float w) {
  // 越高越往刀尖倒：泪之华是逆丁子，瓣像被风吹着；閻魔刀的浪头卷过去
  float rise = max(0.0, p.y - 0.15 * w);
  float line = dbVergil > 0.5 ? dbFlameLine(p.x - 0.9 * rise, w) : dbPetalLine(p.x - 0.36 * rise, w);
  // 快到横手时收平，和切先里顺着刃口弧走的那条（帽子）接上
  return mix(line, w * 0.23, smoothstep(dbYokote - 0.75, dbYokote - 0.05, p.x));
}
// 到刃文线的有向距离（负 = 刃那边）：高低差除以坡度，陡的地方线才一样细
float dbHamon(vec2 p, float w) {
  const float e = 0.004;
  float here = p.y - dbLine(p, w);
  vec2 grad = vec2(dbLine(p - vec2(e, 0.0), w) - dbLine(p + vec2(e, 0.0), w), 2.0 * e + dbLine(p - vec2(0.0, e), w) - dbLine(p + vec2(0.0, e), w)) / (2.0 * e);
  float d = here / max(length(grad), 0.6);
  // 陡壁正上方坡度也大，除出来会当成贴着线；比刃文最高处还高的点，至少有高出来的那么远
  return max(d, p.y - (dbVergil > 0.5 ? 0.53 : 0.45) * w);
}
void dbSurface() {
  float s = vAux.x, h = vAux.y, w = vAux.w;
  int face = int(vAux.z + 0.5);
  float foot = dbFoot();
  // 磨痕：顺着刀身的极细明暗，金属面才不是一块死色。只许顺着刀走，有一点成团的斑就像玻璃里的雾
  float polish = (dbNoise(vec2(s * 0.35, h * 46.0)) + 0.6 * dbNoise(vec2(s * 0.8 + 5.0, h * 110.0)) - 0.8) * dbSeen(0.022);
  if (face == 3) {
    // 樋：抛光的凹槽，底里嵌一线宝石，从刀根往刀尖渐细渐淡
    dbColor = vec3(0.46, 0.47, 0.5);
    dbRough = 0.2;
    // 泪之华是一根细丝串着一颗颗泪滴，往刀尖越来越小；閻魔刀是一根两头收细的晶
    float along = clamp((s - dbInlay.x) / (dbInlay.y - dbInlay.x), 0.0, 1.0);
    float half2;
    if (dbVergil > 0.5) half2 = 0.5 * smoothstep(0.0, 0.05, along) * (1.0 - smoothstep(0.35, 1.0, along) * 0.85) * step(along, 0.999);
    else {
      float x = fract((s - dbInlay.x) / 0.66) / 0.88;
      half2 = along > 0.0 && along < 1.0 ? max(0.075 * smoothstep(0.0, 0.02, along) * (1.0 - smoothstep(0.965, 0.995, along)), x < 1.0 ? 0.42 * 2.6 * sqrt(x) * (1.0 - x) : 0.0) * (1.0 - 0.6 * along) : 0.0;
    }
    float line = half2 > 0.0 ? 1.0 - smoothstep(half2 * 0.9, half2 + max(0.05, foot * 9.0), abs(h)) : 0.0;
    dbColor = mix(dbColor, 0.12 * dbAccent * dbAccent, line);
    dbMetal = mix(1.0, 0.0, line);
    dbRough = mix(0.2, 0.06, line);
    // 磨圆的晶：芯里浓，靠上一线高光，贴着钢的两边深
    float q = h / max(half2, 0.02);
    float round2 = clamp(1.0 - q * q, 0.0, 1.0);
    vec3 crystal = mix(dbAccent * dbAccent * 0.25, dbAccent, round2) + vec3(0.55) * exp(-pow((q - 0.4) / 0.2, 2.0));
    dbEmit += crystal * line * (0.12 + 0.55 * dbGlow) * (0.75 + 0.5 * dbNoise(vec2(s * 3.1, 2.0)));
  } else if (face == 2) {
    dbColor = vec3(0.56, 0.57, 0.6) * (1.0 + 0.1 * polish);
    dbRough = 0.24;
  } else if (face == 0) {
    // 鎬地：磨得最亮，近乎镜面
    dbColor = vec3(0.66, 0.67, 0.695) * (1.0 + 0.14 * polish);
    dbRough = 0.13;
    dbFlash = 0.38;
  } else {
    bool tip = face == 4;
    float d = (tip ? h - w * 0.23 : dbHamon(vec2(s, h), w)) + 0.014 * (dbFbm(vec2(s * 9.0, h * 9.0)) - 0.5) * dbSeen(0.1);
    float soft = max(0.005, foot * 0.8);
    float hard = 1.0 - smoothstep(-soft, soft, d);
    // 地：青灰的镜面，带木纹一样的地肌；贴着镐筋最深，往刃文那边亮起来，中间浮着一道淡白（映）。深浅都顺着刀身走成直带，跟着刃文弯就成了烟
    float grain = dbFbm(vec2(s * 2.2, h * 13.0) + 1.9 * dbFbm(vec2(s * 0.9 + 3.0, h * 3.5)));
    float wood = abs(fract(grain * 6.0) - 0.5) * 2.0;
    float utsuri = exp(-pow((h - 0.49 * w) / (0.05 * w), 2.0));
    float under = smoothstep(0.47 * w, 0.645 * w, h);
    vec3 ji = vec3(0.565, 0.58, 0.612) * (1.0 + (0.12 * (wood - 0.5) + 0.08 * (grain - 0.5)) * dbSeen(0.035) + 0.09 * polish + 0.12 * utsuri - 0.3 * under);
    if (tip) ji = vec3(0.64, 0.652, 0.68) * (1.0 + 0.05 * polish);
    // 刃：磨砂的白，明暗只跟离刃口多远走（跟着刃文走的话每一瓣都鼓成一个包）；里面有顺着刃走的砂流
    float sand = dbFbm(vec2(s * 0.9, h * 34.0)) - 0.5;
    vec3 ha = vec3(0.8, 0.808, 0.832) * (0.9 + 0.14 * smoothstep(0.02, 0.3, h / w) + 0.2 * sand * dbSeen(0.03));
    if (!tip && dbVergil < 0.5) {
      float veins = dbPetalVeins(s - 0.36 * max(0.0, h - 0.15 * w), h, w, h - d) * dbSeen(0.03) * (1.0 - smoothstep(dbYokote - 1.0, dbYokote - 0.5, s));
      ha = mix(ha, vec3(0.97), 0.55 * veins);
      dbFrost += 0.2 * veins;
    }
    // 匂口：两者交界一线最亮，往地那边化成薄薄一层雾
    float mist = exp(-max(d, 0.0) / 0.022) * (0.3 + 0.7 * dbFbm(vec2(s * 10.0, h * 24.0)));
    float glint = exp(-pow(d / max(0.011, foot * 0.9), 2.0));
    dbColor = mix(ji, ha, hard);
    dbColor = mix(dbColor, vec3(0.95, 0.955, 0.975), max(0.5 * mist * (1.0 - hard), 0.9 * glint));
    dbRough = mix(0.17 + 0.05 * grain * dbSeen(0.05), 0.4, max(hard, 0.6 * glint));
    dbMetal = mix(1.0, 0.8, hard);
    dbFrost = max(dbFrost + 0.82 * hard, max(0.95 * glint, 0.45 * mist));
    // 切先整片磨成柔白，不跟着镜面忽明忽暗
    if (tip) dbFrost = max(dbFrost, 0.34);
    dbFlash = mix(0.52, 0.36, hard);
    // 地的顶 × 地的颜色正好在泛光的阈值（库/物品/拔刀剑泛光.tsx 的 0.82）底下，自己不溢光
    dbRoof = mix(tip ? 1.0 : 1.1, 1.7, max(hard, glint));
    // 沸：刃文线两边的细亮粒
    float seen = dbSeen(0.011);
    if (seen > 0.0) {
      // 两层大小不一的亮粒，格子里随便落，亮度也不一样；排整齐了就是一片网点
      for (int layer = 0; layer < 2; layer++) {
        float fl = float(layer);
        vec2 g = mat2(0.83, 0.557, -0.557, 0.83) * vec2(s, h) * (layer == 0 ? 70.0 : 150.0) + 31.0 * fl;
        vec2 c = floor(g);
        vec3 rnd = dbHash3(vec3(c, fl + 2.0));
        float size = 0.08 + 0.2 * rnd.z * rnd.z;
        float star = step(0.8, dbHash2(c + 5.0)) * (1.0 - smoothstep(0.3 * size, size, length(fract(g) - 0.5 - 0.7 * (rnd.xy - 0.5))));
        dbFrost += (0.35 + 0.75 * rnd.x) * star * seen * exp(-abs(d) / 0.035);
      }
    }
    // 横手：一线细亮
    if (!tip) dbFrost += 0.7 * (1.0 - smoothstep(0.004, 0.004 + max(0.006, foot), abs(s - dbYokote)));
    // 刃口：最边上磨得发亮的一线，和本色的微光
    float keen = 1.0 - smoothstep(0.014, 0.014 + max(0.01, foot), h);
    dbColor = mix(dbColor, vec3(0.97), 0.7 * keen);
    dbFrost = max(dbFrost, 0.9 * keen);
    dbEmit += dbAccent * dbGlow * (0.3 * exp(-h / 0.022) + 0.11 * exp(-h / 0.11));
  }
}`,
  gold: /* glsl */ `
void dbSurface() {
  int kind = int(vAux.w + 0.5);
  vec2 p = vAux.xy;
  dbOpen = vAux.z;
  // 金面不是死平的：一点锤打的起伏
  float k = dbSeen(0.12);
  dbSlope += k * 0.035 * (vec2(dbNoise(p * 7.0), dbNoise(p * 7.0 + 31.0)) - 0.5);
  if (kind == 1) {
    // 锉纹：两个方向的细斜线
    float f = (p.x + p.y * 0.55) * 34.0;
    float seen = dbSeen(1.0 / 34.0);
    dbSlope += vec2(1.0, 0.55) * 0.2 * cos(f * 6.28318) * seen;
    dbColor *= 1.0 - 0.1 * seen * (0.5 + 0.5 * sin(f * 6.28318));
  } else if (kind == 2) {
    float n = 9.0;
    float x = fract(p.x * n) - 0.5;
    float seen = dbSeen(1.0 / n);
    dbSlope.x += 1.5 * x * seen;
    dbOpen *= 1.0 - 0.75 * seen * smoothstep(0.34, 0.5, abs(x));
  } else if (kind == 4) {
    vec2 g = p * 5.0;
    dbSlope += 0.22 * dbSeen(0.2) * (vec2(dbNoise(g), dbNoise(g + 17.0)) - 0.5);
  } else if (kind == 8) {
    float f = p.x * 7.0 + p.y * 3.0;
    float seen = dbSeen(1.0 / 7.0);
    float x = fract(f) - 0.5;
    dbSlope += vec2(1.0, 0.45) * 1.3 * x * seen;
    dbOpen *= 1.0 - 0.7 * seen * smoothstep(0.32, 0.5, abs(x));
  }
  dbRough = 0.19 + 0.09 * dbFbm(p * 5.0 + 3.0) + 0.25 * (1.0 - dbOpen);
  // 凹处积着旧色
  dbColor = mix(dbColor * vec3(0.42, 0.3, 0.2), dbColor, smoothstep(0.1, 0.95, dbOpen));
}`,
  dark: /* glsl */ `
void dbSurface() {
  int kind = int(vAux.w + 0.5);
  vec2 p = vAux.xy;
  dbOpen = vAux.z;
  if (kind == 3) {
    // 鱼子地：密排的小圆粒
    float size = 0.062;
    float seen = dbSeen(size);
    vec2 g = p / size;
    vec2 a = vec2(1.0, 1.7320508);
    vec2 u = mod(g, a) - 0.5 * a, v = mod(g - 0.5 * a, a) - 0.5 * a;
    vec2 q = dot(u, u) < dot(v, v) ? u : v;
    float r = length(q);
    dbSlope += seen * 1.25 * q / sqrt(max(0.06, 0.27 - r * r));
    dbOpen *= 1.0 - 0.7 * seen * smoothstep(0.34, 0.52, r);
  } else if (kind == 4) {
    vec2 g = p * 4.0;
    dbSlope += 0.3 * dbSeen(0.25) * (vec2(dbNoise(g), dbNoise(g + 17.0)) - 0.5);
  } else {
    dbSlope += dbSeen(0.1) * 0.05 * (vec2(dbNoise(p * 9.0), dbNoise(p * 9.0 + 31.0)) - 0.5);
  }
  dbRough = 0.27 + 0.12 * dbFbm(p * 4.0) + 0.2 * (1.0 - dbOpen);
}`,
  silk: /* glsl */ `
void dbSurface() {
  int kind = int(vAux.w + 0.5);
  dbOpen = vAux.z;
  float sheen = 1.0;
  if (kind == 5) {
    // 柄卷的扁编带：u 顺着带子（像素），v 横过带子（−1～1）。八股人字编
    vec2 p = vAux.xy;
    float n = 4.0;
    float c = p.y * n;
    float i = floor(c), x = fract(c) - 0.5;
    float lean = mod(i, 2.0) < 0.5 ? 1.0 : -1.0;
    float f = p.x * 19.0 + lean * x * 1.1;
    float seen = dbSeen(1.0 / 19.0);
    float rib = fract(f) - 0.5;
    dbSlope += seen * vec2(1.0 * rib, 0.7 * x + lean * 0.4 * rib);
    dbOpen *= 1.0 - seen * (0.34 * smoothstep(0.3, 0.5, abs(rib)) + 0.3 * smoothstep(0.36, 0.5, abs(x)));
    dbColor *= 0.9 + 0.2 * dbHash2(vec2(floor(f), i));
    // 远一点看，编纹化成顺着带子的几道细棱
    float rows2 = (1.0 - seen) * dbSeen(0.045);
    dbSlope.y += rows2 * 0.5 * x;
    dbOpen *= 1.0 - rows2 * 0.22 * smoothstep(0.25, 0.5, abs(x));
  } else if (kind == 6) {
    // 圆编绳：u 顺着绳（像素），v 绕一圈（0～1）。两组对着绕的股，每股里再有几根丝
    vec2 p = vAux.xy;
    vec2 g = vec2(p.x * 5.5 + p.y * 4.0, p.x * 5.5 - p.y * 4.0);
    vec2 q = fract(g) - 0.5;
    float over = mod(floor(g.x) + floor(g.y), 2.0) < 0.5 ? 1.0 : 0.0;
    vec2 r = mix(q.yx, q, over);
    float seen = dbSeen(0.12);
    // 每个菱格是一股露出来的一段：横着鼓、顺着的两头往下钻
    vec2 lift = mix(vec2(0.35 * q.x, 1.5 * q.y), vec2(1.5 * q.x, 0.35 * q.y), over);
    dbSlope -= seen * vec2(lift.x + lift.y, 0.75 * (lift.x - lift.y));
    dbOpen *= 1.0 - seen * (0.5 * smoothstep(0.24, 0.5, abs(r.x)) + 0.4 * smoothstep(0.3, 0.5, abs(r.y)));
    dbColor *= 0.86 + 0.28 * dbHash2(floor(g));
    float yarn = dbSeen(0.022);
    dbOpen *= 1.0 - yarn * 0.24 * smoothstep(0.2, 0.5, abs(fract(r.x * 6.0) - 0.5));
  } else if (kind == 7) {
    dbColor *= 0.8 + 0.4 * dbHash(floor(vAux.y * 997.0));
    sheen = 1.3;
  }
  dbRough = 0.6;
  dbSheen = sheen;
}`,
  same: /* glsl */ `
void dbSurface() {
  dbOpen = vAux.z;
  dbRough = 0.24 + 0.1 * dbNoise(vAux.xy * 9.0);
}`,
  lacquer: /* glsl */ `
uniform vec3 dbDust;
uniform vec4 dbDustMap;
// 漆：aux.x 沿鞘的站位，aux.y 绕鞘的弧长。面上一层清漆，底下撒着金粉（梨地），密度沿鞘渐变
void dbSurface() {
  float s = vAux.x;
  dbOpen = vAux.z;
  dbRough = 0.085;
  float dense = mix(dbDustMap.x, dbDustMap.y, smoothstep(dbDustMap.z, dbDustMap.w, s));
  dbColor *= 1.0 + 0.35 * (dbFbm(vec2(s * 0.55, vAux.y * 0.9)) - 0.5);
  vec3 view = normalize(vViewPosition);
  for (int layer = 0; layer < 2; layer++) {
    float n = layer == 0 ? 15.0 : 34.0;
    float seen = dbSeen(0.7 / n);
    vec2 g = vec2(s, vAux.y) * n + float(layer) * 19.7;
    vec2 cell = floor(g);
    vec3 r = dbHash3(vec3(cell, float(layer) + 1.0));
    float turn = 6.28 * dbHash2(cell + 23.0);
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (fract(g) - 0.5 - 0.5 * (r.xy - 0.5));
    float size = 0.1 + 0.16 * r.z;
    float flake = 1.0 - smoothstep(size * 0.7, size, abs(q.x) + abs(q.y) * (0.7 + 0.6 * r.x));
    float on = step(1.0 - dense, dbHash2(cell + 7.0 + float(layer) * 51.0));
    // 每片金粉朝向不一，转着看明灭
    float face = pow(0.5 + 0.5 * sin(6.28 * r.x + 9.0 * dot(view, vec3(r.y - 0.5, r.z - 0.5, 0.3))), 3.0);
    dbEmit += dbDust * flake * on * seen * (0.10 + 0.75 * face);
    // 看不清单粒时给平均色
    dbEmit += dbDust * dense * (1.0 - seen) * 0.022;
  }
}`,
  gem: /* glsl */ `
uniform float dbGlow;
// 磨圆的宝石。aux.w：0 泪滴，1 净玻璃镜，这两样 aux.xy 是石头里的坐标（−1～1）；2 珐琅火舌，aux.x 从根到尖 0～1，aux.y 横着 −1～1；3 小圆珠，几何本来就是球，aux.xy 不用
void dbSurface() {
  dbRough = 0.05;
  dbOpen = 1.0;
  vec2 p = vAux.xy;
  bool flame = vAux.w > 1.5 && vAux.w < 2.5, bead = vAux.w > 2.5;
  // 光学上比几何更鼓：高光、暗边都收得圆
  vec3 n = normalize(vNormal);
  if (!bead) {
    dbSlope = flame ? vec2(0.0, -0.55 * p.y) : -0.62 * p;
    n = dbTilt(n, p, dbSlope);
  }
  vec3 v = normalize(vViewPosition);
  float facing = abs(dot(n, v));
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  // 光从上面打进来，聚到下半边亮成一弯；正中看得深，颜色最浓
  float low = clamp(0.5 - 0.68 * dot(n, up), 0.0, 1.0);
  vec3 deep = dbAccent * dbAccent * 0.08;
  vec3 bright = mix(dbAccent, vec3(1.0), 0.5);
  vec3 body;
  if (flame) {
    float t = p.x + 0.4 * (dbFbm(vec2(p.x * 4.0, p.y * 1.3 + 5.0 * vAux.z)) - 0.5);
    body = mix(dbAccent * dbAccent * 0.16, dbAccent * 0.62, smoothstep(0.05, 0.75, t));
    body = mix(body, bright, 0.8 * smoothstep(0.55, 1.05, t) * (1.0 - 0.6 * abs(p.y)));
    // 贴着金丝的两边压暗，一条条火舌才分得开
    body *= 1.0 - 0.45 * smoothstep(0.45, 1.0, abs(p.y));
  } else if (!bead && vAux.w > 0.5) {
    // 净玻璃镜：沉下去的深蓝，里面一缕缕游魂似的淡光，边上一圈、底下一弯亮
    float r = length(p);
    float wisp = dbFbm(p * 1.5 + 1.5 * vec2(dbFbm(p * 1.8 + 3.0), dbFbm(p * 1.8 + 8.0)));
    body = mix(deep, dbAccent * 0.55, smoothstep(0.42, 0.8, wisp) * (1.0 - 0.5 * r) + 0.5 * smoothstep(0.6, 1.0, r));
    body = mix(body, bright, 0.85 * smoothstep(0.62, 1.0, low) * smoothstep(0.25, 0.7, r));
  } else {
    body = mix(deep, dbAccent * 0.9, clamp(0.08 + 1.0 * low * low * facing + 0.3 * (dbFbm(p * 2.3 + 4.0) - 0.5), 0.0, 1.0));
    body = mix(body, bright, 0.85 * smoothstep(0.55, 1.0, low) * smoothstep(0.25, 0.8, facing));
  }
  dbColor = deep;
  dbEmit += body * (0.45 + 0.6 * dbGlow);
}`,
  stars: /* glsl */ `
uniform float dbGlow;
// 星空牌：水晶板里封着一片星空，aux.xy 是牌面坐标（像素，牌心为原点）。视线折进去，几层星按深浅错开
vec3 dbStarLayer(vec2 p, float n, float seed, float size) {
  vec2 g = p * n + seed;
  vec2 cell = floor(g);
  vec3 col = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(float(x), float(y));
    vec3 r = dbHash3(vec3(c, seed));
    if (r.z < 0.45) continue;
    vec2 q = g - c - 0.5 - 0.8 * (r.xy - 0.5);
    float m = size * (0.35 + 1.6 * pow(dbHash2(c + 3.0), 6.0));
    float d = length(q);
    float glow = m * m / (d * d + 0.0008) * (1.0 - smoothstep(0.25, 0.9, d));
    // 亮的几颗带十字光芒
    float cross4 = m > size * 0.9 ? 0.25 * m * (exp(-abs(q.x) / 0.012) * exp(-abs(q.y) / 0.22) + exp(-abs(q.y) / 0.012) * exp(-abs(q.x) / 0.22)) : 0.0;
    col += (glow + 9.0 * cross4) * mix(vec3(1.0, 0.86, 1.0), vec3(0.72, 0.8, 1.0), r.x);
  }
  return col;
}
void dbSurface() {
  dbRough = 0.05;
  dbOpen = 1.0;
  dbColor = vec3(0.01, 0.006, 0.03);
  vec3 n = normalize(vNormal);
  vec3 r = refract(-normalize(vViewPosition), n, 1.0 / 1.45);
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 ux = dFdx(vAux.xy), uy = dFdy(vAux.xy);
  // 折射方向换到牌面坐标：沿牌面走多少 ÷ 往里走多少
  vec3 a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  vec2 slide = vec2(dot(r, a * ux.x + b * uy.x), dot(r, a * ux.y + b * uy.y)) / (abs(det) < 1e-20 ? 1e-20 : det) * vUnit / max(0.2, -dot(r, n));
  vec2 p = vAux.xy;
  vec2 far = p + slide * 0.55, mid = p + slide * 0.3, near = p + slide * 0.12;
  float swirl = dbFbm(far * 1.5 + 2.0 * dbFbm(far * 1.1 + 5.0));
  float lane = exp(-pow((far.x * 0.72 + far.y * 0.7 + 0.35 * (swirl - 0.5)) / 0.34, 2.0));
  vec3 sky = mix(vec3(0.010, 0.006, 0.05), vec3(0.09, 0.02, 0.26), smoothstep(0.25, 0.75, swirl));
  sky += lane * mix(vec3(0.12, 0.035, 0.36), vec3(0.5, 0.15, 0.5), smoothstep(0.45, 0.72, dbFbm(far * 3.0 + 9.0))) * (0.1 + 1.3 * swirl * swirl);
  // 靠近金框往里压暗，板子才有厚度
  sky *= 1.0 - 0.6 * smoothstep(0.42, 0.68, max(abs(p.x), abs(p.y)));
  vec3 star = dbStarLayer(far, 5.5, 3.0, 0.05) + 0.9 * dbStarLayer(mid, 3.6, 17.0, 0.05) + 0.9 * dbStarLayer(near, 2.1, 41.0, 0.05);
  dbEmit += (sky + star) * (0.7 + 0.45 * dbGlow);
}`,
};

const steelLightGlsl = /* glsl */ `
// 机位身后的窄灯：顺着刀身的方向窄、横过刀身长，斜着切，旁边再带一道细的
{
  vec3 r = reflect(-geometryViewDir, geometryNormal);
  vec3 c = normalize(vec3(0.16 * dbKeySide.x, 0.1 * dbKeySide.y, 1.0));
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), c));
  vec3 along = vAxis - c * dot(vAxis, c);
  float la = length(along);
  side *= dot(side, along) < 0.0 ? -1.0 : 1.0;
  vec3 ax = normalize(mix(side, along / max(la, 1e-4), smoothstep(0.05, 0.25, la)));
  float z = dot(r, c);
  if (z > 0.02) {
    vec2 q = vec2(dot(r, ax), dot(r, cross(c, ax))) / z;
    float a = material.roughness * material.roughness;
    float u = q.x + 0.5 * q.y;
    // 钟形的一段，不是平顶：中间最亮、两头化开。料越粗越宽，总能量不变
    float s1 = length(vec2(0.105, 1.0 * a)), s2 = length(vec2(0.022, 0.8 * a));
    float wide = 0.105 / s1 * exp(-pow(u / s1, 2.0));
    float thin = 0.022 / s2 * exp(-pow((u - 0.27) / s2, 2.0));
    float haze = exp(-pow(u / 0.62, 2.0));
    float tall = exp(-pow(q.y / 0.85, 2.0));
    radiance += dbKey * tall * dbFlash * (1.15 * wide + 0.8 * thin + 0.16 * haze);
  }
  // 四周一整圈柔的亮墙，迎着机位最亮：没有它，正着看地铁是一条灰玻璃，斜着看整把发黑
  radiance += dbSky * mix(0.27, 0.52, smoothstep(0.2, 0.95, r.z));
  // 场景平行光自己的镜面高光也并进来一起封顶（three 是单独累加的，正对着时比上面几样亮十几倍）
  radiance += 0.25 * reflectedLight.directSpecular / max(material.specularColorBlended, vec3(0.05));
  reflectedLight.directSpecular = vec3(0.0);
  float bright = max(radiance.r, max(radiance.g, radiance.b)), knee = 0.75 * dbRoof;
  if (bright > knee) radiance *= (dbRoof - (dbRoof - knee) * exp((knee - bright) / (dbRoof - knee))) / bright;
  // 磨砂的刃是漫着亮的，不跟着镜面暗下去
  radiance += dbKey * 0.42 * dbFrost;
}`;

const vertexGlsl = /* glsl */ `
attribute vec4 aux;
varying vec4 vAux;
varying float vUnit;
varying vec3 vAxis;`;

const glslVec4 = (v: readonly number[]) => `vec4(${v.map((x) => x.toFixed(4)).join(', ')})`;

/** 一把刀共用的几个数：本色、微光强度（渲染前改 value 就行，不重编着色器） */
export type BladeUniforms = { accent: THREE.Color; glow: { value: number } };

/** 刀面微凸：离 at 每像素把法线往刀长方向掰 k 弧度 */
const sheen = { at: 0.44, k: 0.046 };

export type ClothOptions = {
  /** 钢：刀身长、横手在哪、樋里的晶从哪到哪（像素，从镡量），用不用閻魔刀的刃文 */
  blade?: { length: number; yokote: number; inlay: readonly [number, number]; vergil: boolean };
  /** 漆：金粉的颜色，鞘口、鞘尾的密度，从哪到哪渐变 */
  dust?: { color: string; from: number; to: number; s0: number; s1: number };
};

export const buildCloth = (cloth: Cloth, shared: BladeUniforms, o: ClothOptions = {}) => {
  const f = finishes[cloth];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: f.metal, roughness: f.rough, side: THREE.DoubleSide });
  const uniforms: Record<string, THREE.IUniform> = {
    ...studioUniforms,
    dbAccent: { value: shared.accent },
    dbStudioMix: { value: new THREE.Vector4(...f.studio) },
    dbAccentMix: { value: f.accent },
    dbLamp: { value: new THREE.Vector3(...(f.lamp ?? [0.035, 0.45, 1])) },
    dbGlow: shared.glow,
  };
  if (cloth === 'steel') {
    const length = o.blade!.length;
    uniforms.dbVergil = { value: o.blade!.vergil ? 1 : 0 };
    uniforms.dbYokote = { value: o.blade!.yokote };
    uniforms.dbInlay = { value: new THREE.Vector2(...o.blade!.inlay) };
    uniforms.dbSheenAt = { value: new THREE.Vector2(length * sheen.at, sheen.k) };
  }
  if (cloth === 'lacquer') {
    uniforms.dbDust = { value: new THREE.Color(o.dust?.color ?? '#e8c070') };
    uniforms.dbDustMap = { value: new THREE.Vector4(o.dust?.from ?? 0, o.dust?.to ?? 0, o.dust?.s0 ?? 0, o.dust?.s1 ?? 1) };
  }
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    const steelVertex = cloth === 'steel' ? 'objectNormal = normalize(objectNormal + vec3(0.0, 0.0, 1.0) * dbSheenAt.y * (aux.x - dbSheenAt.x));' : '';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexGlsl}\n${cloth === 'steel' ? 'uniform vec2 dbSheenAt;' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${steelVertex}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vAux = aux;
vUnit = max(length(modelMatrix[0].xyz), max(length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)));
vAxis = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vAux;
varying float vUnit;
varying vec3 vAxis;`,
      )
      .replace(
        'void main() {',
        `${noiseGlsl}
${studioGlsl}
${tiltGlsl}
vec3 dbColor, dbEmit = vec3(0.0);
float dbRough, dbMetal, dbOpen = 1.0, dbSheen = 0.0;
vec2 dbSlope = vec2(0.0);
${surfaceGlsl[cloth]}
void main() {`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
dbColor = diffuseColor.rgb;
dbRough = ${f.rough.toFixed(3)};
dbMetal = ${f.metal.toFixed(3)};
dbSurface();
diffuseColor.rgb = dbColor;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dbRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dbMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (dot(dbSlope, dbSlope) > 0.0) normal = dbTilt(normal, vAux.xy, dbSlope);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dbEmit;')
      // 刀在画面里小的时候细面上的高光会一帧帧闪：一个屏幕像素盖住的刀像素越多，粗糙度下限越高
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.roughness = max(material.roughness, clamp((dbFoot() - 0.03) * 2.2, 0.0, 0.5));')
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
float dbShade = mix(0.12, 1.0, dbOpen);
radiance += dbShade * dbEnv(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, pow4(material.roughness))), material.roughness);
iblIrradiance += dbShade * PI * ${f.fill.toFixed(3)} * dbEnv(geometryNormal, 1.0);
irradiance *= mix(0.35, 1.0, dbOpen);
${cloth === 'steel' ? steelLightGlsl : ''}
${cloth === 'gem' || cloth === 'stars' ? 'radiance *= 2.2;' : ''}
${cloth === 'silk' ? 'float dbRim = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 2.5);\nreflectedLight.indirectDiffuse += dbShade * dbSheen * dbRim * 0.5 * (diffuseColor.rgb + 0.06) * dbSky;' : ''}`,
      );
  };
  material.customProgramCacheKey = () => `酒狐双刀-${cloth}-${glslVec4([f.rough, f.metal, f.fill, 0])}`;
  return material;
};
