// 链布料：长袍这类垂下来的布条。每条是一串质点（第 0 个钉在身上，往下依次是各节末端），在世界坐标里照惯性甩，往目标形状拉回去，
// 相邻两条保持间距不裂开，碰到身体（方盒）就推出去（用户 12-01「人物 布料都要建模型 处理碰撞 避免穿模」）。
// 记的是偏离量 r = 质点 − 目标（目标 = 动画、手摆、袍摆让腿合出来的那一刻袍子该在的样子）：r 照有阻尼的弹簧回到 0，推它的是目标自己的加速度
// （身子一加速、一刹、一转，布落在后面、甩过头再收回来）。目标匀速或不动时 r 一直是 0，布和目标一模一样。
// 碰撞只拦「比目标陷得更深」：取样点离方盒表面不得近于 min(让出, 目标那一点离表面多远)。目标本来就贴着、插着的地方（腰上那截袍子本来就和大腿方盒叠着）照旧，布自己甩进去的推出来。
// 推的方向照目标在方盒哪一面外头（不照布这一点离哪面近）：薄的方盒（胸前长带）一步穿过去也推回目标那一侧，不会卡在另一边回不来。
// 冲刺几帧就冲出去，身子的加速度上千格/秒²，照物理算布会甩飞：推布的加速度按 加速度上限 软封顶。
// 固定步长从 起 秒往后推、状态存表、表懒着往后长：Remotion 多进程乱序取帧，哪一秒先要都算出一样的结果（同 动势.ts）。
// 目标和方盒按 取样步长 求一次，中间线性插；断点（瞬移）前后不插，那一下不算加速度。纯计算。

export type V3 = [number, number, number];
/** 方盒：中心、三根单位轴、沿三根轴的半长（世界坐标） */
export type ClothBox = { center: V3; axes: readonly [V3, V3, V3]; half: V3 };
/** 一条布这一刻的目标：点（第 0 个是钉点）；每个点处从点到布中线的偏移、横向半宽（碰撞在中线和两边取样） */
export type ClothChain = { points: readonly V3[]; center: readonly V3[]; lateral: readonly V3[] };
export type ClothSample = { chains: readonly ClothChain[]; boxes: readonly ClothBox[] };
export type ChainClothSettings = {
  start: number;
  /** 链在一圈里的先后：相邻两条（首尾也算）同一层的点保持间距 */
  ring?: readonly number[];
  /** 第 1 个点起每层偏离量的固有角频率（弧度/秒）、阻尼比；层数多于给的取最后一个 */
  omega: readonly number[];
  zeta: readonly number[];
  /** 偏离量最多到这一点离钉点距离的几成（过了七成开始软压） */
  maxDeviation: readonly number[];
  /** 相邻链间距只许在目标间距的 [下限, 上限] 倍之间 */
  neighborSlack?: readonly [number, number];
  /** 一圈里每步把各条的偏离量往左右两条的平均拉多少（0～1）：像布面把相邻几条连着，各甩各的会在下摆错出台阶 */
  ringCoupling?: number;
  /** [跟的链, 被跟的链]：每步把前者的偏离量往后者拉 跟随 那么多（侧片副本跟原片） */
  follow?: readonly (readonly [number, number])[];
  followCoupling?: number;
  /** 取样点离方盒表面至少多远（格）：布的半厚加余量 */
  clearance: number;
  /** 推布的加速度软封顶（格/秒²），不给不封 */
  accelLimit?: number;
  dt?: number;
  sampleDt?: number;
  iterations?: number;
  breakpoints?: readonly number[];
};

type Flat = { p: Float64Array; c: Float64Array; l: Float64Array; boxes: Float64Array; chainSphere: Float64Array; boxSphere: Float64Array };
const BOX = 15;

/** 点在方盒坐标里沿三根轴离中心多远，写进 out */
const boxLocal = (b: Float64Array, o: number, px: number, py: number, pz: number, out: Float64Array) => {
  const dx = px - b[o]!, dy = py - b[o + 1]!, dz = pz - b[o + 2]!;
  for (let i = 0; i < 3; i++) out[i] = dx * b[o + 3 + 3 * i]! + dy * b[o + 4 + 3 * i]! + dz * b[o + 5 + 3 * i]!;
};

const lerpArray = (a: Float64Array, b: Float64Array, f: number) => {
  const out = new Float64Array(a.length);
  for (let j = 0; j < a.length; j++) out[j] = a[j]! + (b[j]! - a[j]!) * f;
  return out;
};
const hypot3 = (a: Float64Array, i: number, b: Float64Array, j: number) => Math.hypot(a[i]! - b[j]!, a[i + 1]! - b[j + 1]!, a[i + 2]! - b[j + 2]!);

export const defineChainCloth = (settings: ChainClothSettings, sampleAt: (sec: number) => ClothSample) => {
  const dt = settings.dt ?? 1 / 120;
  const h = settings.sampleDt ?? 1 / 60;
  const iterations = settings.iterations ?? 3;
  const [slackLo, slackHi] = settings.neighborSlack ?? [0.7, 1.35];
  const breakpoints = [...(settings.breakpoints ?? [])].sort((a, b) => a - b);
  const crosses = (a: number, b: number) => breakpoints.some((d) => d > a && d <= b);
  const first = sampleAt(settings.start);
  const lengths = first.chains.map((c) => c.points.length);
  const offsets = lengths.map((_, i) => lengths.slice(0, i).reduce((s, n) => s + n, 0));
  const total = lengths.reduce((s, n) => s + n, 0);
  const boxCount = first.boxes.length;
  const ring = settings.ring ?? [];
  const pick = (arr: readonly number[], k: number) => arr[Math.min(k - 1, arr.length - 1)]!;
  const maxReach = Math.max(...settings.maxDeviation);

  const flatten = (s: ClothSample): Flat => {
    if (s.chains.length !== lengths.length || s.boxes.length !== boxCount || s.chains.some((c, i) => c.points.length !== lengths[i])) throw new Error('链布料：取样的链数、点数、方盒数和第一次不一样');
    const [p, c, l] = [new Float64Array(total * 3), new Float64Array(total * 3), new Float64Array(total * 3)];
    const chainSphere = new Float64Array(lengths.length * 4);
    s.chains.forEach((chain, ci) => {
      let [mx, my, mz] = [0, 0, 0];
      chain.points.forEach((pt, k) => {
        const i = (offsets[ci]! + k) * 3;
        for (let j = 0; j < 3; j++) {
          p[i + j] = pt[j]!;
          c[i + j] = chain.center[k]![j]!;
          l[i + j] = chain.lateral[k]![j]!;
        }
        mx += pt[0];
        my += pt[1];
        mz += pt[2];
      });
      const n = chain.points.length;
      [mx, my, mz] = [mx / n, my / n, mz / n];
      const [top, end] = [chain.points[0]!, chain.points[n - 1]!];
      const reach = Math.hypot(end[0] - top[0], end[1] - top[1], end[2] - top[2]);
      let radius = 0;
      chain.points.forEach((pt, k) => (radius = Math.max(radius, Math.hypot(pt[0] - mx, pt[1] - my, pt[2] - mz) + Math.hypot(...chain.lateral[k]!) + Math.hypot(...chain.center[k]!))));
      chainSphere.set([mx, my, mz, radius + reach * maxReach + settings.clearance], ci * 4);
    });
    const boxes = new Float64Array(boxCount * BOX);
    const boxSphere = new Float64Array(boxCount * 4);
    s.boxes.forEach((b, i) => {
      boxes.set([...b.center, ...b.axes[0], ...b.axes[1], ...b.axes[2], ...b.half], i * BOX);
      boxSphere.set([...b.center, Math.hypot(...b.half)], i * 4);
    });
    return { p, c, l, boxes, chainSphere, boxSphere };
  };
  const samples = new Map<number, Flat>();
  const sampleIndex = (i: number) => {
    let s = samples.get(i);
    if (!s) samples.set(i, (s = flatten(i === 0 ? first : sampleAt(settings.start + i * h))));
    return s;
  };
  // 每个取样点处目标的加速度（二阶差分）；跨断点、开头那一点算 0
  const accels = new Map<number, Float64Array>();
  const accelIndex = (i: number) => {
    let a = accels.get(i);
    if (a) return a;
    a = new Float64Array(total * 3);
    const t = settings.start + i * h;
    if (i > 0 && !crosses(t - h, t + h)) {
      const [prev, cur, next] = [sampleIndex(i - 1).p, sampleIndex(i).p, sampleIndex(i + 1).p];
      for (let j = 0; j < a.length; j++) a[j] = (next[j]! - 2 * cur[j]! + prev[j]!) / (h * h);
    }
    accels.set(i, a);
    return a;
  };
  // 每对取样之间可能碰上的（链, 方盒）：两头哪一头的外包球挨着就算
  const pairCache = new Map<number, Int32Array>();
  const pairsBetween = (i: number) => {
    let pairs = pairCache.get(i);
    if (pairs) return pairs;
    const [a, b] = [sampleIndex(i), sampleIndex(i + 1)];
    const list: number[] = [];
    for (let ci = 0; ci < lengths.length; ci++)
      for (let bi = 0; bi < boxCount; bi++)
        if ([a, b].some((s) => hypot3(s.chainSphere, ci * 4, s.boxSphere, bi * 4) < s.chainSphere[ci * 4 + 3]! + s.boxSphere[bi * 4 + 3]!)) list.push(ci, bi);
    pairCache.set(i, (pairs = Int32Array.from(list)));
    return pairs;
  };
  /** 这一秒的目标（两次取样之间线性插；跨断点取断点那一侧） */
  const targetAt = (sec: number) => {
    const u = (sec - settings.start) / h;
    const i = Math.floor(u + 1e-9);
    const f = u - i;
    const [a, b] = [sampleIndex(i), sampleIndex(i + 1)];
    const pairs = pairsBetween(i);
    const cut = breakpoints.find((d) => d > settings.start + i * h && d <= settings.start + (i + 1) * h);
    if (cut !== undefined || f < 1e-12) {
      const s = cut !== undefined && sec >= cut ? b : a;
      return { p: s.p, c: s.c, l: s.l, boxes: s.boxes, pairs };
    }
    const boxes = lerpArray(a.boxes, b.boxes, f);
    // 插出来的轴重新归一（相邻两次取样之间转得少，不再正交化）
    for (let bi = 0; bi < boxCount; bi++)
      for (let ax = 0; ax < 3; ax++) {
        const o = bi * BOX + 3 + ax * 3;
        const n = Math.hypot(boxes[o]!, boxes[o + 1]!, boxes[o + 2]!) || 1;
        boxes[o] = boxes[o]! / n;
        boxes[o + 1] = boxes[o + 1]! / n;
        boxes[o + 2] = boxes[o + 2]! / n;
      }
    return { p: lerpArray(a.p, b.p, f), c: lerpArray(a.c, b.c, f), l: lerpArray(a.l, b.l, f), boxes, pairs };
  };
  type Target = ReturnType<typeof targetAt>;
  const accelAt = (sec: number) => {
    const u = (sec - settings.start) / h;
    const i = Math.floor(u + 1e-9);
    return lerpArray(accelIndex(i), accelIndex(i + 1), u - i);
  };

  const loc = new Float64Array(3);
  const probesPerChain = (ci: number) => (lengths[ci]! - 1) * 6;
  /**
   * 链 ci 和方盒 bi：每层的点、每节的中点，各在布中线和两边取样。量（measure）时把目标上每个取样点许的最近距离、目标在哪一面外头（轴、正负）写进 allow；
   * 不量时把 x 里陷得比许的深的往那一面推出去（点：这一点挪；中点：两头一起平移，上头是钉点就全推给下头）
   */
  const collide = (x: Float64Array, tgt: Target, ci: number, bi: number, allow: Float64Array, measure: boolean) => {
    const base = offsets[ci]!, n = lengths[ci]!;
    let slot = 0;
    for (let k = 1; k < n; k++) {
      const i = (base + k) * 3, j = (base + k - 1) * 3;
      for (let mid = 0; mid < 2; mid++)
        for (let lam = -1; lam <= 1; lam++) {
          const probe = (pos: Float64Array, d: number) =>
            mid ? (pos[i + d]! + pos[j + d]! + tgt.c[i + d]! + tgt.c[j + d]! + lam * (tgt.l[i + d]! + tgt.l[j + d]!)) / 2 : pos[i + d]! + tgt.c[i + d]! + lam * tgt.l[i + d]!;
          const ob = bi * BOX;
          if (measure) {
            const [px, py, pz] = [probe(tgt.p, 0), probe(tgt.p, 1), probe(tgt.p, 2)];
            boxLocal(tgt.boxes, ob, px, py, pz, loc);
            let axis = 0;
            for (let a = 1; a < 3; a++) if (Math.abs(loc[a]!) - tgt.boxes[ob + 12 + a]! > Math.abs(loc[axis]!) - tgt.boxes[ob + 12 + axis]!) axis = a;
            // 许的距离沿推的那根轴量（目标在棱角外头时比到方盒的最短距离大），目标自己正好不被推
            allow[slot * 3] = Math.min(settings.clearance, Math.abs(loc[axis]!) - tgt.boxes[ob + 12 + axis]!);
            allow[slot * 3 + 1] = axis;
            allow[slot * 3 + 2] = loc[axis]! < 0 ? -1 : 1;
            slot++;
            continue;
          }
          const [need, axis, side] = [allow[slot * 3]!, allow[slot * 3 + 1]!, allow[slot * 3 + 2]!];
          slot++;
          boxLocal(tgt.boxes, ob, probe(x, 0), probe(x, 1), probe(x, 2), loc);
          // 只管挨着方盒的（各向放宽 让出 的盒子里）：离得远、在另一侧外头的不隔着方盒去拽
          const reach = settings.clearance;
          if (Math.abs(loc[0]!) >= tgt.boxes[ob + 12]! + reach || Math.abs(loc[1]!) >= tgt.boxes[ob + 13]! + reach || Math.abs(loc[2]!) >= tgt.boxes[ob + 14]! + reach) continue;
          const push = tgt.boxes[ob + 12 + axis]! + need - side * loc[axis]!;
          if (push <= 0) continue;
          const [wi, wj] = !mid ? [1, 0] : k === 1 ? [2, 0] : [1, 1];
          for (let d = 0; d < 3; d++) {
            const dir = side * tgt.boxes[ob + 3 + 3 * axis + d]!;
            x[i + d] = x[i + d]! + dir * push * wi;
            if (wj) x[j + d] = x[j + d]! + dir * push * wj;
          }
        }
    }
  };

  // states[n] = 第 n 步末的偏离量（states[0]、states[1] 都是起点：起步时没有速度）
  const states: Float64Array[] = [new Float64Array(total * 3), new Float64Array(total * 3)];
  const step = (n: number) => {
    const [r, rPrev] = [states[n]!, states[n - 1]!];
    const t0 = settings.start + (n - 1) * dt, t1 = t0 + dt;
    const accel = accelAt(t0);
    if (settings.accelLimit !== undefined) {
      const cap = settings.accelLimit;
      for (let j = 0; j < accel.length; j += 3) {
        const a = Math.hypot(accel[j]!, accel[j + 1]!, accel[j + 2]!);
        if (a < 1e-12) continue;
        const f = (cap * Math.tanh(a / cap)) / a;
        accel[j] = accel[j]! * f;
        accel[j + 1] = accel[j + 1]! * f;
        accel[j + 2] = accel[j + 2]! * f;
      }
    }
    const tgt = targetAt(t1);
    const next = new Float64Array(total * 3);
    for (let ci = 0; ci < lengths.length; ci++) {
      const pin = offsets[ci]! * 3;
      for (let k = 1; k < lengths[ci]!; k++) {
        const w = pick(settings.omega, k), z = pick(settings.zeta, k);
        const i = (offsets[ci]! + k) * 3;
        for (let d = 0; d < 3; d++) next[i + d] = r[i + d]! + (r[i + d]! - rPrev[i + d]!) * (1 - 2 * z * w * dt) - (w * w * r[i + d]! + accel[i + d]!) * dt * dt;
        // 软限：过了七成往回压
        const limit = pick(settings.maxDeviation, k) * hypot3(tgt.p, i, tgt.p, pin);
        const len = Math.hypot(next[i]!, next[i + 1]!, next[i + 2]!);
        const knee = 0.7 * limit;
        if (limit > 0 && len > knee) {
          const squeezed = knee + 0.3 * limit * Math.tanh((len - knee) / (0.3 * limit));
          for (let d = 0; d < 3; d++) next[i + d] = (next[i + d]! * squeezed) / len;
        }
      }
    }
    const coupling = settings.ringCoupling ?? 0;
    if (coupling > 0 && ring.length > 2) {
      const before = next.slice();
      for (let a = 0; a < ring.length; a++) {
        const [c, left, right] = [ring[a]!, ring[(a + ring.length - 1) % ring.length]!, ring[(a + 1) % ring.length]!];
        const n = Math.min(lengths[c]!, lengths[left]!, lengths[right]!);
        for (let k = 1; k < n; k++)
          for (let d = 0; d < 3; d++) {
            const [i, l, r] = [(offsets[c]! + k) * 3 + d, (offsets[left]! + k) * 3 + d, (offsets[right]! + k) * 3 + d];
            next[i] = before[i]! + coupling * ((before[l]! + before[r]!) / 2 - before[i]!);
          }
      }
    }
    for (const [c, lead] of settings.follow ?? []) {
      const kf = settings.followCoupling ?? 0;
      for (let k = 1; k < Math.min(lengths[c]!, lengths[lead]!); k++)
        for (let d = 0; d < 3; d++) {
          const [i, l] = [(offsets[c]! + k) * 3 + d, (offsets[lead]! + k) * 3 + d];
          next[i] = next[i]! + kf * (next[l]! - next[i]!);
        }
    }
    const x = new Float64Array(total * 3);
    for (let j = 0; j < x.length; j++) x[j] = tgt.p[j]! + next[j]!;
    const allows: Float64Array[] = [];
    for (let q = 0; q < tgt.pairs.length; q += 2) {
      const allow = new Float64Array(probesPerChain(tgt.pairs[q]!) * 3);
      collide(x, tgt, tgt.pairs[q]!, tgt.pairs[q + 1]!, allow, true);
      allows.push(allow);
    }
    for (let it = 0; it < iterations; it++) {
      // 节长照这一刻目标的节长（袍子整体拉长时跟着长）
      for (let ci = 0; ci < lengths.length; ci++)
        for (let k = 1; k < lengths[ci]!; k++) {
          const [i, j] = [(offsets[ci]! + k) * 3, (offsets[ci]! + k - 1) * 3];
          const rest = hypot3(tgt.p, i, tgt.p, j), l = hypot3(x, i, x, j) || 1e-12;
          const corr = (l - rest) / l;
          const [wj, wi] = k === 1 ? [0, 1] : [0.35, 0.65];
          for (let d = 0; d < 3; d++) {
            const delta = (x[i + d]! - x[j + d]!) * corr;
            x[j + d] = x[j + d]! + delta * wj;
            x[i + d] = x[i + d]! - delta * wi;
          }
        }
      for (let a = 0; a < ring.length; a++) {
        const [ca, cb] = [ring[a]!, ring[(a + 1) % ring.length]!];
        for (let k = 1; k < Math.min(lengths[ca]!, lengths[cb]!); k++) {
          const [i, j] = [(offsets[ca]! + k) * 3, (offsets[cb]! + k) * 3];
          const rest = hypot3(tgt.p, i, tgt.p, j), l = hypot3(x, i, x, j) || 1e-12;
          const goal = Math.min(rest * slackHi, Math.max(rest * slackLo, l));
          if (Math.abs(goal - l) < 1e-12) continue;
          const corr = ((l - goal) / l) * 0.5;
          for (let d = 0; d < 3; d++) {
            const delta = (x[j + d]! - x[i + d]!) * corr;
            x[i + d] = x[i + d]! + delta;
            x[j + d] = x[j + d]! - delta;
          }
        }
      }
      for (let q = 0, a = 0; q < tgt.pairs.length; q += 2, a++) collide(x, tgt, tgt.pairs[q]!, tgt.pairs[q + 1]!, allows[a]!, false);
    }
    for (let j = 0; j < x.length; j++) next[j] = x[j]! - tgt.p[j]!;
    for (const o of offsets) next.fill(0, o * 3, o * 3 + 3);
    states[n + 1] = next;
  };
  /** 这一秒各链各点的偏离量（世界坐标，格；按 链、点 平铺，每点三个数）。起 秒以前是 0 */
  const deviationAt = (sec: number): Float64Array => {
    if (sec <= settings.start) return new Float64Array(total * 3);
    const u = (sec - settings.start) / dt;
    const n = Math.floor(u);
    while (states.length <= n + 2) step(states.length - 1);
    return lerpArray(states[n + 1]!, states[n + 2]!, u - n);
  };
  return { deviationAt, offsets, lengths };
};
