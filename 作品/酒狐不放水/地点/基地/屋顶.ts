// 和式屋顶：给一个连续的屋面高度函数，逐格挑整块、半砖、楼梯（直的、外角、内角）去贴它，所以坡度能渐变、檐角能翘。
// 高度函数的坐标是连续的（格 x 占 [x, x+1]），返回屋面顶的高度（绝对 y），屋面外返回 null。
import { type Builder, clockwise, counterClockwise, type Horizontal, opposite, state } from './搭建.ts';

export type RoofMaterial = {
  full: string;
  stairs: string;
  slab: string;
  /** 檐下露出来的那层（垂木、天花） */
  soffit: string;
};
export type Surface = (x: number, z: number) => number | null;

/** 坡面：离檐口 d 格处比檐口高多少。start 是檐口的坡度，curve 让它越往上越陡（和式屋顶的反り） */
export type Slope = { start: number; curve: number };
const rise = (s: Slope, d: number) => s.start * d + s.curve * d * d;

/** 檐角翘起：离角 reach 格以内按平方抬，角尖抬 lift 格 */
export type Corner = { lift: number; reach: number };
const cornerLift = (c: Corner, dx: number, dz: number) => c.lift * Math.max(0, 1 - Math.max(dx, dz) / c.reach) ** 2;

type Plan = { cx: number; cz: number; halfX: number; halfZ: number; eave: number; slope: Slope; corner: Corner };

/** 攒尖顶（塔、亭子）：四面坡收到一点 */
export const pyramid =
  ({ cx, cz, halfX, halfZ, eave, slope, corner }: Plan): Surface =>
  (x, z) => {
    const dx = halfX - Math.abs(x - cx), dz = halfZ - Math.abs(z - cz);
    if (dx < 0 || dz < 0) return null;
    return eave + rise(slope, Math.min(dx, dz)) + cornerLift(corner, dx, dz);
  };

/** 歇山顶：下面四面坡，离山墙 hip 格往里只剩前后两坡。ridge 是正脊的方向 */
export const hipGable =
  ({ cx, cz, halfX, halfZ, eave, slope, corner, hip, ridge, verge = 1 }: Plan & { hip: number; ridge: 'x' | 'z'; verge?: number }): Surface =>
  (x, z) => {
    const dx = halfX - Math.abs(x - cx), dz = halfZ - Math.abs(z - cz);
    if (dx < 0 || dz < 0) return null;
    const along = ridge === 'x' ? dx : dz, across = ridge === 'x' ? dz : dx;
    const d = along >= hip - verge ? across : Math.min(across, along);
    return eave + rise(slope, d) + cornerLift(corner, dx, dz);
  };

/** 悬山顶：前后两坡直通到头。verge 是最外一列瓦垫高多少（给半格的整数倍，垫出来才是一条直线） */
export const gable =
  ({ cx, cz, halfX, halfZ, eave, slope, corner, ridge, verge = 0 }: Plan & { ridge: 'x' | 'z'; verge?: number }): Surface =>
  (x, z) => {
    const dx = halfX - Math.abs(x - cx), dz = halfZ - Math.abs(z - cz);
    if (dx < 0 || dz < 0) return null;
    const out = ridge === 'x' ? dx : dz;
    return eave + rise(slope, ridge === 'x' ? dz : dx) + corner.lift * Math.max(0, 1 - out / corner.reach) ** 2 + (out < 1 ? verge : 0);
  };

/** 屋面在格 (x, z) 的最高顶面（格的上沿 y），外面返回 null */
export const topOf = (f: Surface, x: number, z: number) => {
  const h = quads(f, x, z);
  return h ? Math.ceil(Math.max(...h) - 1e-6) : null;
};

// 四个象限（西北、东北、西南、东南）的屋面高度，取到半格
const quads = (f: Surface, x: number, z: number): [number, number, number, number] | null => {
  const h = [f(x + 0.25, z + 0.25), f(x + 0.75, z + 0.25), f(x + 0.25, z + 0.75), f(x + 0.75, z + 0.75)];
  const known = h.filter((v): v is number => v !== null);
  if (known.length < 3) return null;
  const low = Math.min(...known);
  return h.map((v) => Math.round((v ?? low) * 2) / 2) as [number, number, number, number];
};

const quadDirs: [Horizontal, Horizontal][] = [['north', 'west'], ['north', 'east'], ['south', 'west'], ['south', 'east']];
/** 四个象限哪几个是高的 → 楼梯的朝向和形状；对角两个高的拼不出来，返回 null（用整块） */
export const stairFor = (high: readonly boolean[]): { facing: Horizontal; shape: string } | null => {
  const n = high.filter(Boolean).length;
  const all = (d: Horizontal) => quadDirs.every((q, i) => !q.includes(d) || high[i]);
  if (n === 2) {
    const f = (['north', 'south', 'east', 'west'] as const).find(all);
    return f ? { facing: f, shape: 'straight' } : null;
  }
  if (n === 1) {
    const [a, c] = quadDirs[high.indexOf(true)]!;
    return { facing: a, shape: clockwise[a] === c ? 'outer_right' : 'outer_left' };
  }
  if (n === 3) {
    // 缺一个象限：朝向取缺的那角的对面，多出来的四分之一在它的左后或右后
    const [a, c] = quadDirs[high.indexOf(false)]!;
    const f = opposite[a] as Horizontal;
    return { facing: f, shape: counterClockwise[f] === opposite[c] ? 'inner_left' : 'inner_right' };
  }
  return null;
};

/** 照屋面铺瓦。below 收每格瓦的底 y（接山墙、挂檐用） */
export const layRoof = (b: Builder, [x0, z0, x1, z1]: readonly [number, number, number, number], f: Surface, m: RoofMaterial, options: { soffit?: (x: number, z: number) => boolean; thick?: number } = {}) => {
  const top = (x: number, z: number) => topOf(f, x, z);
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const h = quads(f, x, z);
      if (!h) continue;
      const max = Math.max(...h), y = Math.ceil(max - 1e-6) - 1;
      const high = h.map((v) => v - y > 0.75);
      const n = high.filter(Boolean).length;
      if (max - y < 0.75) b.put(x, y, z, state(m.slab, { type: 'bottom' }), 'solid', true);
      else {
        const s = n === 4 ? null : stairFor(high);
        b.put(x, y, z, s ? state(m.stairs, { facing: s.facing, half: 'bottom', shape: s.shape }) : m.full, 'solid', true);
      }
      // 旁边低的格露出来的侧面补整块，不留洞
      const lowest = Math.min(...([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => top(x + dx, z + dz) ?? y + 1));
      let under = y - 1;
      const thick = options.thick ?? 0;
      while (under >= Math.min(lowest - 1, y - thick)) {
        if (under >= y) break;
        b.put(x, under, z, m.full, 'solid', true);
        under--;
      }
      if (options.soffit?.(x, z)) b.put(x, under, z, m.soffit, 'solid', true);
    }
};
