// 疾跑：照真人冲刺跑的动作再往动漫的爆发感夸，6～40 米/秒（用户 12-02「移动方式还是竞走？」：跑步.ts 的 runPoseAt 腿像走路一样前后摆、不弯膝、身子直、手不甩）。纯函数。
// 周期数 cycles（∫步频 dt）每加 1 左右各一步：整数 = 右脚落地，加 0.5 = 左脚落地。步频默认 跑步.ts 的 runCadence（规矩「步态」：每秒最多 3.75 个来回，
//   用户 10-20「摆腿频率不要这么高」；60 帧下一个周期至少 16 帧，腿不糊）；编排按别的步频积的周期数，把步频一起传进来，脚钉地才对得上。
// 撑地：脚钉在落地那一点、髋从它上面过去（两节腿反解）；要钉住就把撑地缩短、腾空拉长（像跳着跑），短到撑地只剩一成二周期还够不着才让脚滑。
// 腾空：两脚离地，髋走抛物线、骨盆起伏。摆动腿照冲刺跑的关键姿态插（单调三次，不冲过头）：蹬离地后大腿往后到 −40°、小腿往臀部收到 138°、
//   大腿往前抬到 82°（接近水平）、小腿往前甩开再落地。前倾 15～30°（按速度）；两臂肘弯 90° 上下、和对侧腿同相大幅前后摆；胸、髋反着拧，头的朝向把这两样抵掉，头稳。
// 数都是 Agent 取的（照短跑的生物力学曲线往大里夸，参考 YSM 默认动作 run 的幅度：大腿 −42～35°、膝 12～118°、上身前倾 16°、拧 ±17°），用户没看过。
// 关节约定同 骨架.tsx：腿、臂的角相对躯干，这里先按世界竖直算腿再扣掉前倾。髋高自己算（ground 0），pose.loc 的 z 已经含起伏。
import { clamp, clamp01, hermite, lerp, mod, smoothstep01 } from '../../engine/core/数学.ts';
import { runCadence } from './跑步.ts';
import { pointAt } from './着地.ts';
import { standPose, type FigurePose } from './骨架姿势.ts';

const SEG = 6; // 大腿、小腿各 6 像素（骨架.tsx 的 THIGH）
const LEG = 2 * SEG;
const D2R = Math.PI / 180;

export type SprintOpts = {
  /** 身高（格），像素换米用：李樱、黄叛 1.875，刘心忠 1.95。不给 1.875 */
  height?: number;
  /** 编排积周期数用的步频（周期/秒），不给 = sprintCadence(v) */
  cadence?: number;
  /** 再压低多少（0～1）：前倾多 8°、撑地屈膝多 14°、腾空矮一半（李樱拿刀疾跑） */
  crouch?: number;
  /** 动漫冲刺的劲（0～1）：前倾多 12°、撑地屈膝多 10°、腾空高一半，慢下来（刹车、起跳前）也照冲刺的幅度摆、不退成慢跑。
   *  正面、斜前方拍人朝镜头冲过来时，压身子、甩臂、蹦起来才看得出（侧面拍不用加） */
  burst?: number;
  /** 步子拉开（0～1）：蹬地那一下后腿再往后伸 10°、几乎蹬直，腾空时后腿劈得更开（大腿到 −55°、膝只弯 16°），摆动腿小腿少往臀下收（112°）、大腿抬到 86°，
   *  撑地正中少屈 18°。默认 0 照原样；侧着跟拍时步幅横着读得出（6-追进竖井：两腿一起蜷在胯下，像蹲着往前扑，第三版三看甲 严重 1） */
  stride?: number;
  /** 撑地短于这么多秒（一步撑地 = 撑地占比 ÷ 步频）时撑地正中不屈膝缓冲、蹬离也不蹬直：蹬离地的膝停在摆动第一个关键姿态（冲刺 32°），撑地正中照落地、蹬离两头连直线。
   *  在这个数的 0.7～1 倍之间渐变，跑着跑着跨过去不跳。不给照原样（默认）。
   *  6-破墙追击 36 米/秒撑地只有 1.9 帧：落地一帧屈到 63°、下一帧蹬直到 9° 再收回去，抽成膝盖一伸一屈的一闪、髋一帧甩 50°（姿势体检，用户 12-05 要像真人）；古城传 3 帧（3/60 秒） */
  shortStanceSec?: number;
};

/** 步频（周期/秒）：同 跑步.ts 的 runCadence（规矩「步态」） */
export const sprintCadence = runCadence;
/** 一个周期跑多远（米） */
export const sprintStride = (v: number, cadence = sprintCadence(v)) => v / Math.max(1e-6, cadence);
/** 前倾（度）：6 米/秒 15°，40 米/秒 30° */
export const sprintLean = (v: number) => 15 + 15 * clamp01((v - 6) / 34);
/** 冲刺的程度 0～1（5 米/秒 0 → 20 米/秒 1）：步子、摆臂、抬腿的幅度按它在慢跑和冲刺两套之间插 */
const intensity = (v: number) => clamp01((v - 5) / 15);

// 撑地时髋到脚的连线最多往前 22°、往后 30°（落地脚在髋前一点、蹬地时腿在身后伸直）。没有脚踝、脚尖，往后再大髋就往下掉（跑起来是撑地正中最低、蹬地时升回去）
const TD_LINE = 22;
const TO_LINE = 30;
/** 一只脚撑地占一个周期的几成：慢跑 0.34、10 米/秒以上 0.2；脚钉不住时再缩（最短 0.12） */
export const sprintDuty = (v: number, cadence = sprintCadence(v), height = 1.875) => {
  const nominal = lerp(0.34, 0.2, clamp01((v - 5) / 7));
  const sweepM = (LEG * 0.97 * (Math.sin(TD_LINE * D2R) + Math.sin(TO_LINE * D2R)) * height) / 32;
  return clamp(Math.min(nominal, (0.95 * sweepM * cadence) / Math.max(0.1, v)), 0.12, nominal);
};

type Leg = { thigh: number; knee: number }; // thigh：大腿和世界竖直的夹角（度，往前为正）；knee：膝弯（度）
const legReach = (l: Leg) => SEG * Math.cos(l.thigh * D2R) + SEG * Math.cos((l.thigh - l.knee) * D2R);

type Gait = {
  duty: number;
  stance: { kneeTd: number; kneeMid: number; kneeTo: number; xTd: number; xTo: number };
  swingThigh: number[];
  swingKnee: number[];
  apex: number; // 腾空最高处髋比两头连线高多少（像素）
  k: number;
};
// 摆动段（σ：0 蹬离地 → 1 落地）的关键姿态，慢跑一套、冲刺一套。蹬离地后后腿先伸直往后再折（腾空劈开的那一下），然后小腿收到臀下、大腿往前抬平、小腿甩开落地
const SWING_KNOTS = [0.14, 0.38, 0.62, 0.8];
const SWING_THIGH = { jog: [-32, 8, 55, 42], sprint: [-42, 14, 82, 62], long: [-55, 6, 86, 64] };
const SWING_KNEE = { jog: [40, 105, 85, 35], sprint: [32, 138, 105, 42], long: [16, 112, 92, 36] };

const gaitFor = (v: number, cadence: number, height: number, crouch: number, burst: number, stride = 0, shortStanceSec?: number): Gait => {
  const k = Math.max(intensity(v), burst);
  const duty = sprintDuty(v, cadence, height);
  const pxPerM = 32 / height;
  // 撑地这一段髋往前走多远（像素）：落地时脚在髋前 42%、蹬地时在髋后 58%，各自够不着就停在最远处（脚滑）
  const travel = ((v * duty) / cadence) * pxPerM;
  const kneeTd = lerp(22, 18, k) + 6 * crouch;
  const swingKnee = SWING_KNEE.jog.map((a, i) => lerp(lerp(a, SWING_KNEE.sprint[i]!, k), SWING_KNEE.long[i]!, stride) + (i === 1 ? 8 * crouch : 0));
  // 撑地太短（opts.shortStanceSec）：flat 0 照原样，1 蹬离不蹬直、撑地正中不屈
  const flat = shortStanceSec === undefined ? 0 : smoothstep01((shortStanceSec - duty / cadence) / (0.3 * shortStanceSec));
  const kneeTo0 = lerp(16, 8, k) + 6 * crouch - 4 * stride;
  const kneeTo = flat > 0 ? lerp(kneeTo0, Math.max(kneeTo0, swingKnee[0]!), flat) : kneeTo0;
  const reachAt = (knee: number) => LEG * Math.cos((knee / 2) * D2R) * 0.97;
  const xTd = Math.min(travel * 0.42, reachAt(kneeTd) * Math.sin(TD_LINE * D2R));
  const xTo = -Math.min(travel * 0.58, reachAt(kneeTo) * Math.sin((TO_LINE + 10 * stride) * D2R));
  const apexM = (lerp(0.03, 0.12, k) + 0.06 * clamp01((v - 20) / 20)) * (1 - 0.5 * crouch) * (1 + 0.5 * burst);
  const kneeMid0 = lerp(50, 58, k) + 12 * crouch + 10 * burst - 18 * stride;
  return {
    duty,
    // 撑地正中膝屈到 50～58°：这时髋比落地、蹬地两头都低（跑的缓冲；屈得少就成了走路那种撑地正中髋最高）
    stance: { kneeTd, kneeMid: flat > 0 ? lerp(kneeMid0, (kneeTd + kneeTo) / 2, flat) : kneeMid0, kneeTo, xTd, xTo },
    swingThigh: SWING_THIGH.jog.map((a, i) => lerp(lerp(a, SWING_THIGH.sprint[i]!, k), SWING_THIGH.long[i]!, stride)),
    swingKnee,
    apex: apexM * pxPerM,
    k,
  };
};

// 撑地（τ：0 落地 → 1 蹬离地）：脚在髋前的距离按时间线性往后挪（脚钉地、身子匀速过去），膝先屈后伸，两节腿反解出大腿角；hip = 髋离地高（像素）
const stanceLeg = (g: Gait, tau: number): Leg & { hip: number } => {
  const s = g.stance;
  const knee = lerp(s.kneeTd, s.kneeTo, tau) + (s.kneeMid - (s.kneeTd + s.kneeTo) / 2) * Math.sin(Math.PI * tau);
  const reach = LEG * Math.cos((knee / 2) * D2R);
  const x = clamp(lerp(s.xTd, s.xTo, tau), -0.97 * reach, 0.97 * reach);
  const line = Math.asin(x / reach) / D2R;
  return { thigh: line + knee / 2, knee, hip: reach * Math.cos(line * D2R) };
};

// 单调三次插值（PCHIP，Fritsch–Butland 切线）：关键姿态处是极值的就停在那，不冲过头；xs 递增
const pchip = (xs: readonly number[], ys: readonly number[], x: number) => {
  const n = xs.length;
  const d = xs.slice(0, -1).map((x0, i) => (ys[i + 1]! - ys[i]!) / (xs[i + 1]! - x0));
  const m = xs.map((_, i) => {
    if (i === 0) return d[0]!;
    if (i === n - 1) return d[n - 2]!;
    const [d0, d1] = [d[i - 1]!, d[i]!];
    if (d0 * d1 <= 0) return 0;
    const [h0, h1] = [xs[i]! - xs[i - 1]!, xs[i + 1]! - xs[i]!];
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  });
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]!) i++;
  const h = xs[i + 1]! - xs[i]!;
  return hermite(ys[i]!, m[i]! * h, ys[i + 1]!, m[i + 1]! * h, clamp01((x - xs[i]!) / h));
};

// 摆动（σ：0 蹬离地 → 1 落地）：两头接撑地的反解，两头外面各垫一个撑地正中的点定切线
const swingLeg = (g: Gait, sigma: number): Leg => {
  const [to, td, mid] = [stanceLeg(g, 1), stanceLeg(g, 0), stanceLeg(g, 0.5)];
  const pad = (0.5 * g.duty) / (1 - g.duty);
  const xs = [-pad, 0, ...SWING_KNOTS, 1, 1 + pad];
  return {
    thigh: pchip(xs, [mid.thigh, to.thigh, ...g.swingThigh, td.thigh, mid.thigh], sigma),
    knee: pchip(xs, [mid.knee, to.knee, ...g.swingKnee, td.knee, mid.knee], sigma),
  };
};

/** 一条腿在自己的相位 φ（0 落地）的角，和撑地时的髋高（腾空时 null） */
const legAt = (g: Gait, phi: number): Leg & { hip: number | null } => {
  if (phi < g.duty) return stanceLeg(g, phi / g.duty);
  return { ...swingLeg(g, (phi - g.duty) / (1 - g.duty)), hip: null };
};

export type SprintState = {
  pose: FigurePose;
  /** 撑地的脚（腾空时 null） */
  stanceFoot: 'R' | 'L' | null;
  /** 0～1：这一步的腾空进度（撑地时 −1） */
  flight: number;
};

/**
 * 疾跑一帧：loc 是这一刻落脚的地面点（场景坐标，z = 地面高），yaw 跑的朝向（同 FigurePose，正 = 往左），cycles 周期数，v 米/秒。
 * 出来的 pose 腿、臂、肘、膝、前倾、拧都摆好了，ground 0，loc 的 z 含髋的起伏（按 opts.height 换算）。
 */
export const sprintState = (loc: readonly number[], yaw: number, cycles: number, v: number, opts: SprintOpts = {}): SprintState => {
  const height = opts.height ?? 1.875;
  const cadence = opts.cadence ?? sprintCadence(v);
  const crouch = clamp01(opts.crouch ?? 0);
  const burst = clamp01(opts.burst ?? 0);
  const g = gaitFor(Math.max(3, v), Math.max(0.5, cadence), height, crouch, burst, clamp01(opts.stride ?? 0), opts.shortStanceSec);
  const phi = mod(cycles, 1);
  const phiL = mod(cycles + 0.5, 1);
  const legR = legAt(g, phi);
  const legL = legAt(g, phiL);
  // 髋高：撑地时由撑地那条腿定；腾空时从蹬地那一刻的高度走到落地那一刻的高度，中间拱起 apex；哪条腿伸得比这还低就以它为准（不扎进地里）
  const stepPhase = mod(phi, 0.5); // 这一步从落地算起
  let hip: number;
  let flight = -1;
  if (legR.hip !== null) hip = legR.hip;
  else if (legL.hip !== null) hip = legL.hip;
  else {
    flight = (stepPhase - g.duty) / (0.5 - g.duty);
    const [hTo, hTd] = [stanceLeg(g, 1).hip, stanceLeg(g, 0).hip];
    hip = Math.max(lerp(hTo, hTd, flight) + 4 * g.apex * flight * (1 - flight), legReach(legR), legReach(legL));
  }
  const lean = sprintLean(v) + 8 * crouch + 12 * burst;
  const pitch = -lean;
  // 摆臂：右臂和左腿同相，左腿大腿抬到最高时右臂摆到最前
  const armPeak = g.duty + SWING_KNOTS[2]! * (1 - g.duty) - 0.5;
  const fR = Math.cos(2 * Math.PI * (phi - armPeak));
  const fL = -fR;
  const k = g.k;
  const [armMid, armAmp] = [lerp(10, 12, k), lerp(42, 68, k)];
  const [elbowMid, elbowAmp] = [lerp(86, 90, k), lerp(10, 18, k)];
  // 髋跟着前腿转（右腿在前 = 往左转），胸反着拧（右臂在前 = 右肩往前送 = twist 正）；头抵掉两样，朝着跑的方向
  const [hipTurn, chestTurn] = [lerp(5, 7, k), lerp(7, 10, k)];
  const pelvisYaw = -hipTurn * fR;
  const twist = (hipTurn + chestTurn) * fR;
  const pxToM = height / 32;
  const pose: FigurePose = {
    ...standPose([loc[0]!, loc[1]!, loc[2]! + (hip - LEG) * pxToM]),
    yaw: yaw + pelvisYaw,
    pitch,
    ground: 0,
    twist,
    headYaw: -(pelvisYaw + twist),
    headPitch: lean - 6,
    legR: legR.thigh - pitch,
    kneeR: legR.knee,
    legL: legL.thigh - pitch,
    kneeL: legL.knee,
    armR: armMid + armAmp * fR,
    elbowR: elbowMid + elbowAmp * fR,
    armRRoll: 6 + 6 * fR,
    armL: armMid + armAmp * fL,
    elbowL: elbowMid + elbowAmp * fL,
    armLRoll: 6 + 6 * fL,
  };
  return { pose, stanceFoot: legR.hip !== null ? 'R' : legL.hip !== null ? 'L' : null, flight };
};

/** 疾跑一帧的姿势（sprintState 的 pose） */
export const sprintPose = (loc: readonly number[], yaw: number, cycles: number, v: number, opts?: SprintOpts): FigurePose => sprintState(loc, yaw, cycles, v, opts).pose;

/** 喂给 sprintState 的那几样（编排每一刻算姿势用的同一份） */
export type SprintSample = { loc: readonly number[]; yaw: number; cycles: number; v: number; opts?: SprintOpts };
export type SprintStep = { t: number; at: [number, number, number]; dir: [number, number, number]; foot: 'R' | 'L' };
/**
 * 一段疾跑里每一步落脚：sample(t) 给 t 秒（编排的段内秒）喂 sprintState 的那几样，t0～t1 里周期数每过一个整数（右脚）、半整数（左脚）记一步（周期数要随 t 增加）。
 * t = 那只脚落地那一刻（二分到周期数正好到那一格）；at = 那一刻那只脚的脚底（pointAt，场景坐标，z 就是地面）；dir = 跑的方向（loc 的水平速度，停着就按 yaw）。
 * 直接喂 借刀/戏/类型.ts 的 env `{ kind: 'steps', steps }`（库/特效/环境交互计划.ts 的 footstepsFx 踢碎渣扬尘）。整段算一次存起来，别每帧算。
 * 落地以后脚钉地；12 米/秒以上撑地太短钉不住，脚往前滑（30 米/秒约 0.19 米/帧），按帧看到的脚底比 at 往前一点。
 */
export const sprintSteps = (sample: (t: number) => SprintSample, t0: number, t1: number, dt = 1 / 240): SprintStep[] => {
  const half = (t: number) => 2 * sample(t).cycles;
  // 周期数 × 2 第一次到 target 的那一刻（取到了的那一头：相位刚过 0，sprintState 里这只脚已经撑地）
  const crossing = (lo: number, hi: number, target: number) => {
    if (half(lo) >= target) return lo;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (half(mid) < target) lo = mid;
      else hi = mid;
    }
    return hi;
  };
  const steps: SprintStep[] = [];
  let next = Math.ceil(half(t0) - 1e-9);
  for (let ta = t0; ta < t1; ) {
    const tb = Math.min(t1, ta + dt);
    for (const hb = half(tb); next <= hb; next++) {
      const t = crossing(ta, tb, next);
      const s = sample(t);
      const foot = mod(next, 2) === 0 ? 'R' : 'L';
      const pose = sprintState(s.loc, s.yaw, s.cycles, s.v, s.opts).pose;
      const [ua, ub] = [Math.max(t0, t - 1e-3), Math.min(t1, t + 1e-3)];
      const [p, q] = [sample(ua).loc, sample(ub).loc];
      const [vx, vy] = [(q[0]! - p[0]!) / (ub - ua), (q[1]! - p[1]!) / (ub - ua)];
      const speed = Math.hypot(vx, vy);
      const dir: [number, number, number] = speed > 0.25 ? [vx / speed, vy / speed, 0] : [-Math.sin(s.yaw * D2R), Math.cos(s.yaw * D2R), 0];
      steps.push({ t, at: pointAt(pose, foot === 'R' ? 'footR' : 'footL', s.opts?.height ?? 1.875), dir, foot });
    }
    ta = tb;
  }
  return steps;
};

/** 速度按关键点 [秒, 米/秒] 线性变：τ 秒时跑过的路、速度、周期数（∫sprintCadence dτ）。同 跑步.ts 的 speedProfile，那边积的就是同一个步频 */
export { speedProfile as sprintProfile } from './跑步.ts';

/** 两节腿反解：脚底在髋前 fwd、髋下 down（像素，同 骨架.tsx 大腿、小腿各 6）时大腿和世界竖直的夹角、膝弯（度）。够不着就伸直了指过去。摆着地的姿势（落地、急刹、跪）用 */
export const footIK = (fwd: number, down: number): { thigh: number; knee: number } => {
  const dist = Math.min(LEG * 0.999, Math.hypot(fwd, down));
  const knee = (2 * Math.acos(dist / LEG)) / D2R;
  const line = Math.atan2(fwd, down) / D2R;
  return { thigh: line + knee / 2, knee };
};
/** 身高 height 格的人，像素换米 */
export const pxToM = (px: number, height = 1.875) => (px * height) / 32;
