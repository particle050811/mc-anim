// 战场的几条硬要求：场子里站人的高度哪儿都一样、什么都不立着；石灯不落在世界斩的竖槽里；花瓣边上厚、中间稀。
import { describe, expect, it } from 'vitest';
import { petalDensity, scatterPetals } from './落花.ts';
import { arena, arenaGap, buildField, groundY, stoneLamps, trench } from './战场.ts';

const field = buildField();
describe('教堂外的战场', () => {
  it('场子里地面平整、中间全是基岩，上头空着（正门那条路两边的一对石灯除外）', () => {
    const wrong: string[] = [];
    for (let z = arena.z0; z < arena.z1; z++) for (let x = arena.x0; x < arena.x1; x++) {
      if (stoneLamps.some(([a, c]) => a === x && c === z)) continue;
      const floor = field.get(x, groundY - 1, z);
      if (!floor || (arenaGap(x, z) < -10 && floor !== 'minecraft:bedrock')) wrong.push(`(${x}, ${z}) 脚下是「${floor}」`);
      for (let y = groundY; y < groundY + 4; y++) if (field.get(x, y, z)) wrong.push(`(${x}, ${y}, ${z}) ${field.get(x, y, z)}`);
    }
    expect(wrong).toEqual([]);
  });
  it('石灯让开竖槽', () => {
    expect(stoneLamps.filter(([x, z]) => x >= trench.x0 - 1 && Math.abs(z + 0.5 - trench.z) < trench.half + 1)).toEqual([]);
  });
  it('花瓣场边厚、场中间稀', () => {
    const mean = (x0: number, x1: number, z0: number, z1: number) => { let sum = 0, n = 0; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++, n++) sum += petalDensity(x, z); return sum / n; };
    expect(mean(arena.x0 - 6, arena.x1 + 6, arena.z1 + 2, arena.z1 + 10)).toBeGreaterThan(4 * mean(20, 80, 115, 150));
    const bed = scatterPetals();
    expect(bed.usual).toBeGreaterThan(50000);
    expect(bed.usual).toBeLessThan(260000);
  });
});
