// 风矢（纯模块）：黄叛弓前机械动力鼓风机推箭的整个过程，拆成几拍：起转（转速一路往上、扇叶糊成盘）→ 吸气（身后、两侧的气和尘往风扇里收）→ 出风口一圈压缩光环 →
//   放箭（出风口炸出一锥气流线、一圈光环和冲击扭曲）→ 箭飞（自转、螺旋风痕、细长发光尾迹、比箭快的风从身边超过去、路上的尘土和幽匿粒子被吹开、贴地时一路溅金色火花）→ 打中（只给事件）。
// 为什么：用户 12-02「那个鼓风机吹箭的特效也很敷衍」；第一版气流快放 880 倍、每帧换一批，画面一跳一跳。这里每颗粒子都是「种子 + 出生时刻」的纯函数，相邻帧连续，不快放。
// 旧古城的道理照留（用户 10-10）：风必须比箭快——气流线、风套的速度都是箭速 × windFactor（默认 2.2）。鼓风机边长默认 0.3 格（用户 10-06「和手臂大小差不多」）。
// 输出：GlowItem（光片.tsx 画）、软烟方片、冲击扭曲（Shock、ShockTube）、动态光（FxLight）、打中事件。画在 风矢.tsx。
// 吸气不再用机械动力气流的原版贴图（8 像素的方块斑点，近景里一颗颗像素块），改成细的光线和尘点。
// 坐标：场景坐标（Z 朝上，格）；时间：剧情秒（慢放只缩钟，粒子跟着慢）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp, smoothstep } from '../../engine/core/数学.ts';
import { hash2 } from '../../engine/core/噪声.ts';
import type { FxLight } from './动态光.tsx';
import { START_EPS, type Shock, type ShockTube } from './冲击扭曲状态.ts';
import { hexRgb, type GlowItem, type Rgb } from './命中火花状态.ts';
import { homingVec as v, type ImpactEvent } from './追踪弹道.ts';

export type WindArrowOptions = {
  /** 拉满弓时箭尖（场景坐标）：鼓风机就在它前面 */
  tip: V3;
  /** 射向（不必是单位向量）；给了 hitAt 时按 tip → hitAt 算 */
  dir?: V3;
  /** 打中点：给了就飞到这里（打中事件的位置、时刻按它算） */
  hitAt?: V3;
  /** 不给 hitAt 时飞多远（格），默认 400 */
  range?: number;
  /** 起转（秒） */
  spinStart: number;
  /** 放箭（秒） */
  release: number;
  /** 箭速（格/秒），默认 300 */
  arrowSpeed?: number;
  /** 风速 / 箭速，默认 2.2 */
  windFactor?: number;
  /** 鼓风机边长（格），默认 0.3 */
  fanSize?: number;
  /** 箭自转（度/秒），默认 1260（60 帧时一帧 21°，四片箭羽看得出往一个方向转） */
  arrowSpinDegPerSec?: number;
  /** 地面高度（场景 z）：箭离地 2 格以内时一路溅火花、扬尘 */
  groundZ?: number;
  /** 沿路撒尘土、幽匿粒子的那一截（离放箭点的距离，格），不给不撒 */
  dustSpan?: readonly [number, number];
  /** 贴地火花只算这一截（离放箭点的距离），默认整条 */
  sparkSpan?: readonly [number, number];
  /** 画不画飞行那一截（螺旋风痕、尾迹、风套、贴地火花扬尘、沿路粒子、箭身的光、空气管子），默认画。
   *  箭由别处画、路线按直线算不准（半路被刀弹开）时关掉：只画到放箭的气流锥、风柱为止 */
  flight?: boolean;
  /** 沿路被风压掀起来的面（房顶、洞顶）：箭过的那一刻那一点扬一团灰，幽匿块再崩几颗青亮点；不给不掀 */
  surfaceDust?: readonly WindSurfaceDust[];
  /** 贴地火花的量（倍数，默认 1）：擦一下就过的那一截给大一点，一把火星才读得出 */
  sparkScale?: number;
  /** 起转到满速用几秒；不给按 (放箭 − 起转) × 0.75 算、夹在 0.2～0.9 */
  spinUpSec?: number;
  /** 化出来、散掉：起转那一刻一圈冷光环往外一闪，发光轮廓先亮、外壳跟着成形；放箭后收掉时再闪一圈。不给 = 照旧淡入淡出 */
  materialize?: boolean;
  /** 大吸气（见 WindGatherOptions）：不给只有贴着进风口的那一圈小气流 */
  gather?: WindGatherOptions;
  /** 蓄力：出风口压缩光环从放箭前几秒起（默认 0.42）、几圈（默认 3）、亮度倍数（默认 1）。不给照旧 */
  charge?: { sec?: number; rings?: number; gain?: number };
  seed?: number;
};

/**
 * 大吸气：几格外地上的灰、幽匿粒子和两侧的空气被卷起来，打着旋吸进进风口（6-风矢借道 蓄满那一镜）。
 * 只从地面和两侧来，不从人身后来、不绕着人转（用户 10-10「人身上怎么也全都是粒子效果 这个不对吧？」）：起点在风扇前后 ±50° 以外的扇区，
 * 进风口那一面朝着人，所以最后那一小段是从侧面拐进去的。
 */
export type WindGatherOptions = {
  /** 一秒卷起几颗（默认 200），按转速打折 */
  rate?: number;
  /** 放箭前几秒开始卷（默认 0.75），0.2 秒里涨满；放箭那一刻停 */
  lead?: number;
  /** 地面：几块水平的面（场景坐标 x、y 的矩形和面高 z）；地上那一路从这些面上卷起来，不给就只有两侧空气那一路 */
  floors?: readonly { min: readonly [number, number]; max: readonly [number, number]; z: number }[];
  /** 起点离风扇水平多远（格），默认 [1.2, 3] */
  reach?: readonly [number, number];
  /** 不从这里卷（人站的地方：脚底、水平半径） */
  avoid?: { at: V3; radius: number };
};

/** 沿路掀灰的一点：x 是箭飞到这一点正上方（正下方）时走过的距离（格），at 是那一面上的点（场景坐标），n 是面朝外的法线 */
export type WindSurfaceDust = { x: number; at: V3; n: V3; sculk?: boolean };

export type WindArrowPlan = {
  seed: number;
  /** 飞行方向（单位）和两根横轴（side 水平、up 尽量朝上），右手系 dir × side = up */
  dir: V3;
  side: V3;
  up: V3;
  fanSize: number;
  /** 鼓风机中心、出风口中心、进风口（背面）中心 */
  fanCenter: V3;
  outlet: V3;
  intake: V3;
  spinStart: number;
  release: number;
  /** 起转到满速用几秒 */
  spinUpSec: number;
  arrowSpeed: number;
  windSpeed: number;
  arrowSpinDegPerSec: number;
  /** 箭实体在放箭那一刻的位置（箭尖在它前面 0.225 格） */
  arrowStart: V3;
  /** 箭飞多远（实体位置走过的距离）、打中的时刻 */
  flightDist: number;
  hitSec: number;
  groundZ?: number;
  dustSpan?: readonly [number, number];
  sparkSpan?: readonly [number, number];
  flight: boolean;
  surfaceDust: readonly WindSurfaceDust[];
  sparkScale: number;
  materialize: boolean;
  gather?: { rate: number; lead: number; reach: readonly [number, number]; floors: NonNullable<WindGatherOptions['floors']>; avoid?: WindGatherOptions['avoid'] };
  /** 蓄力的长短、圈数、亮度（不给照旧：0.42 秒、3 圈、1 倍） */
  charge: { sec: number; rings: number; gain: number; custom: boolean };
};

/** 扇叶满速（度/秒）：一秒 40 圈，60 帧一帧 240°，早就糊成盘 */
export const FAN_MAX_DEG_PER_SEC = 14400;
const ARROW_TIP_AHEAD = 0.225;
const ARROW_TAIL_BEHIND = 0.675;

export const windArrowPlan = (o: WindArrowOptions): WindArrowPlan => {
  const seed = o.seed ?? 1;
  const dir = v.norm(o.hitAt ? v.sub(o.hitAt, o.tip) : (o.dir ?? [1, 0, 0]));
  const side = v.norm(v.cross(dir, [0, 0, 1]));
  const sideAxis: V3 = v.len(side) > 1e-6 ? side : [1, 0, 0];
  const up = v.norm(v.cross(sideAxis, dir));
  const fanSize = o.fanSize ?? 0.3;
  const fanCenter = v.add(o.tip, v.scale(dir, 0.04 + fanSize / 2));
  const arrowSpeed = o.arrowSpeed ?? 300;
  const arrowStart = v.sub(o.tip, v.scale(dir, ARROW_TIP_AHEAD));
  const flightDist = o.hitAt ? v.len(v.sub(o.hitAt, o.tip)) : (o.range ?? 400);
  return {
    seed,
    dir,
    side: sideAxis,
    up,
    fanSize,
    fanCenter,
    outlet: v.add(fanCenter, v.scale(dir, fanSize / 2)),
    intake: v.sub(fanCenter, v.scale(dir, fanSize / 2)),
    spinStart: o.spinStart,
    release: o.release,
    spinUpSec: o.spinUpSec ?? Math.min(0.9, Math.max(0.2, (o.release - o.spinStart) * 0.75)),
    arrowSpeed,
    windSpeed: arrowSpeed * (o.windFactor ?? 2.2),
    arrowSpinDegPerSec: o.arrowSpinDegPerSec ?? 1260,
    arrowStart,
    flightDist,
    hitSec: o.release + flightDist / arrowSpeed,
    groundZ: o.groundZ,
    dustSpan: o.dustSpan,
    sparkSpan: o.sparkSpan,
    flight: o.flight ?? true,
    surfaceDust: o.surfaceDust ?? [],
    sparkScale: o.sparkScale ?? 1,
    materialize: o.materialize ?? false,
    ...(o.gather ? { gather: { rate: o.gather.rate ?? 200, lead: o.gather.lead ?? 0.75, reach: o.gather.reach ?? [1.2, 3], floors: o.gather.floors ?? [], avoid: o.gather.avoid } } : {}),
    charge: { sec: o.charge?.sec ?? 0.42, rings: o.charge?.rings ?? 3, gain: o.charge?.gain ?? 1, custom: o.charge !== undefined },
  };
};

// ---------- 随机数、小工具 ----------
/** 种子、槽号、第几个量 → 0～1 */
const rnd = (seed: number, slot: number, ch: number) => hash2(seed * 7919 + ch, slot, ch);
const across = (p: WindArrowPlan, a: number, r: number): V3 => v.add(v.scale(p.side, r * Math.cos(a)), v.scale(p.up, r * Math.sin(a)));
const along = (p: WindArrowPlan, from: V3, d: number): V3 => v.add(from, v.scale(p.dir, d));
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** 风扇尺寸的倍数（默认 0.3 格 = 1） */
const fanScale = (p: WindArrowPlan) => p.fanSize / 0.3;

const AIR = hexRgb('#dff4ff');
const AIR_HOT = hexRgb('#f2fdff');
const RING = hexRgb('#bdeeff');
const TRAIL = hexRgb('#fff2cc');
const TRAIL_HALO = hexRgb('#ffc45a');
const SPARK_HOT = hexRgb('#fff2b8');
const SPARK_COOL = hexRgb('#ff8c2a');
const SPARK_GLOW = hexRgb('#ffc24a');
const SCULK = hexRgb('#3fe3ff');
const DUST = hexRgb('#9aa1aa');
const EDGE_GLOW = hexRgb('#b8f0ff');

// ---------- 风扇 ----------
export type WindFanState = {
  /** 显隐 0～1（化出、放箭后散掉） */
  visible: number;
  /** 转速占满速的比例 */
  speedFrac: number;
  /** 扇叶转过的角（度） */
  angleDeg: number;
  /** 1/60 秒里扇叶扫过的角（度，封顶 90 = 四片叶糊满一整圈）：画成糊开的盘 */
  blurDeg: number;
  /** 放箭前压缩蓄力 0～1 */
  charge: number;
  /** 放箭那一下的闪光 1 → 0 */
  flash: number;
  /** 化出来、散掉那一下发光轮廓多亮一层（0～1，materialize 才有） */
  forming: number;
  /** 外壳（实体那层）的显隐：materialize 时比发光轮廓晚成形、早散 */
  bodyVisible: number;
  /** 发光轮廓的棱画出几成（从每条棱的中点往两头长，散的时候往回缩）；不是 materialize 时总是 1 */
  build: number;
};

// 起转：easeInOutQuad 的积分（转角按解析式算，任意一帧单独算都一样）
const spinIntegral = (u: number) => (u <= 0 ? 0 : u < 0.5 ? (2 / 3) * u ** 3 : u <= 1 ? u - 0.5 + (2 / 3) * (1 - u) ** 3 : 0.5 + (u - 1));
const speedFracAt = (p: WindArrowPlan, sec: number) => {
  const u = clamp01((sec - p.spinStart) / p.spinUpSec);
  return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
};

/** materialize（相对起转、放箭的秒）：起转那一刻一圈冷光环往外闪（ring），发光轮廓的棱 0.12 秒里长齐、亮一下 0.3 秒落回常亮，外壳 0.05～0.17 秒成形；
 *  放箭后外壳 0.05～0.2 秒淡掉，轮廓 0.12～0.36 秒往中点缩、先亮一下再没 */
const FORM = { ring: 0.18, outline: 0.12, glow: 0.3, body: [0.05, 0.17] as const };
const DISSOLVE = { body: [0.05, 0.2] as const, outline: [0.12, 0.36] as const };
export const windFanAt = (p: WindArrowPlan, sec: number): WindFanState => {
  const speedFrac = speedFracAt(p, sec);
  const u = (sec - p.spinStart) / p.spinUpSec;
  const angleDeg = FAN_MAX_DEG_PER_SEC * p.spinUpSec * spinIntegral(u);
  const charge = sec < p.release ? smoothstep(p.release - p.charge.sec, p.release, sec) : 0;
  const tau = sec - p.release;
  const flash = tau >= -START_EPS && tau < 0.12 ? (1 - Math.max(0, tau) / 0.12) ** 1.5 : 0;
  const blurDeg = Math.min(90, (FAN_MAX_DEG_PER_SEC * speedFrac) / 60);
  if (!p.materialize) {
    const visible = smoothstep(p.spinStart - 0.05, p.spinStart + 0.15, sec) * (1 - smoothstep(p.release + 0.2, p.release + 0.55, sec));
    return { visible, speedFrac, angleDeg, blurDeg, charge, flash, forming: 0, bodyVisible: visible, build: 1 };
  }
  const since = sec - p.spinStart;
  const gone = smoothstep(p.release + DISSOLVE.outline[0], p.release + DISSOLVE.outline[1], sec);
  const visible = smoothstep(p.spinStart - 0.01, p.spinStart + 0.04, sec) * (1 - gone);
  const bodyVisible = smoothstep(p.spinStart + FORM.body[0], p.spinStart + FORM.body[1], sec) * (1 - smoothstep(p.release + DISSOLVE.body[0], p.release + DISSOLVE.body[1], sec));
  const build = smoothstep(p.spinStart, p.spinStart + FORM.outline, sec) * (1 - gone);
  // 散的那一下轮廓先亮到头（前三成）再跟着缩没
  const out = clamp01((tau - DISSOLVE.outline[0]) / (DISSOLVE.outline[1] - DISSOLVE.outline[0]));
  const forming = since < 0 ? 0 : Math.max(1 - clamp01(since / FORM.glow), tau < DISSOLVE.outline[0] ? 0 : out < 0.3 ? out / 0.3 : 1 - (out - 0.3) / 0.7);
  return { visible, speedFrac, angleDeg, blurDeg, charge, flash, forming, bodyVisible, build };
};

// ---------- 箭 ----------
/** 飞着的箭（实体位置、方向、自转角）；放箭前（箭搭在弓上，弓的贴图自己画）和打中以后给 undefined */
export const windArrowAt = (p: WindArrowPlan, sec: number): { p: V3; dir: V3; spin: number } | undefined => {
  if (sec < p.release || sec >= p.hitSec) return undefined;
  const tau = sec - p.release;
  return { p: along(p, p.arrowStart, p.arrowSpeed * tau), dir: p.dir, spin: p.arrowSpinDegPerSec * tau };
};

/** 打中事件：交给打击反馈那一路 */
export const windArrowImpact = (p: WindArrowPlan): ImpactEvent => ({ at: along(p, p.arrowStart, p.flightDist + ARROW_TIP_AHEAD), sec: p.hitSec, dir: p.dir, speed: p.arrowSpeed });

/** 箭实体这一刻走了多远（放箭前 0，打中后停在 flightDist） */
const arrowDist = (p: WindArrowPlan, sec: number) => Math.min(p.flightDist, Math.max(0, (sec - p.release) * p.arrowSpeed));

// ---------- 光片 ----------
/** 折线的一段：两头各往里缩 0.54 个半宽。光片两头是圆的，首尾相接的地方两个圆头叠成一颗亮珠；缩这么多两头刚好接平 */
export const insetSegment = (a: V3, b: V3, w: number): [V3, V3] => {
  const d = v.sub(b, a);
  const len = v.len(d);
  if (len < 1e-9) return [a, b];
  const k = Math.min(0.54 * w, 0.45 * len) / len;
  return [v.add(a, v.scale(d, k)), v.sub(b, v.scale(d, k))];
};
const chainItem = (a: V3, b: V3, w: number, color: Rgb, alpha: number, hot: number): GlowItem => {
  const [a2, b2] = insetSegment(a, b, w);
  return { a: a2, b: b2, w, color, alpha, hot };
};

/** 一圈光环（垂直于 dir 的平面上，分 segments 段亮线拼起来：斜着看是椭圆） */
export const ringGlows = (p: WindArrowPlan, center: V3, radius: number, width: number, color: Rgb, alpha: number, hot = 0.4, segments = 40): GlowItem[] => {
  if (alpha <= 0.002 || radius <= 0) return [];
  const out: GlowItem[] = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    out.push(chainItem(v.add(center, across(p, a0, radius)), v.add(center, across(p, a1, radius)), width, color, alpha, hot));
  }
  return out;
};

// 吸气：身后、两侧的空气和尘绕着轴打旋往进风口收，一股股流线，越近越快、越转越紧。
// 每股按种子和出生时刻定一条螺旋路线（半径收拢、转角越收越快、轴向往进风口那一面靠），画成路线上刚走过的那一截折线：头亮尾淡，读得出在往里旋。
// 第三版第一轮是 480 颗/秒、各画 0.03 秒的直线段，四面八方往里戳，近景里像一场斜雨、胶片划痕（看片甲 12-03）；这里一秒 150 股、各走 0.4～0.6 秒
const INTAKE_RATE = 150;
const INTAKE_SEGS = 7;
/** 一股画出刚走过的多少路线（按一生的几成算，约 0.12～0.18 秒） */
const INTAKE_TRAIL = 0.3;
const intakeLife = (seed: number, k: number) => lerp(0.4, 0.6, rnd(seed, k, 3));
/** 第 k 股走到一生的 u（0～1）那一点：起点在进风口身后、两侧 0.35～0.8 个风扇宽，半径按 q = u^1.6 收到 0.02、轴向贴到进风口，转角多转 1.6～2.6 弧度（越近越快） */
const intakePos = (p: WindArrowPlan, k: number, u: number): V3 => {
  const s = fanScale(p);
  const theta = (lerp(45, 95, rnd(p.seed, k, 4)) * Math.PI) / 180; // 离「正后方」的角
  const phi = rnd(p.seed, k, 5) * Math.PI * 2;
  const r0 = s * lerp(0.35, 0.8, rnd(p.seed, k, 6) ** 0.8);
  const q = Math.min(1, Math.max(0, u)) ** 1.6;
  const radial = lerp(Math.sin(theta) * r0, 0.02 * s, q);
  const axial = -Math.cos(theta) * r0 * (1 - q) ** 1.3 - 0.015 * s * q;
  const swirl = lerp(1.6, 2.6, rnd(p.seed, k, 7)) * q ** 1.2;
  return v.add(v.add(p.intake, v.scale(p.dir, axial)), across(p, phi + swirl, radial));
};
type IntakeMote = { p: V3; q: number; x: number; k: number };
const intakeMotes = (p: WindArrowPlan, sec: number): IntakeMote[] => {
  const t0 = p.spinStart + 0.08;
  const t1 = Math.min(sec, p.release + 0.05);
  if (t1 <= t0) return [];
  const out: IntakeMote[] = [];
  const k0 = Math.max(0, Math.floor((sec - 0.61 - t0) * INTAKE_RATE) - 1);
  const k1 = Math.ceil((t1 - t0) * INTAKE_RATE);
  for (let k = k0; k <= k1; k++) {
    const born = t0 + (k + rnd(p.seed, k, 1)) / INTAKE_RATE;
    if (born > t1) continue;
    if (rnd(p.seed, k, 2) > speedFracAt(p, born) ** 0.7) continue;
    const life = intakeLife(p.seed, k);
    const x = (sec - born) / life;
    if (x < 0 || x >= 1) continue;
    out.push({ p: intakePos(p, k, x), q: x ** 1.6, x, k });
  }
  return out;
};
const intakeGlows = (p: WindArrowPlan, sec: number, vis: number): GlowItem[] => {
  const s = fanScale(p);
  const out: GlowItem[] = [];
  for (const m of intakeMotes(p, sec)) {
    const fade = smoothstep(0, 0.14, m.x) * (1 - smoothstep(0.8, 1, m.x)) * vis;
    if (fade <= 0.002) continue;
    const kind = rnd(p.seed, m.k, 9);
    const bright = lerp(0.55, 1, rnd(p.seed, m.k, 8));
    // 一成多是灰尘、幽匿粒子：一颗小亮点带一小截尾
    const dust = kind < 0.16;
    const from = Math.max(0, m.x - (dust ? 0.4 : 1) * INTAKE_TRAIL);
    let prev = intakePos(p, m.k, from);
    for (let i = 1; i <= INTAKE_SEGS; i++) {
      const u = lerp(from, m.x, i / INTAKE_SEGS);
      const pt = intakePos(p, m.k, u);
      const head = i / INTAKE_SEGS;
      out.push(chainItem(prev, pt, (dust ? 0.004 : 0.0035 * (0.5 + 0.7 * head)) * s, dust ? (kind < 0.06 ? SCULK : DUST) : AIR, (dust ? 0.5 : 0.34) * bright * fade * head ** 1.4, 0.25));
      prev = pt;
    }
    if (dust) out.push({ a: m.p, w: 0.007 * s, color: kind < 0.06 ? SCULK : AIR_HOT, alpha: 0.6 * bright * fade, hot: 0.4 });
  }
  return out;
};

// 压缩：放箭前 0.42 秒起，三圈光环从比出风口略小缩到三分之一、越缩越亮，出风口中心一团光越来越亮
const chargeGlows = (p: WindArrowPlan, sec: number, fan: WindFanState): GlowItem[] => {
  if (fan.charge <= 0) return [];
  if (p.charge.custom) return chargeGlowsLong(p, sec, fan);
  const s = fanScale(p);
  const mouth = along(p, p.outlet, 0.015 * s);
  const out: GlowItem[] = [];
  for (let j = 0; j < 3; j++) {
    const tj = p.release - 0.38 + 0.1 * j;
    const x = (sec - tj) / 0.27;
    if (x < 0 || x >= 1) continue;
    const r = lerp(0.26, 0.11, easeInQuad(x)) * s;
    const alpha = 0.85 * smoothstep(0, 0.3, x) * (1 - smoothstep(0.82, 1, x)) * (0.45 + 0.55 * x) * fan.visible;
    out.push(...ringGlows(p, mouth, r, 0.0055 * s * (1 + x), RING, alpha, 0.5));
  }
  const c = fan.charge;
  out.push({ a: mouth, w: lerp(0.012, 0.035, c * c) * s, color: RING, alpha: 0.7 * c ** 1.5 * fan.visible, hot: 0.6, bias: 0.05 });
  out.push({ a: mouth, w: 0.16 * s, color: RING, alpha: 0.2 * c * c * fan.visible, hot: 0, bias: 0.05 });
  // 往出风口里钻的小亮点：沿光环往里旋
  for (let i = 0; i < 12; i++) {
    const born = p.release - 0.4 + 0.4 * rnd(p.seed, 900 + i, 1);
    const x = (sec - born) / 0.18;
    if (x < 0 || x >= 1) continue;
    const a = rnd(p.seed, 900 + i, 2) * Math.PI * 2 + 5 * x * x;
    const r = lerp(0.26, 0.05, easeInQuad(x)) * s;
    const back = lerp(0.26, 0.05, easeInQuad(Math.max(0, x - 0.18))) * s;
    out.push({ a: v.add(mouth, across(p, a - 0.5, back)), b: v.add(mouth, across(p, a, r)), w: 0.004 * s, color: AIR_HOT, alpha: 0.7 * smoothstep(0, 0.2, x) * (1 - x) * fan.visible, hot: 0.6 });
  }
  return out;
};

// 蓄力给了 charge 时（6-风矢借道 蓄满一镜 0.45 秒，三圈撑不满）：圈数、时长、亮度照给的，一圈接一圈从出风口外沿缩进去，后面的圈更亮；
//   中心那团光、往里钻的小亮点跟着放大
const CHARGE_RING_SEC = 0.3;
const chargeGlowsLong = (p: WindArrowPlan, sec: number, fan: WindFanState): GlowItem[] => {
  const s = fanScale(p);
  const { sec: span, rings, gain } = p.charge;
  const mouth = along(p, p.outlet, 0.015 * s);
  const out: GlowItem[] = [];
  const first = p.release - span + 0.03;
  const last = p.release - CHARGE_RING_SEC + 0.05;
  for (let j = 0; j < rings; j++) {
    const tj = rings > 1 ? lerp(first, last, j / (rings - 1)) : last;
    const x = (sec - tj) / CHARGE_RING_SEC;
    if (x < 0 || x >= 1) continue;
    const late = rings > 1 ? j / (rings - 1) : 1;
    const r = lerp(0.3, 0.1, easeInQuad(x)) * s;
    const alpha = Math.min(1, 0.85 * gain * (0.6 + 0.4 * late)) * smoothstep(0, 0.25, x) * (1 - smoothstep(0.85, 1, x)) * (0.45 + 0.55 * x) * fan.visible;
    out.push(...ringGlows(p, mouth, r, 0.006 * s * (1 + 1.2 * x), RING, alpha, 0.55));
  }
  const c = fan.charge;
  out.push({ a: mouth, w: lerp(0.014, 0.045, c * c) * s, color: RING, alpha: Math.min(1, 0.7 * gain * c ** 1.5) * fan.visible, hot: 0.6, bias: 0.05 });
  out.push({ a: mouth, w: 0.2 * s, color: RING, alpha: Math.min(0.6, 0.22 * gain * c * c) * fan.visible, hot: 0, bias: 0.05 });
  const motes = Math.round((12 * span * gain) / 0.42);
  for (let i = 0; i < motes; i++) {
    const born = p.release - span + span * rnd(p.seed, 900 + i, 1);
    const x = (sec - born) / 0.18;
    if (x < 0 || x >= 1) continue;
    const a = rnd(p.seed, 900 + i, 2) * Math.PI * 2 + 5 * x * x;
    const r = lerp(0.3, 0.05, easeInQuad(x)) * s;
    const back = lerp(0.3, 0.05, easeInQuad(Math.max(0, x - 0.18))) * s;
    out.push({ a: v.add(mouth, across(p, a - 0.5, back)), b: v.add(mouth, across(p, a, r)), w: 0.0045 * s, color: AIR_HOT, alpha: 0.75 * smoothstep(0, 0.2, x) * (1 - x) * fan.visible, hot: 0.6 });
  }
  return out;
};

// 大吸气（gather，可选）：几格外地上的灰、幽匿粒子和两侧的空气卷进进风口（见 WindGatherOptions）。
// 每颗按种子定起点、出生时刻定什么时候走：前一半先顺着风扇轴挪到进风口那一面（地上的贴着面滑、两侧的从前侧往回绕），后一半在那一面上往上拐着收进去，
//   所以快到风扇时都在风扇和人之间那一薄层里，不从人身后、脚底下绕
const GATHER_SEGS = 8;
const GATHER_TRAIL = 0.28;
/** 地上那一路起点离风扇轴（水平）至少偏开多少度：太靠前、太靠后（人站的那边）的不要 */
const GATHER_SECTOR_COS = Math.cos((50 * Math.PI) / 180);
type GatherSeed = { k: number; born: number; life: number; floor: boolean; a0: number; rho0: number; phi0: number; turn: number; kind: number; bright: number };
const gatherSeed = (p: WindArrowPlan, k: number, born: number): GatherSeed | undefined => {
  const g = p.gather!;
  const slot = 20000 + k;
  const floor = g.floors.length > 0 && rnd(p.seed, slot, 10) < 0.7;
  const axLen = Math.hypot(p.dir[0], p.dir[1]) || 1;
  const ax = [p.dir[0] / axLen, p.dir[1] / axLen] as const;
  let start: V3 | undefined;
  for (let i = 0; i < 6 && !start; i++) {
    const ch = 11 + 3 * i;
    if (floor) {
      const f = g.floors[Math.min(g.floors.length - 1, Math.floor(rnd(p.seed, slot, ch) * g.floors.length))]!;
      const x = lerp(f.min[0], f.max[0], rnd(p.seed, slot, ch + 1));
      const y = lerp(f.min[1], f.max[1], rnd(p.seed, slot, ch + 2));
      const hx = x - p.fanCenter[0];
      const hy = y - p.fanCenter[1];
      const hd = Math.hypot(hx, hy);
      if (hd < g.reach[0] || hd > g.reach[1] || Math.abs(hx * ax[0] + hy * ax[1]) > GATHER_SECTOR_COS * hd) continue;
      if (g.avoid && Math.hypot(x - g.avoid.at[0], y - g.avoid.at[1]) < g.avoid.radius) continue;
      start = [x, y, f.z + 0.03];
    } else {
      // 两侧：风扇左右各 ±34°，进风口前面 0.1～0.6 格
      const phi = (rnd(p.seed, slot, ch) < 0.5 ? 0 : Math.PI) + (rnd(p.seed, slot, ch + 1) - 0.5) * 1.2;
      const rho = lerp(g.reach[0], g.reach[1], rnd(p.seed, slot, ch + 2));
      start = v.add(along(p, p.intake, lerp(0.1, 0.6, rnd(p.seed, slot, 30))), across(p, phi, rho));
    }
  }
  if (!start) return undefined;
  const rel = v.sub(start, p.intake);
  const a0 = v.dot(rel, p.dir);
  const radial = v.sub(rel, v.scale(p.dir, a0));
  const phi0 = Math.atan2(v.dot(radial, p.up), v.dot(radial, p.side));
  // 左右两边各朝自己那边往上拐着收进去：同一个方向打旋的话有一边是往下绕，绕到风扇底下、正好从他腿前面过
  const sign = Math.cos(phi0) >= 0 ? 1 : -1;
  return { k, born, life: lerp(0.5, 0.75, rnd(p.seed, slot, 3)), floor, a0, rho0: v.len(radial), phi0, turn: sign * (floor ? lerp(0.6, 1.2, rnd(p.seed, slot, 4)) : lerp(1.0, 1.8, rnd(p.seed, slot, 4))), kind: rnd(p.seed, slot, 5), bright: lerp(0.55, 1, rnd(p.seed, slot, 6)) };
};
const gatherPos = (p: WindArrowPlan, m: GatherSeed, u: number): V3 => {
  const s = fanScale(p);
  const ua = smoothstep(0, 0.5, u);
  const ur = smoothstep(0.15, 1, u) ** 1.3;
  const axial = lerp(m.a0, -0.05 * s, ua);
  return v.add(along(p, p.intake, axial), across(p, m.phi0 + m.turn * ur ** 1.2, lerp(m.rho0, 0.02 * s, ur)));
};
const gatherNow = (p: WindArrowPlan, sec: number): { m: GatherSeed; x: number; fade: number }[] => {
  const g = p.gather;
  if (!g) return [];
  const t0 = p.release - g.lead;
  const t1 = Math.min(sec, p.release - 0.02);
  if (t1 <= t0 || sec > p.release + 0.05) return [];
  const out: { m: GatherSeed; x: number; fade: number }[] = [];
  const k0 = Math.max(0, Math.floor((sec - 0.76 - t0) * g.rate) - 1);
  const k1 = Math.ceil((t1 - t0) * g.rate);
  // 放箭那一刻还在路上的被风顶散：0.05 秒里淡掉
  const blown = 1 - smoothstep(p.release, p.release + 0.05, sec);
  for (let k = k0; k <= k1; k++) {
    const born = t0 + (k + rnd(p.seed, 20000 + k, 1)) / g.rate;
    if (born > t1) continue;
    if (rnd(p.seed, 20000 + k, 2) > smoothstep(t0, t0 + 0.2, born) * speedFracAt(p, born) ** 0.7) continue;
    const m = gatherSeed(p, k, born);
    if (!m) continue;
    const x = (sec - born) / m.life;
    if (x < 0 || x >= 1) continue;
    out.push({ m, x, fade: smoothstep(0, 0.12, x) * (1 - smoothstep(0.85, 1, x)) * blown });
  }
  return out;
};
// 地上那一路三成是幽匿粒子（青亮点带一小截尾）、其余是灰（软烟，见 gatherPuffs，这里只给一道淡尾）；两侧那一路四成幽匿粒子、其余是气流线。
//   粗细按两三米外看定的（「蓄满」机位离风扇 3 米）：贴着进风口那一圈小气流是给 1 米内特写的，细到这里只剩一像素
const gatherKind = (m: GatherSeed) => (m.kind < (m.floor ? 0.3 : 0.4) ? 'sculk' : m.floor ? 'dust' : 'air');
const gatherGlows = (p: WindArrowPlan, sec: number, vis: number): GlowItem[] => {
  const s = fanScale(p);
  const out: GlowItem[] = [];
  for (const { m, x, fade: f0 } of gatherNow(p, sec)) {
    const fade = f0 * vis;
    if (fade <= 0.002) continue;
    const kind = gatherKind(m);
    const from = Math.max(0, x - (kind === 'air' ? 0.7 : 0.4) * GATHER_TRAIL);
    let prev = gatherPos(p, m, from);
    for (let i = 1; i <= GATHER_SEGS; i++) {
      const u = lerp(from, x, i / GATHER_SEGS);
      const pt = gatherPos(p, m, u);
      const head = i / GATHER_SEGS;
      const w = kind === 'air' ? 0.009 * (0.5 + 0.7 * head) : kind === 'sculk' ? 0.007 : 0.008;
      out.push(chainItem(prev, pt, w * s, kind === 'sculk' ? SCULK : kind === 'air' ? AIR : DUST, (kind === 'air' ? 0.32 : kind === 'sculk' ? 0.6 : 0.25) * m.bright * fade * head ** 1.4, 0.25));
      prev = pt;
    }
    if (kind === 'sculk') out.push({ a: prev, w: 0.035 * s, color: SCULK, alpha: 0.85 * m.bright * fade, hot: 0.6 });
  }
  return out;
};
const gatherPuffs = (p: WindArrowPlan, sec: number): SoftPuff[] =>
  gatherNow(p, sec)
    .filter(({ m }) => gatherKind(m) === 'dust')
    // 越靠近风扇越被出风口那团冷光照亮
    .map(({ m, x, fade }) => ({ p: gatherPos(p, m, x), half: lerp(0.04, 0.08, m.bright) * fanScale(p) * (1 - 0.5 * x), alpha: 0.6 * fade, color: mixRgb(DUST, AIR, 0.7 * x * x) }));

// 化出来、散掉（materialize）：起转那一刻风扇中心一闪、一圈冷光环往外扩；放箭后外壳淡掉时，轮廓的棱崩成十几颗光点往四周飘散
const formGlows = (p: WindArrowPlan, sec: number): GlowItem[] => {
  if (!p.materialize) return [];
  const s = fanScale(p);
  const out: GlowItem[] = [];
  const x = (sec - p.spinStart) / FORM.ring;
  if (x >= 0 && x < 1) {
    out.push(...ringGlows(p, p.fanCenter, lerp(0.12, 1.3, easeOutCubic(x)) * s, lerp(0.02, 0.006, x) * s, RING, 0.9 * (1 - x) ** 1.3, 0.6, 48));
    out.push({ a: p.fanCenter, w: 0.5 * s * (1 + x), color: RING, alpha: 0.45 * (1 - x) ** 2, hot: 0.2 });
    out.push({ a: p.fanCenter, w: 0.12 * s, color: AIR_HOT, alpha: 0.9 * (1 - x) ** 2, hot: 0.9 });
  }
  const tau = sec - p.release - DISSOLVE.outline[0];
  if (tau >= 0 && tau < 0.3) {
    for (let i = 0; i < 16; i++) {
      // 起点在外壳的棱上（12 条棱里挑一条、棱上挑一点），往外、往后飘
      const e = Math.floor(rnd(p.seed, 13000 + i, 1) * 12);
      const along3 = rnd(p.seed, 13000 + i, 2) - 0.5;
      const a = e % 4 < 2 ? -0.5 : 0.5;
      const b = e % 2 === 0 ? -0.5 : 0.5;
      const local: V3 = e < 4 ? [along3, a, b] : e < 8 ? [a, along3, b] : [a, b, along3];
      const start = v.add(p.fanCenter, v.add(v.add(v.scale(p.side, local[0] * p.fanSize), v.scale(p.dir, local[1] * p.fanSize)), v.scale(p.up, local[2] * p.fanSize)));
      const out3 = v.norm(v.sub(start, p.fanCenter));
      const life = lerp(0.18, 0.3, rnd(p.seed, 13000 + i, 3));
      if (tau >= life) continue;
      const speed = lerp(0.6, 1.4, rnd(p.seed, 13000 + i, 4)) * s;
      const pos = v.add(start, v.add(v.scale(out3, speed * tau), v.scale(p.dir, -0.8 * s * tau)));
      out.push({ a: pos, w: 0.01 * s, color: EDGE_GLOW, alpha: 0.85 * (1 - tau / life) ** 1.5, hot: 0.6 });
    }
  }
  return out;
};

// 放箭：出风口一下闪光、两圈往外扩的光环、一锥比箭快的气流线；之后 0.25 秒还在出风（细的风柱）
const BURST_LINES = 44;
const JET_RATE = 240;
const releaseGlows = (p: WindArrowPlan, sec: number): GlowItem[] => {
  const tau = sec - p.release;
  if (tau < -START_EPS || tau > 0.6) return [];
  const t = Math.max(0, tau);
  const s = fanScale(p);
  const out: GlowItem[] = [];
  if (t < 0.05) out.push({ a: p.outlet, w: 0.06 * s * (1 - 0.4 * (t / 0.05)), color: AIR_HOT, alpha: 0.9 * (1 - t / 0.05) ** 1.5, hot: 0.9, bias: 0.1 });
  if (t < 0.12) out.push({ a: p.outlet, w: 0.26 * s, color: RING, alpha: 0.25 * (1 - t / 0.12) ** 2, hot: 0, bias: 0.1 });
  if (t < 0.18) out.push(...ringGlows(p, p.outlet, lerp(0.15, 1.4, easeOutCubic(t / 0.18)) * s, lerp(0.016, 0.005, t / 0.18) * s, RING, 0.5 * (1 - t / 0.18) ** 1.2, 0.5, 56));
  if (t < 0.38) out.push(...ringGlows(p, along(p, p.outlet, 6 * t), lerp(0.2, 2.6, easeOutCubic(t / 0.38)) * s, 0.012 * s, AIR, 0.35 * (1 - t / 0.38) ** 1.5, 0.2, 56));
  // 一锥气流线：头两帧出齐，各自按 风速 × (0.85～1.2) 往外飞
  for (let i = 0; i < BURST_LINES; i++) {
    const delay = 0.05 * rnd(p.seed, 2000 + i, 1) ** 2;
    const age = sec - (p.release + delay);
    const life = lerp(0.06, 0.1, rnd(p.seed, 2000 + i, 2));
    if (age < -START_EPS || age >= life) continue;
    const a = Math.max(0, age);
    const cone = (16 * Math.PI) / 180 * Math.sqrt(rnd(p.seed, 2000 + i, 3));
    const phi = rnd(p.seed, 2000 + i, 4) * Math.PI * 2;
    const d = v.norm(v.add(v.scale(p.dir, Math.cos(cone)), across(p, phi, Math.sin(cone))));
    const speed = p.windSpeed * lerp(0.85, 1.2, rnd(p.seed, 2000 + i, 5));
    const start = v.add(p.outlet, across(p, phi, 0.1 * s * rnd(p.seed, 2000 + i, 6)));
    const head = v.add(start, v.scale(d, speed * a + 0.05));
    const tail = v.add(start, v.scale(d, Math.max(0, speed * a - speed * lerp(0.002, 0.005, rnd(p.seed, 2000 + i, 8)))));
    out.push({ a: tail, b: head, w: lerp(0.004, 0.01, rnd(p.seed, 2000 + i, 7)), color: AIR, alpha: lerp(0.15, 0.45, rnd(p.seed, 2000 + i, 9)) * smoothstep(0, 0.006, a) * (1 - a / life) ** 2, hot: 0.2 });
  }
  // 风柱：放箭后 0.25 秒里一直出，细锥、风速
  const k0 = Math.max(0, Math.floor((t - 0.2) * JET_RATE));
  const k1 = Math.min(Math.ceil(0.25 * JET_RATE), Math.ceil(t * JET_RATE));
  for (let k = k0; k <= k1; k++) {
    const born = p.release + (k + rnd(p.seed, 3000 + k, 1)) / JET_RATE;
    const age = sec - born;
    const life = lerp(0.08, 0.12, rnd(p.seed, 3000 + k, 2));
    if (age < 0 || age >= life) continue;
    const cone = (5 * Math.PI) / 180 * Math.sqrt(rnd(p.seed, 3000 + k, 3));
    const phi = rnd(p.seed, 3000 + k, 4) * Math.PI * 2;
    const d = v.norm(v.add(v.scale(p.dir, Math.cos(cone)), across(p, phi, Math.sin(cone))));
    const speed = p.windSpeed * lerp(0.9, 1.1, rnd(p.seed, 3000 + k, 5));
    const start = v.add(p.outlet, across(p, phi, 0.12 * s * rnd(p.seed, 3000 + k, 6)));
    const fade = (1 - age / life) ** 2 * (1 - smoothstep(0.15, 0.25, born - p.release));
    out.push({ a: v.add(start, v.scale(d, Math.max(0, speed * (age - lerp(0.003, 0.009, rnd(p.seed, 3000 + k, 7)))))), b: v.add(start, v.scale(d, speed * age)), w: 0.006, color: AIR, alpha: lerp(0.1, 0.3, rnd(p.seed, 3000 + k, 8)) * fade, hot: 0.2 });
  }
  return out;
};

// 箭飞：螺旋风痕（三股，空气里固定的螺旋、随年龄往外扩、打旋、褪掉）、细长发光尾迹、风套（比箭快的风线从身边超过去）、箭身一圈淡金光
// 第三版二轮复看（12-03）：螺距 1.8 米、等宽的规整正弦线像数学曲线，「追」机位贴着它飞，一帧走 5 米、每帧露一截完全不同的，成一团闪的白乱线；
//   箭反而最不显眼。所以螺距放到 5.5 米，箭尾后 0.03 秒（9 米）里不画（风痕等箭过去才卷起来，箭身边干净），一股两头细、中间粗，半径、转角叠三层起伏
const SPIRAL = { pitch: 5.5, fadeSec: 0.16, strands: 3, minAge: 0.03 };
/** 三股各自的粗细（半径倍数）：一样粗时侧面看是三条整齐的正弦线 */
const STRAND_R = [1, 0.78, 1.18];
const TRAIL_SEC = 0.07;
const TRAIL_FAR_SEC = 0.2;
const SHEATH_RATE = 700;
/** 画法里随镜头取的量（各拍按机位给）：farTrail 尾迹远看那层（宽 0.8 格的淡金光）的亮度倍数，默认 1；近景迎着箭拍时给小，不然叠成一团白。
 *  spiral 螺旋风痕的亮度倍数，默认 1：迎着箭顺着箭路往回看，箭后 9～48 米的螺旋压成一团白圈，像有第二个东西追着箭（6-风矢借道「迎」） */
export type WindGlowOptions = { farTrail?: number; spiral?: number; /** 远看那一点冷光：风扇中心加一团这么宽（格）的光晕（李樱那头 370 米外看风扇只剩几个像素） */ beacon?: number };
const flightGlows = (p: WindArrowPlan, sec: number, o: WindGlowOptions = {}): GlowItem[] => {
  if (!p.flight || sec < p.release) return [];
  const farTrail = o.farTrail ?? 1;
  const spiralK = o.spiral ?? 1;
  const out: GlowItem[] = [];
  const d = arrowDist(p, sec);
  const flying = sec < p.hitSec;
  const tailX = d - ARROW_TAIL_BEHIND;
  // 打中以后尾迹接着褪：年龄从打中那一刻接着长
  const extra = flying ? 0 : sec - p.hitSec;
  const ageAt = (x: number) => (tailX - x) / p.arrowSpeed + extra;
  // 螺旋
  // 折线的顶点钉在空气里固定的 x 上（只有最后一个跟着箭尾），相邻帧同一个顶点只是半径、角度随年龄变，折线不会沿螺旋滑动
  const spiralLen = p.arrowSpeed * SPIRAL.fadeSec;
  const dx = SPIRAL.pitch / 24;
  const gridXs = (from: number, to: number, stepX: number) => {
    const xs: number[] = [];
    for (let i = Math.ceil(Math.max(0, from) / stepX); i * stepX < to; i++) xs.push(i * stepX);
    if (to > 0) xs.push(to);
    return xs;
  };
  // 最年轻的那一截不画：最后一个顶点钉在年龄 minAge 那一点上（跟着箭走），它前面的顶点照旧钉在空气里
  const spiralXs = gridXs(tailX - spiralLen, tailX - p.arrowSpeed * Math.max(0, SPIRAL.minAge - extra), dx);
  const span = SPIRAL.fadeSec - SPIRAL.minAge;
  for (let j = 0; j < (spiralK > 0 ? SPIRAL.strands : 0); j++) {
    let prev: V3 | undefined;
    let prevAge = 0;
    let prevX = 0;
    for (const x of spiralXs) {
      const age = ageAt(x);
      if (age >= SPIRAL.fadeSec || age < SPIRAL.minAge - 1e-9) {
        prev = undefined;
        continue;
      }
      // 三层起伏（波长 13.7、7.3、2.9 米，各股错开相位）：半径一股粗一股细地鼓、转角来回拧，不是规整的正弦
      const n1 = Math.sin((2 * Math.PI * x) / 7.3 + 2.1 * j);
      const n2 = Math.sin((2 * Math.PI * x) / 2.9 + 1.3 * j + 4.0);
      const n3 = Math.sin((2 * Math.PI * x) / 13.7 + 0.7 * j + 1.1);
      const grown = age - SPIRAL.minAge;
      const r = (0.1 + 0.48 * (1 - Math.exp(-grown / 0.045))) * STRAND_R[j % STRAND_R.length]! * (1 + 0.16 * n1 + 0.1 * n2 + 0.12 * n3);
      const ang = (2 * Math.PI * x) / SPIRAL.pitch + (j * 2 * Math.PI) / SPIRAL.strands + 12 * grown + 0.35 * n3 + 0.22 * n2;
      const pt = v.add(along(p, p.arrowStart, x), across(p, ang, r));
      if (prev) {
        const u = clamp01((0.5 * (age + prevAge) - SPIRAL.minAge) / span);
        // 两头细、中间粗：卷起来那一头从一根细线长出来，褪掉那一头收细
        const taper = Math.sin(Math.PI * u) ** 0.8;
        // 一股断成几缕：沿 x 两层起伏叠出来的遮罩，有的地方亮、有的地方断开（侧面看不再是三条完整的正弦线）
        const xm = 0.5 * (x + prevX);
        const wisp = smoothstep(-0.3, 0.5, Math.sin((2 * Math.PI * xm) / 11.3 + 2.7 * j) + 0.6 * Math.sin((2 * Math.PI * xm) / 4.7 + 1.9 * j + 0.5));
        const k = (1 - u) ** 1.2 * smoothstep(0, 0.12, u) * wisp;
        out.push(chainItem(prev, pt, 0.005 + 0.024 * taper * (0.85 + 0.15 * n2), AIR, 0.55 * k * spiralK, 0.45));
        out.push(chainItem(prev, pt, 0.03 + 0.05 * taper, RING, 0.08 * k * spiralK * smoothstep(0.05, 0.25, u), 0));
      }
      prev = pt;
      prevAge = age;
      prevX = x;
    }
  }
  // 细长发光尾迹（暖白芯 + 金色晕）
  const trailLen = p.arrowSpeed * TRAIL_SEC;
  const trailXs = gridXs(tailX - trailLen, tailX, Math.max(0.25, trailLen / 60));
  for (let i = 0; i + 1 < trailXs.length; i++) {
    const x = trailXs[i]!;
    const x1 = trailXs[i + 1]!;
    const ag = ageAt(0.5 * (x + x1));
    if (ag >= TRAIL_SEC) continue;
    const k = 1 - ag / TRAIL_SEC;
    const a = along(p, p.arrowStart, x);
    const b = along(p, p.arrowStart, x1);
    out.push(chainItem(a, b, 0.006 + 0.016 * k, TRAIL, k * k * smoothstep(0, 0.004, ag), 0.6 * k));
    out.push(chainItem(a, b, 0.1 * (0.5 + 0.5 * k), TRAIL_HALO, 0.3 * k * k * smoothstep(0.004, 0.02, ag), 0));
  }
  // 远看的一层：宽、淡、留得久（0.2 秒，60 米长），四五十米外的大远景里读得出一道横穿全城的亮线（芯和晕那时不到两三个像素）。
  //   第三版二轮复看（12-03）：宽 0.36、亮 0.17、跟芯一样只留 0.07 秒时「远」只剩小点加细线，放到宽 0.8、亮 0.4
  if (farTrail > 0) {
    const farLen = p.arrowSpeed * TRAIL_FAR_SEC;
    const farXs = gridXs(tailX - farLen, tailX, Math.max(0.5, farLen / 60));
    for (let i = 0; i + 1 < farXs.length; i++) {
      const x = farXs[i]!;
      const x1 = farXs[i + 1]!;
      const ag = ageAt(0.5 * (x + x1));
      if (ag >= TRAIL_FAR_SEC) continue;
      const k = 1 - ag / TRAIL_FAR_SEC;
      out.push(chainItem(along(p, p.arrowStart, x), along(p, p.arrowStart, x1), 0.8, TRAIL_HALO, 0.4 * farTrail * k ** 1.5 * smoothstep(0.004, 0.03, ag), 0));
    }
  }
  if (flying) {
    const at = along(p, p.arrowStart, d);
    out.push({ a: along(p, at, ARROW_TIP_AHEAD), w: 0.05, color: AIR_HOT, alpha: 0.9, hot: 0.9, bias: 0.05 });
    out.push({ a: along(p, at, -0.2), b: along(p, at, ARROW_TIP_AHEAD), w: 0.1, color: TRAIL_HALO, alpha: 0.2, hot: 0, bias: 0.05 });
    // 风套：在箭后面 0.5～6 格出生、按风速往前飞，从箭身边超过去
    const tau = sec - p.release;
    const k0 = Math.max(0, Math.floor((tau - 0.075) * SHEATH_RATE));
    const k1 = Math.ceil(tau * SHEATH_RATE);
    for (let k = k0; k <= k1; k++) {
      const bornTau = (k + rnd(p.seed, 5000 + k, 1)) / SHEATH_RATE;
      const age = tau - bornTau;
      const life = lerp(0.04, 0.07, rnd(p.seed, 5000 + k, 2));
      if (age < 0 || age >= life) continue;
      const x0 = p.arrowSpeed * bornTau - lerp(0.5, 6, rnd(p.seed, 5000 + k, 3));
      const r = lerp(0.1, 0.5, rnd(p.seed, 5000 + k, 4));
      const ang = rnd(p.seed, 5000 + k, 5) * Math.PI * 2;
      const head = x0 + p.windSpeed * age;
      if (head > p.flightDist + 2) continue;
      const off = across(p, ang, r);
      out.push({ a: v.add(along(p, p.arrowStart, head - p.windSpeed * lerp(0.002, 0.007, rnd(p.seed, 5000 + k, 6))), off), b: v.add(along(p, p.arrowStart, head), off), w: 0.006, color: AIR, alpha: lerp(0.2, 0.55, rnd(p.seed, 5000 + k, 7)) * Math.sin((Math.PI * age) / life), hot: 0.3 });
    }
  }
  return out;
};

// 贴地火花：箭离地不到 2 格时，风压在地面上擦出金色火花（照原片 6:46～6:47 箭贴地飞一路溅火花），一颗一个出生槽，落地弹一下
// 每 0.25 格 8 个出生槽、越往后越难出：原片里是贴着箭头的一小簇又细又密的火星，不是几根粗亮线
const SPARK_BIN = 0.25;
const SPARK_SUBS = [1, 0.9, 0.8, 0.7, 0.55, 0.4, 0.3, 0.2];
const SPARK_H = 2.0;
const GRAVITY = 9.8;
type GroundSpark = { born: number; at: V3; vel: V3; life: number; w: number };
/** 每个 0.25 格的出生槽有几颗（sparkScale 倍，封顶 32；多出来的按 SPARK_SUBS 再轮一遍、概率打九折） */
const sparkSubs = (p: WindArrowPlan) => Math.min(32, Math.max(1, Math.round(SPARK_SUBS.length * p.sparkScale)));
const groundSparkAt = (p: WindArrowPlan, k: number, sub: number): GroundSpark | undefined => {
  if (p.groundZ === undefined) return undefined;
  const slot = k * 32 + sub;
  const x = (k + rnd(p.seed, 7000 + slot, 1)) * SPARK_BIN;
  const pos = along(p, p.arrowStart, x);
  const h = pos[2] - p.groundZ;
  if (h > SPARK_H || h < -0.2) return undefined;
  const strength = (1 - Math.max(0, h) / SPARK_H) ** 1.5;
  if (rnd(p.seed, 7000 + slot, 2) > strength * SPARK_SUBS[sub % SPARK_SUBS.length]! * 0.9 ** Math.floor(sub / SPARK_SUBS.length)) return undefined;
  const lat = (rnd(p.seed, 7000 + slot, 3) - 0.5) * 0.5;
  const at: V3 = [pos[0] + p.side[0] * lat, pos[1] + p.side[1] * lat, p.groundZ + 0.02];
  const fwd = lerp(10, 35, rnd(p.seed, 7000 + slot, 4)) * (0.5 + 0.5 * strength);
  const sideV = (rnd(p.seed, 7000 + slot, 5) - 0.5) * 2 * lerp(2, 10, rnd(p.seed, 7000 + slot, 6));
  const upV = lerp(3, 9, rnd(p.seed, 7000 + slot, 7)) * (0.6 + 0.4 * strength);
  const vel: V3 = [p.dir[0] * fwd + p.side[0] * sideV, p.dir[1] * fwd + p.side[1] * sideV, upV];
  return { born: p.release + (x + 0.2) / p.arrowSpeed, at, vel, life: lerp(0.2, 0.55, rnd(p.seed, 7000 + slot, 8)), w: lerp(0.008, 0.018, rnd(p.seed, 7000 + slot, 9)) };
};
/** 火花在出生后 tau 秒的位置：水平速度按 e^(−t/0.25) 慢下来，受重力；第一次落地弹起（竖直速度 × 0.35、水平 × 0.6） */
const sparkPos = (s: GroundSpark, groundZ: number, tau: number): V3 => {
  const drag = 0.25;
  const hor = (t: number) => drag * (1 - Math.exp(-t / drag));
  const z = (t: number) => s.at[2] + s.vel[2] * t - 0.5 * GRAVITY * t * t;
  const tc = (s.vel[2] + Math.sqrt(s.vel[2] ** 2 + 2 * GRAVITY * (s.at[2] - groundZ))) / GRAVITY;
  if (tau <= tc) return [s.at[0] + s.vel[0] * hor(tau), s.at[1] + s.vel[1] * hor(tau), z(tau)];
  const vzc = s.vel[2] - GRAVITY * tc;
  const t2 = tau - tc;
  const bx = s.at[0] + s.vel[0] * hor(tc);
  const by = s.at[1] + s.vel[1] * hor(tc);
  const slow = Math.exp(-tc / drag) * 0.6;
  const zz = groundZ + Math.max(0, -0.35 * vzc * t2 - 0.5 * GRAVITY * t2 * t2);
  return [bx + s.vel[0] * slow * hor(t2), by + s.vel[1] * slow * hor(t2), zz];
};
const sparkGlows = (p: WindArrowPlan, sec: number): GlowItem[] => {
  if (!p.flight || p.groundZ === undefined || sec < p.release) return [];
  const out: GlowItem[] = [];
  const d = arrowDist(p, sec);
  const [lo, hi] = p.sparkSpan ?? [0, p.flightDist];
  const k0 = Math.max(Math.floor(lo / SPARK_BIN), Math.floor((d - p.arrowSpeed * 0.72) / SPARK_BIN));
  const k1 = Math.min(Math.ceil(hi / SPARK_BIN), Math.ceil(d / SPARK_BIN));
  const subs = sparkSubs(p);
  for (let k = Math.max(0, k0); k <= k1; k++) {
    for (let sub = 0; sub < subs; sub++) {
      const s = groundSparkAt(p, k, sub);
      if (!s) continue;
      const tau = sec - s.born;
      if (tau < 0 || tau >= s.life) continue;
      const x = tau / s.life;
      const head = sparkPos(s, p.groundZ, tau);
      const tail = sparkPos(s, p.groundZ, Math.max(0, tau - 0.012));
      out.push({ a: tail, b: head, w: s.w * (1 - 0.5 * x), color: mixRgb(SPARK_HOT, SPARK_COOL, x), alpha: (1 - x) ** 1.3, hot: 0.55 * (1 - x) });
      // 擦出来的那一下：地上一团金光（只头一个槽，0.1 秒 = 6 帧，复看甲「擦柱火星只有一帧一小团」）
      if (sub === 0 && tau < 0.1) out.push({ a: s.at, w: 0.22, color: SPARK_GLOW, alpha: 0.5 * (1 - tau / 0.1) ** 1.5, hot: 0.4, bias: 0.1 });
    }
  }
  return out;
};

// 沿路的尘土、幽匿粒子：箭过之前悬着轻轻飘，箭过的那一刻被风往外、往前推开（离线越近推得越狠），推开后 0.6 秒褪掉
const MOTE_BIN = 0.25;
type Mote = { x: number; rest: V3; radial: V3; r: number; sculk: boolean; size: number; k: number };
const moteAt = (p: WindArrowPlan, k: number, sub: number): Mote => {
  const slot = k * 3 + sub;
  const x = (k + rnd(p.seed, 9000 + slot, 1)) * MOTE_BIN;
  const r = 0.2 + 2.8 * rnd(p.seed, 9000 + slot, 2) ** 2;
  const ang = rnd(p.seed, 9000 + slot, 3) * Math.PI * 2;
  const radial = across(p, ang, 1);
  const rest = v.add(along(p, p.arrowStart, x), v.scale(radial, r));
  if (p.groundZ !== undefined && rest[2] < p.groundZ + 0.05) rest[2] = p.groundZ + 0.05 + 0.3 * rnd(p.seed, 9000 + slot, 4);
  return { x, rest, radial, r, sculk: rnd(p.seed, 9000 + slot, 5) < 0.35, size: lerp(0.02, 0.045, rnd(p.seed, 9000 + slot, 6)), k: slot };
};
/** 软方片（烟、尘）：位置、半边长、不透明度、颜色（追踪迫击炮的烟也用它） */
export type SoftPuff = { p: V3; half: number; alpha: number; color: Rgb };
const motesNow = (p: WindArrowPlan, sec: number): { m: Mote; pos: V3; fade: number }[] => {
  if (!p.dustSpan || !p.flight) return [];
  const out: { m: Mote; pos: V3; fade: number }[] = [];
  const [lo, hi] = p.dustSpan;
  for (let k = Math.floor(lo / MOTE_BIN); k <= Math.ceil(hi / MOTE_BIN); k++) {
    for (const sub of [0, 1, 2]) {
      const m = moteAt(p, k, sub);
      const pass = p.release + m.x / p.arrowSpeed;
      const ph = rnd(p.seed, 9000 + m.k, 7) * 6.28;
      const drift: V3 = [0.04 * Math.sin(1.3 * sec + ph), 0.04 * Math.sin(1.1 * sec + 2 * ph), 0.03 * Math.sin(0.9 * sec + 3 * ph)];
      const tau = sec - pass;
      if (tau <= 0 || m.x > p.flightDist) {
        out.push({ m, pos: v.add(m.rest, drift), fade: 1 });
        continue;
      }
      const vr = Math.min(30, 14 / (m.r + 0.3));
      const keep = 0.18 * (1 - Math.exp(-tau / 0.18));
      const push = v.add(v.scale(m.radial, vr * keep), v.scale(p.dir, 0.6 * vr * keep));
      const pos = v.add(v.add(m.rest, drift), push);
      if (p.groundZ !== undefined) pos[2] = Math.max(p.groundZ + 0.02, pos[2]);
      out.push({ m, pos, fade: 1 - smoothstep(0.6, 1.2, tau) });
    }
  }
  return out;
};
const moteGlows = (p: WindArrowPlan, sec: number): GlowItem[] =>
  motesNow(p, sec)
    .filter((e) => e.m.sculk && e.fade > 0)
    .map((e) => ({ a: e.pos, w: e.m.size * 0.8, color: SCULK, alpha: 0.75 * e.fade * (0.75 + 0.25 * Math.sin(9 * sec + e.m.k)), hot: 0.4 }));
/** 不发光的尘土（画成软方片） */
export const windArrowDust = (p: WindArrowPlan, sec: number): SoftPuff[] =>
  motesNow(p, sec)
    .filter((e) => !e.m.sculk && e.fade > 0)
    .map((e) => ({ p: e.pos, half: e.m.size, alpha: 0.85 * e.fade, color: DUST }));

// 沿路被风压掀起来的面（房顶、洞顶）：箭从那一点旁边过去的那一刻（离箭轴多远按风速晚一点），扬一团灰、顺着箭往前带、离面而去；幽匿块再崩几颗青亮点。
// 第三版二轮复看（12-03）：风矢掠过的城几乎没反应（参考片 6:46.67～6:47.73 箭过处地砖往后刷、木板碎开）
const SURFACE_PUFFS = 3;
const SURFACE_MOTES = 4;
const surfaceBorn = (p: WindArrowPlan, d: WindSurfaceDust) => p.release + d.x / p.arrowSpeed + v.len(v.sub(d.at, along(p, p.arrowStart, d.x))) / p.windSpeed;
const surfacePuffs = (p: WindArrowPlan, sec: number): SoftPuff[] => {
  if (!p.flight) return [];
  const out: SoftPuff[] = [];
  p.surfaceDust.forEach((d, i) => {
    const born = surfaceBorn(p, d);
    if (sec < born || sec > born + 1.7) return;
    for (let j = 0; j < SURFACE_PUFFS; j++) {
      const slot = i * 8 + j;
      const age = sec - born - 0.03 * rnd(p.seed, 13000 + slot, 1);
      const life = lerp(0.9, 1.6, rnd(p.seed, 13000 + slot, 2));
      if (age < 0 || age >= life) continue;
      const keep = 0.3 * (1 - Math.exp(-age / 0.3));
      const off = lerp(2, 5, rnd(p.seed, 13000 + slot, 3));
      const fwd = lerp(4, 10, rnd(p.seed, 13000 + slot, 4));
      const lat = (rnd(p.seed, 13000 + slot, 5) - 0.5) * 0.9;
      const pos = v.add(v.add(v.add(d.at, v.scale(d.n, 0.08 + off * keep)), v.scale(p.dir, fwd * keep)), v.scale(p.side, lat * (1 + 3 * keep)));
      out.push({ p: pos, half: lerp(0.18, 0.75, Math.sqrt(age / life)), alpha: 0.42 * (1 - age / life) ** 1.6 * smoothstep(0, 0.04, age), color: PUFF_GRAY });
    }
  });
  return out;
};
const surfaceMotes = (p: WindArrowPlan, sec: number): GlowItem[] => {
  if (!p.flight) return [];
  const out: GlowItem[] = [];
  p.surfaceDust.forEach((d, i) => {
    if (!d.sculk) return;
    const born = surfaceBorn(p, d);
    if (sec < born || sec > born + 1) return;
    for (let j = 0; j < SURFACE_MOTES; j++) {
      const slot = i * 8 + j;
      const age = sec - born - 0.02 * rnd(p.seed, 14000 + slot, 1);
      const life = lerp(0.5, 0.9, rnd(p.seed, 14000 + slot, 2));
      if (age < 0 || age >= life) continue;
      const x = age / life;
      const vel = v.add(v.add(v.scale(d.n, lerp(3, 8, rnd(p.seed, 14000 + slot, 3))), v.scale(p.dir, lerp(5, 15, rnd(p.seed, 14000 + slot, 4)))), v.scale(p.side, (rnd(p.seed, 14000 + slot, 5) - 0.5) * 6));
      const pos = v.add(d.at, v.scale(vel, 0.25 * (1 - Math.exp(-age / 0.25))));
      out.push({ a: pos, w: lerp(0.018, 0.032, rnd(p.seed, 14000 + slot, 6)), color: SCULK, alpha: 0.85 * (1 - x) ** 1.2 * smoothstep(0, 0.05, x), hot: 0.45 });
    }
  });
  return out;
};

/** 单测用：吸气的一颗、贴地火花、沿路粒子按槽号取 */
export const windArrowSlots = { intakeMotes, intakePos, groundSparkAt, sparkPos, moteAt };

/** 这一刻风矢所有的光片（o 见 WindGlowOptions） */
export const windArrowGlows = (p: WindArrowPlan, sec: number, o: WindGlowOptions = {}): GlowItem[] => {
  const fan = windFanAt(p, sec);
  const extra = [...formGlows(p, sec), ...(p.gather && fan.visible > 0 ? gatherGlows(p, sec, fan.visible) : []), ...(o.beacon && fan.visible > 0 ? beaconGlows(p, fan, o.beacon) : [])];
  return [...(fan.visible > 0 ? intakeGlows(p, sec, fan.visible) : []), ...chargeGlows(p, sec, fan), ...releaseGlows(p, sec), ...flightGlows(p, sec, o), ...sparkGlows(p, sec), ...moteGlows(p, sec), ...surfaceMotes(p, sec), ...extra];
};
const beaconGlows = (p: WindArrowPlan, fan: WindFanState, w: number): GlowItem[] => [
  { a: p.fanCenter, w, color: RING, alpha: 0.55 * fan.visible * (0.4 + 0.6 * fan.speedFrac), hot: 0 },
  { a: p.fanCenter, w: w * 0.35, color: RING, alpha: 0.8 * fan.visible, hot: 0.4 },
  { a: p.fanCenter, w: w * 0.12, color: AIR_HOT, alpha: fan.visible, hot: 0.9 },
];

// ---------- 软烟：贴地扬尘、出风口被推开的一圈气 ----------
const PUFF_GRAY = hexRgb('#a2a9b2');
const PUFF_AIR = hexRgb('#e6f2fa');
export const windArrowPuffs = (p: WindArrowPlan, sec: number): SoftPuff[] => {
  const out: SoftPuff[] = [];
  const tau = sec - p.release;
  const s = fanScale(p);
  // 出风口一圈被推开的气：往外（垂直于风向）走，很快慢下来。
  //   第三版二轮复看甲：40 颗一样大、排在一个圆上，侧面看是一竖排白棉球；改成 64 颗小一号、淡一半，往外推的远近、沿风向前后各散开一点，成一圈虚的气浪
  if (tau >= 0 && tau < 0.7) {
    for (let i = 0; i < 64; i++) {
      const life = lerp(0.3, 0.65, rnd(p.seed, 11000 + i, 1));
      if (tau >= life) continue;
      const ang = (i / 64) * Math.PI * 2 + rnd(p.seed, 11000 + i, 2) * 0.5;
      const vr = lerp(5, 17, rnd(p.seed, 11000 + i, 3)) * s;
      const keep = 0.1 * (1 - Math.exp(-tau / 0.1));
      const axial = lerp(1.5, 7, rnd(p.seed, 11000 + i, 5)) * keep + (rnd(p.seed, 11000 + i, 6) - 0.5) * 0.25 * s;
      const pos = v.add(v.add(p.outlet, across(p, ang, 0.15 * s + vr * keep)), v.scale(p.dir, axial));
      out.push({ p: pos, half: lerp(0.03, 0.09, rnd(p.seed, 11000 + i, 4)) * s * (1 + 2.5 * tau), alpha: 0.15 * (1 - tau / life) ** 1.5, color: PUFF_AIR });
    }
  }
  // 贴地扬尘：每 0.5 格一团，箭过时从地上扬起、往前带一点、慢慢长大散掉
  if (p.flight && p.groundZ !== undefined && tau >= 0) {
    const d = arrowDist(p, sec);
    const bin = 0.5;
    const [lo, hi] = p.sparkSpan ?? [0, p.flightDist];
    for (let k = Math.max(0, Math.floor(Math.max(lo, d - p.arrowSpeed * 1.5) / bin)); k <= Math.min(Math.ceil(hi / bin), Math.ceil(d / bin)); k++) {
      const x = (k + rnd(p.seed, 12000 + k, 1)) * bin;
      const pos = along(p, p.arrowStart, x);
      const h = pos[2] - p.groundZ;
      if (h > SPARK_H) continue;
      const strength = (1 - Math.max(0, h) / SPARK_H) ** 1.5;
      const born = p.release + x / p.arrowSpeed;
      const age = sec - born;
      const life = lerp(0.8, 1.4, rnd(p.seed, 12000 + k, 2));
      if (age < 0 || age >= life) continue;
      const lat = (rnd(p.seed, 12000 + k, 3) - 0.5) * 2;
      const keep = 0.35 * (1 - Math.exp(-age / 0.35));
      const at: V3 = [pos[0] + p.side[0] * lat * (0.3 + 2 * keep) + p.dir[0] * 7 * keep, pos[1] + p.side[1] * lat * (0.3 + 2 * keep) + p.dir[1] * 7 * keep, p.groundZ + 0.1 + 1.2 * keep];
      out.push({ p: at, half: lerp(0.15, 0.9, Math.sqrt(age / life)), alpha: 0.45 * strength * (1 - age / life) ** 1.5, color: PUFF_GRAY });
    }
  }
  out.push(...surfacePuffs(p, sec));
  if (p.gather) out.push(...gatherPuffs(p, sec));
  return out;
};

// ---------- 扭曲、光 ----------
/** 冲击扭曲：放箭前往出风口收的环、放箭那一圈冲击 */
export const windArrowShocks = (p: WindArrowPlan): Shock[] => {
  const s = fanScale(p);
  return [
    // 色散、径向糊取小：近景里风扇就在冲击中心，大了整台机器镶彩边、糊成一片
    { at: p.outlet, sec: p.release - 0.3, radius: 1.1 * s, implode: true, ringSec: 0.3, strength: 0.9, chroma: 0.05 },
    { at: p.outlet, sec: p.release, radius: 1.6 * s, strength: 1.0, chroma: 0.06, blur: 0.015, sphereFrac: 0.25 },
  ];
};
/** 箭身后的空气管子（跟着箭跑、0.15 秒恢复） */
export const windArrowTubes = (p: WindArrowPlan): ShockTube[] =>
  p.flight ? [{ from: p.arrowStart, to: along(p, p.arrowStart, p.flightDist), startSec: p.release, speed: p.arrowSpeed, halfWidth: 0.35, strength: 0.7, decaySec: 0.15, chroma: 0.05 }] : [];

/** 这一刻的动态光（交给 FxLightPool）：蓄力时出风口的青光、放箭的闪光、飞行中箭身的暖光、贴地时火花那一片。
 *  fanVisibility：风扇那两盏（蓄力、放箭）再乘的显隐（风扇收掉了、箭还在飞时只关风扇的灯），默认 1 */
export const windArrowLights = (p: WindArrowPlan, sec: number, fanVisibility = 1): FxLight[] => {
  const fan = windFanAt(p, sec);
  const out: FxLight[] = [];
  // 灯都挪开：点光按距离平方衰减，挂在出风口、箭身上的话，离灯几厘米的风扇、箭自己被照成一片白。
  //   蓄力那盏原来在出风口前 0.5 格、亮 7，风扇正面（浅灰金属贴图）照得过曝发白（看片甲 12-03）：挪到 1.1 格、最亮 4
  const front = along(p, p.outlet, 1.1);
  if (fan.charge > 0) out.push({ at: front, color: '#bfefff', intensity: (0.8 + 3.2 * fan.charge ** 2) * fan.visible * fanVisibility, distance: 5 });
  if (fan.flash > 0) out.push({ at: along(p, p.outlet, 1.4), color: '#e8fbff', intensity: 8 * fan.flash * fanVisibility, distance: 7 });
  // 化出来那一闪：冷光扫一下他的脸和弓
  const formX = (sec - p.spinStart) / 0.2;
  if (p.materialize && formX >= 0 && formX < 1) out.push({ at: along(p, p.outlet, 0.9), color: '#cfefff', intensity: 3.5 * (1 - formX) ** 2 * fanVisibility, distance: 5 });
  const arrow = p.flight ? windArrowAt(p, sec) : undefined;
  if (arrow) {
    out.push({ at: along(p, arrow.p, -1.2), color: '#fff0c8', intensity: 4, distance: 7 });
    // 贴地那一片：给了 sparkSpan 只在那一截里亮（groundZ 是一整片平面，箭在别处离这个高度近也不是贴着地）
    const d = arrowDist(p, sec);
    const inSpan = !p.sparkSpan || (d >= p.sparkSpan[0] && d <= p.sparkSpan[1]);
    if (p.groundZ !== undefined && inSpan) {
      const h = arrow.p[2] - p.groundZ;
      if (h < SPARK_H) {
        const back = along(p, arrow.p, -Math.min(6, p.arrowSpeed * 0.03));
        out.push({ at: [back[0], back[1], p.groundZ + 0.4], color: '#ffc060', intensity: 12 * (1 - h / SPARK_H), distance: 6 });
      }
    }
  }
  return out;
};
