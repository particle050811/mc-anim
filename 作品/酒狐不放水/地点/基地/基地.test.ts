// 基地的几条硬要求：没有撞格；每台机器都真接上了（AE 频道、电、水、气、背后的进出料口）；接线检查剪断一根线就会报；祭坛凑得齐仪式条件；导方块表用的状态表和基地一致。
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBase } from './基地.ts';
import { checkWiring } from './接线检查.ts';
import { pump } from './机器.ts';
import { stateList, stateListPath } from './列状态.ts';
import { deviceOf } from './设备.ts';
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

  // 设备表里没登记的机器，漏接了也不会报。新摆科技模组的方块，要么登记进 设备.ts，要么确认不用接线再写到这里
  it('科技模组的方块都登记了，没登记的都确认过不用接线', () => {
    const tech = /^(ae2|expatternprovider|advanced_ae|avaritia|packagedauto|packagedavaritia|bigreactors|enderio|hostilenetworks|industrialforegoing|mekanism|mekanismgenerators|thermal|powah|fluxnetworks):/;
    const quiet = new RegExp(`^(${[
      'ae2:(smooth_sky_stone_block|sky_stone_brick|sky_stone_small_brick|cell_workbench|fluix_block|quartz_fixture)',
      'avaritia:(crystal_matrix|neutron|extreme_crafting_table)',
      'bigreactors:reinforced_reactor(casing|glass|fuelrod|controller|controlrod)',
      'enderio:(vacuum_chest|travel_anchor)',
      'mekanism:(dynamic_tank|steel_casing|structural_glass|induction_casing|ultimate_induction_(provider|cell)|laser_amplifier|security_desk)',
      'mekanismgenerators:(fusion_reactor_(frame|controller)|reactor_glass|laser_focus_matrix)',
      'thermal:enderium_glass',
    ].join('|')})(\\[|$)`);
    expect([...new Set(grid.palette)].filter((v) => tech.test(v) && !deviceOf(v) && !quiet.test(v))).toEqual([]);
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

  it('模拟室自己不进不出：总线拆掉、只剩线缆挨着就报', () => {
    const cell = [...lines.cells.values()].find((c) => c.parts.south === 'io')!;
    delete cell.parts.south;
    const { problems } = checkWiring(grid, lines);
    cell.parts.south = 'io';
    expect(problems.join('\n')).toMatch(/(模拟室|战利品制造器) 背后没有接上 AE 的进出料口/);
  });

  it('电动泵脚下不是水就报，后面用水的也都断', () => {
    const { x, y, z } = pump, under = grid.get(x, y - 1, z);
    grid.put(x, y - 1, z, 'minecraft:gravel', 'solid', true);
    const { problems } = checkWiring(grid, lines);
    grid.put(x, y - 1, z, under, 'solid', true);
    expect(problems.join('\n')).toMatch(/电动泵 正下方不是水/);
    expect(problems.join('\n')).toMatch(/有机灌注器 没通水/);
  });

  it('剪完接回去又都通', () => {
    expect(checkWiring(grid, lines).problems).toEqual([]);
  });
});
