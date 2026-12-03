// 刀气（纯模块）：飞出去的月牙斩击波，路上把墙切开——切口一道发光的线留在墙上，切线上面那一截整块顺着切面滑下来、掉到地上，切缝里崩出碎渣和破坏粒子。
// 出处：拔刀剑：重锋 1.9.65 EntityDrive + DriveRenderer（字节码）：drive.obj 月牙（内外半径 80/130、跨 20°～160°）缩放 0.015、乘刀色加在画面上；
//   速度默认 2 格/刻（40 格/秒），每刻 ×0.99；寿命 10 刻（波刀龙胆 20 刻）；透明度 max(0, 0.75 − (t/寿命)⁴)；水平版 roll 0、纵版 −90。模组里刀气碰到方块就没了，
//   这里照任务书改成穿墙切过去（用户 12-02：打斗要和环境交互）。
// 切墙的做法（不改 方块崩碎计划.ts，借它的画法）：切面 = 月牙所在平面（飞的方向 + 月牙的侧向），宽 = 月牙两头的横向跨度。
//   被切面穿过的实心格是「切口格」，外露的面上画切口线（切面和那个面的交线）；切面以上、和切口连着的实心格（最高 maxChunkHeight 格）是「上半截」；
//   上半截和它旁边一圈实心格从头一刀切到的时刻起在地形网格里藏掉，换成方块崩碎的整块碎块画（真实方块贴图，静止的一圈 = 原位不动，上半截一起滑、一起掉，不转 = 一整块）。
//   所以这里拼出一份和 planBreaks 同形状的 BreakPlan（只有碎块和破坏粒子），画布的 breaks / BlockBreaks、hideBoxesAt 原样能用。
// 坐标：场景坐标（Z 朝上，格），原点 = 方块格的 origin；方块格按游戏坐标查（同 方块崩碎计划.ts）。时间：秒。确定性：随机按种子。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, easeOutQuad } from '../../../engine/core/数学.ts';
import { faceStride } from '../../../engine/voxel/真实方块表.ts';
import type { BreakParticleSpec, BreakPlan, BreakWorld, DebrisPiece } from '../方块崩碎计划.ts';
import type { FxLight } from '../动态光.tsx';
import type { GlowItem, Rgb } from '../命中火花状态.ts';
import type { CrescentFrame } from './斩击弧状态.ts';
import { SA_COLORS, glowLine, rgbHex, rngFor, sparkGlows, unitOnSphere, type SparkBirth, vAdd, vAddScaled, vCross, vDot, vLen, vNorm, vRotate, vScale, vSub } from './共用.ts';

export type Drive = {
  /** 刀气生成（出手）的时刻 */
  sec: number;
  /** 生成点 = 月牙的环心（场景） */
  from: V3;
  /** 飞的方向 */
  dir: V3;
  /** 绕飞的方向转多少度：0 = 月牙平躺（横斩），−90 = 竖着（纵斩）；切面跟着转 */
  roll?: number;
  /** 格/秒，默认 40（模组 2 格/刻） */
  speed?: number;
  /** 外半径，默认 2.2（模组 1.95） */
  radius?: number;
  /** 默认 0.6 秒 */
  lifeSec?: number;
  intensity?: number;
  color?: Rgb;
  seed?: number;
};

const D2R = Math.PI / 180;
const ARC_FROM = 20 * D2R, ARC_TO = 160 * D2R; // drive.obj 的月牙跨度
const BAND = 1 - 80 / 130;
const speedOf = (d: Drive) => d.speed ?? 40;
const lifeOf = (d: Drive) => d.lifeSec ?? 0.6;
const radiusOf = (d: Drive) => d.radius ?? 2.2;

/** 飞的方向 f、月牙侧向 s（roll 0 时是右手边）、切面法线 n */
const driveAxes = (d: Drive) => {
  const f = vNorm(d.dir);
  const s0 = vNorm(vCross(f, [0, 0, 1]));
  const s = vRotate(s0, f, (d.roll ?? 0) * D2R);
  return { f, s, n: vNorm(vCross(s, f)) };
};
/** 环心这一刻在哪（不受寿命限制，切墙按它算） */
const driveCenterAt = (d: Drive, sec: number): V3 => vAddScaled(d.from, driveAxes(d).f, speedOf(d) * Math.max(0, sec - d.sec));

export const driveFrame = (d: Drive, sec: number): CrescentFrame | null => {
  const t = sec - d.sec, L = lifeOf(d);
  if (t < 0 || t >= L) return null;
  const { f, s } = driveAxes(d);
  const p = t / L;
  // 生成那两帧从小长到整个（模组是生成就整个，这里免得凭空冒出）
  const grow = 0.55 + 0.45 * easeOutQuad(clamp01(t / 0.05));
  return {
    center: driveCenterAt(d, sec),
    e1: s,
    e2: f,
    rOut: radiusOf(d) * grow,
    band: BAND,
    a0: ARC_FROM,
    a1: ARC_TO,
    alpha: (Math.max(0, 0.75 - p ** 4) / 0.75) * (d.intensity ?? 1),
    scroll: -0.35 - 0.15 * p,
    color: d.color ?? SA_COLORS.body,
    rim: 1.25,
    taper: 1,
  };
};

/** 刀气身后的速度线（月牙两头和正中往后拖三条细亮线）和头上的灯 */
export const driveGlows = (d: Drive, sec: number): GlowItem[] => {
  const fr = driveFrame(d, sec);
  if (!fr) return [];
  const { f } = driveAxes(d);
  const out: GlowItem[] = [];
  const trail = Math.min(speedOf(d) * 0.06, speedOf(d) * (sec - d.sec));
  for (const ang of [ARC_FROM + 0.12, Math.PI / 2, ARC_TO - 0.12]) {
    const tip = vAdd(fr.center, vAdd(vScale(fr.e1, fr.rOut * 0.97 * Math.cos(ang)), vScale(fr.e2, fr.rOut * 0.97 * Math.sin(ang))));
    out.push(...glowLine(vAddScaled(tip, f, -trail), tip, 0.012, SA_COLORS.rim, 0.55 * fr.alpha, 3.5, 0.22));
  }
  return out;
};
export const driveLights = (d: Drive, sec: number, peak = 8): FxLight[] => {
  const fr = driveFrame(d, sec);
  if (!fr) return [];
  return [{ at: vAddScaled(fr.center, driveAxes(d).f, fr.rOut * 0.85), color: rgbHex(SA_COLORS.rim), intensity: peak * fr.alpha, distance: 9 }];
};

// ======================= 切墙 =======================
export type DriveCutOptions = {
  /** 上半截最多算到切面以上几格，默认 7 */
  maxChunkHeight?: number;
  /** 地面高度（场景 z），上半截掉到这里停，默认 0（古城4x 城地面方块顶 = 游戏 y −50） */
  floorZ?: number;
  /** 这一块最后一刀切到以后停多久才开始滑（「斩—停—滑」），默认 0.25 秒 */
  slideDelay?: number;
  /** 顺着切面滑多久再离开切面往下掉，默认 0.4 秒 */
  slideSec?: number;
  /** 往刀气飞的方向推（格/秒），默认 3：上半截被推离墙面再掉 */
  push?: number;
  /** 切口线亮多久（秒），默认 1.8 */
  lineLinger?: number;
  /** 每个切口格崩几块碎渣，默认 2 */
  chips?: number;
  seed?: number;
};
/** 一段切口线：两端（场景）、切到的时刻、在第几块上半截上（跟着它滑；−1 = 留在墙上） */
export type CutLine = { a: V3; b: V3; sec: number; part: number };
export type DriveCut = {
  drive: Drive;
  lines: CutLine[];
  /** 拼好的崩碎计划（碎块 = 一圈静止 + 上半截 + 碎渣；破坏粒子），给画布的 breaks 或 BlockBreaks */
  plan: BreakPlan;
  /** 头一刀切到、最后一刀切到、最早开始滑、最晚落地的时刻 */
  firstCutSec: number;
  lastCutSec: number;
  slideSec: number;
  landSec: number;
  /** 第 part 块上半截这一刻挪了多少（场景向量） */
  partOffset: (part: number, sec: number) => V3;
  stats: { cut: number; chunk: number; parts: number; ring: number; lines: number };
};

type Cell = { gx: number; gy: number; gz: number; idx: number; c: V3; u: number; w: number; h: number };
// 六个方向（场景坐标，同 DebrisPiece.tex 的顺序：+x −x +y −y +z −z）和对应的游戏格偏移（场景 +y = 游戏 −z，场景 +z = 游戏 +y）
const DIRS: { n: V3; g: [number, number, number] }[] = [
  { n: [1, 0, 0], g: [1, 0, 0] },
  { n: [-1, 0, 0], g: [-1, 0, 0] },
  { n: [0, 1, 0], g: [0, 0, -1] },
  { n: [0, -1, 0], g: [0, 0, 1] },
  { n: [0, 0, 1], g: [0, 1, 0] },
  { n: [0, 0, -1], g: [0, -1, 0] },
];
const farTime = 1e9;
const identity: [number, number, number, number] = [0, 0, 0, 1];
type Seg = DebrisPiece['segs'][number];

/** 一面方块（中心 c、外法线 dir）和切面的交线（没交到给 null） */
const faceCut = (c: V3, dir: V3, p0: V3, n: V3): [V3, V3] | null => {
  // 面的四个角
  const fc = vAddScaled(c, dir, 0.5);
  const ax: V3 = Math.abs(dir[0]) > 0.5 ? [0, 1, 0] : [1, 0, 0];
  const ay = vCross(dir, ax);
  const corners = [
    vAdd(fc, vAdd(vScale(ax, -0.5), vScale(ay, -0.5))),
    vAdd(fc, vAdd(vScale(ax, 0.5), vScale(ay, -0.5))),
    vAdd(fc, vAdd(vScale(ax, 0.5), vScale(ay, 0.5))),
    vAdd(fc, vAdd(vScale(ax, -0.5), vScale(ay, 0.5))),
  ];
  const sd = corners.map((q) => vDot(vSub(q, p0), n));
  const pts: V3[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const a = sd[i]!, b = sd[j]!;
    if ((a < 0 && b >= 0) || (a >= 0 && b < 0)) {
      const k = a / (a - b);
      pts.push(vAdd(corners[i]!, vScale(vSub(corners[j]!, corners[i]!), k)));
    }
  }
  if (pts.length < 2) return null;
  // 贴着面往外挪一点，不和面抢深度
  return [vAddScaled(pts[0]!, dir, 0.012), vAddScaled(pts[1]!, dir, 0.012)];
};

export const planDriveCut = (drive: Drive, world: BreakWorld, opts: DriveCutOptions = {}): DriveCut => {
  const { grid, origin } = world;
  const [ox, oy, oz] = origin;
  const { blockProps, faceTable, blockTint } = grid.table;
  const biome = world.biome ?? 'minecraft:deep_dark';
  const maxH = opts.maxChunkHeight ?? 7;
  const floorZ = opts.floorZ ?? 0;
  const seed = opts.seed ?? drive.seed ?? 5;
  const { f, s, n } = driveAxes(drive);
  const R = radiusOf(drive), speed = speedOf(drive);
  const halfW = R * Math.cos(ARC_FROM);
  const reach = speed * lifeOf(drive) + R;
  const cellCenter = (gx: number, gy: number, gz: number): V3 => [gx - ox + 0.5, oz - gz - 0.5, gy - oy + 0.5];
  const solid = (gx: number, gy: number, gz: number) => {
    const i = grid.indexOf(gx, gy, gz);
    return i >= 0 && grid.paletteSolid[grid.cells[i]!] === 1 && !grid.paletteLiquid[grid.cells[i]!];
  };
  // 切面带子的包围盒（游戏坐标）
  const pts: V3[] = [];
  for (const u of [0, reach]) for (const w of [-halfW, halfW]) for (const h of [-1, maxH + 1]) pts.push(vAdd(drive.from, vAdd(vScale(f, u), vAdd(vScale(s, w), vScale(n, h)))));
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!)));
  const hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)));
  const gxs = [Math.floor(lo[0]! + ox) - 1, Math.floor(hi[0]! + ox) + 1];
  const gys = [Math.floor(lo[2]! + oy) - 1, Math.floor(hi[2]! + oy) + 1];
  const gzs = [Math.floor(oz - hi[1]!) - 1, Math.floor(oz - lo[1]!) + 1];
  const ext = 0.5 * (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]));
  const cut: Cell[] = [];
  const cand = new Map<number, Cell>();
  for (let gx = gxs[0]!; gx <= gxs[1]!; gx++)
    for (let gy = gys[0]!; gy <= gys[1]!; gy++)
      for (let gz = gzs[0]!; gz <= gzs[1]!; gz++) {
        if (!solid(gx, gy, gz)) continue;
        const c = cellCenter(gx, gy, gz);
        const d = vSub(c, drive.from);
        const u = vDot(d, f), w = vDot(d, s), h = vDot(d, n);
        if (u < 0 || u > reach || Math.abs(w) > halfW) continue;
        const cell: Cell = { gx, gy, gz, idx: grid.indexOf(gx, gy, gz), c, u, w, h };
        if (Math.abs(h) <= ext) cut.push(cell);
        if (h > 0 && h <= maxH) cand.set(cell.idx, cell);
      }
  const cutSecOf = (c: Cell) => drive.sec + Math.max(0, (c.u - Math.sqrt(Math.max(0, R * R - c.w * c.w))) / speed);
  // 上半截：从切口格里中心在切面以上的那些出发，沿实心邻格往上连（只走候选格）；连不到一起的各算一块，各自按自己最后一刀切到的时刻滑
  const partOf = new Map<number, number>();
  const parts: Cell[][] = [];
  for (const seedCell of cut) {
    if (seedCell.h <= 0 || partOf.has(seedCell.idx)) continue;
    const id = parts.length;
    const members: Cell[] = [seedCell];
    partOf.set(seedCell.idx, id);
    for (let qi = 0; qi < members.length; qi++) {
      const c = members[qi]!;
      for (const { g } of DIRS) {
        const i = grid.indexOf(c.gx + g[0], c.gy + g[1], c.gz + g[2]);
        const nb = i >= 0 ? cand.get(i) : undefined;
        if (nb && !partOf.has(nb.idx)) {
          partOf.set(nb.idx, id);
          members.push(nb);
        }
      }
    }
    parts.push(members);
  }
  // 一圈：上半截的实心邻格（不在上半截里），原位画成静止碎块，免得网格藏格以后露洞
  const ring = new Map<number, Cell>();
  for (const members of parts)
    for (const c of members)
      for (const { g } of DIRS) {
        const gx = c.gx + g[0], gy = c.gy + g[1], gz = c.gz + g[2];
        const i = grid.indexOf(gx, gy, gz);
        if (i < 0 || partOf.has(i) || ring.has(i) || !solid(gx, gy, gz)) continue;
        const cc = cellCenter(gx, gy, gz);
        const d = vSub(cc, drive.from);
        ring.set(i, { gx, gy, gz, idx: i, c: cc, u: vDot(d, f), w: vDot(d, s), h: vDot(d, n) });
      }

  const cutSecs = cut.map(cutSecOf);
  const firstCutSec = cutSecs.length ? Math.min(...cutSecs) : drive.sec;
  const lastCutSec = cutSecs.length ? Math.max(...cutSecs) : drive.sec;
  const slideDur = opts.slideSec ?? 0.4;
  const push = opts.push ?? 3;
  // 顺着切面往下的方向（切面平躺时只有推）
  const up: V3 = [0, 0, 1];
  const downhillRaw = vSub(vScale(n, vDot(up, n)), up);
  const tilt = vLen(downhillRaw);
  const downhill = tilt > 1e-4 ? vScale(downhillRaw, 1 / tilt) : ([0, 0, 0] as V3);
  const g = world.gravity ?? 32;
  const aSlide = g * tilt * 0.8;
  const slideOffset = (tau: number): V3 => vAdd(vScale(downhill, 0.5 * aSlide * tau * tau), vScale(f, push * tau));
  const slideVel = (tau: number): V3 => vAdd(vScale(downhill, aSlide * tau), vScale(f, push));
  const endSlide = slideOffset(slideDur), vEnd = slideVel(slideDur);
  // 每一块：开始滑的时刻（它自己最后一刀 + 停一下）、离开切面以后带着滑的速度抛物线往下掉、最低那格的底碰到地面停
  const motions = parts.map((members) => {
    const ownCuts = members.filter((c) => Math.abs(c.h) <= ext).map(cutSecOf);
    const start = Math.max(...ownCuts) + (opts.slideDelay ?? 0.25);
    const bottom = Math.min(...members.map((c) => c.c[2] - 0.5));
    const dropZ = bottom + endSlide[2] - floorZ;
    const fallSec = dropZ > 0 ? (vEnd[2] + Math.sqrt(vEnd[2] * vEnd[2] + 2 * g * dropZ)) / g : 0;
    return { start, land: start + slideDur + fallSec, fallSec };
  });
  const offsetOf = (part: number, sec: number): V3 => {
    const m = motions[part];
    if (!m || sec <= m.start) return [0, 0, 0];
    const tau = sec - m.start;
    if (tau <= slideDur) return slideOffset(tau);
    const t2 = Math.min(tau - slideDur, m.fallSec);
    return [endSlide[0] + vEnd[0] * t2, endSlide[1] + vEnd[1] * t2, endSlide[2] + vEnd[2] * t2 - 0.5 * g * t2 * t2];
  };
  const slideStart = motions.length ? Math.min(...motions.map((m) => m.start)) : lastCutSec;
  const landSec = motions.length ? Math.max(...motions.map((m) => m.land)) : lastCutSec;

  // 方块的六面贴图、染色（同 方块崩碎计划.ts 的 cubeInfo、tintOf）
  const info = (cell: Cell) => {
    const voxel = grid.paletteVoxel[grid.cells[cell.idx]!]!;
    const faces = faceTable[voxel]!;
    const byDir = [-1, -1, -1, -1, -1, -1];
    let tinted = 0, any = -1, side = -1;
    for (let k = 0; k < faces.length; k += faceStride) {
      const dir = faces[k]!, tex = faces[k + 2]!;
      if (any < 0) any = tex;
      if (dir < 4 && side < 0) side = tex;
      if (dir < 6 && byDir[dir]! < 0) {
        byDir[dir] = tex;
        if (faces[k + 4]) tinted |= 1 << dir;
      }
    }
    const fallback = side >= 0 ? side : any;
    const tex = byDir.map((t, d) => (t >= 0 ? t : d >= 4 ? (byDir[d ^ 1]! >= 0 ? byDir[d ^ 1]! : fallback) : fallback));
    const c = blockProps.tint[voxel] ? blockTint(voxel, biome, cell.gx, cell.gz) : 0xffffff;
    const tint: [number, number, number] = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
    return { tex, tinted, tint, particle: side >= 0 ? side : any };
  };

  const debris: DebrisPiece[] = [];
  const restAt = (t0: number, p: V3): Seg => ({ kind: 'rest', t0, p, q: identity });
  const pieceOf = (cell: Cell, ci: number, segs: Seg[], startSec: number, goneSec = farTime): DebrisPiece => {
    const nf = info(cell);
    return { cell: ci, startSec, size: [1, 1, 1], tex: nf.tex, tintMask: nf.tinted, tint: nf.tint, uvRect: [0, 0, 1], v0: [0, 0, 0], axis: [0, 0, 1], spin: 0, restSec: startSec, goneSec, shrink: 0, segs };
  };
  let ci = 0;
  for (const c of ring.values()) debris.push(pieceOf(c, ci++, [restAt(firstCutSec, c.c)], firstCutSec));
  // 上半截：停 → 每 1/120 秒一段直线（顺着解析的滑、掉取样）→ 落地停
  const step = 1 / 120;
  const motionSegs = (c: Cell, part: number): Seg[] => {
    const { start, land } = motions[part]!;
    const segs: Seg[] = [restAt(firstCutSec, c.c)];
    for (let t = start; t < land - 1e-9; t += step) {
      const t1 = Math.min(land, t + step);
      const a = offsetOf(part, t), b = offsetOf(part, t1);
      const v: V3 = vScale(vSub(b, a), 1 / Math.max(1e-6, t1 - t));
      segs.push({ kind: 'fly', t0: t, p0: vAdd(c.c, a), v0: v, g: 0, q0: identity, axis: [0, 0, 1], spin: 0 });
    }
    segs.push(restAt(land, vAdd(c.c, offsetOf(part, land))));
    return segs;
  };
  parts.forEach((members, part) => {
    for (const c of members) debris.push(pieceOf(c, ci++, motionSegs(c, part), firstCutSec));
  });

  // 切口线：切口格外露的面和切面的交线
  const lines: CutLine[] = [];
  for (const c of cut) {
    const sec = cutSecOf(c);
    for (const { n: dn, g: dg } of DIRS) {
      if (solid(c.gx + dg[0], c.gy + dg[1], c.gz + dg[2])) continue;
      const seg = faceCut(c.c, dn, drive.from, n);
      if (seg) lines.push({ a: seg[0], b: seg[1], sec, part: partOf.get(c.idx) ?? -1 });
    }
  }

  // 碎渣、破坏粒子：从切口线上崩出来，往外法线和飞的方向甩
  const particles: BreakParticleSpec[] = [];
  const nChips = opts.chips ?? 2;
  cut.forEach((c, k) => {
    const sec = cutSecOf(c);
    const nf = info(c);
    const r = rngFor(seed, k);
    // 切口格在切面上的那个点（格心投到切面）
    const onPlane = vAddScaled(c.c, n, -c.h);
    for (let j = 0; j < nChips; j++) {
      const sz = 0.12 + 0.14 * r();
      const v0 = vAdd(vAdd(vScale(f, 3 + 5 * r()), vScale(n, 1 + 3 * r())), vScale(unitOnSphere(r), 2.5));
      const axis = unitOnSphere(r);
      const spin = 10 + 14 * r();
      const p0 = vAdd(onPlane, vScale(unitOnSphere(r), 0.3));
      // 抛物线掉到地面
      const dz = p0[2] - floorZ;
      const tl = (v0[2] + Math.sqrt(v0[2] * v0[2] + 2 * g * Math.max(0, dz))) / g;
      const land: V3 = [p0[0] + v0[0] * tl, p0[1] + v0[1] * tl, floorZ + sz / 2];
      debris.push({
        cell: ci++,
        startSec: sec,
        size: [sz, sz, sz],
        tex: nf.tex,
        tintMask: nf.tinted,
        tint: nf.tint,
        uvRect: [r() * (1 - sz), r() * (1 - sz), sz],
        v0,
        axis,
        spin,
        restSec: sec + tl,
        goneSec: sec + tl + 1.6,
        // 碎渣最后 0.4 秒缩没（同 方块崩碎计划.ts 的碎块，不一下子消失）
        shrink: 0.4,
        segs: [
          { kind: 'fly', t0: sec, p0, v0, g, q0: identity, axis, spin },
          { kind: 'rest', t0: sec + tl, p: land, q: identity },
        ],
      });
    }
    // 原版 TerrainParticle：格/刻的初速，寿命 4～40 刻
    const color: [number, number, number] = [0.77 * nf.tint[0], 0.77 * nf.tint[1], 0.77 * nf.tint[2]];
    for (let j = 0; j < 12; j++) {
      const v: V3 = vAdd(vScale(f, (0.08 + 0.12 * r()) * 1.2), vScale(unitOnSphere(r), 0.08));
      particles.push({ sec, p0: vAdd(onPlane, vScale(unitOnSphere(r), 0.4)), v0: v, life: 8 + Math.floor(20 * r()), half: 0.05 + 0.05 * r(), tex: nf.particle, uo: Math.floor(r() * 4), vo: Math.floor(r() * 4), color, floor: floorZ });
    }
  });

  // 网格里藏的格：一圈 + 上半截，头一刀切到那一刻起（同一个数组，网格只重建一次）
  const box = (c: Cell) => [c.c[0] - 0.5 + 0.02, c.c[1] - 0.5 + 0.02, c.c[2] - 0.5 + 0.001, c.c[0] + 0.5 - 0.02, c.c[1] + 0.5 - 0.02, c.c[2] + 0.5 - 0.02];
  const hidden = [...ring.values(), ...parts.flat()].map(box);
  const plan: BreakPlan = {
    world,
    events: [],
    cells: [],
    perEvent: [],
    debris,
    particles,
    dust: [],
    trails: [],
    faces: { pos: new Float32Array(0), nor: new Float32Array(0), uv: new Float32Array(0), tex: new Float32Array(0), tint: new Float32Array(0), ao: new Float32Array(0), win: new Float32Array(0), index: new Uint32Array(0), faceCount: 0 },
    hideGroups: hidden.length ? [{ sec: firstCutSec, boxes: hidden }] : [],
    breakSecOf: new Map(),
    stats: { cells: 0, debris: debris.length, chips: 0, particles: particles.length, faces: 0, dust: 0, ms: 0 },
  };
  return { drive, lines, plan, firstCutSec, lastCutSec, slideSec: slideStart, landSec, partOffset: offsetOf, stats: { cut: cut.length, chunk: parts.reduce((k, m) => k + m.length, 0), parts: parts.length, ring: ring.size, lines: lines.length } };
};

/** 切口线这一刻的光片：切到那一下白热、粗，0.2 秒退成青白的细线，留 lineLinger 秒淡完（越到后面越偏刀蓝）；上半截上的跟着滑。
 *  切到那一下沿切口往刀气飞的方向崩一串火星（磨出来的那种） */
export const driveCutGlows = (cut: DriveCut, sec: number, lineLinger = 1.8): GlowItem[] => {
  const out: GlowItem[] = [];
  for (const l of cut.lines) {
    const t = sec - l.sec;
    if (t < 0 || t >= lineLinger) continue;
    const hot = Math.exp(-t / 0.08);
    const u = t / lineLinger;
    const fade = 1 - u * u;
    const off = l.part >= 0 ? cut.partOffset(l.part, sec) : undefined;
    const a = off ? vAdd(l.a, off) : l.a, b = off ? vAdd(l.b, off) : l.b;
    const color: Rgb = [SA_COLORS.rim[0] * (1 - 0.45 * u) + 0.0, SA_COLORS.rim[1] * (1 - 0.2 * u), SA_COLORS.rim[2]];
    out.push(...glowLine(a, b, 0.032 + 0.06 * hot, color, (0.85 + 0.15 * hot) * fade, 4.5, 0.38 + 0.25 * hot));
  }
  out.push(...sparkGlowsOfCut(cut, sec));
  return out;
};
const cutSparkCache = new WeakMap<DriveCut, SparkBirth[]>();
const sparkGlowsOfCut = (cut: DriveCut, sec: number): GlowItem[] => {
  let births = cutSparkCache.get(cut);
  if (!births) {
    const { f, n } = driveAxes(cut.drive);
    births = [];
    cut.lines.forEach((l, i) => {
      const r = rngFor((cut.drive.seed ?? 5) + 77, i);
      for (let j = 0; j < 3; j++) {
        const k = r();
        const p = vAdd(l.a, vScale(vSub(l.b, l.a), k));
        const v = vAdd(vAdd(vScale(f, 6 + 10 * r()), vScale(n, (r() - 0.3) * 5)), vScale(unitOnSphere(r), 3));
        births!.push({ sec: l.sec + 0.01 * r(), p, v });
      }
    });
    cutSparkCache.set(cut, births);
  }
  return sparkGlows(births, sec, { life: 0.45, drag: 5, gravity: 14, width: 0.022, seed: (cut.drive.seed ?? 5) + 78 });
};
/** 切口的灯：切到那一下亮，之后留一点余光 */
export const driveCutLights = (cut: DriveCut, sec: number): FxLight[] => {
  if (!cut.lines.length) return [];
  const t = sec - cut.firstCutSec;
  if (t < 0 || t > 1.8) return [];
  const mid = cut.lines.reduce<V3>((acc, l) => vAdd(acc, vScale(vAdd(l.a, l.b), 0.5 / cut.lines.length)), [0, 0, 0]);
  return [{ at: mid, color: rgbHex(SA_COLORS.rim), intensity: 2.5 * (1 - t / 1.8) + 18 * Math.exp(-t / 0.12), distance: 10 }];
};
