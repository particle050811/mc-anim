import { describe, expect, it } from 'vitest';
import { actionAreaBlocks } from './动作区方块.ts';

describe('古城4x 动作区方块', () => {
  it('解得开，几处已知的格对得上', () => {
    const g = actionAreaBlocks();
    expect(g.size).toEqual([421, 34, 101]);
    expect(g.stateAt(-880, -51, 228)).toBe('minecraft:cracked_deepslate_tiles');
    // 片场里补的剧情方块（取材服务端那份存档没有）
    expect(g.stateAt(-869, -51, 218)).toMatch(/^minecraft:sculk_shrieker\[/);
    expect(g.stateAt(-868, -51, 218)).toMatch(/^minecraft:sculk_sensor\[/);
    expect(g.stateAt(-880, -45, 228)).toBeNull();
    expect(g.stateAt(-2000, -51, 228)).toBeNull();
    expect(g.solidAt(-880, -51, 228)).toBe(true);
    expect(g.solidAt(-880, -50, 228)).toBe(false); // 幽匿脉络
  });
  it('调色表里除了方块实体（箱子）都查得到方块表', () => {
    const g = actionAreaBlocks();
    const missing = g.palette.filter((s, i) => i > 0 && g.paletteVoxel[i] === 0);
    expect(missing.every((s) => /chest/.test(s))).toBe(true);
  });
});
