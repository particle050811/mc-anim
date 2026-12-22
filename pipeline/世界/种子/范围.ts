import { UsageError } from '../../cli/参数.ts';
import { tileSide, type Origin, type SeedRegion } from './列段.ts';

export const parseCorners = (box: string): [number, number, number, number] => {
  const parts = box.split(',');
  if (parts.length !== 4 || parts.some((s) => !/^-?\d+$/.test(s) || Math.abs(Number(s)) >= 30000000))
    throw new UsageError(`--corners 要写世界边界内的四个整数：${box}`);
  return parts.map(Number) as [number, number, number, number];
};

// 两端都是游戏方块坐标。按动画 L0 区段向外取整，跨零点也按地板除，重叠的块只取一次。
export const seedRegions = (boxes: string[]): SeedRegion[] => {
  if (!boxes.length) throw new UsageError('至少要写一组 --corners x0,z0,x1,z1（两端都含）');
  const regions = new Map<string, SeedRegion>();
  const seen = new Set<string>();
  for (const box of boxes) {
    const [ax, az, bx, bz] = parseCorners(box).map((v) => Math.floor(v / tileSide) * tileSide) as [number, number, number, number];
    for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x += tileSide)
      for (let z = Math.min(az, bz); z <= Math.max(az, bz); z += tileSide) {
        const id = `${x},${z}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const rx = x >> 9, rz = z >> 9;
        const key = `${rx},${rz}`;
        let region = regions.get(key);
        if (!region) regions.set(key, (region = { rx, rz, tiles: [] }));
        region.tiles.push([x, z]);
      }
  }
  const order = (a: Origin, b: Origin) => a[0] - b[0] || a[1] - b[1];
  for (const region of regions.values()) region.tiles.sort(order);
  return [...regions.values()].sort((a, b) => a.rx - b.rx || a.rz - b.rz);
};
