// B3 工班单元测试：校验 480×400 全城真实石木机械动力街区群的 4 条红线、B2/B6 预留地块零侵入、
// 去铜顶、省安山岩（花岗岩主力）、10 种建筑样板房全覆盖与性能预算。
import { describe, expect, it } from 'vitest';
import { MECH_BLOCK_DEFS } from '../机械动力/体素.ts';
import type { MechBlockName } from '../机械动力/类型.ts';
import { TOWN_ELEVATIONS, TOWN_REDLINES, assertTownRedlines, type Box2D } from './共用.ts';
import { DISTRICT_PROTOTYPE_KINDS, USE_MECH_DISTRICTS, buildMechDistrictsDetailed } from './街区.ts';

const overlaps2D = (ax0: number, ax1: number, ay0: number, ay1: number, b: Box2D): boolean =>
  ax1 > b.x0 && ax0 < b.x1 && ay1 > b.y0 && ay0 < b.y1;

type ItemBox = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; tag: string };

/** 把三层全部几何与动态部件展平为保守包围盒列表，做最严格的零侵入核查 */
const collectAllBoxes = (part: ReturnType<typeof buildMechDistrictsDetailed>['part']): ItemBox[] => {
  const out: ItemBox[] = [];
  for (const [x, y, z, sx, sy, sz] of part.cuboids) {
    out.push({ x0: x, x1: x + sx, y0: y, y1: y + sy, z0: z, z1: z + sz, tag: 'Layer1长方体' });
  }
  for (const m of part.models) {
    out.push({ x0: m.x, x1: m.x + 1, y0: m.y, y1: m.y + 1, z0: m.z, z1: m.z + 1, tag: `Layer2模型(${m.part})` });
  }
  for (const w of part.windows) {
    const alongX = w.facing === 'north' || w.facing === 'south';
    out.push({
      x0: w.x,
      x1: w.x + (alongX ? w.width : 1),
      y0: w.y,
      y1: w.y + (alongX ? 1 : w.width),
      z0: w.z,
      z1: w.z + w.height,
      tag: `Layer2连通窗(${w.style})`,
    });
  }
  for (const o of part.staticObjs) {
    out.push({ x0: o.x, x1: o.x + 1, y0: o.y, y1: o.y + 1, z0: o.z, z1: o.z + 1, tag: `Layer2OBJ(${o.kind})` });
  }
  for (const sp of part.spinners) {
    out.push({ x0: sp.x, x1: sp.x + 1, y0: sp.y, y1: sp.y + 1, z0: sp.z, z1: sp.z + 1, tag: `Layer3旋转件(${sp.part})` });
  }
  for (const wh of part.wheels) {
    out.push({ x0: wh.x, x1: wh.x + 1, y0: wh.y, y1: wh.y + 1, z0: wh.z, z1: wh.z + 1, tag: `Layer3轮组(${wh.kind})` });
  }
  for (const wm of part.windmills) {
    const r = wm.radius;
    const alongX = wm.facing === 'north' || wm.facing === 'south';
    out.push({
      x0: alongX ? wm.x - r : wm.x,
      x1: alongX ? wm.x + r + 1 : wm.x + 1,
      y0: alongX ? wm.y : wm.y - r,
      y1: alongX ? wm.y + 1 : wm.y + r + 1,
      z0: wm.z - r,
      z1: wm.z + r + 1,
      tag: 'Layer3风车',
    });
  }
  for (const p of part.pistons) {
    out.push({ x0: p.x, x1: p.x + 1, y0: p.y, y1: p.y + 1, z0: p.z, z1: p.z + 1, tag: 'Layer3蒸汽活塞' });
  }
  for (const zl of part.zipLines) {
    out.push({
      x0: Math.min(zl.from[0], zl.to[0]),
      x1: Math.max(zl.from[0], zl.to[0]) + 1,
      y0: Math.min(zl.from[1], zl.to[1]),
      y1: Math.max(zl.from[1], zl.to[1]) + 1,
      z0: Math.min(zl.from[2], zl.to[2]) - 1,
      z1: Math.max(zl.from[2], zl.to[2]) + 1,
      tag: 'Layer3滑索',
    });
  }
  for (const wa of part.waters) {
    out.push({ x0: wa.x0, x1: wa.x1, y0: wa.y0, y1: wa.y1, z0: wa.z - 0.1, z1: wa.z, tag: 'Layer3水景' });
  }
  return out;
};

describe('边城 B3 全城机械动力工坊与街区群', () => {
  const { part, prototypeCounts, blockPrimaryGrid } = buildMechDistrictsDetailed();
  const boxes = collectAllBoxes(part);

  it('已开启 USE_MECH_DISTRICTS 且通过全部 4 条边城红线校验', () => {
    expect(USE_MECH_DISTRICTS).toBe(true);
    assertTownRedlines(part);
  });

  it('严格零侵入 B6 指挥室、B2 东运河走廊、中央广场与城主府书房保护盒', () => {
    const reserved: readonly { name: string; box: Box2D }[] = [
      { name: 'commandRoomPlot', box: TOWN_REDLINES.commandRoomPlot },
      { name: 'eastCanalPlot', box: TOWN_REDLINES.eastCanalPlot },
      { name: 'plazaPlot', box: TOWN_REDLINES.plazaPlot },
      { name: 'lordStudyClearance', box: TOWN_REDLINES.lordStudyClearance },
    ];
    const hits: string[] = [];
    for (const item of boxes) {
      for (const r of reserved) {
        if (overlaps2D(item.x0, item.x1, item.y0, item.y1, r.box)) {
          hits.push(`${item.tag} 侵入 ${r.name} @ [${item.x0},${item.x1}]×[${item.y0},${item.y1}]×[${item.z0},${item.z1}]`);
          if (hits.length >= 10) break;
        }
      }
      if (hits.length >= 10) break;
    }
    expect(hits).toEqual([]);
  });

  it('竖井路口四角街区全层严守限高 z <= 15m', () => {
    const over: string[] = [];
    for (const item of boxes) {
      if (item.z1 <= TOWN_ELEVATIONS.crossingCapZ + 0.01) continue;
      for (const cb of TOWN_REDLINES.crossingCornerBoxes) {
        if (overlaps2D(item.x0, item.x1, item.y0, item.y1, cb)) {
          over.push(`${item.tag} 超高 z1=${item.z1} @ [${item.x0},${item.x1}]×[${item.y0},${item.y1}]`);
          break;
        }
      }
      if (over.length >= 10) break;
    }
    expect(over).toEqual([]);
  });

  it('主干大道地面畅通不堵路（x∈[-11,11]、y∈[-6,6]、y∈[97,103] 在地面层无遮挡）', () => {
    const roads: readonly { name: string; box: Box2D }[] = [
      { name: '南北主大街', box: { x0: -11, x1: 11, y0: -189, y1: 189 } },
      { name: '东西主大街', box: { x0: -229, x1: 229, y0: -6, y1: 6 } },
      { name: '竖井横街', box: { x0: -229, x1: 229, y0: 97, y1: 103 } },
    ];
    const blocks: string[] = [];
    for (const item of boxes) {
      if (item.z0 >= 9 || item.z1 <= 0.5) continue;
      for (const r of roads) {
        if (overlaps2D(item.x0, item.x1, item.y0, item.y1, r.box)) {
          blocks.push(`${item.tag} 堵住 ${r.name} @ [${item.x0},${item.x1}]×[${item.y0},${item.y1}]×[${item.z0},${item.z1}]`);
          break;
        }
      }
      if (blocks.length >= 10) break;
    }
    expect(blocks).toEqual([]);
  });

  it('用材现实化：普通街区零铜顶、零浪费安山岩石砖，花岗岩系为主力且至少落地 10 种建筑样板房', () => {
    const forbiddenCopper = new Set<MechBlockName>([
      '铜瓦',
      '斑驳铜瓦',
      '锈蚀铜瓦',
      '氧化铜瓦',
      '铜瓦顶砖',
      '斑驳铜顶砖',
      '锈蚀铜顶砖',
      '氧化铜顶砖',
      '铜块',
      '斑驳铜块',
      '锈蚀铜块',
      '氧化铜块',
      '铜机壳',
    ]);
    const forbiddenAndesiteWall = new Set<MechBlockName>(['切制安山岩砖', '小安山岩砖', '磨制安山岩', '安山岩']);
    const graniteFamily = new Set<MechBlockName>(['花岗岩', '磨制花岗岩', '切制花岗岩', '切制花岗岩砖', '小花岗岩砖', '磨制切制花岗岩']);

    let copperCount = 0;
    let andesiteStoneCount = 0;
    let graniteCount = 0;
    const distinctBlocks = new Set<MechBlockName>();

    for (const c of part.cuboids) {
      const name = MECH_BLOCK_DEFS[c[6]]!.name;
      distinctBlocks.add(name);
      if (forbiddenCopper.has(name)) copperCount++;
      if (forbiddenAndesiteWall.has(name)) andesiteStoneCount++;
      if (graniteFamily.has(name)) graniteCount++;
    }

    expect(copperCount).toBe(0);
    expect(andesiteStoneCount).toBe(0);
    expect(graniteCount).toBeGreaterThan(2500);
    expect(distinctBlocks.size).toBeGreaterThanOrEqual(25);

    // 全部 10 种样板房均在全城实装且各有足够数量
    expect(DISTRICT_PROTOTYPE_KINDS).toHaveLength(10);
    for (const kind of DISTRICT_PROTOTYPE_KINDS) {
      expect(prototypeCounts[kind]).toBeGreaterThanOrEqual(5);
    }

    // 杜绝 2D 网格哈希周期碰撞：南外环整排与东西外环整列均不得排排复制同款主样板
    const southOuterRow = blockPrimaryGrid.map((col) => col[0]).filter((k): k is NonNullable<typeof k> => Boolean(k));
    expect(new Set(southOuterRow).size).toBeGreaterThanOrEqual(4);
    for (let c = 0; c < blockPrimaryGrid.length; c++) {
      const col = blockPrimaryGrid[c]!;
      for (let r = 0; r + 2 < col.length; r++) {
        if (col[r] && col[r] === col[r + 1] && col[r] === col[r + 2]) {
          expect(col[r]).not.toBe('barrelVaultWarehouse');
        }
      }
    }
    for (let r = 0; r < blockPrimaryGrid[0]!.length; r++) {
      for (let c = 0; c + 2 < blockPrimaryGrid.length; c++) {
        const a = blockPrimaryGrid[c]![r];
        const b = blockPrimaryGrid[c + 1]![r];
        const d = blockPrimaryGrid[c + 2]![r];
        if (a && a === b && b === d) {
          expect(a).not.toBe('barrelVaultWarehouse');
        }
      }
    }
  });

  it('铺满 480×400 四象限、成片动态机械运转且静态盒数受控', () => {
    let qNW = 0;
    let qNE = 0;
    let qSW = 0;
    let qSE = 0;
    let maxZ = 0;
    for (const [x, y, z, sx, sy, sz] of part.cuboids) {
      expect(sx).toBeGreaterThan(0);
      expect(sy).toBeGreaterThan(0);
      expect(sz).toBeGreaterThan(0);
      if (x < -80 && y > 60) qNW++;
      if (x > 80 && y > 60) qNE++;
      if (x < -80 && y < -60) qSW++;
      if (x > 80 && y < -60) qSE++;
      if (z + sz > maxZ) maxZ = z + sz;
    }
    expect(qNW).toBeGreaterThan(200);
    expect(qNE).toBeGreaterThan(200);
    expect(qSW).toBeGreaterThan(200);
    expect(qSE).toBeGreaterThan(200);
    expect(maxZ).toBeGreaterThanOrEqual(34);

    // 静态与动态规模及性能护栏
    expect(part.cuboids.length).toBeGreaterThan(5000);
    expect(part.cuboids.length).toBeLessThan(65000);
    expect(part.windows.length).toBeGreaterThan(400);
    expect(part.models.length).toBeGreaterThan(800);
    expect(part.spinners.length).toBeGreaterThan(400);
    expect(part.wheels.length).toBeGreaterThanOrEqual(25);
    expect(part.windmills.length).toBeGreaterThanOrEqual(7);
    expect(part.pistons.length).toBeGreaterThanOrEqual(4);
    expect(part.zipLines.length).toBeGreaterThanOrEqual(6);
    expect(part.waters.length).toBe(2);
  });
});
