import { describe, expect, it } from 'vitest';
import {
  compileBlockTableData,
  decodeCompiledBlockTable,
  encodeCompiledBlockTable,
  type BlockTableData,
} from './方块表编译.ts';
import { buildBlockTable, defaultBlockTable, defaultCompiledBlockTable, hydrateBlockTable } from './真实方块表.ts';

describe('方块表二进制预编译（BTB1）', () => {
  it('真实全量方块表往返编解码后全部查表数组与查询函数 100% 一致（含非 4 字节对齐切片）', () => {
    const direct = defaultBlockTable;
    const bin = encodeCompiledBlockTable(defaultCompiledBlockTable);

    // 真实方块表有 1.3 万+ 状态，紧凑 BTB2 二进制应显著小于 9.1 MB 原始 JSON（约 4.5 MB）
    expect(direct.voxelCount).toBeGreaterThan(10000);
    expect(bin.byteLength).toBeLessThan(6 * 1024 * 1024);

    // 刻意制造 1 字节未对齐偏移，验证解码器安全处理未对齐 ArrayBufferView
    const padded = new Uint8Array(bin.byteLength + 1);
    padded.set(bin, 1);
    const decoded = decodeCompiledBlockTable(padded.subarray(1));
    const hydrated = hydrateBlockTable(decoded);

    expect(hydrated.voxelCount).toBe(direct.voxelCount);
    expect(hydrated.blockNames).toEqual(direct.blockNames);
    expect(hydrated.textureNames).toEqual(direct.textureNames);
    expect(hydrated.textureGlow).toEqual(direct.textureGlow);
    expect(hydrated.fixedColorValues).toEqual(direct.fixedColorValues);
    expect(hydrated.variantShader.width).toBe(direct.variantShader.width);
    expect(hydrated.variantShader.height).toBe(direct.variantShader.height);
    expect(hydrated.variantShader.data).toEqual(direct.variantShader.data);

    // 全部 12 张方块属性表逐字节一致
    const propKeys = ['full', 'occlusion', 'leaf', '光', 'layer', 'tint', 'spin', 'offset', 'plant', 'cross', 'opaque', 'glow'] as const;
    for (const k of propKeys) {
      expect(hydrated.blockProps[k]).toEqual(direct.blockProps[k]);
    }
    // 随机模型表与着色器套号逐项一致
    expect(hydrated.variantTables.from).toEqual(direct.variantTables.from);
    expect(hydrated.variantTables.count).toEqual(direct.variantTables.count);
    expect(hydrated.variantTables.mode).toEqual(direct.variantTables.mode);
    expect(hydrated.variantTables.weightEnd).toEqual(direct.variantTables.weightEnd);
    expect(hydrated.variantTables.base).toEqual(direct.variantTables.base);
    expect(hydrated.variants.shaderSet).toEqual(direct.variants.shaderSet);

    // 全部体素的面数组逐 float 一致
    expect(hydrated.faceTable.length).toBe(direct.faceTable.length);
    for (let v = 0; v < direct.faceTable.length; v++) {
      const a = hydrated.faceTable[v]!;
      const b = direct.faceTable[v]!;
      expect(a.length).toBe(b.length);
      for (let i = 0; i < b.length; i++) {
        if (a[i] !== b[i]) throw new Error(`faceTable[${v}][${i}] mismatch: ${a[i]} !== ${b[i]}`);
      }
    }

    // 抽检查询函数与染色表
    for (const st of ['minecraft:stone', 'minecraft:grass_block[snowy=false]', 'minecraft:short_grass', 'minecraft:oak_leaves[persistent=true]', 'minecraft:glowstone']) {
      const v1 = direct.voxelFromState(st);
      const v2 = hydrated.voxelFromState(st);
      expect(v2).toBe(v1);
      expect(hydrated.pickVariant(v2, 13, 64, -7)).toBe(direct.pickVariant(v1, 13, 64, -7));
      expect(hydrated.stateName(v2)).toBe(direct.stateName(v1));
      expect(hydrated.pinState(st, 13, 64, -7)).toBe(direct.pinState(st, 13, 64, -7));
      expect(hydrated.blockTint(v2, 'minecraft:plains', 13, -7)).toBe(direct.blockTint(v1, 'minecraft:plains', 13, -7));
    }
    expect(hydrated.buildTintTable()).toEqual(direct.buildTintTable());
  });

  it('自定义小表（含随机变体、固定染色、自发光）直接构建与二进制往返一致', () => {
    const face = (tex: number) => ['+y', '+y', tex, -1, 0, 1, 0, 16, 0, 16, 16, 0, 16, 16, 16, 0, 16, 16, 0, 0, 16, 0, 16, 16, 0, 16];
    const mini: BlockTableData = {
      '贴图': ['minecraft:block/stone', 'minecraft:block/glowstone', 'minecraft:block/spruce_leaves'],
      '面组': [[face(0)], [face(1)], [face(2)]],
      '方块': {
        'minecraft:stone': [4 | 8 | 16, null, 0],
        'minecraft:glowstone': [4 | 8 | 16, null, 1],
        'minecraft:spruce_leaves': [1 | 8 | 16, '#619961', 2],
      },
      '变体': {
        'minecraft:stone': [0, [1, 0], [3, 0]],
      },
    };
    const direct = buildBlockTable(mini);
    const bin = encodeCompiledBlockTable(compileBlockTableData(mini));
    const hydrated = hydrateBlockTable(decodeCompiledBlockTable(bin));
    expect(hydrated.voxelCount).toBe(4);
    expect(hydrated.fixedColorValues).toEqual([0x619961]);
    expect(hydrated.textureGlow).toEqual(direct.textureGlow);
    expect(hydrated.variants.shaderSet).toEqual(direct.variants.shaderSet);
    expect(hydrated.blockTint(hydrated.voxelFromState('minecraft:spruce_leaves'), 'minecraft:plains', 0, 0)).toBe(0x619961);
  });
});
