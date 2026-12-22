// 摆机器的几种架子，和机器的状态串。架子的规矩：机器背后一层是 ME 接口或样板供应器，再贴一根致密线缆；机器上下两层中间夹一排管子送电、送水、送气。
// 线只记走向，接头由 线路.ts 照邻居算。坐标照游戏（x 东、y 上、z 南）。
import { type Builder, type Dir, type Horizontal, idOf, opposite, state, step } from './搭建.ts';
import { type AeColor, dense, type LineKind, type Lines } from './线路.ts';

/** 开着干活的通用机械机器（状态里有 active） */
const mekActive = /^mekanism:(enrichment_chamber|crusher|energized_smelter|ultimate_.*_factory|chemical_injection_chamber|purification_chamber|precision_sawmill|osmium_compressor|combiner|solar_neutron_activator|nutritional_liquifier|ultimate_bin|resistive_heater|logistical_sorter)$/;
const enderPowered = /^enderio:(?!enchanter|wired_charger|.*fluid_tank)/;
/** 机器 id → 正面朝 facing、正在干活的状态串 */
export const running = (id: string, facing: Horizontal): string => {
  if (id.startsWith('thermal:machine_') || id.startsWith('thermal:device_')) return state(id, { active: true, facing });
  if (id.startsWith('industrialforegoing:')) return state(id, { subfacing: facing });
  if (mekActive.test(id)) return state(id, { active: true, facing });
  if (id.startsWith('mekanism:') || id.startsWith('hostilenetworks:') || id.startsWith('avaritia:')) return state(id, { facing });
  if (enderPowered.test(id)) return state(id, { facing, powered: true });
  if (id.startsWith('ironfurnaces:')) return state(id, { facing, jovial: 0, lit: true, type: 0 });
  return state(id, { facing });
};

export const feeder = {
  iface: 'ae2:interface',
  exIface: 'expatternprovider:ex_interface',
  provider: state('ae2:pattern_provider', { push_direction: 'all' }),
  exProvider: state('expatternprovider:ex_pattern_provider', { push_direction: 'all' }),
} as const;

/** 双面架，沿 x 排：中线 z 上是致密线缆和接口，南排朝南、北排朝北；机器在 y+1、y+3，y+2 是管子。底 y、顶 y+4 是架子 */
export const doubleRack = (
  b: Builder,
  lines: Lines,
  o: { x0: number; x1: number; y: number; z: number; machine: (x: number, level: 0 | 1, side: 'south' | 'north') => string; back: string; trunk: AeColor; pipe: LineKind; base: string; top: string },
) => {
  const { x0, x1, y, z } = o;
  for (let x = x0; x <= x1; x++) {
    for (const [level, yy] of [[0, y + 1], [1, y + 3]] as const) {
      b.put(x, yy, z + 1, running(o.machine(x, level, 'south'), 'south'));
      b.put(x, yy, z - 1, running(o.machine(x, level, 'north'), 'north'));
      b.put(x, yy, z, o.back);
    }
    for (const dz of [-1, 0, 1]) {
      b.put(x, y, z + dz, o.base);
      b.put(x, y + 4, z + dz, o.top);
    }
  }
  lines.run(dense(o.trunk), [x0, y + 2, z], [x1, y + 2, z]);
  for (const dz of [-1, 1]) lines.run(o.pipe, [x0, y + 2, z + dz], [x1, y + 2, z + dz]);
};

/** 靠墙的单面架，沿 z 排：正面朝 facing，机器在 x，背后 x 减一步是样板供应器和致密线缆；机器在 y、y+2，y+1 是管子 */
export const wallRack = (
  b: Builder,
  lines: Lines,
  o: { x: number; y: number; z0: number; z1: number; facing: 'east' | 'west'; machine: (i: number, level: 0 | 1) => string | null; back: string; trunk: (z: number) => AeColor; pipe: LineKind },
) => {
  const bx = o.x + step[opposite[o.facing]][0];
  for (let z = o.z0; z <= o.z1; z++) {
    for (const [level, yy] of [[0, o.y], [1, o.y + 2]] as const) {
      const id = o.machine(z - o.z0, level);
      if (!id) continue;
      b.put(o.x, yy, z, running(id, o.facing));
      b.put(bx, yy, z, o.back);
    }
    lines.run(dense(o.trunk(z)), [bx, o.y + 1, z]);
  }
  lines.run(o.pipe, [o.x, o.y + 1, o.z0], [o.x, o.y + 1, o.z1]);
};

/** 空心的长方体框（棱上的格）：角和棱用 frame，面用 face（给面内坐标），里面用 inside */
export const shellBox = (
  b: Builder,
  [x0, y0, z0, x1, y1, z1]: readonly [number, number, number, number, number, number],
  o: { frame: (x: number, y: number, z: number, edges: number) => string; face: (x: number, y: number, z: number, side: Dir) => string; inside: (x: number, y: number, z: number) => string },
) => {
  b.each([x0, y0, z0, x1, y1, z1], (x, y, z) => {
    const out = [x === x0 || x === x1, y === y0 || y === y1, z === z0 || z === z1], n = out.filter(Boolean).length;
    const s = n >= 2 ? o.frame(x, y, z, n) : n === 0 ? o.inside(x, y, z) : o.face(x, y, z, out[0] ? (x === x0 ? 'west' : 'east') : out[1] ? (y === y0 ? 'down' : 'up') : z === z0 ? 'north' : 'south');
    if (s) b.put(x, y, z, s);
  });
};

/** 控制器、装配矩阵框这类：两头都有同类的那一格画成柱子 */
export const columnType = (b: Builder, x: number, y: number, z: number, same: (s: string) => boolean) => {
  const has = (dx: number, dy: number, dz: number) => same(idOf(b.get(x + dx, y + dy, z + dz)));
  const along = [has(1, 0, 0) && has(-1, 0, 0) ? 'x' : '', has(0, 1, 0) && has(0, -1, 0) ? 'y' : '', has(0, 0, 1) && has(0, 0, -1) ? 'z' : ''].filter(Boolean);
  return along.length === 0 ? 'block' : along.length === 1 ? `column_${along[0]}` : (x + y + z) % 2 === 0 ? 'inside_a' : 'inside_b';
};
