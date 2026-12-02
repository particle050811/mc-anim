import { describe, expect, it } from 'vitest';
import { supersetIssues, type Atlas, type BlockTable } from './方块表超集.ts';

// 一张贴图 16 行；像素值按行号填，好造出「某行变了」
const atlas = (textures: number, change?: { row: number }): Atlas => {
  const data = new Uint8Array(16 * 16 * textures * 4);
  for (let row = 0; row < 16 * textures; row++) data.fill(row % 251, row * 64, (row + 1) * 64);
  if (change) data[change.row * 64] = 255;
  return { width: 16, height: 16 * textures, channels: 4, data };
};
const globalTable: BlockTable = { '贴图': ['a:石', 'a:土'], '面组': [[1], [2]], '方块': { 'a:石': [0, null, 0], 'a:土': [1, null, 1] } };
const base = { table: globalTable, atlas: atlas(2) };

describe('附加方块表是全局表的超集', () => {
  it('只在后面追加的放行', () => {
    const ext = { table: { '贴图': [...globalTable['贴图'], 'b:新'], '面组': [...globalTable['面组'], [3]], '方块': { ...globalTable['方块'], 'b:新': [2, null, 2] } }, atlas: atlas(3) };
    expect(supersetIssues(base, ext)).toEqual([]);
    expect(supersetIssues(base, base)).toEqual([]);
  });

  it('贴图号、面组、方块状态、顺序、图集像素变了都报', () => {
    const swapped = { ...globalTable, '贴图': ['a:土', 'a:石'] };
    expect(supersetIssues(base, { table: swapped, atlas: atlas(2) }).join('\n')).toMatch(/贴图的第 0 项、第 1 项和全局表不一样/);
    const lessGroups = { ...globalTable, '面组': [[1]] };
    expect(supersetIssues(base, { table: lessGroups, atlas: atlas(2) }).join('\n')).toMatch(/面组只有 1 项/);
    const dropped = { ...globalTable, '方块': { 'a:石': [0, null, 0] } };
    expect(supersetIssues(base, { table: dropped, atlas: atlas(2) }).join('\n')).toMatch(/少了全局表的方块状态 a:土/);
    const changed = { ...globalTable, '方块': { 'a:石': [0, null, 0], 'a:土': [1, null, 0] } };
    expect(supersetIssues(base, { table: changed, atlas: atlas(2) }).join('\n')).toMatch(/方块状态 a:土 的面组、贴图和全局表不一样/);
    const reordered = { ...globalTable, '方块': { 'a:土': [1, null, 1], 'a:石': [0, null, 0] } };
    expect(supersetIssues(base, { table: reordered, atlas: atlas(2) }).join('\n')).toMatch(/方块状态的顺序变了/);
    expect(supersetIssues(base, { table: globalTable, atlas: atlas(2, { row: 20 }) }).join('\n')).toMatch(/图集第 20 行（第 1 张贴图）的像素和全局的不一样/);
    expect(supersetIssues(base, { table: globalTable, atlas: atlas(1) }).join('\n')).toMatch(/图集高 16，比全局的 32 矮/);
  });

  it('全局表的随机模型候选，附加表要一模一样', () => {
    const withVariants = { ...globalTable, '变体': { 'a:石': [0, [1, 0], [1, 1]] } };
    const b2 = { table: withVariants, atlas: atlas(2) };
    expect(supersetIssues(b2, b2)).toEqual([]);
    expect(supersetIssues(b2, { table: globalTable, atlas: atlas(2) }).join('\n')).toMatch(/方块状态 a:石 的随机模型候选和全局表不一样/);
    expect(supersetIssues(b2, { table: { ...globalTable, '变体': { 'a:石': [0, [2, 0], [1, 1]] } }, atlas: atlas(2) }).join('\n')).toMatch(/随机模型候选/);
  });

  it('全局那几行以外的像素随便', () => {
    expect(supersetIssues(base, { table: globalTable, atlas: atlas(3, { row: 40 }) })).toEqual([]);
  });
});
