// 贴图发光（真实方块表.ts 的 textureGlow）：模组方块借了熔岩贴图不能让熔岩不亮；原版不发光的方块共用的贴图（南瓜侧面）不亮。
import { describe, expect, it } from 'vitest';
import { buildBiomeColors } from './群系色.ts';
import { buildBlockTable, type BlockTableData } from './真实方块表.ts';

// 几种方块的小表（buildBlockTable），不随数据根里的真方块表变
const testTable = (() => {
  const face = (t: number) => [['+z', '+z', t, -1, 0, 1, 0, 16, 16, 16, 16, 16, 16, 0, 16, 0, 0, 16, 0, 0, 16, 0, 16, 16, 0, 16]];
  return {
    blockTable: {
      贴图: ['minecraft:block/lava_still', 'minecraft:block/pumpkin_side', 'minecraft:block/jack_o_lantern', 'minecraft:block/fire_0'],
      面组: [face(0), face(1), face(2), face(3)],
      方块: {
        'minecraft:lava[level=0]': [3, null, 0],
        'tconstruct:ichor_slime[level=0]': [3, null, 0],
        'minecraft:pumpkin': [4 + 8, null, 1],
        'minecraft:jack_o_lantern[facing=north]': [4 + 8, null, 1, 2],
        'minecraft:fire[age=0]': [1, null, 3],
      },
    },
    biomeColor: { 群系: {} },
  };
})();
const { textureGlow, blockProps, voxelFromState } = buildBlockTable(testTable.blockTable as unknown as BlockTableData, buildBiomeColors(testTable.biomeColor));

describe('贴图发光', () => {
  it('按需拼多部件时保留面序，相同组合共用，随机候选也参与十字面和发光判定', () => {
    const state = 'minecraft:jack_o_lantern';
    const data: BlockTableData = {
      贴图: ['侧面', '正面'],
      面组: structuredClone(testTable.blockTable.面组.slice(0, 2)),
      方块: { [state]: [12, null, 0, 1], 'minecraft:pumpkin': [12, null, 0] },
      '变体': { [state]: [0, [1, 0, 1], [1, 1, 0]] },
    };
    data.面组[1]![0]![0] = '斜面';
    const table = buildBlockTable(data, buildBiomeColors(testTable.biomeColor));
    expect(Array.from(table.textureGlow)).toEqual([0, 255]);
    const first = table.voxelFromState(state + '#0'), second = table.voxelFromState(state + '#1');
    expect(table.blockProps.cross[second]).toBe(1);
    expect(table.faceTable[second]![2]).toBe(1);
    expect(table.faceTable[first]![2]).toBe(0);
    expect(table.faceTable[table.voxelFromState(state)]).toBe(table.faceTable[first]);
  });
  it('模组方块借熔岩贴图，熔岩照样亮', () => expect(textureGlow[0]).toBe(255));
  it('南瓜侧面和南瓜灯共用，不亮；刻脸那面亮', () => expect([textureGlow[1], textureGlow[2]]).toEqual([0, 255]));
  it('火亮，方块的发光强度按状态给', () => {
    expect(textureGlow[3]).toBe(255);
    expect(blockProps.glow[voxelFromState('minecraft:fire[age=0]')]).toBe(255);
    expect(blockProps.glow[voxelFromState('minecraft:pumpkin')]).toBe(0);
  });
});
