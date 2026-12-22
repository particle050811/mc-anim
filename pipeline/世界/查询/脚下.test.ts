import { describe, expect, it } from 'vitest';
import { defaultArea, groundTable, sceneArea } from './脚下.ts';

const origin = [0, 64, -4096] as const;
const at = [10, 20, 30] as const;

describe('舞台脚下的高度表', () => {
  it('舞台上的矩形按朝向转到场景里，四个正方向都是整格', () => {
    const [x0, y0, x1, y1] = [-24, -10, 24, 38];
    expect(defaultArea).toEqual([x0, y0, x1, y1]);
    expect(sceneArea({ at, heading: 0 }, defaultArea)).toEqual([10 + x0, 20 + y0, 10 + x1, 20 + y1]);
    // 里侧朝 −x：舞台 y 38 米处在场景 x −28
    expect(sceneArea({ at, heading: 90 }, defaultArea)).toEqual([10 - y1, 20 + x0, 10 - y0, 20 + x1]);
    expect(sceneArea({ at, heading: 180 }, defaultArea)).toEqual([10 - x1, 20 - y1, 10 - x0, 20 - y0]);
    expect(sceneArea({ at, heading: 270 }, defaultArea)).toEqual([10 + y0, 20 - x1, 10 + y1, 20 - x0]);
  });

  it('顶面不算薄雪、脉络、树；盖在上面的薄层另记；没有地形的列报错', () => {
    // 场景 (10, 20) 那一格是雪层盖着草方块，(11, 20) 是脉络盖着血肉、上面有树冠，别处石头
    const source = {
      列: (x: number, z: number) => {
        if (x > 100) return null;
        const y = -4097 - z;
        const cells: [string, number][] = x === 10 && y === 20 ? [['minecraft:snow[layers=1]', 94], ['minecraft:grass_block[snowy=true]', 93]]
          : x === 11 && y === 20 ? [['minecraft:snow[layers=1]', 99], ['minecraft:spruce_leaves[distance=1]', 98], ['minecraft:air', 97], ['biomancy:malignant_flesh_veins[charge=3]', 95], ['biomancy:malignant_flesh', 94]]
          : [['minecraft:stone', 90]];
        return { yBottom: 0, yTop: 100, segment: cells.map(([state, topY]) => ({ state, topY, bottom: topY })) } as never;
      },
    };
    const palette = ['minecraft:air'];
    const t = groundTable(source as never, origin, { at, heading: 0 }, palette, [0, 0, 3, 2]);
    expect(t).toMatchObject({ x: 10, y: 20, z: 30 - 200 });
    expect(t.rows).toHaveLength(2);
    const top = (i: number, j: number) => parseInt(t.rows[j]!.slice(i * 2, i * 2 + 2), 36) + t.z;
    const names = (i: number, j: number) => [...t.blocks[j]!.slice(i * 2, i * 2 + 2)].map((c) => palette[parseInt(c, 36)]);
    expect([top(0, 0), top(1, 0), top(2, 0), top(0, 1)]).toEqual([30, 31, 27, 27]);
    expect(names(0, 0)).toEqual(['minecraft:grass_block', 'minecraft:snow']);
    expect(names(1, 0)).toEqual(['biomancy:malignant_flesh', 'biomancy:malignant_flesh_veins']);
    expect(names(2, 1)).toEqual(['minecraft:stone', 'minecraft:air']);
    expect(() => groundTable(source as never, origin, { at: [200, 20, 30], heading: 0 }, palette, [0, 0, 1, 1])).toThrow(/没有地形/);
  });
});
