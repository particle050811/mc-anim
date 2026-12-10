import { describe, expect, it } from 'vitest';
import { buildBlockTable, type BlockTableData } from './真实方块表.ts';
import { sectionMesher, sectionEdges } from './网格核心.ts';
import { packMeshBlockTable, unpackMeshBlockTable, packSectionBlockTable, unpackSectionBlockTable, serializePackTables, hydratePackTables } from './方块表快照.ts';
import { buildPackTables, type SectionData } from './区段包.ts';
import { importedSectionVoxels } from './导入区段.ts';
import { importedSectionVoxelsCore } from './导入区段核心.ts';
import type { VoxelGrid } from './生成.ts';

const unitFace = (dir: string, cull: string, tex: number) => [dir, cull, tex, -1, 0, 1, 0, 0, 0, 16, 0, 0, 16, 16, 0, 0, 16, 0, 0, 0, 16, 0, 16, 16, 0, 16];
const cubeFaces = (tex: number) => [
  unitFace('+x', '+x', tex),
  unitFace('-x', '-x', tex),
  unitFace('+y', '+y', tex),
  unitFace('-y', '-y', tex),
  unitFace('+z', '+z', tex),
  unitFace('-z', '-z', tex),
];

const sampleData: BlockTableData = {
  贴图: ['minecraft:block/stone', 'minecraft:block/grass_top', 'minecraft:block/glass', 'twilightforest:block/castle_door'],
  面组: [cubeFaces(0), cubeFaces(1), cubeFaces(2), cubeFaces(3)],
  方块: {
    'minecraft:stone': [4 + 8 + 16, null, 0],
    'minecraft:grass_block[snowy=false]': [4 + 8 + 16, 'grass', 1],
    'minecraft:blue_stained_glass': [2 + 8 + 16, null, 2],
    'twilightforest:pink_castle_door[vanished=false]': [4 + 8 + 16, null, 3],
  },
  '变体': {
    'minecraft:stone': [0, [1, 0], [1, 1]],
  },
};

describe('方块表零-JSON 二进制快照', () => {
  it('网格快照解包后 sectionMesher 与完整 BlockTable 产出逐字节一致', () => {
    const table = buildBlockTable(sampleData);
    const unpacked = unpackMeshBlockTable(packMeshBlockTable(table));
    const fullMesher = sectionMesher(table);
    const snapMesher = sectionMesher(unpacked);

    const nx = 6, ny = 6, nz = 4;
    const vox = new Uint16Array(nx * ny * nz);
    const palette = [
      { v: 0, c: [255, 255, 255] as [number, number, number] },
      { v: table.voxelFromState('minecraft:stone'), c: [255, 255, 255] as [number, number, number] },
      { v: table.voxelFromState('minecraft:grass_block[snowy=false]'), c: [120, 180, 90] as [number, number, number] },
      { v: table.voxelFromState('minecraft:blue_stained_glass'), c: [255, 255, 255] as [number, number, number] },
      { v: table.voxelFromState('twilightforest:pink_castle_door[vanished=false]'), c: [255, 255, 255] as [number, number, number] },
    ];
    vox[1 * nx + 1] = 1;
    vox[1 * nx + 2] = 2;
    vox[2 * nx + 2] = 3;
    vox[2 * nx + 3] = 4;
    const grid: VoxelGrid = { nx, ny, nz, cell: 1, origin: [0, 0, 0], vox, palette, gameOrigin: [10, 20, 30] };

    const m1 = fullMesher.buildSectionMesh(grid, false);
    const m2 = snapMesher.buildSectionMesh(grid, false);
    expect(m2).toEqual(m1);

    const edges = sectionEdges(grid);
    const s1 = fullMesher.buildSeamMesh(edges[0]!, edges[1]!, 0, false);
    const s2 = snapMesher.buildSeamMesh(edges[0]!, edges[1]!, 0, false);
    expect(s2).toEqual(s1);
  });

  it('区段快照解包与预解析 PackTable 产出的体素块逐字节一致', () => {
    const table = buildBlockTable(sampleData);
    const info = { origin: [0, 0, 0] as [number, number, number], state: ['minecraft:air', 'minecraft:stone', 'minecraft:grass_block[snowy=false]'], biome: ['minecraft:swamp'] };
    const cols = 66 * 66;
    const runCounts = new Uint16Array(cols).fill(1);
    const paletteIndex = new Uint16Array(cols);
    const runLengths = new Uint16Array(cols).fill(2);
    paletteIndex[67] = 1;
    paletteIndex[68] = 2;
    const data: SectionData = { L: 0, i: 0, j: 0, kBottom: 0, nz: 2, palette: new Uint16Array([0, 65535, 1, 0, 2, 0]), runCounts, paletteIndex, runLengths };

    const fullCtx = { info, tables: buildPackTables(info, table), variesByPos: [true], cutBoxes: [], flattenAreas: [] };
    const v1 = importedSectionVoxels(data, fullCtx, table);

    const secSnap = unpackSectionBlockTable(packSectionBlockTable(table));
    const serTables = serializePackTables(info, table);
    const snapCtx = { info, tables: hydratePackTables(serTables, secSnap.blockProps.tint), variesByPos: [true], cutBoxes: [], flattenAreas: [] };
    const v2 = importedSectionVoxelsCore(data, snapCtx, secSnap);

    expect(v2).toEqual(v1);
  });
});
