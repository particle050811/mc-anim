// 裂纹贴花的计划（纯模块）：墙面、地面挨了重的一下，从受力点往外放射的黑色裂纹（《设身处地10》8:11 大招时墙上那种），重落地、砸地、撞墙、强者踩地都用它。
// 一道裂纹是表面上的一条折线：从 inner（洞口、脚印边）起往外走，每步方向抖一点、越走越细，路上随机分岔；重的再加一两圈连着各条主裂纹的环向裂口。
// 长出来：每个点记着「离受力点走了多远」，裂纹头按 growSpeed 格/秒往外推，画的时候没推到的那一截不画（裂纹.tsx 在着色器里按这个距离裁）。
// dent：受力点一圈压暗（浅坑、脚印）。clip：给了就在表面不在了（墙到头、地面断了）的地方停（方块崩碎计划.ts 的 exposedSurface 按方块格判）。
// 黑面上也要看得出来（主 Agent 12-03：深板岩、幽匿块是黑的，光黑裂纹看不出来）：黑缝两边一圈浅色新茬（rim，受灯）；glow：裂纹头推到哪儿哪儿的缝先透一下热光，cool 秒褪到 residual 倍。
// 坐标：场景坐标（Z 朝上，格），表面上的点用两根切向轴（u、v）的平面坐标存；时间：秒。
import type { V3 } from '../../engine/core/坐标.ts';
import { mulberry32 } from '../../engine/core/数学.ts';
import { planeAxes } from './烟尘计划.ts';

export type CrackInit = {
  sec: number;
  /** 受力点（在表面上） */
  at: V3;
  /** 表面朝外的法线 */
  normal: V3;
  /** 裂纹最远到哪（格） */
  radius: number;
  /** 从离受力点多远起裂（洞口半径、脚印半径），默认 0.1 */
  inner?: number;
  /** 几条主裂纹，默认 6 + 1.5 × radius */
  branches?: number;
  /** 裂纹头往外推的速度（格/秒），默认 45 */
  growSpeed?: number;
  /** 主裂纹最粗多宽（格），默认 0.085 */
  width?: number;
  /** 环向裂口几圈，默认 0 */
  rings?: number;
  /** 压暗的浅坑：半径（格）、中心多暗（0～1）；默认不压 */
  dent?: { radius: number; alpha: number };
  /** 多黑：sRGB 颜色、不透明度，默认纯黑一点 0.97 */
  color?: readonly [number, number, number];
  alpha?: number;
  /** 裂缝芯透的光：颜色（sRGB）、裂纹头推到时多亮（0～1）、几秒褪、褪到几倍；默认暖白 0.9、0.12 秒、褪光；false 不透光 */
  glow?: false | { color?: readonly [number, number, number]; strength?: number; cool?: number; residual?: number };
  /** 新茬浅边（黑缝两边一道细边）：多不透明（默认 0.4，0 = 没有）、颜色（sRGB 反照率，默认浅灰） */
  rim?: number;
  rimColor?: readonly [number, number, number];
  seed?: number;
  /** 表面在不在：返回 false 的点裂纹停住（不给就不裁） */
  clip?: (p: V3) => boolean;
};

/** 一条裂纹：平面坐标的点、各点的宽、各点离受力点走了多远 */
export type CrackStrip = { pts: [number, number][]; widths: number[]; dists: number[] };
export type CrackDecal = {
  sec: number;
  at: V3;
  normal: V3;
  u: V3;
  v: V3;
  growSpeed: number;
  strips: CrackStrip[];
  dent: { radius: number; alpha: number } | null;
  color: readonly [number, number, number];
  alpha: number;
  glow: { color: readonly [number, number, number]; strength: number; cool: number; residual: number } | null;
  rim: number;
  rimColor: readonly [number, number, number];
  /** 裂纹长完的时刻 */
  doneSec: number;
};

const to3 = (c: CrackDecal | { at: V3; u: V3; v: V3 }, x: number, y: number): V3 => [c.at[0] + c.u[0] * x + c.v[0] * y, c.at[1] + c.u[1] * x + c.v[1] * y, c.at[2] + c.u[2] * x + c.v[2] * y];

export const crackDecal = (o: CrackInit): CrackDecal => {
  const rand = mulberry32((o.seed ?? 1) * 9341 + 77);
  const n = o.normal;
  const [u, v] = planeAxes(n);
  const frame = { at: o.at, u, v };
  const inner = o.inner ?? 0.1;
  const R = o.radius;
  const width = o.width ?? 0.085;
  const strips: CrackStrip[] = [];
  const ok = (x: number, y: number) => !o.clip || o.clip(to3(frame, x, y));
  // 一条裂纹：从 (x, y) 朝 ang 走 len 格，起始宽 w、已经走了 dist；depth 是第几层分岔
  const walk = (x0: number, y0: number, ang0: number, len: number, w0: number, dist0: number, depth: number) => {
    const pts: [number, number][] = [[x0, y0]];
    const widths = [w0];
    const dists = [dist0];
    let x = x0, y = y0, ang = ang0, walked = 0, dist = dist0;
    while (walked < len) {
      const step = Math.min(len - walked, (0.1 + 0.18 * rand()) * Math.max(0.6, Math.min(1.6, R / 2.5)));
      ang += (rand() - 0.5) * 0.75;
      const nx = x + Math.cos(ang) * step, ny = y + Math.sin(ang) * step;
      if (!ok(nx, ny)) break;
      x = nx;
      y = ny;
      walked += step;
      dist += step;
      const k = walked / len;
      const w = w0 * (1 - 0.8 * k) * (0.8 + 0.4 * rand());
      pts.push([x, y]);
      widths.push(w);
      dists.push(dist);
      // 分岔：往一边岔出去，短、细
      if (depth < 2 && len - walked > 0.25 && rand() < 0.2) {
        const side = rand() < 0.5 ? -1 : 1;
        walk(x, y, ang + side * (0.45 + 0.55 * rand()), (len - walked) * (0.3 + 0.35 * rand()), w * 0.6, dist, depth + 1);
      }
    }
    if (pts.length > 1) strips.push({ pts, widths, dists });
  };
  const N = Math.max(3, Math.round(o.branches ?? 6 + 1.5 * R));
  const angles: number[] = [];
  for (let i = 0; i < N; i++) {
    const ang = ((i + 0.5 * (rand() - 0.5)) / N) * Math.PI * 2;
    angles.push(ang);
    const r0 = inner * (0.9 + 0.2 * rand());
    walk(Math.cos(ang) * r0, Math.sin(ang) * r0, ang, (R - r0) * (0.5 + 0.5 * rand()), width * (0.7 + 0.5 * rand()), r0, 0);
  }
  // 环向裂口：在几处半径上，从一条主裂纹的方向走到下一条（不是每一段都有）
  const rings = o.rings ?? 0;
  for (let k = 0; k < rings; k++) {
    const rr = inner + (R - inner) * (0.3 + 0.35 * k + 0.1 * rand());
    for (let i = 0; i < N; i++) {
      if (rand() < 0.35) continue;
      const a0 = angles[i]!, a1 = i + 1 < N ? angles[i + 1]! : angles[0]! + Math.PI * 2;
      const pts: [number, number][] = [];
      const widths: number[] = [];
      const dists: number[] = [];
      const steps = Math.max(2, Math.round(((a1 - a0) * rr) / 0.2));
      for (let s = 0; s <= steps; s++) {
        const a = a0 + ((a1 - a0) * s) / steps;
        const r = rr * (0.92 + 0.16 * rand());
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (!ok(x, y)) break;
        pts.push([x, y]);
        widths.push(width * 0.45 * (0.7 + 0.5 * rand()));
        dists.push(rr + 0.15 * s);
      }
      if (pts.length > 1) strips.push({ pts, widths, dists });
    }
  }
  const growSpeed = o.growSpeed ?? 45;
  const far = strips.reduce((m, s) => Math.max(m, s.dists[s.dists.length - 1]!), 0);
  const g = o.glow === false ? null : { color: o.glow?.color ?? [1, 0.8, 0.55], strength: o.glow?.strength ?? 0.9, cool: o.glow?.cool ?? 0.12, residual: o.glow?.residual ?? 0 };
  return { sec: o.sec, at: o.at, normal: n, u, v, growSpeed, strips, dent: o.dent ?? null, color: o.color ?? [0.01, 0.01, 0.012], alpha: o.alpha ?? 0.97, glow: g, rim: o.rim ?? 0.4, rimColor: o.rimColor ?? [0.66, 0.66, 0.7], doneSec: o.sec + far / growSpeed };
};

/** 裂纹上的点换回场景坐标（画的时候用） */
export const crackPoint = (c: CrackDecal, x: number, y: number) => to3(c, x, y);
