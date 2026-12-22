// 机房里的机器和线路。先摆机器，再走线，最后由 lines.resolve() 照邻居算接头。
// 中轴从南往北：聚变堆 → 激光头 → 控制台（驱动器、终端）→ ME 控制器（左样板供应器和分子装配室、右合成 CPU）→ 终焉合成的坛（左装配矩阵、右量子计算机）→ 收集器墙。
// 西边地面：两架有机灌注器、抽屉、大水罐；东边地面：压缩机、感应矩阵、模拟室、老反应堆。夹层西是通用机械五倍矿和制气，东是热力、末影接口、工业先锋。
// 主线：每条致密主干一种颜色，从控制器各面出去；电是 聚变堆 → 感应矩阵 → 各处，走 y = 2；水从湖边电动泵来，走 y = 3；AE 走 y = 4。
import { hallBox, level, residence, skylight } from './布局.ts';
import { groundAt } from './地形.ts';
import { type Builder, state } from './搭建.ts';
import { columnType, doubleRack, feeder, running, shellBox, wallRack } from './机器架.ts';
import { covered, dense, energyPipe, gasTube, type Lines, powerCable, universalPipe, waterPipe } from './线路.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);
const f = hallBox.floor, m = hallBox.mezzanine;
const iron = 'create:industrial_iron_block', plate = 'quark:iron_plate';

// ---------- 供电：聚变堆、激光头、感应矩阵、老反应堆 ----------

/** 聚变堆正中 */
export const reactor = { x: 0, y: f + 4, z: -1 } as const;
const buildReactor = (b: Builder, lines: Lines) => {
  b.part = '聚变堆';
  const { x: cx, y: cy, z: cz } = reactor;
  const plan = ['00100', '01210', '12221', '01210', '00100'];
  b.each([-2, -2, -2, 2, 2, 2], (x, y, z) => {
    const out = [Math.abs(x) === 2, Math.abs(y) === 2, Math.abs(z) === 2], n = out.filter(Boolean).length;
    if (n === 0) {
      const d = Math.abs(x) + Math.abs(y) + Math.abs(z);
      if (d <= 1) b.put(cx + x, cy + y, cz + z, own('plasma', { ring: d }));
      return;
    }
    if (n > 1) {
      // 棱上只有每条棱的正中一格是框，别的空着
      const free = [x, y, z].filter((v) => Math.abs(v) !== 2);
      if (n === 2 && free[0] === 0) b.put(cx + x, cy + y, cz + z, 'mekanismgenerators:fusion_reactor_frame');
      return;
    }
    const [u, v] = out[0] ? [y, z] : out[1] ? [x, z] : [x, y];
    const c = plan[v! + 2]![u! + 2];
    if (c === '0') return;
    if (c === '1') return b.put(cx + x, cy + y, cz + z, 'mekanismgenerators:fusion_reactor_frame');
    let s = 'mekanismgenerators:reactor_glass';
    if (y === 2 && x === 0 && z === 0) s = state('mekanismgenerators:fusion_reactor_controller', { active: true });
    else if (z === -2 && x === 0 && y === 0) s = 'mekanismgenerators:laser_focus_matrix';
    else if ((y === -2 && z === 0 && x !== 0) || (x === -2 && y === 0 && z !== 0)) s = state('mekanismgenerators:fusion_reactor_port', { active: y === -2 });
    b.put(cx + x, cy + y, cz + z, s);
  });
  // 底座四条腿
  for (const [x, z] of [[-2, 0], [2, 0], [0, -2], [0, 2]] as const) b.put(cx + x, f + 1, cz + z, 'mekanism:steel_casing');
  // 发出来的电从底面两个端口下地沟，往东进感应矩阵的底面
  lines.run(powerCable, [-1, f + 1, cz], [-1, 2, cz], [14, 2, cz], [14, 2, 2], [14, f, 2]);
  lines.run(powerCable, [1, f + 1, cz], [1, 2, cz]);
  // 激光头：三台发射器打放大器，放大器对着堆北面的聚焦矩阵
  b.part = '激光头';
  const lz = cz - 5;
  b.put(0, cy, lz, state('mekanism:laser_amplifier', { facing: 'south' }));
  b.put(-1, cy, lz, state('mekanism:laser', { facing: 'east' }));
  b.put(1, cy, lz, state('mekanism:laser', { facing: 'west' }));
  b.put(0, cy - 1, lz, state('mekanism:laser', { facing: 'up' }));
  // 发射器只从背面收电：左右两台的线绕到外侧，底下那台从正下方上来
  for (const s of [-1, 1]) lines.run(powerCable, [s * 2, 2, lz - 1], [s * 2, 2, lz], [s * 2, cy, lz]);
  lines.run(powerCable, [0, 2, lz - 1], [0, 2, lz], [0, cy - 2, lz]);
  // 燃料：西面两个端口接氘、氚两根管，从夹层边上的储罐下来
  for (const z of [cz - 1, cz + 1]) {
    lines.run(gasTube, [-3, cy, z], [-6, cy, z], [-6, m + 1, z], [-9, m + 1, z]);
    b.put(-10, m + 1, z, state('mekanism:ultimate_chemical_tank', { facing: 'east' }));
  }
  b.put(-11, m + 1, cz - 1, running('mekanism:electrolytic_separator', 'west'));
  // 氚：化学氧化机把锂粉化成气，活化器在天窗底下照成氚，正面吐进罐里。锂粉由绿色主干分一根线从楼板里送上来
  const { x: sx, z: sz } = skylight;
  b.put(sx, m + 1, sz, running('mekanism:solar_neutron_activator', 'north'));
  b.put(sx - 1, m + 1, sz, running('mekanism:chemical_oxidizer', 'south'));
  lines.run(covered('green'), [-8, m, sz], [sx - 1, m, sz]);
  lines.part(sx - 1, m, sz, 'up', 'export');
};

/** 感应矩阵：聚变堆的电先存进来，再从这里分到各处 */
export const matrixBox = [12, f + 1, 0, 18, f + 5, 4] as const;
const buildInductionMatrix = (b: Builder) => {
  b.part = '感应矩阵';
  shellBox(b, matrixBox, {
    frame: () => 'mekanism:induction_casing',
    face: (x, _y, z, side) => (side === 'down' ? (z === 2 && (x === 14 || x === 16) ? state('mekanism:induction_port', { active: x === 16 }) : 'mekanism:induction_casing') : 'mekanism:structural_glass'),
    inside: (x, y, z) => ((x + y + z) % 2 === 0 ? 'mekanism:ultimate_induction_cell' : (x * 3 + y + z) % 5 === 0 ? '' : 'mekanism:ultimate_induction_provider'),
  });
};

const buildOldReactor = (b: Builder, lines: Lines) => {
  b.part = '老反应堆';
  shellBox(b, [14, f + 1, -19, 18, f + 5, -15], {
    frame: () => 'bigreactors:reinforced_reactorcasing',
    face: (x, y, z, side) => {
      if (side === 'up') return x === 16 && z === -17 ? 'bigreactors:reinforced_reactorcontrolrod' : 'bigreactors:reinforced_reactorcasing';
      if (side === 'down') return 'bigreactors:reinforced_reactorcasing';
      if (side === 'east' && y === f + 3 && z === -17) return 'bigreactors:reinforced_reactorpowertapfe_active';
      if (side === 'south' && y === f + 3 && x === 16) return 'bigreactors:reinforced_reactorcontroller';
      return state('bigreactors:reinforced_reactorglass', { facings: 'all' });
    },
    inside: (x, _y, z) => (x === 16 && z === -17 ? state('bigreactors:reinforced_reactorfuelrod', { axis: 'y' }) : ''),
  });
  lines.run(powerCable, [19, f + 3, -17], [19, 2, -17], [22, 2, -17], [22, 2, -7]);
};

// ---------- ME 网络的核心 ----------

export const controller = { x: 0, y: f + 5, z: -13 } as const;
const buildController = (b: Builder) => {
  b.part = 'ME 控制器';
  const { x: cx, y: cy, z: cz } = controller;
  const cells: [number, number, number][] = [];
  b.each([-1, -1, -1, 1, 1, 1], (x, y, z) => {
    if ([x, y, z].filter((v) => v === 0).length <= 1) cells.push([cx + x, cy + y, cz + z]);
  });
  for (const [x, y, z] of cells) b.put(x, y, z, state('ae2:controller', { state: 'online', type: 'block' }));
  for (const [x, y, z] of cells) b.put(x, y, z, state('ae2:controller', { state: 'online', type: columnType(b, x, y, z, (id) => id === 'ae2:controller') }), 'solid', true);
  b.put(cx, cy, cz, 'ae2:fluix_block');
};

/** 控制台：两边驱动器，中间一排终端，背后紫色致密线缆。左头接量子环（跨维度的无线终端靠它），右头是存量显示 */
const buildConsole = (b: Builder, lines: Lines) => {
  b.part = '控制台';
  const z = -9, y = f + 3;
  lines.run(dense('purple'), [0, f + 4, -11], [0, f + 4, z - 1], [0, y, z - 1]);
  lines.run(dense('purple'), [-9, y, z - 1], [9, y, z - 1]);
  for (let x = -6; x <= 6; x++) {
    b.put(x, f + 1, z, 'ae2:sky_stone_small_brick');
    b.put(x, f + 1, z - 1, 'ae2:sky_stone_small_brick');
    b.put(x, f + 2, z - 1, 'ae2:sky_stone_small_brick');
    if (Math.abs(x) >= 3) for (const dy of [2, 3]) b.put(x, f + dy, z, own(dy === 2 && Math.abs(x) === 3 ? 'drive_fluid' : (x + dy) % 3 === 0 ? 'drive_mix' : 'drive_item', { facing: 'south' }));
    else b.put(x, f + 2, z, 'create:brass_casing');
    b.put(x, f + 4, z, own('lacquer_slab', { type: 'bottom' }));
  }
  (['access', 'pattern', 'craft', 'term', 'mon_catalyst'] as const).forEach((p, i) => {
    lines.run(covered('purple'), [i - 2, y, z]);
    lines.part(i - 2, y, z, 'south', p);
  });
  // IO 端口、无线访问点
  b.put(7, y, z, state('ae2:io_port', { facing: 'south', powered: true, spin: 0 }));
  b.put(7, f + 2, z, 'ae2:cell_workbench');
  b.put(7, f + 1, z, 'ae2:sky_stone_small_brick');
  b.put(-7, f + 4, z - 1, state('ae2:wireless_access_point', { facing: 'up', state: 'has_channel', waterlogged: false }));
  // 存量监控器：两列三行
  const watched = [['neutron', 'infinity', 'catalyst'], ['star', 'crystal', 'singularity']] as const;
  for (const x of [8, 9]) {
    for (const dy of [2, 3, 4]) {
      lines.run(covered('purple'), [x, f + dy, z]);
      lines.part(x, f + dy, z, 'south', `mon_${watched[x - 8]![dy - 2]!}`);
    }
    b.put(x, f + 1, z, 'ae2:sky_stone_small_brick');
  }
  // 量子环：正中朝南，东边那一格贴着紫色主干
  b.part = '量子环';
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) b.put(-11 + dx, y + dy, z - 1, dx === 0 && dy === 0 ? own('quantum_link') : own('quantum_ring', { kind: dx !== 0 && dy !== 0 ? 'corner' : 'edge' }));
  for (let x = -12; x <= -10; x++) b.put(x, f + 1, z - 1, 'ae2:smooth_sky_stone_block');
};

/** 样板供应器和分子装配室：棋盘格围着品红主干，主干穿过去再接到装配矩阵 */
const buildAssemblers = (b: Builder, lines: Lines) => {
  b.part = '样板供应器和分子装配室';
  b.fill([-8, f + 1, -14, -5, f + 3, -12], (x, y, z) => (y === f + 2 && z === -13 ? '' : (x + y + z) % 2 === 0 ? feeder.provider : 'ae2:molecular_assembler'));
  lines.run(dense('magenta'), [-2, f + 4, -13], [-4, f + 4, -13], [-4, f + 2, -13], [-10, f + 2, -13], [-10, f + 2, -15]);
  b.part = '装配矩阵';
  const box = [-11, f + 1, -20, -7, f + 5, -16] as const;
  const frames: [number, number, number][] = [];
  shellBox(b, box, {
    frame: (x, y, z) => {
      frames.push([x, y, z]);
      return state('expatternprovider:assembler_matrix_frame', { powered: true, shape: 'block' });
    },
    face: (_x, _y, _z, side) => (side === 'down' || side === 'north' ? 'expatternprovider:assembler_matrix_wall' : 'jiuhu_base:matrix_glass'),
    inside: (x, y, z) => `expatternprovider:assembler_matrix_${(x + y + z) % 3 === 0 ? 'pattern' : (x + 2 * y + z) % 3 === 0 ? 'speed' : 'crafter'}`,
  });
  for (const [x, y, z] of frames) b.put(x, y, z, state('expatternprovider:assembler_matrix_frame', { powered: true, shape: columnType(b, x, y, z, (id) => id === 'expatternprovider:assembler_matrix_frame') }), 'solid', true);
};

/** 合成 CPU 和量子计算机：粉色主干 */
const buildComputers = (b: Builder, lines: Lines) => {
  b.part = '合成 CPU';
  b.fill([5, f + 1, -14, 8, f + 3, -12], (x, y, z) => `jiuhu_base:cpu_${(x + y + z) % 3 === 0 ? 'accelerator' : y === f + 2 ? '256k' : x % 2 === 0 ? '64k' : 'accelerator'}`);
  lines.run(dense('pink'), [2, f + 4, -13], [10, f + 4, -13], [10, f + 4, -15]);
  b.part = '量子计算机';
  shellBox(b, [7, f + 1, -20, 11, f + 5, -16], { frame: () => 'jiuhu_base:quantum_shell', face: () => 'jiuhu_base:quantum_shell', inside: (x, y, z) => (x === 9 && y === f + 3 && z === -18 ? 'jiuhu_base:quantum_shell' : 'jiuhu_base:quantum_shell') });
};

// ---------- 无尽贪婪那条线 ----------

/** 收集器墙：九列八行七十二台，背后一台一个 ME 接口，再后面每列一根普通线缆（正好八个频道），汇到淡蓝、青、蓝三条主干 */
export const collectorWall: Readonly<Record<'x0' | 'x1' | 'y0' | 'y1' | 'z', number>> = { x0: -4, x1: 4, y0: f + 2, y1: f + 9, z: -21 };
const buildCollectors = (b: Builder, lines: Lines) => {
  b.part = '收集器墙';
  const { x0, x1, y0, y1, z } = collectorWall;
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      b.put(x, y, z, state(x === 0 ? 'avaritia:dense_neutron_collector' : 'avaritia:neutron_collector', { facing: 'south' }));
      b.put(x, y, z - 1, feeder.iface);
    }
  const colors = ['light_blue', 'cyan', 'blue'] as const;
  colors.forEach((c, i) => {
    const bus = y0 + i, from = [-1, 0, 1][i]!;
    // 列号除三余 i 的那三列归这一条
    const columns = [x0 + i, x0 + 3 + i, x0 + 6 + i];
    for (const x of columns) lines.run(covered(c), [x, y0, z - 2], [x, y1, z - 2]);
    lines.run(dense(c), [columns[0]!, bus, z - 3], [columns[2]!, bus, z - 3]);
    if (i === 0) lines.run(dense(c), [from, 8, -14], [from, 4, -14], [from, 4, z - 3], [from, bus, z - 3]);
    else lines.run(dense(c), [from, 8, -14], [from, 4, -14], [from, 4, z - 4], [from, bus, z - 4], [from, bus, z - 3]);
  });
};

/** 压缩机：九列三行，背后样板供应器贴着样板供应器连成一片，中间一根红色主干 */
const buildCompressors = (b: Builder, lines: Lines) => {
  b.part = '压缩机';
  const kinds = ['neutron_compressor', 'neutron_compressor', 'dense_neutron_compressor'];
  for (let x = 10; x <= 18; x++) {
    for (let i = 0; i < 3; i++) {
      b.put(x, f + 2 + i, -4, state(`avaritia:${kinds[i]}`, { facing: 'south' }));
      b.put(x, f + 2 + i, -5, feeder.exProvider);
    }
    for (const z of [-4, -5]) {
      b.put(x, f + 1, z, iron);
      b.put(x, f + 5, z, plate);
    }
  }
  lines.run(dense('red'), [1, 8, -12], [1, 4, -12], [8, 4, -12], [8, 4, -6], [8, f + 3, -6], [18, f + 3, -6]);
};

/** 终焉合成的坛：正中一张终焉工作台，两边各两组 封包供应器 → 解包机 → 终焉封包合成器 → ME 接口，上下两层中间走电 */
export const craftAltar = { x: 0, y: f + 3, z: -18 } as const;
const buildCrafters = (b: Builder, lines: Lines) => {
  b.part = '终焉合成';
  const line = ['packagedauto:packaging_provider', 'packagedauto:unpackager', 'packagedavaritia:extreme_crafter', feeder.exIface];
  for (const s of [-1, 1] as const) {
    for (const y of [f + 2, f + 4]) {
      line.forEach((id, i) => b.put(s * 4, y, -19 + i, id));
      lines.run(covered('orange'), [s * 5, y, -19], [s * 5, y, -16]);
    }
    lines.run(powerCable, [s * 4, f + 3, -19], [s * 4, f + 3, -17]);
    for (let i = 0; i < 4; i++) {
      b.put(s * 4, f + 1, -19 + i, iron);
      b.put(s * 4, f + 5, -19 + i, plate);
    }
    // 电从坛底下上来：两排中间那根
    lines.run(powerCable, [s * 4, f + 3, -20], [s * 4, 2, -20], [0, 2, -20]);
    lines.run(dense('orange'), [0, f, -15], [s * 5, f, -15], [s * 5, f + 4, -15]);
  }
  lines.run(dense('orange'), [0, f + 4, -15], [0, f, -15]);
  lines.run(powerCable, [0, 2, -13], [0, 2, -20]);
  b.put(0, f + 2, -18, 'avaritia:neutron');
  b.put(craftAltar.x, craftAltar.y, craftAltar.z, 'avaritia:extreme_crafting_table');
};

// ---------- 地面两侧 ----------

const buildInsolators = (b: Builder, lines: Lines) => {
  const plan = [['lime', -4], ['green', 2]] as const;
  for (const [trunk, z] of plan) {
    b.part = `有机灌注器架（z ${z}）`;
    doubleRack(b, lines, { x0: -20, x1: -9, y: f + 1, z, machine: () => 'thermal:machine_insolator', back: feeder.exIface, trunk, pipe: universalPipe, base: iron, top: plate });
    // 西头：能量立方和水罐，万能管道的抽取头从里面抽，绕一圈送到两排中间
    const x = -21, y = f + 3;
    lines.run(universalPipe, [x, y, z - 1], [x, y, z + 1]);
    b.put(x - 1, y, z - 1, own('energy_cube_ultimate'));
    b.put(x - 1, y, z + 1, state('mekanism:ultimate_fluid_tank', { active: true }));
    lines.extract(x, y, z - 1, 'west').extract(x, y, z + 1, 'west');
    lines.run(powerCable, [x - 1, 2, z - 1], [x - 1, y - 1, z - 1]);
    lines.run(waterPipe, [-20, 3, z + 1], [x - 1, 3, z + 1], [x - 1, y - 1, z + 1]);
    for (const dz of [-1, 0, 1]) for (const yy of [f + 1, f + 2, f + 4, f + 5]) b.put(x, yy, z + dz, yy === f + 5 ? plate : dz === 0 ? iron : yy === f + 1 ? iron : 'thermal:enderium_glass');
  }
  // 主干从控制器顶上过来，沿夹层边下到架子的东头
  lines.run(dense('lime'), [-1, 12, -13], [-8, 12, -13], [-8, 12, -4], [-8, f + 3, -4], [-9, f + 3, -4]);
  lines.run(dense('green'), [-1, 12, -12], [-7, 12, -12], [-7, 12, 2], [-7, f + 3, 2], [-9, f + 3, 2]);
};

const buildSimulators = (b: Builder, lines: Lines) => {
  b.part = '模拟室架';
  // 这两种机器自己不进不出，对背的两台中间一截线缆，两头各装一个进出总线。一台一个频道，四十台要两条主干：下层走底下的黄色，上层走顶上的粉色
  const z = -10, x0 = 12, x1 = 21, low = f + 1;
  for (let x = x0; x <= x1; x++) {
    for (const [y, color] of [[low + 1, 'yellow'], [low + 3, 'pink']] as const) {
      const id = x >= 20 ? 'hostilenetworks:loot_fabricator' : 'hostilenetworks:sim_chamber';
      b.put(x, y, z + 1, running(id, 'south'));
      b.put(x, y, z - 1, running(id, 'north'));
      lines.run(covered(color), [x, y, z]);
      lines.part(x, y, z, 'south', 'io').part(x, y, z, 'north', 'io');
    }
    for (const dz of [-1, 1]) {
      b.put(x, low, z + dz, iron);
      b.put(x, low + 4, z + dz, plate);
    }
  }
  for (const dz of [-1, 1]) lines.run(energyPipe, [x0, low + 2, z + dz], [x1, low + 2, z + dz]);
  lines.run(dense('pink'), [10, f + 4, -13], [10, low + 4, -13], [10, low + 4, z], [x1, low + 4, z]);
  lines.run(energyPipe, [22, f + 3, -11], [22, f + 3, -9]);
  b.put(23, f + 3, -11, own('energy_cube_ultimate'));
  lines.extract(22, f + 3, -11, 'east');
  lines.run(powerCable, [22, 2, -11], [23, 2, -11], [23, f + 2, -11]);
  lines.run(dense('yellow'), [1, 8, -13], [1, 4, -13], [11, 4, -13], [11, 4, z], [11, low, z], [x1, low, z]);
};

/** 抽屉岛和大水罐 */
const buildStorage = (b: Builder, lines: Lines) => {
  b.part = '抽屉岛';
  const woods = ['cherry', 'spruce', 'dark_oak'];
  for (let x = -21; x <= -13; x++) {
    for (let y = f + 1; y <= f + 3; y++)
      for (const [z, facing] of [[-11, 'south'], [-13, 'north']] as const) {
        const k = (x * 7 + y * 3 + z) % 5;
        b.put(x, y, z, state(`functionalstorage:${woods[Math.abs(x) % 3]}_${k === 0 ? 4 : k < 3 ? 2 : 1}`, { locked: false, subfacing: facing }));
      }
    for (const z of [-13, -12, -11]) b.put(x, f + 4, z, z === -12 ? iron : own('lacquer_slab', { type: 'bottom' }));
    if (x !== -17 && x !== -15 && x !== -19) b.put(x, f + 1, -12, iron);
    if (x < -19) for (const y of [f + 2, f + 3]) b.put(x, y, -12, iron);
  }
  lines.run(dense('brown'), [-1, 8, -13], [-1, 4, -13], [-12, 4, -13], [-12, 4, -12], [-12, f + 3, -12], [-19, f + 3, -12]);
  // 存储总线朝下贴着抽屉控制器和黑洞控制器
  for (const [x, id] of [[-17, state('functionalstorage:storage_controller', { subfacing: 'south' })], [-19, 'industrialforegoing:black_hole_controller'], [-15, 'industrialforegoing:black_hole_controller']] as const) {
    b.put(x, f + 1, -12, id);
    lines.run(covered('brown'), [x, f + 2, -12]);
    lines.part(x, f + 2, -12, 'down', 'storage');
  }
  // 大水罐：结构玻璃的动态储罐，底面阀门进水
  b.part = '大水罐';
  shellBox(b, [-19, f + 1, -19, -15, f + 5, -15], {
    frame: () => 'mekanism:dynamic_tank',
    face: (x, _y, z, side) => (side === 'down' ? (x === -17 && z === -17 ? 'mekanism:dynamic_valve' : 'mekanism:dynamic_tank') : 'mekanism:structural_glass'),
    inside: (_x, y) => (y <= f + 3 ? 'minecraft:water' : ''),
  });
  lines.run(waterPipe, [-20, 3, -16], [-17, 3, -16], [-17, 3, -17], [-17, f, -17]);
};

// ---------- 夹层 ----------

const oreLine: readonly (readonly [string, string])[] = [
  ['chemical_dissolution_chamber', 'chemical_washer'], ['chemical_dissolution_chamber', 'chemical_washer'], ['chemical_dissolution_chamber', 'chemical_washer'],
  ['chemical_crystallizer', 'ultimate_injecting_factory'], ['chemical_crystallizer', 'ultimate_injecting_factory'], ['chemical_crystallizer', 'ultimate_injecting_factory'],
  ['ultimate_purifying_factory', 'ultimate_crushing_factory'], ['ultimate_purifying_factory', 'ultimate_crushing_factory'], ['ultimate_purifying_factory', 'ultimate_crushing_factory'],
  ['ultimate_enriching_factory', 'ultimate_smelting_factory'], ['ultimate_enriching_factory', 'ultimate_smelting_factory'], ['ultimate_enriching_factory', 'ultimate_smelting_factory'],
  ['ultimate_infusing_factory', 'ultimate_compressing_factory'], ['ultimate_infusing_factory', 'ultimate_compressing_factory'], ['ultimate_sawing_factory', 'combiner'],
  ['pressurized_reaction_chamber', 'pressurized_reaction_chamber'], ['metallurgic_infuser', 'precision_sawmill'], ['chemical_oxidizer', 'nutritional_liquifier'],
  ['isotopic_centrifuge', 'formulaic_assemblicator'], ['antiprotonic_nucleosynthesizer', 'antiprotonic_nucleosynthesizer'], ['enrichment_chamber', 'crusher'], ['energized_smelter', 'osmium_compressor'],
];
const buildMekanism = (b: Builder, lines: Lines) => {
  b.part = '通用机械（夹层西）';
  const x = -22, y = m + 1, z0 = -18, z1 = 3;
  wallRack(b, lines, { x, y, z0, z1, facing: 'east', machine: (i, level) => `mekanism:${oreLine[i]![level]}`, back: feeder.provider, trunk: (z) => (z <= -8 ? 'gray' : 'light_gray'), pipe: universalPipe });
  lines.run(universalPipe, [x, y + 1, z1], [x, y + 1, 5]);
  // 南头：能量立方、水罐、三罐气，抽取头往外抽
  b.put(x, y, 4, own('energy_cube_ultimate'));
  b.put(x, y, 5, state('mekanism:ultimate_fluid_tank', { active: true }));
  const gas = state('mekanism:ultimate_chemical_tank', { facing: 'east' });
  b.put(x - 1, y + 1, 4, gas);
  b.put(x - 1, y + 1, 5, gas);
  b.put(x, y + 2, 5, gas);
  lines.extract(x, y + 1, 4, 'down').extract(x, y + 1, 4, 'west').extract(x, y + 1, 5, 'down').extract(x, y + 1, 5, 'west').extract(x, y + 1, 5, 'up');
  lines.run(powerCable, [x, 2, 4], [x, y - 1, 4]);
  lines.run(waterPipe, [-20, 3, 5], [x, 3, 5], [x, y - 1, 5]);
  lines.run(dense('gray'), [-1, 12, -14], [-8, 12, -14], [-8, 11, -14], [x - 2, 11, -14], [x - 2, y + 1, -14], [x - 1, y + 1, -14]);
  lines.run(dense('light_gray'), [-2, 11, -12], [-6, 11, -12], [-6, 11, -7], [x - 2, 11, -7], [x - 2, y + 1, -7], [x - 1, y + 1, -7]);
  // 改装站的电：贴着二楼楼板底下过去，从地板里钻上来接它的背面
  lines.run(powerCable, [x, m - 1, 4], [-18, m - 1, 4], [-18, m - 1, -5], [-18, y, -5]);
  // 制气：电解分离器出氧，两台化学灌注器出氯化氢和硫酸，各走一根加压管道回罐
  b.part = '制气（夹层西）';
  const row: [number, string][] = [[-20, 'electrolytic_separator'], [-18, 'chemical_infuser'], [-17, 'electrolytic_separator'], [-15, 'chemical_infuser'], [-14, 'chemical_infuser'], [-13, 'rotary_condensentrator']];
  for (const [mx, id] of row) b.put(mx, y, 4, running(`mekanism:${id}`, 'north'));
  lines.run(universalPipe, [x, y + 1, 5], [x + 1, y + 1, 5], [x + 1, y, 5], [-12, y, 5], [-12, y, reactor.z - 1]);
  lines.run(gasTube, [-20, y + 1, 4], [-20, y + 3, 4], [x - 1, y + 3, 4], [x - 1, y + 2, 4]);
  lines.run(gasTube, [-18, y + 1, 4], [-18, y + 5, 4], [x - 1, y + 5, 4], [x - 1, y + 5, 5], [x - 1, y + 2, 5]);
  lines.run(gasTube, [-15, y + 1, 4], [-15, y + 4, 4], [-15, y + 4, 5], [x, y + 4, 5], [x, y + 3, 5]);
  // 挨着的不同气路用扳手断开
  lines.cut(x - 1, y + 2, 4, 'south').cut(x - 1, y + 3, 4, 'south').cut(x - 1, y + 4, 5, 'east').cut(x, y + 3, 5, 'west').cut(x, y + 3, 5, 'north');
};

const thermalLine = ['pulverizer', 'smelter', 'furnace', 'sawmill', 'centrifuge', 'crystallizer', 'chiller', 'crucible', 'pyrolyzer', 'refinery', 'press'].map((n) => `thermal:machine_${n}`);
const upperLine = ['thermal:machine_bottler', 'thermal:machine_brewer', 'thermal:machine_crafter', 'enderio:alloy_smelter', 'enderio:alloy_smelter', 'enderio:sag_mill', 'enderio:sag_mill', 'enderio:slice_and_splice', 'enderio:soul_binder', 'enderio:painting_machine', 'enderio:crafter'];
const foregoing = ['dissolution_chamber', 'latex_processing_unit', 'fermentation_station', 'sludge_refiner', 'washing_factory', 'material_stonework_factory', 'resourceful_furnace', 'bioreactor', 'potion_brewer', 'enchantment_factory', 'enchantment_applicator',
  'mycelial_reactor', 'mycelial_furnace', 'mycelial_ender', 'mycelial_netherstar', 'enchantment_extractor', 'enchantment_sorter', 'mob_crusher', 'mob_slaughter_factory', 'plant_gatherer', 'plant_sower', 'animal_rancher'].map((n) => `industrialforegoing:${n}`);
const buildMixedLine = (b: Builder, lines: Lines) => {
  b.part = '热力、末影接口、工业先锋（夹层东）';
  const x = 22, y = m + 1, z0 = -18, z1 = 3;
  wallRack(b, lines, { x, y, z0, z1, facing: 'west', machine: (i, level) => (i < 11 ? (level === 0 ? thermalLine[i]! : upperLine[i]!) : foregoing[(i - 11) * 2 + level]!), back: feeder.provider, trunk: (z) => (z <= -8 ? 'white' : 'black'), pipe: powerCable });
  lines.run(powerCable, [x, 2, 2], [x, 2, 4], [x, y + 1, 4], [x, y + 1, z1]);
  // 工具台、储电的电：楼板底下往北，碰到黑色主干从地板里翻过去，再从正下方接上
  lines.run(powerCable, [x, m - 1, 4], [16, m - 1, 4], [16, m - 1, -6], [16, m, -6], [16, m, -8], [16, m - 1, -8], [16, m - 1, -13], [16, m, -13], [14, m, -13]);
  lines.run(dense('white'), [1, 12, -14], [8, 12, -14], [8, 11, -14], [x + 2, 11, -14], [x + 2, y + 1, -14], [x + 1, y + 1, -14]);
  lines.run(dense('black'), [2, 11, -12], [6, 11, -12], [6, 11, -7], [x + 2, 11, -7], [x + 2, y + 1, -7], [x + 1, y + 1, -7]);
};

/** 住处厨房墙上的合成终端：淡灰主干从机房西墙里接上去，走庭院地下，从厨房北墙里出来 */
const buildKitchenTerminal = (b: Builder, lines: Lines) => {
  b.part = '厨房终端';
  const x = hallBox.x0 - 1, wallZ = residence.z0 + 1, y = level.court + 3;
  lines.run(dense('light_gray'), [x, 14, -7], [x, 20, -7], [x, 20, wallZ], [-20, 20, wallZ], [-20, y - 1, wallZ]);
  lines.run(covered('light_gray'), [-20, y, wallZ]);
  lines.part(-20, y, wallZ, 'south', 'craft');
};

/** 分出去的电、水主线。湖边电动泵的水沿 x = −20 北上，电从感应矩阵出来沿东墙、横地沟、西墙走 */
export const pump = { x: -20, y: 1, z: 35 } as const;
const buildMains = (b: Builder, lines: Lines) => {
  b.part = '水电主线';
  lines.run(powerCable, [16, f, 2], [16, 2, 2], [22, 2, 2], [22, 2, -7], [-22, 2, -7], [-22, 2, pump.z - 1], [pump.x, 2, pump.z - 1], [pump.x, pump.y, pump.z - 1]);
  lines.run(powerCable, [0, 2, -7], [0, 2, -13], [0, f + 4, -13]);
  b.put(pump.x, pump.y, pump.z, state('mekanism:electric_pump', { facing: 'south' }));
  lines.run(waterPipe, [pump.x, pump.y + 1, pump.z], [pump.x, pump.y + 2, pump.z], [pump.x, 3, -16]);
  // 泵台：四根木桩撑着一小片木板，泵架在水面上；上岸那段管子底下垫几根短桩
  b.part = '泵台';
  for (const dx of [-1, 1]) for (const z of [pump.z - 4, pump.z - 1, pump.z + 1]) for (let y = groundAt(pump.x + dx, z) + 1; y <= 0; y++) b.put(pump.x + dx, y, z, state('spruce_log', { axis: 'y' }), 'solid', true);
  for (let z = pump.z - 5; z <= pump.z + 1; z++) for (const dx of [-1, 0, 1]) if (b.isEmpty(pump.x + dx, pump.y, z)) b.put(pump.x + dx, pump.y, z, state('spruce_slab', { type: 'bottom' }));
  for (let z = pump.z - 8; z >= 20; z -= 4) for (let y = groundAt(pump.x, z) + 1; y < 3; y++) if (b.isEmpty(pump.x, y, z)) b.put(pump.x, y, z, 'minecraft:spruce_fence');
};

export const buildMachines = (b: Builder, lines: Lines) => {
  buildController(b);
  buildReactor(b, lines);
  buildInductionMatrix(b);
  buildOldReactor(b, lines);
  buildMains(b, lines);
  buildConsole(b, lines);
  buildAssemblers(b, lines);
  buildComputers(b, lines);
  buildCollectors(b, lines);
  buildCompressors(b, lines);
  buildCrafters(b, lines);
  buildInsolators(b, lines);
  buildSimulators(b, lines);
  buildStorage(b, lines);
  buildMekanism(b, lines);
  buildMixedLine(b, lines);
  buildKitchenTerminal(b, lines);
};
