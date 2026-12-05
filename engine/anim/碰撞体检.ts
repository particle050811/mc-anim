// 碰撞体检：按正片帧采样，查人、怪的身子插进方块（穿模）、站着时脚底悬空或陷进地里、镜头在方块里或贴着方块、这一镜的主体被方块挡住、
// 前景的方块挡住大半画面、主体太小或出画。帧、人怪的方盒、这一刻的方块都由作品的体检表给（如 篇/古城寻卷/借刀/碰撞体检.ts），`anim verify collide` 跑。
// 只给验收用：渲染代码不 import 本文件，改它不动段指纹。几何在 engine/core/体素碰撞.ts；坐标是场景坐标（Z 朝上），方块格界在整数上。
// 视线（主体被挡、前景挡屏）从镜头往外找方块时，镜头所在的那片实心不算（方块的面只朝外画，镜头入墙时看得穿），栅栏这类看得穿的按 sight 形状不算。
// 撞了没碎（用户 12-05「这边撞了方块，为什么不撞碎方块？」）：人、怪这一刻够快、身子贴上还没碎的实心，前后一小段时间附近又没有方块碎，就记一条。
// 脚（腿、监守者的臂）踩在脚底那一层上的不算（站、跑、落地）；身子、头碰到地面（被打飞砸地、滑过台阶）、哪一块碰到脚底以上的方块（撞墙、擦墙）算，正往外离开的那一面不算。
import { ASPECT_HALF_WIDTH, sightDir, type Cam } from '../core/机位.ts';
import type { V3 } from '../core/坐标.ts';
import { boxCorners, boxDepth, boxPoint, escapeAlong, footGround, pointDepth, raycast, segmentHit, sightHit, solidAtPoint, type Cell, type CellShapes, type SolidBox } from '../core/体素碰撞.ts';

/** 身上的一块（头、身子、腿……），摆好了姿势的方盒 */
export type BodyPart = { name: string; box: SolidBox };
export type AuditActor = {
  who: string;
  parts: readonly BodyPart[];
  /** 身子本来就该在方块里（钻出、钻地、倒下）：不查穿模，别的照查 */
  noClip?: boolean;
  /** 站在地上（不是腾空、钻地）时给：脚底、脚下方形的半宽（原版碰撞箱宽的一半） */
  standing?: { feet: V3; halfWidth: number };
  /** 当主体时看的两点：胸口、头 */
  chest: V3;
  head: V3;
  /** 给了才查撞了没碎：这一刻身子的速度（场景坐标，格/秒；打击停顿里照停顿前后的动作算） */
  velocity?: V3;
};
/** 撞了没碎要的：碰到的格（场景格）前后一小段时间、附近有没有碎（recent），只在更早碎过（earlier，擦着旧洞沿），都没有给 null；格叫什么 */
export type ImpactWorld = { brokeNear: (cells: readonly Cell[]) => 'recent' | 'earlier' | null; blockName?: (c: Cell) => string | null };
export type AuditFrame = {
  /** 段内第几帧（输出帧） */
  frame: number;
  shot: string;
  cam: Cam;
  /** 这一刻的方块（碎了的去掉、放的羊毛加上） */
  world: CellShapes;
  /** 挡视线的方块（栅栏、玻璃板这些看得穿的当空）；不给 = world */
  sight?: CellShapes;
  actors: readonly AuditActor[];
  /** 方块数据管不管得到这一点：管不到的不查，报「范围外」；不给 = 都管得到 */
  covered?: (p: V3) => boolean;
  /** 给了才查撞了没碎 */
  impact?: ImpactWorld;
};

export type FindingKind = '穿模' | '陷地' | '悬空' | '撞了没碎' | '镜头入墙' | '镜头贴墙' | '主体被挡' | '前景挡屏' | '主体太小' | '主体出画' | '范围外';
export type CollisionFinding = {
  kind: FindingKind;
  level: '问题' | '提示';
  who: string;
  shot: string;
  /** 最坏那一帧是身上哪一块（穿模） */
  part?: string;
  /** 段内帧（两头都含）、最坏那一帧、最坏的值和单位 */
  first: number;
  last: number;
  worstFrame: number;
  worst: number;
  unit: '格' | '米' | '%' | '格/秒';
  /** 这一段里出问题的帧数（隔开不超过 mergeGap 帧的并成一条，中间没出问题的帧不算） */
  frames: number;
  /** 人、怪的问题（穿模、陷地、悬空）：其中有几帧这个人在画面里（身上哪一块的角投进了画框，挡没挡住不管） */
  seen?: number;
  /** 最坏那一帧碰到的格（场景格） */
  cells: Cell[];
  /** 撞了没碎：最坏那一帧碰的是什么方块、建议补成什么 */
  hint?: string;
};
export type AuditOptions = {
  fps: number;
  /** 画面宽高比 */
  aspect: number;
  /** 身子插进方块超过这么深才报（格，默认 0.1） */
  minDepth?: number;
  /** 站着时脚底离地、陷地超过这么多才报（格，默认 0.1） */
  groundTol?: number;
  /** 镜头视锥里，近裁面（0.05 米）前这么远以内碰到方块算贴墙（米，默认 0.2）；视锥外（镜头背后、旁边）的不算 */
  nearClear?: number;
  /** 主体投到画面上的高不到画面高的这么多算太小（默认 0.06） */
  minSubjectHeight?: number;
  /** 前景挡屏：画面上撒 横 × 竖 条视线，碰到前景（镜头到主体的前一半、离主体 1 米以上）的方块的占这么多就报（默认 16 × 9、0.5） */
  screenGrid?: readonly [number, number];
  foregroundShare?: number;
  /** 没有主体的镜头，前景按镜头前这么远以内算（米，默认 2） */
  emptyForeground?: number;
  /** 同一种问题隔开不超过这么多帧的并成一条（默认 2） */
  mergeGap?: number;
  /** 撞了没碎：快过这个才查（格/秒，默认 6，原版疾跑 5.6）、离方块这么近算贴上（格，默认 0.15） */
  impactSpeed?: number;
  impactTouch?: number;
};
export type ShotSubject = { shot: string; first: number; last: number; who: string | null };
export type CollisionAudit = { findings: CollisionFinding[]; subjects: ShotSubject[]; frames: number };

const problemKinds: ReadonlySet<FindingKind> = new Set(['穿模', '陷地', '悬空', '撞了没碎', '镜头入墙', '镜头贴墙', '主体被挡', '前景挡屏']);
// 值越小越坏的几种（距离、占比），别的越大越坏
const smallerIsWorse: ReadonlySet<FindingKind> = new Set(['镜头贴墙', '主体被挡', '主体太小']);
const unitOf: Record<FindingKind, CollisionFinding['unit']> = { '穿模': '格', '陷地': '格', '悬空': '格', '撞了没碎': '格/秒', '镜头入墙': '格', '镜头贴墙': '米', '主体被挡': '米', '前景挡屏': '%', '主体太小': '%', '主体出画': '%', '范围外': '格' };

const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (v: readonly number[]): V3 => {
  const n = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / n, v[1]! / n, v[2]! / n];
};
const cellOf = (p: readonly number[]): Cell => [Math.floor(p[0]!), Math.floor(p[1]!), Math.floor(p[2]!)];

/** 机位的前、右、上（场景坐标）和半视角的正切：同 古城画面.tsx 的 aimCamera（lookAt、上方 +Z、再绕视线转 roll）、库/特效/震屏.ts 的画面两轴 */
export const viewOf = (cam: Cam, aspect: number) => {
  const forward = sightDir(cam);
  const flat = Math.abs(forward[2]) > 0.999;
  const right0 = flat ? ([1, 0, 0] as V3) : unit(cross(forward, [0, 0, 1]));
  const up0 = cross(right0, forward);
  const r = ((cam.roll ?? 0) * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const right: V3 = [right0[0] * c + up0[0] * s, right0[1] * c + up0[1] * s, right0[2] * c + up0[2] * s];
  const up: V3 = [up0[0] * c - right0[0] * s, up0[1] * c - right0[1] * s, up0[2] * c - right0[2] * s];
  const tanH = ASPECT_HALF_WIDTH / cam.lens;
  return { pos: cam.pos, forward, right, up, tanH, tanV: tanH / aspect };
};
export type View = ReturnType<typeof viewOf>;
/** 近裁面（米，古城画面的 PerspectiveCamera near） */
const NEAR = 0.05;
/** 投到画面：[x, y] 是 −1～1 的画面坐标（右、上为正），z 是沿视线的深度；在镜头后面（深度不到 near）返回 null */
export const projectPoint = (v: View, p: readonly number[], near = NEAR): V3 | null => {
  const d = sub(p, v.pos);
  const z = dot(d, v.forward);
  if (z <= near) return null;
  return [dot(d, v.right) / (z * v.tanH), dot(d, v.up) / (z * v.tanV), z];
};
const inFrame = (q: V3 | null) => !!q && Math.abs(q[0]) <= 1 && Math.abs(q[1]) <= 1;
/** 过画面点 (x, y)（−1～1）的视线方向，沿视线的分量是 1：深度 d 对应沿它走 d × |dir| */
const rayThrough = (v: View, x: number, y: number): V3 => [0, 1, 2].map((a) => v.forward[a]! + v.right[a]! * x * v.tanH + v.up[a]! * y * v.tanV) as V3;

/** 画面上撒视线，碰到深度不到 limit 的方块的占几成；碰到的是朝上的面（地面、台面）不算：俯拍时主体前面一大片地是正常的 */
const foregroundShare = (sight: CellShapes, v: View, grid: readonly [number, number], limit: number) => {
  const [nx, ny] = grid;
  let hit = 0;
  for (let gy = 0; gy < ny; gy++)
    for (let gx = 0; gx < nx; gx++) {
      const dir = rayThrough(v, -1 + (2 * gx + 1) / nx, -1 + (2 * gy + 1) / ny);
      const r = sightHit(sight, v.pos, dir, limit * Math.hypot(...dir));
      if (r && !(r.normal && r.normal[2] > 0)) hit++;
    }
  return hit / (nx * ny);
};

/** 视锥里离镜头最近的方块：近裁面上撒 5 × 5 条视线（含四角、四边），找深度 reach 以内碰到的（深度沿视线）；没有返回 null */
const nearestInView = (world: CellShapes, v: View, reach: number): { depth: number; cell: Cell } | null => {
  let best: { depth: number; cell: Cell } | null = null;
  for (let gy = 0; gy < 5; gy++)
    for (let gx = 0; gx < 5; gx++) {
      const dir = rayThrough(v, -1 + gx / 2, -1 + gy / 2);
      const len = Math.hypot(...dir);
      const r = raycast(world, v.pos, dir, reach * len);
      if (r && (!best || r.dist / len < best.depth)) best = { depth: r.dist / len, cell: r.cell };
    }
  return best;
};

/** 方盒每边往外长 d（沿它自己的三条棱） */
const grownBox = (b: SolidBox, d: number): SolidBox => {
  const lens = b.edges.map((e) => Math.hypot(e[0], e[1], e[2]) || 1);
  const origin: V3 = [0, 1, 2].map((a) => b.origin[a]! - b.edges.reduce((s, e, i) => s + (e[a]! / lens[i]!) * d, 0)) as V3;
  const edges = b.edges.map((e, i) => e.map((x) => x * (1 + (2 * d) / lens[i]!)) as V3) as unknown as readonly [V3, V3, V3];
  return { origin, edges };
};
/** 身上哪一块是脚（站、跑时本来就踩着地）：人的腿、监守者的腿和臂（臂垂到膝下） */
const isLimb = (part: string) => part.includes('腿') || part.includes('臂');
type ImpactContact = { part: string; cell: Cell; ground: boolean; into: number };
/**
 * 这一刻身上碰到（贴上 touch 格以内）的实心：ground = 这一格顶不高过脚底以上 stepTol（地面、台阶），
 * into = 速度朝这一格的分量（格/秒，负 = 正往外离开）
 */
const impactContacts = (world: CellShapes, a: AuditActor, v: V3, touch: number, stepTol = 0.6): ImpactContact[] => {
  const limbs = a.parts.filter((p) => isLimb(p.name));
  const sole = Math.min(...(limbs.length ? limbs : a.parts).flatMap((p) => boxCorners(p.box).map((c) => c[2])));
  const out: ImpactContact[] = [];
  const seen = new Set<string>();
  for (const p of a.parts) {
    const g = grownBox(p.box, touch);
    const n = g.edges.map((e) => Math.max(2, Math.ceil(Math.hypot(e[0], e[1], e[2]) / 0.2) + 1));
    const center = boxPoint(p.box, 0.5, 0.5, 0.5);
    for (let i = 0; i < n[0]!; i++)
      for (let j = 0; j < n[1]!; j++)
        for (let k = 0; k < n[2]!; k++) {
          // 只看表面那一层（里面的点碰到了，表面早碰到了）
          if (i > 0 && i < n[0]! - 1 && j > 0 && j < n[1]! - 1 && k > 0 && k < n[2]! - 1) continue;
          const q = boxPoint(g, i / (n[0]! - 1), j / (n[1]! - 1), k / (n[2]! - 1));
          const hit = solidAtPoint(world, q);
          if (!hit) continue;
          const key = `${p.name}|${hit.cell.join(',')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const top = hit.cell[2] + Math.max(...(world(...hit.cell) ?? []).map((b) => b[5]));
          const d = sub([hit.cell[0] + 0.5, hit.cell[1] + 0.5, hit.cell[2] + 0.5], center);
          out.push({ part: p.name, cell: hit.cell, ground: top <= sole + stepTol, into: dot(v, unit(d)) });
        }
  }
  return out;
};
/** 沿水平速度从这一格往前，实心还有几格厚（最多量 4 格） */
const thicknessAlong = (world: CellShapes, cell: Cell, v: V3) => {
  const h = unit([v[0], v[1], 0]);
  const start: V3 = [cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5];
  let t = 0;
  while (t < 4 && solidAtPoint(world, [start[0] + h[0] * t, start[1] + h[1] * t, start[2]])) t += 0.25;
  return t;
};
const shortName = (s: string | null | undefined) => (s ?? '?').replace(/^minecraft:/, '').replace(/\[.*$/, '');
/** 建议补成什么（只是建议，主 Agent 分给各段时再定） */
const impactHint = (world: CellShapes, hits: readonly ImpactContact[], v: V3, speed: number, iw: ImpactWorld, earlier: boolean) => {
  const names = [...new Set(hits.map((h) => shortName(iw.blockName?.(h.cell))))].slice(0, 3).join('、');
  const body = hits.filter((h) => h.ground);
  let fix: string;
  if (body.length) {
    const steps = body.some((h) => /stairs|slab/.test(iw.blockName?.(h.cell) ?? ''));
    fix = -v[2] > 0.5 * speed ? '砸个坑（坑跟力度走）' : steps ? '台阶撞碎掀起、沿滑行方向犁开一串' : '地面沿滑行方向犁开、掀起一串';
  } else {
    const wall = hits.filter((h) => !h.ground);
    const best = wall.reduce((x, y) => (y.into > x.into ? y : x), wall[0]!);
    const graze = best.into < 0.4 * speed;
    const thick = thicknessAlong(world, best.cell, v);
    fix = earlier ? '擦着先前碎出的洞沿：洞再开大一圈，或这一下再崩一圈' : graze ? '擦墙：墙皮崩掉一溜、碰到的那几格撞碎' : thick <= 2 ? '撞穿一面墙（洞比身子大一圈）' : `撞出一个坑（往前实心 ${thick >= 4 ? '4 格以上' : `${thick.toFixed(1)} 格`}，撞不穿）`;
  }
  return `${names}；${fix}`;
};

export const auditCollisions = (frames: readonly AuditFrame[], o: AuditOptions): CollisionAudit => {
  const minDepth = o.minDepth ?? 0.1, groundTol = o.groundTol ?? 0.1, nearClear = o.nearClear ?? 0.2;
  const minSubjectHeight = o.minSubjectHeight ?? 0.06, screenGrid = o.screenGrid ?? [16, 9], shareLimit = o.foregroundShare ?? 0.5;
  const emptyForeground = o.emptyForeground ?? 2, mergeGap = o.mergeGap ?? 2;
  const impactSpeed = o.impactSpeed ?? 6, impactTouch = o.impactTouch ?? 0.15;
  const findings: CollisionFinding[] = [];
  const open = new Map<string, CollisionFinding>();
  // seen：人、怪的问题给这一帧这个人在不在画面里
  const note = (kind: FindingKind, who: string, f: AuditFrame, value: number, cells: Cell[] = [], part?: string, seen?: boolean, hint?: string) => {
    const key = `${kind}|${who}|${f.shot}`;
    const prior = open.get(key);
    const worse = (a: number, b: number) => (smallerIsWorse.has(kind) ? a < b : a > b);
    if (prior && f.frame - prior.last <= mergeGap + 1) {
      prior.last = f.frame;
      prior.frames++;
      if (seen && prior.seen !== undefined) prior.seen++;
      if (worse(value, prior.worst)) Object.assign(prior, { worst: value, worstFrame: f.frame, cells, ...(part !== undefined ? { part } : {}), ...(hint !== undefined ? { hint } : {}) });
      return;
    }
    const finding: CollisionFinding = {
      kind, level: problemKinds.has(kind) ? '问题' : '提示', who, shot: f.shot, ...(part !== undefined ? { part } : {}),
      first: f.frame, last: f.frame, worstFrame: f.frame, worst: value, unit: unitOf[kind], frames: 1, ...(seen !== undefined ? { seen: seen ? 1 : 0 } : {}), cells, ...(hint !== undefined ? { hint } : {}),
    };
    open.set(key, finding);
    findings.push(finding);
  };

  // ---------- 每帧：身子、脚、镜头 ----------
  for (const f of frames) {
    const covered = f.covered ?? (() => true);
    const v = viewOf(f.cam, o.aspect);
    for (const a of f.actors) {
      if (a.parts.some((p) => !boxCorners(p.box).every(covered)) || (a.standing && !covered(a.standing.feet))) {
        note('范围外', a.who, f, 0);
        continue;
      }
      const seen = a.parts.some((p) => boxCorners(p.box).some((c) => inFrame(projectPoint(v, c))));
      let deepest = { depth: 0, part: '', cells: [] as Cell[] };
      for (const p of a.noClip ? [] : a.parts) {
        const r = boxDepth(f.world, p.box, { step: 0.15, minDepth });
        if (r.depth > deepest.depth) deepest = { depth: r.depth, part: p.name, cells: r.cells };
      }
      if (deepest.depth > minDepth) note('穿模', a.who, f, deepest.depth, deepest.cells, deepest.part, seen);
      if (f.impact && a.velocity && !a.noClip) {
        const v = a.velocity;
        const speed = Math.hypot(v[0], v[1], v[2]);
        if (speed >= impactSpeed) {
          // 脚踩地面的不算；正往外离开的那一面不算
          const hits = impactContacts(f.world, a, v, impactTouch).filter((h) => !(h.ground && isLimb(h.part)) && h.into > -0.3 * speed);
          if (hits.length) {
            const near = f.impact.brokeNear(hits.map((h) => h.cell));
            if (near !== 'recent') {
              const parts = [...new Set(hits.map((h) => h.part))].join('、');
              note('撞了没碎', a.who, f, speed, hits.map((h) => h.cell).filter((c, i, all) => all.findIndex((x) => x.join() === c.join()) === i), parts, seen, impactHint(f.world, hits, v, speed, f.impact, near === 'earlier'));
            }
          }
        }
      }
      if (!a.standing) continue;
      const feet = a.standing.feet;
      const sink = escapeAlong(f.world, feet, 2, 1, 4);
      if (sink > groundTol) {
        note('陷地', a.who, f, sink, [cellOf(feet)], undefined, seen);
        continue;
      }
      const top = footGround(f.world, feet[0], feet[1], feet[2] + groundTol, a.standing.halfWidth, 8);
      const gap = top === null ? 8 : feet[2] - top;
      if (gap > groundTol) note('悬空', a.who, f, gap, top === null ? [] : [cellOf([feet[0], feet[1], top - 0.5])], undefined, seen);
    }
    if (!covered(f.cam.pos)) {
      note('范围外', '镜头', f, 0);
      continue;
    }
    const inside = pointDepth(f.world, f.cam.pos);
    if (inside > 0) note('镜头入墙', '镜头', f, inside, [cellOf(f.cam.pos)]);
    else {
      // 值是近裁面到方块多远（沿视线）
      const near = nearestInView(f.world, v, NEAR + nearClear);
      if (near) note('镜头贴墙', '镜头', f, Math.max(0, near.depth - NEAR), [near.cell]);
    }
  }

  // ---------- 每一镜：主体（离看点最近的人、怪，取这一镜里当最近的次数最多的那个）被挡、太小、出画，前景挡屏 ----------
  const subjects: ShotSubject[] = [];
  for (let s = 0; s < frames.length; ) {
    let e = s;
    while (e + 1 < frames.length && frames[e + 1]!.shot === frames[s]!.shot && frames[e + 1]!.frame === frames[e]!.frame + 1) e++;
    const shotFrames = frames.slice(s, e + 1);
    s = e + 1;
    // 每帧离看点最近的是谁、隔多远（按 max(4 米, 镜头到看点的一半) 折成比例）
    const tally = new Map<string, { n: number; ratios: number[] }>();
    for (const f of shotFrames) {
      let best: { who: string; d: number } | null = null;
      for (const a of f.actors) {
        const d = Math.hypot(...sub(a.chest, f.cam.tgt));
        if (!best || d < best.d) best = { who: a.who, d };
      }
      if (!best) continue;
      const t = tally.get(best.who) ?? { n: 0, ratios: [] };
      t.n++;
      t.ratios.push(best.d / Math.max(4, 0.5 * Math.hypot(...sub(f.cam.tgt, f.cam.pos))));
      tally.set(best.who, t);
    }
    const top = [...tally.entries()].sort((x, y) => y[1].n - x[1].n)[0];
    // 当最近的次数最多的那个，离看点的中位数还超过 max(4 米, 镜头到看点的一半)，就当这一镜没有主体（拍景、拍方块）
    const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor((xs.length - 1) / 2)]!;
    const subjectWho = top && median(top[1].ratios) <= 1 ? top[0] : null;
    subjects.push({ shot: shotFrames[0]!.shot, first: shotFrames[0]!.frame, last: shotFrames[shotFrames.length - 1]!.frame, who: subjectWho });
    for (const f of shotFrames) {
      if (f.covered && !f.covered(f.cam.pos)) continue;
      const v = viewOf(f.cam, o.aspect);
      const sight = f.sight ?? f.world;
      const subject = subjectWho ? f.actors.find((a) => a.who === subjectWho) : undefined;
      if (!subject) {
        const share = foregroundShare(sight, v, screenGrid, emptyForeground);
        if (share >= shareLimit) note('前景挡屏', '（没有主体）', f, share * 100);
        continue;
      }
      // 身子本来就该在方块里的（钻出、钻地）挡住是应该的，不报
      const toChest = subject.noClip ? null : segmentHit(sight, f.cam.pos, subject.chest, 0.05, true);
      const toHead = subject.noClip ? null : segmentHit(sight, f.cam.pos, subject.head, 0.05, true);
      if (toChest && toHead) note('主体被挡', subject.who, f, Math.min(toChest.dist, toHead.dist), [toChest.cell, toHead.cell].filter((c, i, all) => all.findIndex((x) => x.join() === c.join()) === i));
      // 胸口、头都不在画里才算出画（特写只拍脸时胸口在画框下面）；值取近的那个离画面中心多远（在镜头后面算 100%）
      const marks = [projectPoint(v, subject.chest), projectPoint(v, subject.head)];
      if (!marks.some(inFrame)) note('主体出画', subject.who, f, Math.min(...marks.map((q) => (q ? Math.max(Math.abs(q[0]), Math.abs(q[1])) * 100 : 100))));
      else {
        const ys = subject.parts.flatMap((p) => boxCorners(p.box)).map((c) => projectPoint(v, c)).filter((q): q is V3 => q !== null).map((q) => Math.max(-1, Math.min(1, q[1])));
        const height = ys.length ? (Math.max(...ys) - Math.min(...ys)) / 2 : 0;
        if (height < minSubjectHeight) note('主体太小', subject.who, f, height * 100);
      }
      // 前景 = 镜头到主体的前一半、离主体 1 米以上：远处的主体，挨着它的墙、房子不算前景（6-追兵落城 远望：300 毫米拍 370 米外的李樱）
      const depth = dot(sub(subject.chest, f.cam.pos), v.forward);
      const share = foregroundShare(sight, v, screenGrid, Math.max(0.3, Math.min(depth - 1, depth / 2)));
      if (share >= shareLimit) note('前景挡屏', subject.who, f, share * 100);
    }
  }
  findings.sort((x, y) => x.first - y.first || x.kind.localeCompare(y.kind));
  return { findings, subjects, frames: frames.length };
};

/** 作品的体检表（如 篇/古城寻卷/借刀/碰撞体检.ts 默认导出）：每段几帧、第几帧什么样，报告里的格怎么换成游戏坐标 */
export type CollisionProfile = {
  name: string;
  fps: number;
  aspect: number;
  segments: readonly { key: string; sec: number; frames: number; sample: (frame: number) => AuditFrame }[];
  cellToGame: (c: Cell) => readonly number[];
  /** 报告开头的说明（怎么摆的、没查什么） */
  notes?: readonly string[];
  /** 逐帧查不出、按事件查的（如戏里记了撞墙打中、打中点贴着的方块却没碎）：格是场景格，同逐帧的一起换成游戏坐标 */
  extraFindings?: (key: string) => CollisionFinding[];
};
export type SegmentAudit = { key: string; sec: number; frames: number; findings: CollisionFinding[]; subjects: ShotSubject[] };
/** 按体检表逐段采样、查（keys 不给 = 全部段）；格换成游戏坐标 */
export const auditProfile = (p: CollisionProfile, keys?: readonly string[], o: Omit<AuditOptions, 'fps' | 'aspect'> = {}): SegmentAudit[] =>
  p.segments
    .filter((seg) => !keys?.length || keys.includes(seg.key))
    .map((seg) => {
      const frames = Array.from({ length: seg.frames }, (_, n) => seg.sample(n));
      const r = auditCollisions(frames, { ...o, fps: p.fps, aspect: p.aspect });
      const findings = [...r.findings, ...(p.extraFindings?.(seg.key) ?? [])].sort((x, y) => x.first - y.first || x.kind.localeCompare(y.kind));
      return { key: seg.key, sec: seg.sec, frames: seg.frames, findings: findings.map((f) => ({ ...f, cells: f.cells.map((c) => [...p.cellToGame(c)] as Cell) })), subjects: r.subjects };
    });
