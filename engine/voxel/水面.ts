// 水面：导出网格（lib/方块网格.tsx 半透明层里的水）和体素世界（lib/体素/材质.ts 的 水）共用同一段着色器，两条方块管线的水一个样（用户 10-01 要求两条管线颜色、材质一致）。
// 照光影包的做法（不做平面反射：要多画一遍场景）：
// - 波纹法线：几道不同方向、波长的正弦叠起来，只扰动朝上的水面；时间取渲染帧号（`waterSky`.时间，由 天空.tsx 的 `SkyDome` 每帧设），Remotion 乱序出帧也一样。坡度很小（最陡约 5°），远看只是细碎纹；
// - 菲涅尔：Schlick（水 F0 = 0.02），正对着几乎透明、越斜越像镜子，封顶按天定（暮色 0.6；主世界不反射，见 `waterSky`.反射上限；主世界海面那条路另算，见下面 overworldSea）；
// - 天光反射：反射方向上的天色，就是穹顶同一套按仰角的渐变（`SkyDome` 写进 `waterSky`），不用 PMREM 环境图，同走材质色调映射，倒影和天接得上；
// - 太阳高光：粗糙度压到 0.12，主光高光照着波纹法线落出碎亮点（逆光最明显）。
// 接口：`水面GLSL`（片元函数）、`patchWaterShader`(shader, 判水, { sea }) 在 onBeforeCompile 里调；`waterSky` 是共用 uniform。
// 主世界的海（只体素世界的水，sea: true）另走光影那套海面（engine/light/海面.ts），见下面 `waterSea`。
import * as THREE from 'three';
import { trialParams } from '../core/试看.ts';
import { prepareFftSea, seaWaveGlsl, seaDetileGlsl, seaFftSlopeGlsl, seaFftSlopeHexGlsl, seaFftSlopePairGlsl, seaFresnelGlsl, seaThroughGlsl, seaMeanFresnelGlsl, seaGlintGlsl, jerlovIAttenuation } from '../light/海面.ts';
import { atmoOn, atmosphere } from '../light/大气.ts';

export const skyBandCount = 8;
// 天色：穹顶按仰角正弦的渐变（线性颜色，同穹顶着色器里的 Color）；时间：秒（帧号 / fps）
export const waterSky = {
  skyColors: { value: Array.from({ length: skyBandCount }, () => new THREE.Color('#9fb6d0')) },
  elevation: { value: Array.from({ length: skyBandCount }, (_, i) => i / (skyBandCount - 1)) },
  time: { value: 0 },
  // 天光反射的上限（菲涅尔封顶），由 天空.tsx 的 `useWaterSky` 按天写：暮色天 0.6；主世界 0——主世界天地平线一圈米白，远处海面掠射反射会把整片海冲成灰白像蒙雾（用户 10-13 看 6-1-1 开头），关掉就是原来的青绿水色，波纹和太阳高光照旧
  reflectionMax: { value: 0.6 },
};
export const skyReflMax = (isTwilight: boolean) => (isTwilight ? 0.6 : 0);
const defaultSkyColors = waterSky.skyColors.value.map((c) => c.clone());
const defaultElevation = [...waterSky.elevation.value];
const defaultReflectionMax = waterSky.reflectionMax.value;
// uniform 和颜色数组已经被水材质引用，卸载最后一片天空时原地恢复，不能换对象让旧材质继续读残留值。
export const resetWaterSky = () => {
  waterSky.skyColors.value.forEach((c, i) => c.copy(defaultSkyColors[i]));
  waterSky.elevation.value.splice(0, skyBandCount, ...defaultElevation);
  waterSky.time.value = 0;
  waterSky.reflectionMax.value = defaultReflectionMax;
  seaWanted = false;
};

// 主世界海面：用户要把 把回忆拼好给你 2-日落划船 的光影海面（用户 11-05 定的 FFT 海）用在应力转动主世界的海上，
// 起因是远处平视透出海底一圈圈台阶（原来的水只有贴图那点透明度，主世界反射封顶 0，掠射也不会变不透明）。
// 照光影的：FFT 坡度出法线和粗糙度、Lagarde 菲涅尔、透水（视线在水里每米按衰减变暗，掠射、深水自然不透明）。
// 水体用原版按群系染的青绿（用户 11-22 看了预览 1122-1028-主世界海面 定「用原版青绿」）；光影的散射色（深蓝）留作试看 水体: '散射'。
// 反射不封顶（用户 11-23 看了预览 1122-1353-主世界海面反射 定，取代 10-13 的封顶 0；这条只管海面这条路，别的主世界水照旧按 waterSky.反射上限 0）：
// 10-13 嫌远海被地平线的米白冲成灰白，病根在反射源，不在反射本身。反射源默认是真天图（Photon 天色图，带方位，背阳侧蓝、向阳侧亮）
// （云全景 大气/云.ts 的 drawCloudPanorama 默认不叠，见 prepareSea），远处按 Bruneton 2010 平均：天图按坡度方差 textureGrad 取一片、菲涅尔取平均菲涅尔；
// 当初发灰是因为反射源是 8 条按方位平均的仰角色带、掠射直接取最亮的地平线。旧色带留作试看 反射源: '色带'。太阳光路的碎光（光影那边的泊松碎光）默认开（用户 11-23 定），试看 碎光: false 关；封顶试看 反射: 0～1。
// 没照搬的：涌浪位移（体素的水是合并过的大面，没有光影那张围着镜头的细网格）、浪尖透光（靠位移的浪高）、
// 水下画面按折射挪（这里是混合，拿不到水下那张图）、透过按通道（混合只有一个不透明度，按亮度折成一个）。
// 只在挂了屏幕 AO（屏幕AO.tsx）的画布上开：要它第 1 遍的场景深度算海底多深；暮色天（反射上限 0.6 那条）、导出网格的水、边城水池都不走这条
/** 主世界海面的默认值：同 2-日落划船（风速 4、涌浪 0.7；散射色只在试看 水体: '散射' 时用），透水衰减取光影不给时的 Jerlov I；反射率取光影白天的 0.8；反射不封顶、开碎光（用户 11-23 定） */
export const overworldSea = { windSpeed: 4, swell: 0.7, scatter: [0.0003, 0.005, 0.046] as const, attenuation: jerlovIAttenuation, reflectivity: 0.8, reflectionMax: 1, glint: true };
type SeaTrial = { '开'?: boolean; '去重复'?: boolean | '两份'; '水体'?: '散射' | '原版'; '散射色'?: [number, number, number]; '衰减'?: [number, number, number]; '反射'?: number; '反射源'?: '天图' | '色带'; '反射云'?: boolean; '碎光'?: boolean; '风速'?: number; '涌浪'?: number };
const seaTrial = (): SeaTrial => trialParams<SeaTrial>('主世界海面') ?? {};
export const waterSea = {
  on: { value: 0 },
  scatterBody: { value: 0 },
  scatter: { value: new THREE.Color() },
  attenuation: { value: new THREE.Vector3() },
  reflectivity: { value: overworldSea.reflectivity },
  reflectionMax: { value: 0 },
  /** 反射源是天图（1）还是旧色带（0）；天图（带 mip 的那份，见 skyWithMips）、云全景（预乘、线性）和开关 */
  skyOn: { value: 0 },
  skyMap: { value: null as THREE.Texture | null },
  cloudOn: { value: 0 },
  cloudMap: { value: null as THREE.Texture | null },
  glint: { value: 0 },
  depth: { value: null as THREE.Texture | null },
  logDepth: { value: 0 },
  logFar: { value: 1 },
  nearFar: { value: new THREE.Vector2(0.1, 1000) },
  resolution: { value: new THREE.Vector2(1, 1) },
  slopes: [{ value: null as THREE.Texture | null }, { value: null as THREE.Texture | null }, { value: null as THREE.Texture | null }, { value: null as THREE.Texture | null }],
  fftLength: { value: new THREE.Vector4(1, 1, 1, 1) },
};
// 这一页的天是不是主世界（天空.tsx 的 useWaterSky 每次渲染写，resetWaterSky 写回 false）
let seaWanted = false;
export const wantSea = (on: boolean) => {
  seaWanted = on;
};
// 反射取的天图：大气.ts 那张天色图（同一份像素）另建一张带 mip 的，按坡度方差 textureGrad 取一片平均（原图只有线性过滤，穹顶、云照旧读原图）。天色图换了才重建
let skyMip: { from: THREE.Texture; tex: THREE.DataTexture } | null = null;
const skyWithMips = (gl: THREE.WebGLRenderer) => {
  const from = atmosphere.sky;
  if (!from) return null;
  if (skyMip?.from !== from) {
    skyMip?.tex.dispose();
    const img = from.image as { data: Uint16Array; width: number; height: number };
    const tex = new THREE.DataTexture(img.data, img.width, img.height, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    // 掠射时取样范围上下长、左右窄：开各向异性，不按长边把方位也糊掉
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    skyMip = { from, tex };
  }
  return skyMip.tex;
};
// 这一帧 three 会不会画到海面：照它每次 render 开头的挑法（物体链可见、层、视锥对包围球）找挂着海面材质（userData.sea，材质.ts 的水）的网格，
// 一块都挑不到就整个不备海面（FFT、标记、云全景都不做）。被房子、山挡住的还算挑得到，那种由下面 `prepareSeaClouds` 的标记按深度判。
// 只看这一帧的场景和镜头，跳着渲、单出静帧一样；用的是 Frustum.intersectsObject，不走网格的 intersectsFrustum（那个碰到就传顶点）
const seaFrustum = new THREE.Frustum();
const seaProjScreen = new THREE.Matrix4();
const seaInView = (scene: THREE.Object3D, camera: THREE.Camera) => {
  // 和 three 的 render 开头一样先更新矩阵（render 里还会再更新一次，结果相同）
  if ((scene as THREE.Scene).matrixWorldAutoUpdate) scene.updateMatrixWorld();
  if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
  seaProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  seaFrustum.setFromProjectionMatrix(seaProjScreen, THREE.WebGLCoordinateSystem, camera.reversedDepth);
  const visit = (obj: THREE.Object3D): boolean => {
    if (!obj.visible) return false;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && obj.layers.test(camera.layers)) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (materials.some((m) => m.visible && m.userData.sea) && (!obj.frustumCulled || seaFrustum.intersectsObject(obj))) return true;
    }
    return obj.children.some(visit);
  };
  return visit(scene);
};
// 这一帧反射要不要云（prepareSea 定，prepareSeaClouds 用）
let cloudsWanted = false;
/** 屏幕 AO 每帧第 1 遍之前调：主世界、这一帧挑得到海面网格就把 FFT 算到这一刻、填好 uniform，返回这帧开不开（开了还要 `bindSeaDepth`、`prepareSeaClouds`）。
 *  会改渲染目标，调完自己设回。云全景留到第 3 遍前由 `prepareSeaClouds` 按标记画 */
export const prepareSea = (gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): boolean => {
  const trial = seaTrial();
  waterSea.cloudOn.value = 0;
  waterSea.cloudMap.value = null;
  cloudsWanted = false;
  if (!seaWanted || trial['开'] === false || !seaInView(scene, camera)) return false;
  const target = gl.getRenderTarget();
  const sim = prepareFftSea(gl, waterSky.time.value, trial['风速'] ?? overworldSea.windSpeed, trial['涌浪'] ?? overworldSea.swell);
  gl.setRenderTarget(target);
  sim.slope.forEach((t, i) => (waterSea.slopes[i]!.value = t));
  waterSea.fftLength.value.set(sim.lengths[0]!, sim.lengths[1]!, sim.lengths[2]!, sim.lengths[3]!);
  waterSea.scatterBody.value = trial['水体'] === '散射' ? 1 : 0;
  const [r, g, b] = trial['散射色'] ?? overworldSea.scatter;
  waterSea.scatter.value.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
  waterSea.attenuation.value.set(...(trial['衰减'] ?? overworldSea.attenuation));
  const cap = trial['反射'] ?? overworldSea.reflectionMax;
  waterSea.reflectionMax.value = cap;
  // 上限 0 时反射整个不算（着色器里按 uniform 跳过），天图、云全景都不准备
  const sky = cap > 0 && trial['反射源'] !== '色带' && atmoOn() ? skyWithMips(gl) : null;
  waterSea.skyOn.value = sky ? 1 : 0;
  waterSea.skyMap.value = sky;
  // 反射里的云默认不画（用户 11-24 定）：浪把云平均成水面一点点明暗，四个镜头并排看不出差别，看得见海的帧每帧省约 17 ms；
  // 要镜子一样平的水映出整块云的镜头再在那一段用试看 反射云: true 打开
  cloudsWanted = sky !== null && trial['反射云'] === true;
  waterSea.glint.value = (trial['碎光'] ?? overworldSea.glint) ? 1 : 0;
  return true;
};

// ---------- 海面标记：这一帧深度测试后还剩不剩海面像素 ----------
// 云全景（1024×256 的云步进）随云风每帧都要重画，城里、屋里、竖井里海面网格在视野里却全被挡住的帧也画，白花约 17 ms（.agents/memory/优化/渲染性能.md「海面按需」，用户 11-23 同意做）。
// 做法：第 1 遍的场景深度有了以后，把海面网格用一个只比深度的着色器全分辨率画一遍（不写颜色以外的东西），没被挡住的像素写 1，再每 8×8 取大缩到 1×1；
// 云全景的着色器读这一格，是 0 就整张写 0 不步进（这张图这一帧没人取）。全在显卡上，不读回 CPU，不等显卡。
// 判得宽：深度留 0.1% + 1 厘米的余量、两面都画、花草这类不进第 1 遍深度的不算遮挡，只会多画全景，不会少画。
const FLAG_VS = /* glsl */ `
out float vViewZ;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
// 场景深度的解法同海面着色器（waterSeaDepth 那段）：对数深度时 exp2(d·log2(far+1)) − 1，否则按透视反算；深度 1 是天，算没挡
const FLAG_FS = /* glsl */ `
uniform sampler2D waterSeaDepth;
uniform float waterSeaLog;
uniform float waterSeaLogFar;
uniform vec2 waterSeaNearFar;
uniform vec2 waterSeaRes;
in float vViewZ;
out vec4 oFlag;
void main() {
  float d = texture(waterSeaDepth, gl_FragCoord.xy / waterSeaRes).r;
  float n = waterSeaNearFar.x, f = waterSeaNearFar.y;
  float sceneZ = waterSeaLog > 0.5 ? exp2(d * waterSeaLogFar) - 1.0 : n * f / (f - d * (f - n));
  if (d < 1.0 && vViewZ > sceneZ * 1.001 + 0.01) discard;
  oFlag = vec4(1.0);
}`;
const REDUCE_VS = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const REDUCE_FS = /* glsl */ `
uniform sampler2D src;
uniform ivec2 srcSize;
out vec4 oFlag;
void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 8;
  float m = 0.0;
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
    ivec2 p = base + ivec2(i, j);
    if (p.x < srcSize.x && p.y < srcSize.y) m = max(m, texelFetch(src, p, 0).r);
  }
  oFlag = vec4(m);
}`;
type FlagPass = { flagMat: THREE.ShaderMaterial; reduceMat: THREE.ShaderMaterial; quadScene: THREE.Scene; quadCam: THREE.Camera };
let flagPass: FlagPass | null = null;
const flagTargets = new WeakMap<THREE.WebGLRenderer, THREE.WebGLRenderTarget[]>();
const flagTarget = (w: number, h: number) =>
  new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
const getFlagPass = (): FlagPass => {
  if (flagPass) return flagPass;
  const flagMat = new THREE.ShaderMaterial({
    uniforms: { waterSeaDepth: waterSea.depth, waterSeaLog: waterSea.logDepth, waterSeaLogFar: waterSea.logFar, waterSeaNearFar: waterSea.nearFar, waterSeaRes: waterSea.resolution },
    vertexShader: FLAG_VS,
    fragmentShader: FLAG_FS,
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });
  const reduceMat = new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, srcSize: { value: new THREE.Vector2(1, 1) } },
    vertexShader: REDUCE_VS,
    fragmentShader: REDUCE_FS,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), reduceMat);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  return (flagPass = { flagMat, reduceMat, quadScene, quadCam: new THREE.Camera() });
};
const clearColor = new THREE.Color();
// materials：场景里全部材质和这一帧本来的可见（屏幕AO 的 saved）；这期间只留海面材质可见，画完设回
const drawSeaFlag = (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, materials: { m: THREE.Material; visible: boolean }[], width: number, height: number): THREE.Texture => {
  const { flagMat, reduceMat, quadScene, quadCam } = getFlagPass();
  let chain = flagTargets.get(gl);
  if (!chain || chain[0]!.width !== width || chain[0]!.height !== height) {
    chain?.forEach((t) => t.dispose());
    chain = [flagTarget(width, height)];
    for (let w = width, h = height; w > 1 || h > 1; ) {
      w = Math.ceil(w / 8);
      h = Math.ceil(h / 8);
      chain.push(flagTarget(w, h));
    }
    flagTargets.set(gl, chain);
  }
  const target = gl.getRenderTarget();
  gl.getClearColor(clearColor);
  const clearAlpha = gl.getClearAlpha();
  const { background, overrideMaterial } = scene;
  // 阴影图不能重画：这时只有海面可见，重画出的阴影图缺了地形，第 3 遍的水会照它
  const shadowAuto = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false;
  for (const e of materials) e.m.visible = e.visible && e.m.userData.sea === true;
  try {
    gl.setRenderTarget(chain[0]!);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, false, false);
    scene.background = null;
    scene.overrideMaterial = flagMat;
    gl.render(scene, camera);
  } finally {
    scene.background = background;
    scene.overrideMaterial = overrideMaterial;
    for (const e of materials) e.m.visible = e.visible;
    gl.setClearColor(clearColor, clearAlpha);
    gl.shadowMap.autoUpdate = shadowAuto;
  }
  for (let k = 1; k < chain.length; k++) {
    reduceMat.uniforms.src!.value = chain[k - 1]!.texture;
    (reduceMat.uniforms.srcSize!.value as THREE.Vector2).set(chain[k - 1]!.width, chain[k - 1]!.height);
    gl.setRenderTarget(chain[k]!);
    gl.render(quadScene, quadCam);
  }
  gl.setRenderTarget(target);
  return chain[chain.length - 1]!.texture;
};

/** 第 3 遍之前、`bindSeaDepth` 之后调：反射要云时画海面标记，再按标记画云全景（标记是 0 时全景整张写 0）。会改渲染目标，调完自己设回。
 *  cloudPanorama：大气/云.ts 的 drawCloudPanorama（从屏幕AO 传进来，免得这里引云那一堆）；materials 同 drawSeaFlag */
export const prepareSeaClouds = (
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  materials: { m: THREE.Material; visible: boolean }[],
  cloudPanorama: (gl: THREE.WebGLRenderer, cam: THREE.Camera, gate: THREE.Texture) => THREE.Texture | null,
) => {
  if (!cloudsWanted) return;
  const res = waterSea.resolution.value;
  const flag = drawSeaFlag(gl, scene, camera, materials, res.x, res.y);
  const clouds = cloudPanorama(gl, camera, flag);
  waterSea.cloudOn.value = clouds ? 1 : 0;
  waterSea.cloudMap.value = clouds;
};
/** 第 3 遍（画水）之前：第 1 遍的场景深度（不含水），对数深度时 log2(far + 1)；画完这帧 `endSea` 关掉，没挂屏幕 AO 的画布照原来的水 */
export const bindSeaDepth = (depth: THREE.Texture, logDepth: boolean, camera: THREE.PerspectiveCamera, width: number, height: number) => {
  waterSea.depth.value = depth;
  waterSea.logDepth.value = logDepth ? 1 : 0;
  waterSea.logFar.value = Math.log2(camera.far + 1);
  waterSea.nearFar.value.set(camera.near, camera.far);
  waterSea.resolution.value.set(width, height);
  waterSea.on.value = 1;
};
export const endSea = () => {
  waterSea.on.value = 0;
  waterSea.depth.value = null;
};

const VERT_HEAD = /* glsl */ `
varying vec3 vWaterW;`;
const VERT_BODY = /* glsl */ `
vWaterW = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

const FRAG_HEAD = /* glsl */ `
uniform vec3 waterSky[${skyBandCount}];
uniform float waterSkyAt[${skyBandCount}];
uniform float waterTime;
uniform float waterReflMax;
varying vec3 vWaterW;
// 波纹高度场的梯度（世界坐标 xz，米）：四道正弦，方向、波长、速度各不同，互不成倍数，看不出重复
vec2 waterSlope(vec2 p, float t) {
  vec2 g = vec2(0.0);
  vec2 d; float k, w, a;
  d = normalize(vec2(1.0, 0.31)); k = 6.2832 / 1.7; w = 1.9; a = 0.006; g += d * (a * k) * cos(dot(d, p) * k + t * w);
  d = normalize(vec2(-0.47, 1.0)); k = 6.2832 / 1.13; w = 2.6; a = 0.004; g += d * (a * k) * cos(dot(d, p) * k + t * w);
  d = normalize(vec2(0.83, -0.92)); k = 6.2832 / 0.61; w = 3.7; a = 0.0018; g += d * (a * k) * cos(dot(d, p) * k + t * w);
  d = normalize(vec2(-1.0, -0.21)); k = 6.2832 / 2.9; w = 1.3; a = 0.009; g += d * (a * k) * cos(dot(d, p) * k + t * w);
  return g;
}
vec3 waterSkyColor(float h) {
  vec3 col = waterSky[0];
  for (int i = 1; i < ${skyBandCount}; i++) col = mix(col, waterSky[i], smoothstep(waterSkyAt[i - 1], waterSkyAt[i], h));
  return col;
}
bool waterIsTop;
// 面法线按世界坐标的导数算（体素世界的网格没有法线属性，flatShading 也是这么算的）
vec3 waterNormalW() {
  vec3 n = normalize(cross(dFdx(vWaterW), dFdy(vWaterW)));
  waterIsTop = n.y > 0.9;
  if (!waterIsTop) return n;
  vec2 s = waterSlope(vWaterW.xz, waterTime);
  return normalize(vec3(-s.x, 1.0, -s.y));
}`;

const SEA_HEAD = /* glsl */ `
uniform float waterSeaOn;
uniform float waterSeaBody;
uniform vec3 waterSeaScatter;
uniform vec3 waterSeaAtt;
uniform float waterSeaRefl;
uniform float waterSeaReflMax;
uniform sampler2D waterSeaDepth;
uniform float waterSeaLog;
uniform float waterSeaLogFar;
uniform vec2 waterSeaNearFar;
uniform vec2 waterSeaRes;
uniform sampler2D gySlope0;
uniform sampler2D gySlope1;
uniform sampler2D gySlope2;
uniform sampler2D gySlope3;
uniform vec4 gyFftLen;
uniform float waterSeaSkyOn;
uniform sampler2D waterSeaSkyMap;
uniform float waterSeaCloudOn;
uniform sampler2D waterSeaCloudMap;
uniform float waterSeaGlint;
${seaWaveGlsl}${seaDetileGlsl}${seaMeanFresnelGlsl}${seaGlintGlsl}
// 世界方向（Y 朝上）→ 天色图 uv（同 大气.ts 的 atmoSkyAt，场景坐标 (x, −z, y)：u 方位，v = 0.5 + 0.5 √仰角正弦）
vec2 waterSkyUv(vec3 w) { return vec2(atan(-w.z, w.x) * 0.15915494 + 0.5, 0.5 + 0.5 * sign(w.y) * sqrt(abs(w.y))); }
vec3 waterSeaR(vec3 I, vec2 sl) { return reflect(I, normalize(vec3(-sl.x, 1.0, -sl.y))); }
// 远处的平均天光（Bruneton 2010，照 Scrawk/Brunetons-Ocean 的 Ocean.shader 的 MeanSkyRadiance，许可见 engine/light/Bruneton-LICENSE.txt）：
// 坡度各挪一点看反射方向在天图上挪多少，乘 2σ 当这一片的取样范围交给 textureGrad（原作用的是立体投影的天图，这里换成等距柱状，算法同）。
// 改动：① 方位那一向乘仰角余弦（天顶附近方位挤成一点，不乘的话一格就取到最粗一级、混进地平线以下）；
// ② 掠射抬高（自己加的，原作没有）：糙水面反射方向的仰角按 2σ 散开，往下的那半打到别的浪上映不到天，看得到天的那半平均仰角约 2σ·√(2/π) ≈ 1.6σ，
//    所以中心仰角取 √(y² + (1.6σ)²)，不再贴着最亮的地平线取。V 指向镜头，sl 平均坡度，s2 两向坡度方差；返回线性天光（含云）
vec3 waterSeaMeanSky(vec3 V, vec2 sl, vec2 s2) {
  const float eps = 1e-3;
  vec3 R0 = waterSeaR(-V, sl), Rx = waterSeaR(-V, sl + vec2(eps, 0.0)), Ry = waterSeaR(-V, sl + vec2(0.0, eps));
  vec2 tv = V.xz * V.xz / max(1.0 - V.y * V.y, 1e-6);
  float sV = sqrt(dot(tv, s2));
  float y = sqrt(max(R0.y, 0.0) * max(R0.y, 0.0) + 2.56 * sV * sV);
  vec3 Rc = normalize(vec3(R0.x, y, R0.z));
  vec2 uv0 = waterSkyUv(R0);
  vec2 dx = waterSkyUv(Rx) - uv0, dy = waterSkyUv(Ry) - uv0;
  dx.x = fract(dx.x + 0.5) - 0.5;
  dy.x = fract(dy.x + 0.5) - 0.5;
  float cE = sqrt(max(1.0 - Rc.y * Rc.y, 0.0));
  vec2 k = vec2(cE, 1.0) * (2.0 / eps);
  vec2 gx = dx * k * sqrt(s2.x), gy = dy * k * sqrt(s2.y);
  vec2 uv = waterSkyUv(Rc);
  vec3 sky = textureGrad(waterSeaSkyMap, uv, gx, gy).rgb;
  if (waterSeaCloudOn > 0.5) {
    // 云全景只有上半球：v 从地平线 0 到天顶 1
    vec4 cl = textureGrad(waterSeaCloudMap, vec2(uv.x, 2.0 * uv.y - 1.0), gx * vec2(1.0, 2.0), gy * vec2(1.0, 2.0));
    sky = sky * (1.0 - cl.a) + cl.rgb;
  }
  return sky;
}`;
// 主世界海面的法线、粗糙度、菲涅尔（engine/light/海面.ts 的两段，按 uniform 分支，导数照样有效）；试看换散射色时水体换成它，由场景的灯照亮
const seaNormal = (detile: SeaTrial['去重复']) => /* glsl */ `
  bool seaTop = false;
  vec3 seaN = vec3(0.0, 1.0, 0.0);
  float seaNoV = 1.0, seaFr = 0.0;
  // 新反射、碎光用（见 SEA_OPAQUE）：平均坡度、两向坡度方差（含法线在屏幕上的变化，各分一半）、GGX alpha、世界 xz 的屏幕导数
  vec2 seaSl = vec2(0.0), seaSig2 = vec2(2e-5), seaFw = vec2(0.0);
  float seaAlpha = 0.015;
  if (waterSeaOn > 0.5) {
    vec2 gyP0 = vWaterW.xz;
    vec2 gyWq = gyP0;
    vec2 gySl = vec2(0.0);
    vec2 gyVar = vec2(0.0);
    float gyTime = waterTime;
    float gyWaveK = 1.0;
    vec3 gyVv = normalize(cameraPosition - vWaterW);
${detile === false ? seaFftSlopeGlsl : detile === '两份' ? seaFftSlopePairGlsl : seaFftSlopeHexGlsl}
${seaFresnelGlsl}
    seaTop = isWater && waterIsTop;
    seaN = gyN; seaNoV = NoV; seaFr = gyFr;
    seaSl = gySl; seaSig2 = max(gyVar + 0.5 * geoVar, vec2(2e-5)); seaAlpha = max(alpha, 0.015); seaFw = fwidth(gyP0);
    if (seaTop) {
      normal = normalize((viewMatrix * vec4(gyN, 0.0)).xyz);
      // three 的粗糙度平方才是 GGX 的 alpha；下限同光影（太阳当小面光源）
      roughnessFactor = sqrt(max(alpha, 0.015));
      if (waterSeaBody > 0.5) diffuseColor.rgb = waterSeaScatter;
    }
  }`;
// 合成：照光影 C = 水体 ×（1 − Tv）+ 水下 × Tb，再按菲涅尔混反射、加高光；水下是画面上已经画好的（混合），透过 Tb 按亮度折成一个不透明度。
// 背后是天（深度 1）= 没打着海底，按深水算
const SEA_OPAQUE = /* glsl */ `if (seaTop) {
    vec3 seaSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    vec3 seaBody = max(outgoingLight - seaSpec, vec3(0.0));
    vec3 seaTv = vec3(0.0), seaTb = vec3(0.0);
    float seaD = texture2D(waterSeaDepth, gl_FragCoord.xy / waterSeaRes).r;
    if (seaD < 0.99999) {
      vec3 vSeaW = vWaterW;
      vec3 gyV = normalize(vWaterW - cameraPosition);
      float n = waterSeaNearFar.x, fr = waterSeaNearFar.y;
      vec4 bg = vec4(0.0, 0.0, 0.0, waterSeaLog > 0.5 ? exp2(seaD * waterSeaLogFar) - 1.0 : n * fr / (fr - seaD * (fr - n)));
      float dw = vViewPosition.z;
      float s2w = length(vWaterW - cameraPosition) / dw;
      float NoV = seaNoV;
      vec3 gyAtt = waterSeaAtt;
      vec3 gyLin = vec3(0.0);
${seaThroughGlsl}
      seaTv = Tv; seaTb = Tb;
    }
    // 反射：上限 0（主世界默认）整个跳过；天图（默认）按 Bruneton 平均天光、平均菲涅尔，旧色带（试看 反射源: '色带'）照原来 Lagarde 菲涅尔、按仰角取色带
    float seaFrR = seaFr;
    vec3 seaSky = vec3(0.0);
    if (waterSeaReflMax > 0.0) {
      vec3 seaV = normalize(cameraPosition - vWaterW);
      if (waterSeaSkyOn > 0.5) {
        seaFrR = gyMeanFresnel(seaV, seaN, seaSig2);
        seaSky = waterSeaMeanSky(seaV, seaSl, seaSig2);
      } else seaSky = waterSkyColor(max(reflect(-seaV, seaN).y, 0.0));
    }
    // 碎光（试看 碎光: true）：太阳高光按泊松抽成碎点（光影那边的做法），乘在主光（第一盏平行光）的镜面上；水体那份上面已经按原高光扣好了
    #if NUM_DIR_LIGHTS > 0
    if (waterSeaGlint > 0.5 && dot(reflectedLight.directSpecular, vec3(1.0)) > 1e-5) {
      vec3 gL = directionalLights[0].direction;
      vec3 gH = normalize(gL + geometryViewDir);
      float gNoH = max(dot(normal, gH), 0.0);
      float ga2 = seaAlpha * seaAlpha;
      float gdd = gNoH * gNoH * (ga2 - 1.0) + 1.0;
      float gD = ga2 / (PI * gdd * gdd);
      float gm = gyGlint(gD, gNoH, max(dot(geometryViewDir, gH), 0.0), vWaterW.xz, seaFw, length(vWaterW - cameraPosition), waterTime);
      seaSpec = reflectedLight.directSpecular * gm + reflectedLight.indirectSpecular;
    }
    #endif
    float FW = min(clamp(seaFrR * waterSeaRefl / 0.9, 0.0, 1.0), waterSeaReflMax);
    float A = 1.0 - (1.0 - FW) * dot(seaTb, vec3(0.2126, 0.7152, 0.0722));
    vec3 C = (1.0 - FW) * seaBody * (1.0 - seaTv) + FW * seaSky + seaSpec;
    outgoingLight = C / max(A, 0.02);
    diffuseColor.a = A;
  } else `;

// shader：onBeforeCompile 拿到的；判水：GLSL 布尔表达式（片元里），哪些像素按水画（导出网格按顶点色认：水按群系染成蓝色，冰、玻璃是灰白的）；
// sea：编进主世界海面（只体素世界的水，见 `waterSea`），不给时着色器源码和原来一样
export const patchWaterShader = (shader: THREE.WebGLProgramParametersWithUniforms, isWaterExpr = 'true', { sea = false }: { sea?: boolean } = {}) => {
  shader.uniforms.waterSky = waterSky.skyColors;
  shader.uniforms.waterSkyAt = waterSky.elevation;
  shader.uniforms.waterTime = waterSky.time;
  shader.uniforms.waterReflMax = waterSky.reflectionMax;
  if (sea) {
    Object.assign(shader.uniforms, {
      waterSeaOn: waterSea.on,
      waterSeaBody: waterSea.scatterBody,
      waterSeaScatter: waterSea.scatter,
      waterSeaAtt: waterSea.attenuation,
      waterSeaRefl: waterSea.reflectivity,
      waterSeaReflMax: waterSea.reflectionMax,
      waterSeaDepth: waterSea.depth,
      waterSeaLog: waterSea.logDepth,
      waterSeaLogFar: waterSea.logFar,
      waterSeaNearFar: waterSea.nearFar,
      waterSeaRes: waterSea.resolution,
      gySlope0: waterSea.slopes[0],
      gySlope1: waterSea.slopes[1],
      gySlope2: waterSea.slopes[2],
      gySlope3: waterSea.slopes[3],
      gyFftLen: waterSea.fftLength,
      waterSeaSkyOn: waterSea.skyOn,
      waterSeaSkyMap: waterSea.skyMap,
      waterSeaCloudOn: waterSea.cloudOn,
      waterSeaCloudMap: waterSea.cloudMap,
      waterSeaGlint: waterSea.glint,
    });
  }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_HEAD}${sea ? SEA_HEAD : ''}`)
    // 法线换成波纹法线（视空间）：只扰动朝上的水面，侧面照旧
    .replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
  bool isWater = ${isWaterExpr};
  // 导数要在分支外面求
  vec3 waterNW = waterNormalW();
  if (isWater && waterIsTop) normal = normalize((viewMatrix * vec4(waterNW, 0.0)).xyz);${sea ? seaNormal(seaTrial()['去重复']) : ''}`,
    )
    // 菲涅尔 + 天光反射：反射方向上的天色按菲涅尔盖上去，掠射处不透明度也跟着升（镜面那部分不再透出水底）
    .replace(
      '#include <opaque_fragment>',
      `${sea ? SEA_OPAQUE : ''}if (isWater && waterIsTop) {
    vec3 V = normalize(cameraPosition - vWaterW);
    float cosT = clamp(dot(waterNW, V), 0.0, 1.0);
    // 封顶（waterReflMax，见 水天.反射上限）：远处掠射的湖海原样是 1，整片成了地平线的米白色，看着像雪地（6-2-6 第 60 帧）
    float F = min(0.02 + 0.98 * pow(1.0 - cosT, 5.0), waterReflMax);
    vec3 R = reflect(-V, waterNW);
    outgoingLight = mix(outgoingLight, waterSkyColor(max(R.y, 0.0)), F);
    diffuseColor.a = mix(diffuseColor.a, 1.0, F);
  }
  #include <opaque_fragment>`,
    );
};
