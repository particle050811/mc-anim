// 透视机位的正本（10-30 整体优化方案 0.6）：Cam 类型、焦距和视角换算、机位插值。新代码一律从这里 import；
// 旧代码里的 `type Cam`、lerpCam、aimCamera 一类副本原样不动，登记在 pipeline/检查/副本表.tsv。三渲二的正交像素机位在 engine/三渲二/机位.tsx。
// 纯模块（只有类型 import，不碰 three）：段.ts、时间线.ts 和它们引的编排也能用。把 three 相机摆到机位上（aimCamera 的正本 摆相机）、投到画面在 three换算.ts。
//
// 约定（照应力转动各镜头的 Rig，例如 作品/应力转动/地点/古城4x/6-4-1/古城画面.tsx 的 aimCamera）：
// - pos、tgt 是场景坐标（Z 朝上，见 坐标.ts）；相机的上方是场景 +z（three +Y）。
// - lens 是焦距（毫米），按 36 mm 宽的横向画幅换算：水平视角 = 2·atan(18 / lens)，three 要的竖直视角再按宽高比折。
// - roll（度）在 lookAt 之后绕视线转：cam.rotateZ(+roll)，正 = 相机逆时针转、画面里的东西顺时针转。
//   副本差别：作品/应力转动/地点/飞行镜头.tsx 是 rotateZ(−roll)；现有镜头的 roll 只填过 0 和 180，两种写法画出来一样。
// 把回忆拼好给你的透视机位写成 { 眼, 看, 视角（竖直，度） }（PerspectiveRigParams：定义在这里，engine/三渲二/机位.tsx 转出；core 不引别的子目录），用 转透视参数 / 从透视参数 换。
import { gameToScene, gameFacingToScene, type Origin, type V3 } from './坐标.ts';
import { clamp, clamp01, hermite, lerp, lerpV, rad } from './数学.ts';

export type Cam = { pos: V3; tgt: V3; lens: number; roll?: number };

/** 三渲二的透视机位参数（engine/三渲二/机位.tsx 照它摆 three 相机） */
export type PerspectiveRigParams = {
  kind: '透视';
  眼: V3;
  看: V3;
  /** 竖直视角（度），原版默认 70 */
  fov?: number;
  near?: number;
  farPlane?: number;
  /** 不给 = 画布宽 ÷ 画布高 */
  aspectRatio?: number;
};

/** 横向画幅一半的宽（毫米）：36 mm 全画幅 */
export const ASPECT_HALF_WIDTH = 18;

/** 焦距（毫米）→ three 的竖直视角（度） */
export const lensToFov = (lens: number, aspectRatio: number) => (2 * Math.atan(ASPECT_HALF_WIDTH / lens / aspectRatio) * 180) / Math.PI;

/** 竖直视角（度）→ 焦距（毫米）。原版游戏的 fov 设置就是竖直视角（默认 70） */
export const fovToLens = (fov: number, aspectRatio: number) => ASPECT_HALF_WIDTH / aspectRatio / Math.tan(rad(fov) / 2);

/** 视线方向（单位向量，场景坐标） */
export const sightDir = (c: Pick<Cam, 'pos' | 'tgt'>): V3 => {
  const d = [c.tgt[0] - c.pos[0], c.tgt[1] - c.pos[1], c.tgt[2] - c.pos[2]];
  const n = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  return [d[0]! / n, d[1]! / n, d[2]! / n];
};

/**
 * 两个单位向量之间球面插值：沿大圆匀角速从 a 转到 b，k 不夹。和 6-3-8 的 slerpDir（three 的 Quaternion.setFromUnitVectors + slerp）
 * 末位舍入以内一样；正好反向时同 three 取一根和 a 垂直的轴转（|ax| > |az| 取 (−ay, ax, 0)，否则 (0, −az, ay)）。
 */
export const slerpDir = (a: readonly number[], b: readonly number[], k: number): V3 => {
  const [ax, ay, az] = [a[0]!, a[1]!, a[2]!];
  const [bx, by, bz] = [b[0]!, b[1]!, b[2]!];
  const dot = ax * bx + ay * by + az * bz;
  if (dot + 1 < Number.EPSILON) {
    const [nx, ny, nz] = Math.abs(ax) > Math.abs(az) ? [-ay, ax, 0] : [0, -az, ay];
    const nLength = Math.hypot(nx, ny, nz);
    const [ux, uy, uz] = [nx / nLength, ny / nLength, nz / nLength];
    // 绕和 a 垂直的单位轴 u 转 kπ：a·cos + (u × a)·sin
    const [c, s] = [Math.cos(k * Math.PI), Math.sin(k * Math.PI)];
    return [ax * c + (uy * az - uz * ay) * s, ay * c + (uz * ax - ux * az) * s, az * c + (ux * ay - uy * ax) * s];
  }
  const crossLen = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
  const slerpAngle = Math.atan2(crossLen, dot);
  if (crossLen < 1e-9) {
    // 几乎同向：线性插再归一
    const v = [ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k];
    const vecLength = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
    return [v[0]! / vecLength, v[1]! / vecLength, v[2]! / vecLength];
  }
  const [wa, wb] = [Math.sin((1 - k) * slerpAngle) / crossLen, Math.sin(k * slerpAngle) / crossLen];
  return [ax * wa + bx * wb, ay * wa + by * wb, az * wa + bz * wb];
};

export type InterpRigOptions = {
  /** 线性（默认）：pos、tgt 各自线性插；球面：pos 线性插，视线方向球面插，看点距离线性插 */
  rotInterp?: '线性' | '球面';
  /** 线性（默认）；对数：在 log(lens) 上线性插，推拉镜头时画面放大的速度均匀 */
  lensMode?: '线性' | '对数';
};

/**
 * 两个机位之间插值，k 不夹。roll 两头都没给就不带；给了一头，另一头当 0。
 * 副本差别：7-起疑、7-4-3 的 lerpCam 直接拿 a.roll（两头 roll 一样时和这里相同），7-又一只、6-4-3 的不带 roll；
 * 6-3-8 的 camLerp 是「球面 + 对数」，看点固定放在视线 100 格处（只影响 tgt 的数值，lookAt 出来的朝向一样）；
 * 把回忆 2-新世界 的 插机位 插的是 { 眼, 看, 视角 }，等于这里的线性插（视角线性）。
 */
export const lerpRig = (a: Cam, b: Cam, k: number, options: InterpRigOptions = {}): Cam => {
  const pos = lerpV(a.pos, b.pos, k) as V3;
  let tgt: V3;
  if (options.rotInterp === '球面') {
    const distance = lerp(Math.hypot(...a.tgt.map((v, i) => v - a.pos[i]!)), Math.hypot(...b.tgt.map((v, i) => v - b.pos[i]!)), k);
    const d = slerpDir(sightDir(a), sightDir(b), k);
    tgt = [pos[0] + d[0] * distance, pos[1] + d[1] * distance, pos[2] + d[2] * distance];
  } else tgt = lerpV(a.tgt, b.tgt, k) as V3;
  const lens = options.lensMode === '对数' ? Math.exp(lerp(Math.log(a.lens), Math.log(b.lens), k)) : lerp(a.lens, b.lens, k);
  const c: Cam = { pos, tgt, lens };
  if (a.roll !== undefined || b.roll !== undefined) c.roll = lerp(a.roll ?? 0, b.roll ?? 0, k);
  return c;
};

/** 一串关键机位按帧插值：帧在两个关键机位之间时，进度先过 缓动（默认不缓，线性）再插；两头之外停在端点 */
export const rigTrack = (keyframes: readonly (readonly [frame: number, rig: Cam])[], frame: number, ease: (t: number) => number = (t) => t, options?: InterpRigOptions): Cam => {
  if (!keyframes.length) throw new Error('机位轨至少要一个关键机位');
  if (frame <= keyframes[0]![0]) return keyframes[0]![1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    const [f0, a] = keyframes[i]!;
    const [f1, b] = keyframes[i + 1]!;
    if (frame < f1) return lerpRig(a, b, ease(clamp01((frame - f0) / (f1 - f0))), options);
  }
  return keyframes[keyframes.length - 1]![1];
};

/** 近、远裁剪面（格）。three换算.ts 的 摆相机 默认 0.05、900（古城画面的 Rig） */
export type PlaceCameraOptions = { near?: number; far?: number };

/** Cam → 三渲二的透视机位参数（竖直视角按宽高比换；roll 那边没有，给了非 0 的 roll 就报错） */
export const toPerspectiveParams = (c: Cam, aspectRatio: number, options: PlaceCameraOptions = {}): PerspectiveRigParams => {
  if (c.roll && c.roll % 360 !== 0) throw new Error(`三渲二的透视机位不支持 roll：${c.roll}`);
  return { kind: '透视', 眼: c.pos, 看: c.tgt, fov: lensToFov(c.lens, aspectRatio), near: options.near, farPlane: options.far };
};

/** 三渲二的透视机位参数 → Cam（视角不给按原版默认 70） */
export const fromPerspectiveParams = (p: Pick<PerspectiveRigParams, '眼' | '看' | 'fov'>, aspectRatio: number): Cam => ({ pos: p.眼, tgt: p.看, lens: fovToLens(p.fov ?? 70, aspectRatio) });

/** 游戏里的机位（眼睛的游戏坐标、yaw、pitch、竖直视角）→ Cam：看点放在视线 看距 格处。取材时 mcai 记下的游戏视角用这个换 */
export const fromGameRig = (g: { 眼: readonly number[]; yaw: number; pitch: number; fov?: number }, o: Origin, aspectRatio: number, lookDist = 10): Cam => {
  const pos = gameToScene(g.眼, o);
  const d = gameFacingToScene(g.yaw, g.pitch);
  return { pos, tgt: [pos[0] + d[0] * lookDist, pos[1] + d[1] * lookDist, pos[2] + d[2] * lookDist], lens: fovToLens(g.fov ?? 70, aspectRatio) };
};

/** 样条关键点：秒（或帧，单位自定，递增）和那一刻的机位 */
export type SplineKey = readonly [time: number, rig: Cam];
export type RigSplineOptions = {
  /** 两头的速度：带速（默认）= 照相邻一段的平均速度进出，镜头切进来时已经在动；停 = 速度为 0（从静止起、收到静止） */
  头?: '带速' | '停';
  endMode?: '带速' | '停';
};

/**
 * 一串关键机位连成一条速度连续的轨（三次埃尔米特，切线照不等间隔的 Catmull-Rom 取：前后两段平均速度按段长加权）。
 * pos、tgt、log(lens) 各分量各自插；过每个关键点，关键点处不停顿（机位轨 是分段插，每个关键点速度都断一下）。两头之外停在端点。
 * 关键点排得太密又来回折会过冲，摆的时候让相邻几点大致顺着一个方向。
 */
export const rigSpline = (keyframes: readonly SplineKey[], time: number, options: RigSplineOptions = {}): Cam => {
  const n = keyframes.length;
  if (!n) throw new Error('机位样条至少要一个关键机位');
  if (n === 1 || time <= keyframes[0]![0]) return keyframes[0]![1];
  if (time >= keyframes[n - 1]![0]) return keyframes[n - 1]![1];
  let i = 0;
  while (i + 2 < n && time >= keyframes[i + 1]![0]) i++;
  const camVector = (c: Cam): number[] => [...c.pos, ...c.tgt, Math.log(c.lens), c.roll ?? 0];
  const [t0, t1] = [keyframes[i]![0], keyframes[i + 1]![0]];
  const h = t1 - t0;
  const [p0, p1] = [camVector(keyframes[i]![1]), camVector(keyframes[i + 1]![1])];
  // 关键点 k 处的速度（每单位时刻）
  const speedAt = (k: number): number[] => {
    const current = camVector(keyframes[k]![1]);
    const prev = k > 0 ? camVector(keyframes[k - 1]![1]) : null;
    const nextValue = k < n - 1 ? camVector(keyframes[k + 1]![1]) : null;
    if (!prev) return options.头 === '停' ? current.map(() => 0) : current.map((v, j) => (nextValue![j]! - v) / (keyframes[1]![0] - keyframes[0]![0]));
    if (!nextValue) return options.endMode === '停' ? current.map(() => 0) : current.map((v, j) => (v - prev[j]!) / (keyframes[k]![0] - keyframes[k - 1]![0]));
    const [ha, hb] = [keyframes[k]![0] - keyframes[k - 1]![0], keyframes[k + 1]![0] - keyframes[k]![0]];
    return current.map((v, j) => (((v - prev[j]!) / ha) * hb + ((nextValue[j]! - v) / hb) * ha) / (ha + hb));
  };
  const [m0, m1] = [speedAt(i), speedAt(i + 1)];
  const s = (time - t0) / h;
  const v = p0.map((a, j) => hermite(a, m0[j]! * h, p1[j]!, m1[j]! * h, s));
  const c: Cam = { pos: [v[0]!, v[1]!, v[2]!], tgt: [v[3]!, v[4]!, v[5]!], lens: Math.exp(v[6]!) };
  if (keyframes.some(([, k]) => k.roll !== undefined)) c.roll = v[7]!;
  return c;
};

// ---------- 光滑运镜工具（第五轮运镜底座，纯函数确定性；不影响上方旧函数默认行为） ----------

/** C∞ 光滑最大值（溢出安全 log-sum-exp）：避免 Math.max 在机位限位/刹停处造成加速度折角 */
export const softMax = (a: number, b: number, softness: number): number => {
  if (softness <= 0) return Math.max(a, b);
  return Math.max(a, b) + softness * Math.log1p(Math.exp(-Math.abs(a - b) / softness));
};

/** C∞ 光滑最小值 */
export const softMin = (a: number, b: number, softness: number): number => {
  if (softness <= 0) return Math.min(a, b);
  return Math.min(a, b) - softness * Math.log1p(Math.exp(-Math.abs(a - b) / softness));
};

/** C∞ 光滑钳位 */
export const softClamp = (x: number, lo: number, hi: number, softness: number): number => softMin(softMax(x, lo, softness), hi, softness);

export type SmoothSampleOptions = {
  /** 高斯滤波标准差（秒），默认 0.08；<= 0 时不滤波直接求值 */
  sigmaSec?: number;
  /** 对称采样点数（自动规整为 >= 3 的奇数），默认 11 */
  samples?: number;
  /** 合法采样时间下界（秒）；不给时直接向两侧自然采样 */
  minSec?: number;
  /** 合法采样时间上界（秒） */
  maxSec?: number;
  /** 越过 [minSec, maxSec] 的边界策略：extrapolate（默认，反对称线性趋势外推，匀速无端点折弯）| clamp（钳位） */
  boundary?: 'extrapolate' | 'clamp';
};

// 按半径自动加密采样步数（步距 <= 12ms，上限 61 点），避免 60fps 下离散核扫过折角产生混叠尖峰
const kernelHalfSteps = (radius: number, minSamples: number) => {
  const fromMin = Math.max(2, Math.floor(minSamples / 2));
  const fromStep = Math.ceil(radius / 0.012);
  return Math.min(30, Math.max(fromMin, fromStep));
};

// 构造对称高斯×余弦收尾核：在截断半径处权重和一阶导数为 0，杜绝截断阶跃
const buildKernel = (sigmaSec: number, samples: number): readonly { dt: number; w: number }[] => {
  const radius = sigmaSec * 2.6;
  const half = kernelHalfSteps(radius, samples) + 1;
  const out: { dt: number; w: number }[] = [];
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    const frac = i / half; // -1..1
    const dt = frac * radius;
    const gauss = Math.exp(-0.5 * (dt / sigmaSec) ** 2);
    const window = 0.5 * (1 + Math.cos(Math.PI * frac));
    const w = gauss * window;
    if (w > 1e-12) {
      out.push({ dt, w });
      sum += w;
    }
  }
  if (!out.length) return [{ dt: 0, w: 1 }];
  return out.map((e) => ({ dt: e.dt, w: e.w / sum }));
};

const sampleWithBoundary = <T>(
  fn: (s: number) => T,
  s: number,
  minSec: number | undefined,
  maxSec: number | undefined,
  boundary: 'extrapolate' | 'clamp',
  reflect: (boundVal: T, mirrorVal: T) => T,
): T => {
  const lo = minSec ?? -Infinity;
  const hi = maxSec ?? Infinity;
  if (s >= lo && s <= hi) return fn(s);
  if (boundary === 'clamp') return fn(clamp(s, lo, hi));
  if (s < lo) {
    const mirror = clamp(2 * lo - s, lo, hi);
    return reflect(fn(lo), fn(mirror));
  }
  const mirror = clamp(2 * hi - s, lo, hi);
  return reflect(fn(hi), fn(mirror));
};

const reflectScalar = (b: number, m: number) => 2 * b - m;
const reflectV3 = (b: V3, m: V3): V3 => [2 * b[0] - m[0], 2 * b[1] - m[1], 2 * b[2] - m[2]];
const reflectDir = (b: V3, m: V3): V3 => {
  const dot = clamp(b[0] * m[0] + b[1] * m[1] + b[2] * m[2], -1, 1);
  const ang = Math.acos(dot);
  if (ang < 1e-6) return b;
  // 限制单侧外推转角上限约 26°，避免短镜头大角度甩镜外推到背面引发方向翻转奇异
  const ext = softMin(ang, 0.45, 0.08);
  return slerpDir(m, b, 1 + ext / ang);
};

// 当给了有限窗 [minSec, maxSec] 时，确保高斯截断半径不超过窗长，避免镜像点撞到另一端边界产生二次折角
const capSigmaToSpan = (sigma: number, minSec: number | undefined, maxSec: number | undefined): number => {
  if (sigma <= 0 || minSec === undefined || maxSec === undefined) return sigma;
  const span = maxSec - minSec;
  if (span <= 1e-6) return 0;
  return Math.min(sigma, span / 2.65);
};

/** 确定性对称高斯低通滤波标量轨（纯函数，无跨帧状态） */
export const smoothScalar = (fn: (t: number) => number, t: number, options: SmoothSampleOptions = {}): number => {
  const sigma = capSigmaToSpan(options.sigmaSec ?? 0.08, options.minSec, options.maxSec);
  if (sigma <= 0) return fn(t);
  const kernel = buildKernel(sigma, (options.samples ?? 11) + 2);
  const boundary = options.boundary ?? 'extrapolate';
  let acc = 0;
  for (const { dt, w } of kernel) {
    acc += w * sampleWithBoundary(fn, t + dt, options.minSec, options.maxSec, boundary, reflectScalar);
  }
  return acc;
};

/**
 * 确定性对称高斯低通滤波三维点轨：只跟大位移，滤除跑跳步频上下颠簸与折角。
 * 可传 zSigmaSec 单独拉长竖直方向滤波窗，在保持水平紧跟的同时彻底抹平步伐起伏。
 */
export const smoothPoint = (fn: (t: number) => V3, t: number, options: SmoothSampleOptions & { zSigmaSec?: number } = {}): V3 => {
  const sigma = capSigmaToSpan(options.sigmaSec ?? 0.08, options.minSec, options.maxSec);
  const zSigma = capSigmaToSpan(options.zSigmaSec ?? options.sigmaSec ?? 0.08, options.minSec, options.maxSec);
  if (sigma <= 0 && zSigma <= 0) return fn(t);
  const samples = (options.samples ?? 11) + 2;
  const boundary = options.boundary ?? 'extrapolate';
  const sameZ = Math.abs(zSigma - sigma) < 1e-9;

  let x = 0;
  let y = 0;
  let z = 0;
  if (sigma > 0) {
    const kernel = buildKernel(sigma, samples);
    for (const { dt, w } of kernel) {
      const p = sampleWithBoundary(fn, t + dt, options.minSec, options.maxSec, boundary, reflectV3);
      x += w * p[0];
      y += w * p[1];
      if (sameZ) z += w * p[2];
    }
  } else {
    const p = fn(t);
    x = p[0];
    y = p[1];
    if (sameZ) z = p[2];
  }
  if (!sameZ) {
    z = zSigma > 0 ? smoothScalar((s) => fn(s)[2], t, { ...options, sigmaSec: zSigma }) : fn(t)[2];
  }
  return [x, y, z];
};

export type SmoothCamOptions = {
  /** 机位水平位置高斯窗标准差（秒），默认 0.08；0 表示不平滑位置 */
  posSigmaSec?: number;
  /** 机位竖直位置高斯窗标准差（秒），默认同 posSigmaSec */
  posZSigmaSec?: number;
  /** 视线方向与看距高斯窗标准差（秒），默认 0.09；0 表示不平滑视线 */
  dirSigmaSec?: number;
  /** 对数焦距高斯窗标准差（秒），默认 0.08；0 表示不平滑焦距 */
  lensSigmaSec?: number;
  /** roll 滚转高斯窗标准差（秒），默认同 dirSigmaSec */
  rollSigmaSec?: number;
  /** 对称采样点数（默认 13） */
  samples?: number;
  minSec?: number;
  maxSec?: number;
  boundary?: 'extrapolate' | 'clamp';
};

type CamParts = { pos: V3; dir: V3; dist: number; logLens: number; roll: number; hasRoll: boolean };
const decomposeCam = (c: Cam): CamParts => {
  const dx = c.tgt[0] - c.pos[0];
  const dy = c.tgt[1] - c.pos[1];
  const dz = c.tgt[2] - c.pos[2];
  const dist = Math.hypot(dx, dy, dz) || 1;
  return {
    pos: c.pos,
    dir: [dx / dist, dy / dist, dz / dist],
    dist,
    logLens: Math.log(c.lens),
    roll: c.roll ?? 0,
    hasRoll: c.roll !== undefined,
  };
};
const reflectCamParts = (b: CamParts, m: CamParts): CamParts => ({
  pos: reflectV3(b.pos, m.pos),
  dir: reflectDir(b.dir, m.dir),
  dist: Math.max(0.05, reflectScalar(b.dist, m.dist)),
  logLens: reflectScalar(b.logLens, m.logLens),
  roll: reflectScalar(b.roll, m.roll),
  hasRoll: b.hasRoll || m.hasRoll,
});

/**
 * 确定性机位曲线平滑器：分别对位置（可分 XY/Z）、视线单位方向（球面加权）、看距、对数焦距与 roll 做高斯低通平滑。
 * 在 [minSec, maxSec] 内采用线性/大圆趋势外推边界，既能抹平折角、急刹和步频颠簸，又不拖慢高速跟拍、不歪曲镜首尾构图。
 */
export const smoothCam = (camFn: (t: number) => Cam, t: number, options: SmoothCamOptions = {}): Cam => {
  const posSigma = capSigmaToSpan(options.posSigmaSec ?? 0.08, options.minSec, options.maxSec);
  const posZSigma = capSigmaToSpan(options.posZSigmaSec ?? options.posSigmaSec ?? 0.08, options.minSec, options.maxSec);
  const dirSigma = capSigmaToSpan(options.dirSigmaSec ?? 0.09, options.minSec, options.maxSec);
  const lensSigma = capSigmaToSpan(options.lensSigmaSec ?? 0.08, options.minSec, options.maxSec);
  const rollSigma = capSigmaToSpan(options.rollSigmaSec ?? options.dirSigmaSec ?? 0.09, options.minSec, options.maxSec);
  if (posSigma <= 0 && posZSigma <= 0 && dirSigma <= 0 && lensSigma <= 0 && rollSigma <= 0) return camFn(t);

  const boundary = options.boundary ?? 'extrapolate';
  const maxSigma = Math.max(posSigma, posZSigma, dirSigma, lensSigma, rollSigma);
  const radius = maxSigma * 2.6;
  const half = kernelHalfSteps(radius, options.samples ?? 13) + 1;

  // 在最大半径内统一采样一次，再按各通道各自的 sigma 加权，避免重复求值 camFn
  const sampleParts = (s: number) => sampleWithBoundary((x) => decomposeCam(camFn(x)), s, options.minSec, options.maxSec, boundary, reflectCamParts);
  const center = sampleParts(t);
  const pts: { dt: number; p: CamParts }[] = [];
  for (let i = -half; i <= half; i++) {
    const frac = i / half;
    if (Math.abs(frac) >= 1) continue; // 余弦收尾权重为 0，省去无用采样
    const dt = frac * radius;
    pts.push({ dt, p: i === 0 ? center : sampleParts(t + dt) });
  }

  const weightFor = (dt: number, sigma: number) => {
    if (sigma <= 0) return dt === 0 ? 1 : 0;
    const r = sigma * 2.6;
    if (Math.abs(dt) >= r) return 0;
    return Math.exp(-0.5 * (dt / sigma) ** 2) * 0.5 * (1 + Math.cos((Math.PI * dt) / r));
  };

  let px = 0;
  let py = 0;
  let pz = 0;
  let wPos = 0;
  let wPosZ = 0;
  let dx = 0;
  let dy = 0;
  let dz = 0;
  let dist = 0;
  let wDir = 0;
  let logLens = 0;
  let wLens = 0;
  let roll = 0;
  let wRoll = 0;
  let hasRoll = center.hasRoll;

  for (const { dt, p } of pts) {
    if (p.hasRoll) hasRoll = true;
    const wp = weightFor(dt, posSigma);
    if (wp > 0) {
      px += wp * p.pos[0];
      py += wp * p.pos[1];
      wPos += wp;
    }
    const wz = weightFor(dt, posZSigma);
    if (wz > 0) {
      pz += wz * p.pos[2];
      wPosZ += wz;
    }
    const wd = weightFor(dt, dirSigma);
    if (wd > 0) {
      dx += wd * p.dir[0];
      dy += wd * p.dir[1];
      dz += wd * p.dir[2];
      dist += wd * p.dist;
      wDir += wd;
    }
    const wl = weightFor(dt, lensSigma);
    if (wl > 0) {
      logLens += wl * p.logLens;
      wLens += wl;
    }
    const wr = weightFor(dt, rollSigma);
    if (wr > 0) {
      roll += wr * p.roll;
      wRoll += wr;
    }
  }

  const pos: V3 = [
    wPos > 0 ? px / wPos : center.pos[0],
    wPos > 0 ? py / wPos : center.pos[1],
    wPosZ > 0 ? pz / wPosZ : center.pos[2],
  ];
  const dirLen = wDir > 0 ? Math.hypot(dx, dy, dz) : 0;
  const dir: V3 = dirLen > 1e-9 ? [dx / dirLen, dy / dirLen, dz / dirLen] : center.dir;
  const finalDist = wDir > 0 ? dist / wDir : center.dist;
  const tgt: V3 = [pos[0] + dir[0] * finalDist, pos[1] + dir[1] * finalDist, pos[2] + dir[2] * finalDist];
  const lens = Math.exp(wLens > 0 ? logLens / wLens : center.logLens);
  const out: Cam = { pos, tgt, lens };
  if (hasRoll) out.roll = wRoll > 0 ? roll / wRoll : center.roll;
  return out;
};

export type SmoothSplineOptions = {
  /** 起点速度：moving（带相邻段速度进）| stop（默认，从静止缓启） */
  startMode?: 'moving' | 'stop';
  /** 终点速度：moving（带速度出）| stop（默认，缓收到静止） */
  endMode?: 'moving' | 'stop';
  /** 切线求法：monotone（默认，Fritsch-Carlson 保形单调切线，杜绝关键点间过冲反摆）| catmull */
  tangentMode?: 'monotone' | 'catmull';
};

// 单调保形三次埃尔米特切线（Fritsch-Carlson）：相邻段异号处切线归零、同号处按调和加权并限幅，保证单调区间零过冲
const monotoneTangents = (ts: readonly number[], ys: readonly number[], startStop: boolean, endStop: boolean): number[] => {
  const n = ts.length;
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i++) secants.push((ys[i + 1]! - ys[i]!) / (ts[i + 1]! - ts[i]!));
  const m = new Array<number>(n).fill(0);
  m[0] = startStop ? 0 : secants[0]!;
  m[n - 1] = endStop ? 0 : secants[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const d0 = secants[i - 1]!;
    const d1 = secants[i]!;
    if (d0 * d1 <= 0) {
      m[i] = 0;
    } else {
      const h0 = ts[i]! - ts[i - 1]!;
      const h1 = ts[i + 1]! - ts[i]!;
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      m[i] = (w0 + w1) / (w0 / d0 + w1 / d1);
    }
  }
  return m;
};

const catmullTangents = (ts: readonly number[], ys: readonly number[], startStop: boolean, endStop: boolean): number[] => {
  const n = ts.length;
  const m = new Array<number>(n).fill(0);
  m[0] = startStop ? 0 : (ys[1]! - ys[0]!) / (ts[1]! - ts[0]!);
  m[n - 1] = endStop ? 0 : (ys[n - 1]! - ys[n - 2]!) / (ts[n - 1]! - ts[n - 2]!);
  for (let i = 1; i < n - 1; i++) {
    const ha = ts[i]! - ts[i - 1]!;
    const hb = ts[i + 1]! - ts[i]!;
    m[i] = (((ys[i]! - ys[i - 1]!) / ha) * hb + ((ys[i + 1]! - ys[i]!) / hb) * ha) / (ha + hb);
  }
  return m;
};

/**
 * 保形速度连续机位样条（C1 连续 + 可选 Fritsch-Carlson 零过冲）：
 * 适合多段 dolly / 长镜头运镜拼接；经过每一个关键机位，关键点处速度连续无折角，且不会在不等间隔关键点间凭空来回摆动。
 */
export const smoothRigSpline = (keyframes: readonly SplineKey[], time: number, options: SmoothSplineOptions = {}): Cam => {
  const n = keyframes.length;
  if (!n) throw new Error('机位样条至少要一个关键机位');
  if (n === 1 || time <= keyframes[0]![0]) return keyframes[0]![1];
  if (time >= keyframes[n - 1]![0]) return keyframes[n - 1]![1];
  let i = 0;
  while (i + 2 < n && time >= keyframes[i + 1]![0]) i++;

  const ts = keyframes.map(([tk]) => tk);
  const vecs = keyframes.map(([, c]) => [...c.pos, ...c.tgt, Math.log(c.lens), c.roll ?? 0]);
  const startStop = (options.startMode ?? 'stop') === 'stop';
  const endStop = (options.endMode ?? 'stop') === 'stop';
  const tangentFn = (options.tangentMode ?? 'monotone') === 'monotone' ? monotoneTangents : catmullTangents;

  const h = ts[i + 1]! - ts[i]!;
  const s = (time - ts[i]!) / h;
  const v = new Array<number>(8);
  for (let j = 0; j < 8; j++) {
    const ys = vecs.map((row) => row[j]!);
    const ms = tangentFn(ts, ys, startStop, endStop);
    v[j] = hermite(ys[i]!, ms[i]! * h, ys[i + 1]!, ms[i + 1]! * h, s);
  }
  const c: Cam = { pos: [v[0]!, v[1]!, v[2]!], tgt: [v[3]!, v[4]!, v[5]!], lens: Math.exp(v[6]!) };
  if (keyframes.some(([, k]) => k.roll !== undefined)) c.roll = v[7]!;
  return c;
};
