// 动势（用户 12-01「打斗动作细节也不够多，感觉人物就像平移一样」）：她冲、刹、拐、转身时身子自己带出来的预备、甩开和收势。原创，系数是 Agent 取的。
// 轨迹（不带浮动的 位）的加速度换到身子坐标（前、右、上）喂给几只阻尼弹簧：下身连袍子、披风、左臂像挂着的摆，往加速度反方向甩、刹住往前甩，过头再荡回来；
// 前倾、侧倾在 倾（亚波伦演出.ts 的 tiltAt，按当下速度、加速度的静态倾角）之外多一段跟过头；头稳着看人，朝向要变头先转过去，上身跟着拧；
// 起冲前先往反方向收一下（打戏「蓄—斩—停—收」的蓄）；每次出手往后坐一下。
// 弹簧只吃加速度、转速和出手：悬停、匀速时输入是 0，停稳半秒就回到 0。
// 从 起 秒按固定步长往后积分、表懒着往后长：Remotion 多进程乱序取帧，哪个进程先要哪一秒算出来都一样。
import type { V3 } from '@engine/model/parts.tsx';

export type MomentumSettings = {
  /** 从这一秒起积分（之前静止） */
  start: number;
  /** 定格：从 [0] 秒到 [1] 秒收到 0，之后一直是 0（第 2 幕末盘张满、杖指着他亮相，是封面和第 4 幕离杖的起点，用户看过的定格不晃） */
  settle?: readonly [number, number];
  /** 腿能单独甩（第 5 幕，袍摆让腿会让开）。长施法袍罩着腿时（第 2、4 幕：施法裙体检管着腿鞋不出裙面、屈膝不过 16 度）只甩下身，腿和袍子一起摆 */
  freeLegs?: boolean;
  /** 出手的时刻：每下往后坐一下 */
  recoilTimes?: readonly number[];
};
/** 前倾、侧倾跟过头要和这一幕的 倾 用同一套系数（亚波伦演出.ts 的 TiltSettings 的子集） */
export type MomentumLean = { perSpeed: number; perAccel: number; limit: number };

/** 盖在姿势上的转角增量（度，[x, y, z]）和脚底的位移（格） */
export type MomentumPose = { bones: Record<string, V3>; loc: V3 };

const dt = 1 / 240;

// 弹簧：x'' = ω²(目标 − x) − 2ζω x'。频率、阻尼照布料和挂着的手脚估：下身、手臂一秒摆两下左右，披风更快更飘，身子的跟过头约 37%
const springs = {
  lowerPitch: [11.3, 0.32], lowerRoll: [11.3, 0.32],
  pitchSlow: [12, 0.32], pitchFast: [40, 1], bankSlow: [12, 0.32], bankFast: [40, 1],
  headNod: [15, 0.35], headLead: [20, 0.8], twist: [12, 0.3],
  armSwing: [12, 0.3], armOut: [11, 0.3], forearm: [9, 0.4],
  cape1: [16, 0.22], cape2: [14, 0.24], recoil: [15, 0.45],
  legR: [13.2, 0.3], legL: [11.6, 0.3], kneeR: [11, 0.35], kneeL: [10, 0.35], legSide: [12, 0.3],
  skirtFB: [17.6, 0.25], skirtUp: [17.6, 0.25], skirtSide: [16, 0.25],
} as const satisfies Record<string, readonly [number, number]>;
type SpringName = keyof typeof springs;
const springNames = Object.keys(springs) as SpringName[];
const slot = Object.fromEntries(springNames.map((name, index) => [name, index])) as Record<SpringName, number>;

/** 每格/秒² 的加速度给多少度的目标角（静态：一直这么加速时摆到的角） */
const perAccel = { lower: 0.026, head: 0.008, arm: 0.03, armUp: 0.012, armOut: 0.024, cape: 0.03, capeUp: 0.014, leg: 0.03, legUp: 0.016, knee: 0.024, kneeUp: 0.02, legSide: 0.02, skirt: 0.03, skirtUp: 0.022, skirtSide: 0.024 };
/** 出手一下往后坐的冲量（度/秒，喂给 后坐 那只弹簧），约 4 度 */
const recoilKick = 120;
/** 头比身子早转多少：看后面 0.12 秒朝向要转多少，先转一半 */
const headLeadSec = 0.12, twistLeadSec = 0.06;

// 预备：速度从停着（前 0.15 秒都不到 2.5 格/秒）冒过 6 格/秒、后面 0.3 秒里冲过 15 格/秒，算一次起冲
const rest = { sec: 0.15, below: 2.5 }, launch = { over: 6, peakWithin: 0.3, peak: 15 };
/** 提前多久开始收、冲出去以后多久收完：蓄 0.16 秒（约 10 帧）、出手时 0.07 秒弹开 */
const coilSec = 0.16, releaseSec = 0.07;

const soft = (x: number, limit: number) => limit * Math.tanh(x / limit);
const wrap180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

type Launch = { sec: number; dir: V3; strength: number };
type Coil = { pitch: number; bank: number; lower: number; bow: number; arm: number; loc: V3 };
const scaleCoil = (c: Coil, k: number): Coil => ({ pitch: c.pitch * k, bank: c.bank * k, lower: c.lower * k, bow: c.bow * k, arm: c.arm * k, loc: [c.loc[0] * k, c.loc[1] * k, c.loc[2] * k] });

export const defineMomentum = (settings: MomentumSettings, lean: MomentumLean | undefined, posAt: (sec: number) => V3, yawAt: (sec: number) => number, breakpoints: readonly number[]) => {
  const timeAt = (i: number) => settings.start + i * dt;
  /** (t(i), t(j)] 里有没有瞬移 */
  const jumps = (i: number, j: number) => breakpoints.some((d) => d > timeAt(i) && d <= timeAt(j));

  // 轨迹、朝向按步缓存（下标从 −2 起）
  const positions: V3[] = [], yaws: number[] = [];
  const pos = (i: number) => (positions[i + 2] ??= posAt(timeAt(i)));
  const yawOf = (i: number) => (yaws[i + 2] ??= yawAt(timeAt(i)));
  /** 第 i 步的速度、加速度（场景坐标）：中心差分，跨瞬移时换成单边 */
  const kinematics = (i: number): { v: V3; a: V3 } => {
    const [lo, mid, hi] = !jumps(i - 1, i + 1) ? [i - 1, i, i + 1] : !jumps(i - 2, i) ? [i - 2, i - 1, i] : [i, i + 1, i + 2];
    const [p, q, r] = [pos(lo), pos(mid), pos(hi)];
    const offset = i - mid;
    const v = [0, 1, 2].map((k) => (r[k]! - p[k]!) / (2 * dt) + offset * (r[k]! - 2 * q[k]! + p[k]!) / dt) as V3;
    const a = [0, 1, 2].map((k) => (r[k]! - 2 * q[k]! + p[k]!) / (dt * dt)) as V3;
    return { v, a };
  };
  /** 往后看 秒 朝向要转多少度，不看过瞬移 */
  const yawAhead = (i: number, sec: number) => {
    let j = i + Math.round(sec / dt);
    while (j > i && jumps(i, j)) j--;
    return wrap180(yawOf(j) - yawOf(i));
  };
  const bodyFrame = (vec: V3, yawDeg: number): V3 => {
    const r = (yawDeg * Math.PI) / 180;
    return [vec[0] * -Math.sin(r) + vec[1] * Math.cos(r), vec[0] * Math.cos(r) + vec[1] * Math.sin(r), vec[2]];
  };

  // 起冲：懒着往后扫，扫到要用的地方再往后 预备 + 峰值窗
  const launches: Launch[] = [];
  const speeds: number[] = [];
  let scanned = 0;
  const speedAt = (i: number) => (speeds[i] ??= Math.hypot(...kinematics(i).v));
  const scanTo = (until: number) => {
    const restSteps = Math.round(rest.sec / dt), peakSteps = Math.round(launch.peakWithin / dt);
    for (; scanned <= until; scanned++) {
      const i = scanned;
      if (i < 1 || speedAt(i) < launch.over || speedAt(i - 1) >= launch.over) continue;
      let calm = true;
      for (let k = Math.max(0, i - restSteps); k < i && calm; k++) calm = speedAt(k) < rest.below || jumps(k, i);
      if (!calm || i - restSteps < 0) continue;
      let peak = 0, peakIndex = i;
      for (let k = i; k <= i + peakSteps; k++) if (!jumps(i, k) && speedAt(k) > peak) [peak, peakIndex] = [speedAt(k), k];
      if (peak < launch.peak) continue;
      // 方向取冲到一半快的那一刻；起冲时刻往前推到速度刚离开 0 的地方（越过 6 格/秒时已经冲出去一截了）
      let half = i;
      while (half < peakIndex && speedAt(half) < peak / 2) half++;
      const v = kinematics(half).v, speed = Math.hypot(...v) || 1;
      let begin = i;
      while (begin > 0 && speedAt(begin - 1) > 0.5 && speedAt(begin - 1) < speedAt(begin)) begin--;
      launches.push({ sec: timeAt(begin), dir: bodyFrame([v[0] / speed, v[1] / speed, v[2] / speed], yawOf(begin)), strength: Math.min(1, Math.max(0.35, (peak - 10) / 40)) });
    }
  };
  const coilAt = (sec: number): Coil => {
    scanTo(Math.ceil((sec - settings.start + coilSec + 0.2) / dt));
    let pitch = 0, bank = 0, lower = 0, bow = 0, arm = 0, dip = 0;
    const loc: V3 = [0, 0, 0];
    for (const { sec: t0, dir, strength } of launches) {
      if (sec < t0 - coilSec || sec > t0 + releaseSec) continue;
      const e = strength * (sec < t0 - 0.03 ? smooth((sec - (t0 - coilSec)) / (coilSec - 0.03)) : 1 - smooth((sec - (t0 - 0.03)) / (releaseSec + 0.03)));
      const [forward, right, up] = dir;
      pitch += -9 * forward * e;
      bank += -7 * right * e;
      lower += -7 * forward * e - 8 * Math.max(0, up) * e;
      bow += (4 + 4 * Math.max(0, up)) * e;
      arm += 16 * forward * e;
      dip += (-0.14 * Math.max(0, up) + 0.1 * Math.max(0, -up)) * e;
      // 往冲的反方向退一点（水平），世界坐标在 at 里换
      loc[0] += -0.22 * forward * e;
      loc[1] += -0.22 * right * e;
    }
    loc[2] = dip;
    return { pitch, bank, lower, bow, arm, loc };
  };

  // 弹簧积分表：rows[i] 是 t(i) 那一刻各弹簧的 x
  const n = springNames.length;
  const x = new Float64Array(n), v = new Float64Array(n);
  const rows: Float64Array[] = [x.slice()];
  const recoilTimes = [...(settings.recoilTimes ?? [])].sort((a, b) => a - b);
  const clampLean = (value: number) => (lean ? Math.max(-lean.limit, Math.min(lean.limit, value)) : 0);
  const extendTo = (index: number) => {
    while (rows.length <= index) {
      const i = rows.length - 1;
      const { v: vel, a: acc } = kinematics(i);
      const yaw = yawOf(i);
      const [vf, vr] = bodyFrame(vel, yaw);
      const [af, ar, au] = bodyFrame(acc, yaw);
      const leanPitch = lean ? clampLean(lean.perSpeed * vf + lean.perAccel * af) : 0;
      const leanBank = lean ? clampLean(lean.perSpeed * vr + lean.perAccel * ar) : 0;
      const target: Record<SpringName, number> = {
        lowerPitch: perAccel.lower * af, lowerRoll: -perAccel.lower * ar,
        pitchSlow: leanPitch, pitchFast: leanPitch, bankSlow: leanBank, bankFast: leanBank,
        headNod: -perAccel.head * af,
        headLead: Math.max(-24, Math.min(24, -0.5 * yawAhead(i, headLeadSec))),
        twist: Math.max(-10, Math.min(10, -0.3 * yawAhead(i, twistLeadSec))),
        armSwing: perAccel.arm * af + perAccel.armUp * au, armOut: -perAccel.armOut * ar, forearm: -0.45 * x[slot.armSwing]!,
        cape1: perAccel.cape * af - perAccel.capeUp * au, cape2: perAccel.cape * af - perAccel.capeUp * au, recoil: 0,
        // 往下掉时腿飘起来往前提，往上蹿时腿只是垂直（不往后甩）
        legR: perAccel.leg * af + perAccel.legUp * Math.min(0, au), legL: perAccel.leg * af + perAccel.legUp * Math.min(0, au),
        kneeR: perAccel.knee * af - perAccel.kneeUp * au, kneeL: perAccel.knee * af - perAccel.kneeUp * au, legSide: -perAccel.legSide * ar,
        skirtFB: perAccel.skirt * af, skirtUp: perAccel.skirtUp * au, skirtSide: -perAccel.skirtSide * ar,
      };
      const [t0, t1] = [timeAt(i), timeAt(i + 1)];
      for (const kickSec of recoilTimes) if (kickSec > t0 && kickSec <= t1) v[slot.recoil] += recoilKick;
      for (let k = 0; k < n; k++) {
        const [omega, zeta] = springs[springNames[k]!];
        v[k] += (omega * omega * (target[springNames[k]!] - x[k]!) - 2 * zeta * omega * v[k]!) * dt;
        x[k] += v[k]! * dt;
      }
      rows.push(x.slice());
    }
  };
  const springsAt = (sec: number): Float64Array => {
    const u = Math.max(0, (sec - settings.start) / dt);
    const i = Math.floor(u), frac = u - i;
    extendTo(i + 1);
    const [a, b] = [rows[i]!, rows[i + 1]!];
    return a.map((value, k) => value + (b[k]! - value) * frac);
  };

  /** 这一刻要盖上去的转角增量（度）和脚底位移；下身、腿、袍摆那几路（lowerBodyBones）落地站着时由演出按 悬浮 权重收掉 */
  const at = (sec: number): MomentumPose => {
    const hold = settings.settle ? 1 - smooth((sec - settings.settle[0]) / (settings.settle[1] - settings.settle[0])) : 1;
    if (hold <= 0) return { bones: {}, loc: [0, 0, 0] };
    const s = springsAt(sec);
    const get = (name: SpringName) => s[slot[name]]! * hold;
    const coil = scaleCoil(coilAt(sec), hold);
    const dynPitch = soft(get('pitchSlow') - get('pitchFast'), 10);
    const dynBank = soft(get('bankSlow') - get('bankFast'), 10);
    const recoil = soft(get('recoil'), 8);
    const pitch = dynPitch + coil.pitch - recoil;
    // MAllBody 的 z 正 = 往她左边倒；这里的侧倾按「往右为正」算，盖上去取负
    const bank = dynBank + coil.bank;
    const bones: Record<string, V3> = {
      MAllBody: [pitch, 0, -bank],
      DownBody: [soft(get('lowerPitch'), 16) + coil.lower + 0.4 * recoil, 0, soft(get('lowerRoll'), 12)],
      // 后坐不进上身：离杖那一下要「不扭腰」（转身连续性.test.ts），身子整个往后坐
      UpBody: [coil.bow, soft(get('twist'), 10), 0],
      // 头稳着：身子多倒的那部分头往回找六成；刹住时头往前一点头
      Head: [soft(get('headNod'), 8) - 0.6 * pitch + 0.5 * recoil - 0.5 * coil.bow, soft(get('headLead'), 24), 0.6 * bank],
      LeftArm: [soft(get('armSwing'), 26) + coil.arm + 0.8 * recoil, 0, Math.max(-22, Math.min(6, soft(get('armOut'), 22)))],
      LeftForeArm: [soft(get('forearm'), 14), 0, 0],
      pfh1: [soft(get('cape1'), 30), 0, 0],
      pfh2: [soft(get('cape2'), 30), 0, 0],
    };
    if (settings.freeLegs) {
      const side = soft(get('legSide'), 10);
      Object.assign(bones, {
        RightLeg: [soft(get('legR'), 22), 0, side], LeftLeg: [soft(get('legL'), 22), 0, side],
        RightLowerLeg: [soft(get('kneeR'), 20), 0, 0], LeftLowerLeg: [soft(get('kneeL'), 20), 0, 0],
        FrontSkirt: [soft(get('skirtFB') + get('skirtUp'), 20), 0, 0], BackSkirt: [soft(get('skirtFB') - get('skirtUp'), 20), 0, 0],
        LeftSkirt: [0, 0, soft(0.6 * get('skirtUp') + get('skirtSide'), 14)], RightSkirt: [0, 0, soft(-0.6 * get('skirtUp') + get('skirtSide'), 14)],
      });
    }
    const r = (yawAt(sec) * Math.PI) / 180;
    const [forwardX, forwardY, rightX, rightY] = [-Math.sin(r), Math.cos(r), Math.cos(r), Math.sin(r)];
    const loc: V3 = [coil.loc[0] * forwardX + coil.loc[1] * rightX, coil.loc[0] * forwardY + coil.loc[1] * rightY, coil.loc[2]];
    return { bones, loc };
  };
  return { at };
};

/** 下身、腿、袍摆这几路：落地站着时不甩（演出按 悬浮 权重乘上去） */
export const lowerBodyBones = new Set(['DownBody', 'RightLeg', 'LeftLeg', 'RightLowerLeg', 'LeftLowerLeg', 'FrontSkirt', 'BackSkirt', 'LeftSkirt', 'RightSkirt']);
