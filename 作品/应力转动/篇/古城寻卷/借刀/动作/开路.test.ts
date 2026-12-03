import { describe, expect, it } from 'vitest';
import { decodeBlockGrid, type BlockGridData } from '@engine/voxel/方块格.ts';
import { planBreaks, type BreakWorld } from '@库/特效/方块崩碎计划.ts';
import { chargeBreaks, type ChargeRoute } from './开路.ts';

// 一面墙：游戏 x 5、y 0～2、z −2～2 的石头，四周留一圈空（方块格最外一层不碎）
const wallWorld = (): BreakWorld => {
  const [x0, y0, z0] = [-2, -1, -4], [w, h, l] = [12, 5, 9];
  const cells = new Array(w * h * l).fill(0);
  for (let y = 0; y <= 2; y++) for (let z = -2; z <= 2; z++) cells[((y - y0) * l + (z - z0)) * w + (5 - x0)] = 1;
  const bytes: number[] = [];
  const put = (v: number) => {
    do {
      let b = v & 0x7f;
      v = Math.floor(v / 128);
      if (v) b |= 0x80;
      bytes.push(b);
    } while (v);
  };
  for (let i = 0; i < cells.length; ) {
    let n = 1;
    while (i + n < cells.length && cells[i + n] === cells[i]) n++;
    put(cells[i]);
    put(n);
    i += n;
  }
  const data: BlockGridData = { format: '方块格/1', min: [x0, y0, z0], size: [w, h, l], order: 'yzx', palette: ['minecraft:air', 'minecraft:stone'], runs: Buffer.from(bytes).toString('base64') };
  // 场景原点 = 游戏 (0, 0, 0)：场景 (x, −z, y)
  return { grid: decodeBlockGrid(data), origin: [0, 0, 0] };
};

describe('强者冲撞开路', () => {
  it('胶囊顺着走的方向往前挪 radius + 0.5 格再提前一帧，抬到身子中心', () => {
    const b = chargeBreaks({ from: [0, 0, 0], to: [10, 0, 0], t0: 1, t1: 2, radius: 0.5, height: 1.8 }, { seed: 7, maxDebris: 5 });
    expect(b).toMatchObject({ t: 1, t1: 2, kind: 'capsule', radius: 0.5, height: 1.8, seed: 7, maxDebris: 5 });
    expect(b.from[0]).toBeCloseTo(1 + 10 / 60);
    expect(b.to[0]).toBeCloseTo(11 + 10 / 60);
    expect(b.from[2]).toBeCloseTo(0.9);
    expect(b).not.toHaveProperty('push');
  });

  it('墙在身子前沿碰上它的那一刻碎，不是身子中心走到时', () => {
    const world = wallWorld();
    // 脚底沿场景 +x 从 0 走到 10（1 秒），身子宽 1、高 1.8；墙的近面在 x 5：前沿（中心 + 0.5）碰上是 0.45 秒
    const route: ChargeRoute = { from: [0, 0, 0], to: [10, 0, 0], t0: 0, t1: 1, radius: 0.5, height: 1.8 };
    // 同 借刀/崩碎.ts 的 toEvent（这一段没有打击停顿）
    const capsule = (b: ReturnType<typeof chargeBreaks>) => ({ kind: 'capsule' as const, path: [{ sec: b.t, p: b.from }, { sec: b.t1, p: b.to }], width: 2 * b.radius, height: b.height, seed: b.seed });
    const lead = planBreaks(world, [capsule(chargeBreaks(route, { seed: 3 }))]);
    // 不挪的胶囊：同样的路线、中心在身子中心
    const plain = planBreaks(world, [{ kind: 'capsule', path: [{ sec: 0, p: [0, 0, 0.9] }, { sec: 1, p: [10, 0, 0.9] }], width: 1, height: 1.8, seed: 3 }]);
    const first = (plan: typeof lead) => Math.min(...plan.cells.map((c) => c.sec));
    expect(first(plain)).toBeCloseTo(0.55, 2);
    expect(first(lead)).toBeCloseTo(0.45 - 1 / 60, 2);
    // 只碎身子高度以内的两层（y 0、1），墙顶那层（格心高 2.5，比身子顶高 0.7）不碎
    expect(lead.cells.length).toBeGreaterThan(0);
    expect(lead.cells.every((c) => c.game[1] === 0 || c.game[1] === 1)).toBe(true);
  });
});
