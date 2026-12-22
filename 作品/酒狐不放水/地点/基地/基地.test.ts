// 基地的几条硬要求：没有撞格；每台机器都真接上了（AE 频道、电、水、气、背后的进出料口）；接线检查剪断一根线就会报；祭坛凑得齐仪式条件；导方块表用的状态表和基地一致。
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBase } from './基地.ts';
import { checkWiring } from './接线检查.ts';
import { stateList, stateListPath } from './列状态.ts';
import { type LineCell, lineName } from './线路.ts';
import { buriedSkull } from './神社.ts';
import { checkRituals } from './祭坛.ts';

const base = buildBase(), { grid, lines } = base;

describe('酒狐的基地', () => {
  it('没有撞格', () => {
    expect(grid.clashList).toEqual([]);
  });

  it('状态表和基地一致（不一致就重跑 列状态.ts、重导方块表）', () => {
    expect(fs.readFileSync(stateListPath, 'utf8')).toBe(stateList());
  });

  it('十二座祭坛的仪式条件都够', () => {
    expect(checkRituals(grid)).toEqual([]);
  });

  it('方尖碑最底一层给亚波伦留着一个头位，别的头都在', () => {
    let skulls = 0;
    for (const c of grid.cells) if (grid.palette[c]!.startsWith('jiuhu_base:tall_skull')) skulls++;
    expect(skulls).toBe(8 + 16 + 24 + 32 - 1);
    expect(grid.isEmpty(buriedSkull.x, 22, buriedSkull.z)).toBe(true);
  });
});

describe('接线', () => {
  const report = checkWiring(grid, lines);

  it('每台机器要的电、水、气、进出料、频道都接上了', () => {
    expect(report.problems).toEqual([]);
    for (const [need, [ok, all]] of Object.entries(report.counts)) expect(ok, need).toBe(all);
    expect(report.counts.power![1]).toBeGreaterThan(200);
    expect(report.counts.feed![1]).toBeGreaterThan(300);
  });

  it('每条致密主干不超过 32 个频道', () => {
    expect(report.trunks.length).toBeGreaterThanOrEqual(12);
    for (const t of report.trunks) expect(t.used, t.name).toBeLessThanOrEqual(32);
  });

  // 每样挑一根，拿掉中间一格，检查得报出来：不然「没有漏接」这句话不算数
  const cutAt = (pick: (c: LineCell) => boolean, at = 0.5) => {
    const cells = [...lines.cells].filter(([, c]) => pick(c)), [key, cell] = cells[Math.floor(cells.length * at)]!;
    lines.cells.delete(key);
    const { problems } = checkWiring(grid, lines);
    lines.cells.set(key, cell);
    return problems;
  };
  it.each([
    ['收集器墙的青色主干', '青色致密线缆', /没接进 ME 网络|进出料口/],
    ['灌注器架的灰色主干', '灰色致密线缆', /没接进 ME 网络|进出料口/],
    ['机器的电缆', '通用机械通用线缆', /没通电/],
    ['水管', '通用机械机械管道', /没通水/],
    ['气管', '通用机械加压管道', /没通气/],
  ])('剪断%s就报', (_what, name, expected) => {
    expect(cutAt((c) => lineName(c.kind) === name).join('\n')).toMatch(expected);
  });

  it('剪完接回去又都通', () => {
    expect(checkWiring(grid, lines).problems).toEqual([]);
  });
});
