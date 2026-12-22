// 住人和干活的屋子：崖顶的住处、锻冶场、温室、土藏，三重塔里的附魔间，岸边的小木屋、水车坊、码头和参道，机房夹层上歇脚的角落。
// 坐标照游戏（x 东、y 上、z 南）。家具只用方块表导得出来的（床、箱子这类方块实体没有方块模型，段里另摆）。
import { cabin, forge, greenhouse, hallBox, level, mill, pagoda, residence, storehouse } from './布局.ts';
import { type Builder, hash, type Horizontal, pick, state } from './搭建.ts';
import { blackRoof, masonry, paving, thatchRoof, wall, wood } from './材料.ts';
import { groundAt } from './地形.ts';
import { stoneLantern } from './神社.ts';
import { gable, hipGable, layRoof, topOf } from './屋顶.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);
const slab = (id: string, type: 'top' | 'bottom' = 'bottom') => state(id, { type });
const stairs = (id: string, facing: Horizontal, half: 'top' | 'bottom' = 'bottom') => state(id, { facing, half });
const lantern = (hanging = true) => state('minecraft:lantern', { hanging, waterlogged: false });
const barrel = (facing: string, open = false) => state('minecraft:barrel', { facing, open });
const shoji = (facing: Horizontal, k: number, x: number) => state('youkaishomecoming:fine_grid_framed_shoji', { facing, half: k === 0 ? 'lower' : 'upper', hinge: x % 2 === 0 ? 'left' : 'right', open: false });

type Frame = { x0: number; z0: number; x1: number; z1: number; /** 地板那一层 */ floor: number; high: number; postsX: readonly number[]; postsZ: readonly number[]; post: string; beamX: string; beamZ: string; infill: (side: Horizontal, u: number, k: number) => string | null };
/** 木架房身：柱、地梁、墙芯、上圈梁。infill 给每格墙芯（返回 null 就空着当门） */
const timberFrame = (b: Builder, f: Frame) => {
  for (let k = 0; k <= f.high; k++) {
    const y = f.floor + 1 + k;
    for (let z = f.z0; z <= f.z1; z++) for (let x = f.x0; x <= f.x1; x++) {
      const ns = z === f.z0 || z === f.z1, ew = x === f.x0 || x === f.x1;
      if (!ns && !ew) continue;
      if (k === f.high) {
        b.put(x, y, z, ns ? f.beamX : f.beamZ);
        continue;
      }
      if ((ns && f.postsX.includes(x)) || (ew && f.postsZ.includes(z)) || (ns && ew)) {
        b.put(x, y, z, f.post);
        continue;
      }
      const s = f.infill(ns ? (z === f.z0 ? 'north' : 'south') : x === f.x0 ? 'west' : 'east', ns ? x : z, k);
      if (s) b.put(x, y, z, s);
    }
  }
};

/** 几格拼成一张大桌：只有外圈的四个角有腿（twigs 的桌腿 1～4 依次是东北、东南、西南、西北角） */
const tableAt = (x: number, z: number, [x0, z0, x1, z1]: readonly [number, number, number, number]) =>
  state('twigs:cherry_table', { table_leg1: x === x1 && z === z0, table_leg2: x === x1 && z === z1, table_leg3: x === x0 && z === z1, table_leg4: x === x0 && z === z0 });

// ---------- 住处 ----------

const buildResidence = (b: Builder) => {
  b.part = '住处';
  const { x0: rx0, x1: rx1, z0: rz0, z1: rz1 } = residence, g = level.court, floor = g + 1;
  const x0 = rx0 + 1, x1 = rx1 - 1, z0 = rz0 + 1, z1 = rz1 - 2;
  // 石脚、缘侧、地板：西边三间铺榻榻米，东边是木地板的厨房和起居
  b.fill([rx0, g, rz0, rx1, g, rz1 + 1], (x, _y, z) => masonry(x, 1, z), 'solid', true);
  b.fill([rx0, floor, rz0, rx1, floor, rz1], (x, _y, z) => (x === rx0 || x === rx1 || z === rz0 || z === rz1 ? (z === rz1 || z === rz0 ? wood.darkBeamX : wood.darkBeamZ) : z > z1 || x <= x0 - 1 ? wood.floor : x < -27 && x > x0 && z > z0 && z < z1 ? state('farmersdelight:tatami', { facing: (x + z) % 2 === 0 ? 'north' : 'east', paired: false }) : wood.floor));
  timberFrame(b, {
    x0, z0, x1, z1, floor, high: 4, postsX: [x0, -29, -26, -22, x1], postsZ: [z0, -31, -28, z1], post: wood.darkPost, beamX: wood.darkBeamX, beamZ: wood.darkBeamZ,
    infill: (side, u, k) => {
      if (side === 'south') {
        if (u === -24 || u === -25 || u === -23) return k < 3 ? null : wall.fine;
        return k < 2 ? shoji('south', k, u) : k === 2 ? wood.darkBeamX : wall.fine;
      }
      if (side === 'east') return k === 0 ? wall.plaster : k < 3 && u >= -30 && u <= -29 ? wall.grid : wall.plaster;
      return k === 3 || (k > 0 && (u + 60) % 4 === 1) ? wall.framed : wall.plaster;
    },
  });
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2, eave = floor + 6;
  const roof = hipGable({ cx, cz: cz + 0.6, halfX: 10.5, halfZ: 8, eave, slope: { start: 0.38, curve: 0.05 }, corner: { lift: 1, reach: 5 }, hip: 5.5, ridge: 'x' });
  gableEnds(b, roof, cx, cz + 0.6, 10.5 - 5.5, 8);
  layRoof(b, [Math.floor(cx - 11), Math.floor(cz - 9), Math.ceil(cx + 11), Math.ceil(cz + 10)], roof, blackRoof, { soffit: (x, z) => (x < x0 || x > x1 || z < z0 || z > z1) });
  ridgeLine(b, roof, cx, cz + 0.6, 6);
  // 缘侧的檐柱、挂灯
  for (const x of [rx0, -29, -21, rx1]) for (let y = floor + 1; y < eave; y++) if (b.isEmpty(x, y, rz1)) b.put(x, y, rz1, wood.darkPost);
  for (const x of [-31, -24, -19]) b.put(x, eave - 2, rz1 - 1, 'quark:paper_lantern');
  for (let x = -26; x <= -22; x++) b.put(x, g + 1, rz1 + 1, stairs('minecraft:stone_brick_stairs', 'north'), 'solid', true);
  // 起居：矮桌、坐垫、一桌吃的
  b.part = '住处里';
  const f = floor + 1;
  for (const [x, z] of [
    [-24, -28], [-23, -28], [-24, -27], [-23, -27],
  ] as const) b.put(x, f, z, tableAt(x, z, [-24, -28, -23, -27]));
  b.put(-24, f + 1, -28, state('youkaishomecoming:hokkaido_salmon_hotpot', { facing: 'south' }));
  b.put(-23, f + 1, -27, state('youkaishomecoming:miso_soup', { facing: 'south' }));
  b.put(-23, f + 1, -28, state('youkaishomecoming:red_velvet_cake', { bites: 2 }));
  for (const [x, z] of [[-25, -28], [-25, -27], [-22, -28], [-22, -27], [-24, -29], [-23, -29]] as const) b.put(x, f, z, 'minecraft:red_carpet');
  // 厨房沿北墙
  const kz = z0 + 1;
  const kitchen: [number, string][] = [[-21, state('farmersdelight:cherry_cabinet', { facing: 'south', open: false })], [-22, state('cookingforblockheads:sink')], [-23, state('farmersdelight:cherry_cabinet', { facing: 'south', open: false })], [-24, state('farmersdelight:stove', { facing: 'south', lit: true })], [-25, state('cookingforblockheads:red_oven', { active: true, facing: 'south' })]];
  for (const [x, s] of kitchen) if (b.isEmpty(x, f, kz)) b.put(x, f, kz, s);
  b.put(-24, f + 1, kz, state('farmersdelight:cooking_pot', { facing: 'south', support: 'none' }));
  b.put(-23, f + 1, kz, state('farmersdelight:cutting_board', { facing: 'south' }));
  b.put(-21, f + 1, kz, state('youkaishomecoming:kettle', { facing: 'south', support: 'none' }));
  for (const x of [-25, -21]) b.put(x, f + 2, kz, state('youkaishomecoming:spruce_wine_shelf', { facing: 'south' }));
  b.put(x1 - 1, f, -31, barrel('up'));
  b.put(x1 - 1, f + 1, -31, state('youkaishomecoming:apple_basket', { facing: 'south' }));
  b.put(x1 - 1, f, -30, 'youkaishomecoming:redbean_bag');
  // 里间：两床被褥、书架、壁龛、一盏纸灯
  for (const z of [-32, -29]) {
    b.put(-32, f, z, slab('minecraft:smooth_quartz_slab'));
    b.put(-31, f, z, 'minecraft:red_carpet');
    b.put(-30, f, z, 'minecraft:red_carpet');
  }
  for (let y = f; y <= f + 2; y++) b.put(-32, y, -27, 'minecraft:bookshelf');
  b.put(-28, f, kz, state('handcrafted:cherry_cupboard', { facing: 'south', type: 1 }));
  b.put(-28, f + 1, kz, state('handcrafted:fox_trophy', { facing: 'south', waterlogged: false }));
  b.put(-30, f, z1 - 1, 'quark:paper_lantern');
  for (const [x, z] of [[-24, -31], [-30, -30]] as const) b.put(x, floor + 5, z, lantern(true), 'solid', true);
  b.put(-20, f, kz, state('farmersdelight:cherry_cabinet', { facing: 'south', open: false }));
};

/** 歇山两头的三角山墙：柱、白墙。要在铺瓦前放，瓦会盖过来 */
const gableEnds = (b: Builder, roof: (x: number, z: number) => number | null, cx: number, cz: number, half: number, halfZ: number) => {
  for (const s of [-1, 1] as const) {
    const gx = Math.floor(cx + s * half) - (s > 0 ? 1 : 0);
    for (let z = Math.floor(cz - halfZ); z <= cz + halfZ; z++) {
      const outer = topOf(roof, gx + s * 2, z), inner = topOf(roof, gx, z);
      if (outer === null || inner === null) continue;
      for (let y = outer - 1; y < inner - 1; y++) if (b.isEmpty(gx, y, z)) b.put(gx, y, z, Math.abs(z + 0.5 - cz) < 0.6 ? wood.darkPost : (y - outer) % 3 === 2 ? wood.darkBeamZ : wall.plaster);
    }
  }
};
/** 正脊 */
const ridgeLine = (b: Builder, roof: (x: number, z: number) => number | null, cx: number, cz: number, half: number) => {
  const z = Math.floor(cz), y = topOf(roof, Math.floor(cx), z);
  if (y === null) return;
  for (let x = Math.floor(cx - half); x <= cx + half; x++) b.put(x, y - 1, z, blackRoof.full, 'solid', true);
  for (let x = Math.floor(cx - half); x <= cx + half; x++) if (b.isEmpty(x, y, z)) b.put(x, y, z, Math.abs(x + 0.5 - cx) > half - 1 ? 'minecraft:polished_blackstone' : slab('minecraft:polished_blackstone_slab'));
};

// ---------- 锻冶场 ----------

const buildForge = (b: Builder) => {
  b.part = '锻冶场';
  const { x0, x1, z0, z1 } = forge, g = level.court, f = g + 1;
  b.fill([x0, g, z0, x1, g, z1], (x, _y, z) => pick(hash(x, 0, z, 71), [['minecraft:polished_andesite', 40], ['minecraft:stone_bricks', 40], ['minecraft:cobbled_deepslate', 12], ['minecraft:cracked_stone_bricks', 8]]), 'solid', true);
  const posts = [[x0, z0], [x0 + 6, z0], [x1, z0], [x0, z1], [x0 + 6, z1], [x1, z1]] as const, high = 5;
  for (const [x, z] of posts) for (let y = f; y < f + high; y++) b.put(x, y, z, y === f ? 'minecraft:polished_andesite' : wood.darkPost);
  b.walls([x0, f + high, z0, x1, f + high, z1], (_x, _y, z) => (z === z0 || z === z1 ? wood.darkBeamX : wood.darkBeamZ));
  // 北墙石砌到半高，上面开窗格；东墙封死
  for (let x = x0 + 1; x < x1; x++) for (let y = f; y < f + high; y++) if (b.isEmpty(x, y, z0)) b.put(x, y, z0, y < f + 2 ? masonry(x, y, z0) : y === f + 4 ? wood.dark : (x - x0) % 3 === 0 ? wood.darkFence : wall.framed);
  for (let z = z0 + 1; z < z1; z++) for (let y = f; y < f + high; y++) b.put(x1, y, z, y < f + 2 ? masonry(x1, y, z) : wall.plaster);
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2;
  const roof = gable({ cx, cz, halfX: 7.2, halfZ: 6.6, eave: f + high + 0.5, slope: { start: 0.45, curve: 0.05 }, corner: { lift: 0, reach: 1 }, ridge: 'x', verge: 0.5 });
  layRoof(b, [x0 - 2, z0 - 3, x1 + 2, z1 + 3], roof, blackRoof, { soffit: (x, z) => x < x0 || x > x1 || z < z0 || z > z1 });
  ridgeLine(b, roof, cx, cz, 6.5);
  // 匠魂冶炼炉：五乘五、内腔三乘三，正面朝南；浇铸台和盆摆在龙头底下
  b.part = '冶炼炉';
  const sx = x1 - 6, sz = z0 + 1;
  for (let y = f; y <= f + 3; y++) for (let z = sz; z <= sz + 4; z++) for (let x = sx; x <= sx + 4; x++) {
    const edge = x === sx || x === sx + 4 || z === sz || z === sz + 4, corner = (x === sx || x === sx + 4) && (z === sz || z === sz + 4);
    if (y === f) b.put(x, y, z, 'tconstruct:seared_bricks');
    else if (!edge) { if (y === f + 1) b.put(x, y, z, 'minecraft:magma_block'); }
    else if (!corner) {
      const front = z === sz + 4;
      b.put(x, y, z, front && x === sx + 2 && y === f + 1 ? state('tconstruct:smeltery_controller', { active: true, facing: 'south', in_structure: true }) : front && y === f + 1 && x !== sx + 2 ? state('tconstruct:seared_drain', { facing: 'south', in_structure: true }) : !front && y === f + 1 && x === sx && z === sz + 2 ? 'tconstruct:seared_fuel_tank' : y === f + 2 ? 'tconstruct:seared_glass' : 'tconstruct:seared_bricks');
    }
  }
  for (const [x, s] of [[sx + 1, 'seared_table'], [sx + 3, 'seared_basin']] as const) {
    b.put(x, f + 1, sz + 5, state('tconstruct:seared_faucet', { facing: 'north' }));
    b.put(x, f, sz + 5, state(`tconstruct:${s}`, { facing: 'south' }));
  }
  // 工作台、铁砧、淬火槽、兵器架
  b.part = '锻冶场里';
  const w: [number, number, string][] = [
    [x0 + 1, z0 + 1, state('tconstruct:part_builder', { facing: 'south' })], [x0 + 2, z0 + 1, state('tconstruct:tinker_station', { facing: 'south' })], [x0 + 3, z0 + 1, state('tconstruct:crafting_station', { facing: 'south' })], [x0 + 4, z0 + 1, state('tconstruct:modifier_worktable', { facing: 'south' })],
    [x0 + 2, z0 + 4, state('tconstruct:tinkers_anvil', { facing: 'east' })], [x0 + 4, z0 + 4, state('minecraft:anvil', { facing: 'north' })], [x0 + 1, z1 - 1, state('minecraft:grindstone', { face: 'floor', facing: 'east' })],
    [x0 + 3, z1 - 1, state('minecraft:water_cauldron', { level: 3 })], [x0 + 4, z1 - 1, state('minecraft:smithing_table')], [x0 + 1, z0 + 2, state('tconstruct:part_chest', { facing: 'east' })], [x0 + 1, z0 + 3, state('tconstruct:cast_chest', { facing: 'east' })],
  ];
  for (const [x, z, s] of w) b.put(x, f, z, s);
  for (const x of [x0 + 2, x0 + 4]) b.put(x, f + 2, z0 + 1, state('supplementaries:item_shelf', { facing: 'south' }));
  for (const [x, z] of [[x0 + 3, z0 + 3], [x0 + 3, z1 - 1]] as const) {
    b.put(x, f + high, z, state('minecraft:chain', { axis: 'y', waterlogged: false }));
    b.put(x, f + high - 1, z, lantern(true));
  }
  for (const [x, y, z] of [[x1 + 1, f, z1 - 2], [x1 + 1, f, z1 - 1], [x1 + 1, f + 1, z1 - 2]] as const) b.put(x, y, z, 'minecraft:coal_block');
};

// ---------- 温室：神秘农业的注魔祭坛和种子田、植物魔法 ----------

const buildGreenhouse = (b: Builder) => {
  b.part = '温室';
  const { x0, x1, z0, z1 } = greenhouse, g = level.court, f = g + 1, high = 5, glass = 'jiuhu_base:window';
  b.fill([x0, g, z0, x1, g, z1], (x, _y, z) => (x === x0 || x === x1 || z === z0 || z === z1 ? 'minecraft:stone_bricks' : paving(x, z)), 'solid', true);
  const px = [x0, x0 + 5, x1], pz = [z0, z0 + 4, z0 + 7, z1], cx = (x0 + x1 + 1) / 2;
  for (let y = f; y <= f + high; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ns = z === z0 || z === z1, ew = x === x0 || x === x1;
    if (!ns && !ew) continue;
    const post = (ns && px.includes(x)) || (ew && pz.includes(z));
    if (z === z1 && Math.abs(x + 0.5 - cx) < 1.6 && y < f + 3) continue;
    b.put(x, y, z, y === f + high ? (ns ? wood.darkBeamX : wood.darkBeamZ) : post ? wood.darkPost : y === f ? masonry(x, y, z) : glass);
  }
  // 玻璃坡顶，脊上一根木梁
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const d = Math.floor(cx - 0.5 - Math.abs(x + 0.5 - cx) - x0 + 0.01), y = f + high + 1 + Math.floor(d * 0.75);
    b.put(x, y, z, x === Math.floor(cx) ? wood.darkBeamZ : pz.includes(z) ? wood.dark : glass);
    if (z === z0 || z === z1) for (let v = f + high + 1; v < y; v++) b.put(x, v, z, glass);
  }
  // 注魔祭坛：八个基座照模组的位置（四正三格、四斜二二）
  b.part = '注魔祭坛';
  const ax = x0 + 5, az = z0 + 6;
  b.fill([ax - 3, g, az - 3, ax + 3, g, az + 3], (x, _y, z) => (Math.hypot(x - ax, z - az) < 3.6 ? ((x + z) % 2 === 0 ? 'mysticalagriculture:prosperity_block' : 'minecraft:smooth_quartz') : ''), 'solid', true);
  b.put(ax, f, az, 'mysticalagriculture:infusion_altar');
  for (const [u, v] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [2, -2], [-2, 2], [-2, -2]] as const) b.put(ax + u, f, az + v, 'mysticalagriculture:infusion_pedestal');
  // 沿墙一圈试种的田
  b.part = '温室的田';
  const crops = ['diamond', 'gold', 'redstone', 'netherite', 'inferium', 'emerald', 'lapis_lazuli'];
  for (let z = z0 + 1; z < z1; z++) for (const x of [x0 + 1, x1 - 1]) {
    if (Math.abs(z - az) <= 1 && x === x0 + 1) continue;
    b.put(x, g, z, z % 5 === 0 ? 'minecraft:water' : state('mysticalagriculture:supremium_farmland', { moisture: 7 }), 'solid', true);
    if (z % 5 !== 0) b.put(x, f, z, state(`mysticalagriculture:${crops[(z - z0) % crops.length]}_crop`, { age: 7 }));
  }
  for (const [x, s] of [[x0 + 3, 'botania:runic_altar'], [x0 + 7, 'botania:terra_plate'], [x0 + 5, 'botania:mana_pool']] as const) b.put(x, f, z0 + 1, s);
  for (const [x, s] of [[x0 + 4, 'botania:hydroangeas'], [x0 + 6, 'botania:pure_daisy']] as const) {
    b.put(x, g, z0 + 1, state('minecraft:grass_block', { snowy: false }), 'solid', true);
    b.put(x, f, z0 + 1, s);
  }
  for (const z of [z0 + 3, z0 + 9]) b.put(Math.floor(cx), f + high + 3, z, lantern(true), 'solid', true);
};

// ---------- 土藏 ----------

const buildStorehouse = (b: Builder) => {
  b.part = '土藏';
  const { x0, x1, z0, z1 } = storehouse, g = level.court, f = g + 1, high = 7;
  b.fill([x0, g, z0, x1, g, z1], 'minecraft:stone_bricks', 'solid', true);
  for (let y = f; y <= f + high; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ns = z === z0 || z === z1, ew = x === x0 || x === x1;
    if (!ns && !ew) continue;
    const mid = x === (x0 + x1) / 2;
    if (z === z1 && Math.abs(x - (x0 + x1) / 2) <= 1 && y < f + 3) continue;
    // 腰以下贴黑瓦，上面白灰泥，两层之间一道黑线
    b.put(x, y, z, y < f + 2 ? 'twigs:black_silt_shingles' : y === f + 4 || y === f + high ? 'minecraft:polished_blackstone' : ns && mid && y === f + 5 ? wall.cross : wall.plaster);
  }
  b.fill([x0 + 1, f + 3, z0 + 1, x1 - 1, f + 3, z1 - 1], (x, _y, z) => (z < z0 + 4 ? wood.floor : x === x0 + 1 ? wood.floor : ''));
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2;
  const roof = gable({ cx, cz, halfX: 5, halfZ: 5.2, eave: f + high + 1, slope: { start: 0.6, curve: 0.05 }, corner: { lift: 0, reach: 1 }, ridge: 'z', verge: 0.5 });
  for (const z of [z0, z1]) for (let x = x0; x <= x1; x++) for (let y = f + high + 1; y < topOf(roof, x, z)! - 1; y++) b.put(x, y, z, wall.plaster);
  layRoof(b, [x0 - 2, z0 - 2, x1 + 2, z1 + 2], roof, blackRoof, { soffit: (x, z) => x < x0 || x > x1 || z < z0 || z > z1 });
  // 门口：厚门扇、米袋、酒桶；里头码满木箱
  for (const s of [-1, 1] as const) for (let y = f; y < f + 3; y++) b.put((x0 + x1) / 2 + s * 2, y, z1 + 1, y === f + 1 ? 'minecraft:gold_block' : wood.black);
  const goods = ['farmersdelight:rice_bag', 'farmersdelight:tomato_crate', 'farmersdelight:potato_crate', 'farmersdelight:carrot_crate', state('quark:crate', { open: false }), barrel('up'), 'youkaishomecoming:tea_leaf_bag', 'youkaishomecoming:soybean_bag'];
  for (let z = z0 + 1; z < z1; z++) for (let y = f; y < f + 2; y++) for (const x of [x0 + 1, x1 - 1]) if (hash(x, y, z, 72) < 0.85) b.put(x, y, z, goods[Math.floor(hash(x, y, z, 73) * goods.length)]!);
  for (const [x, z, s] of [[x0 - 1, z1, 'farmersdelight:rice_bag'], [x0 - 1, z1 - 1, barrel('up')], [x0 - 1, z1 - 2, barrel('west')]] as const) b.put(x, f, z, s);
  b.put(x0 - 1, f + 1, z1 - 1, state('youkaishomecoming:apple_basket', { facing: 'south' }));
  b.put((x0 + x1) / 2, f + 2, z1 - 3, lantern(true));
};

// ---------- 三重塔底层：附魔间 ----------

const buildEnchanting = (b: Builder) => {
  b.part = '附魔间';
  const { x, z } = pagoda, f = level.court + 2;
  const shelves = ['apotheosis:hellshelf', 'apotheosis:blazing_hellshelf', 'apotheosis:draconic_endshelf', 'apotheosis:pearl_endshelf', 'apotheosis:echoing_deepshelf', 'apotheosis:crystal_seashelf', 'apotheosis:soul_touched_sculkshelf'];
  b.put(x, f, z, 'minecraft:enchanting_table');
  for (let dz = -3; dz <= 2; dz++) for (let dx = -3; dx <= 3; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2 && !(dz === -3 && Math.abs(dx) < 3)) continue;
    if (dz === 2 && Math.abs(dx) < 2) continue;
    for (const y of [f, f + 1]) b.put(x + dx, y, z + dz, shelves[Math.floor(hash(x + dx, y, z + dz, 74) * shelves.length)]!);
  }
  b.put(x, f + 4, z, lantern(true));
};

// ---------- 岸边：小木屋、水车坊、参道和码头 ----------

const buildCabin = (b: Builder) => {
  b.part = '小木屋';
  const { x0, x1, z0, z1, y: g } = cabin, f = g + 1, high = 3;
  b.fill([x0, g, z0, x1, g, z1], 'minecraft:cobblestone', 'solid', true);
  b.fill([x0 + 1, g, z0 + 1, x1 - 1, g, z1 - 1], 'minecraft:oak_planks', 'solid', true);
  const logY = state('minecraft:oak_log', { axis: 'y' });
  for (let y = f; y <= f + high; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ns = z === z0 || z === z1, ew = x === x0 || x === x1;
    if (!ns && !ew) continue;
    if (ns && ew) b.put(x, y, z, logY);
    else if (z === z1 && x === x0 + 3 && y < f + 2) b.put(x, y, z, state('minecraft:oak_door', { facing: 'north', half: y === f ? 'lower' : 'upper', hinge: 'left', open: false, powered: false }));
    else if (y === f + 1 && ((ns && (x === x0 + 1 || x === x1 - 2 || x === x1 - 1) && z === z1) || (ew && z === z0 + 3))) b.put(x, y, z, 'minecraft:glass_pane');
    else b.put(x, y, z, y === f ? 'minecraft:cobblestone' : y === f + high ? state('minecraft:oak_log', { axis: ns ? 'x' : 'z' }) : 'minecraft:oak_planks');
  }
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2;
  const roof = gable({ cx, cz, halfX: 5.6, halfZ: 5, eave: f + high + 0.5, slope: { start: 0.8, curve: 0.03 }, corner: { lift: 0.4, reach: 2 }, ridge: 'x' });
  for (const x of [x0, x1]) for (let z = z0; z <= z1; z++) for (let y = f + high + 1; y < topOf(roof, x, z)! - 1; y++) b.put(x, y, z, 'minecraft:oak_planks');
  layRoof(b, [x0 - 2, z0 - 2, x1 + 2, z1 + 2], roof, thatchRoof, {});
  // 烟囱
  for (let y = g; y <= f + 8; y++) for (const z of [z0 + 2, z0 + 3]) b.put(x1 + 1, y, z, y > f + 6 && z === z0 + 2 ? '' : masonry(x1 + 1, y, z), 'solid', true);
  b.put(x1 + 1, f + 9, z0 + 3, state('minecraft:campfire', { facing: 'south', lit: true, signal_fire: false, waterlogged: false }));
  // 屋里屋外的家当
  b.part = '小木屋的家当';
  for (const [x, y, z, s] of [
    [x0 + 1, f, z0 + 1, 'minecraft:crafting_table'], [x0 + 2, f, z0 + 1, state('minecraft:furnace', { facing: 'south', lit: true })], [x0 + 3, f, z0 + 1, barrel('south')], [x0 + 3, f + 1, z0 + 1, barrel('south')],
    [x1 - 1, f, z0 + 2, state('minecraft:furnace', { facing: 'west', lit: true })], [x1 - 1, f, z0 + 4, 'minecraft:red_carpet'], [x1 - 2, f, z0 + 4, 'minecraft:red_carpet'],
    [x0 - 1, f, z1, barrel('up')], [x0 - 1, f, z1 - 1, state('minecraft:oak_log', { axis: 'z' })], [x0 - 1, f, z1 - 2, state('minecraft:oak_log', { axis: 'z' })], [x0 - 1, f + 1, z1 - 1, state('minecraft:oak_log', { axis: 'z' })],
    [x0 + 5, f, z1 + 1, state('minecraft:hay_block', { axis: 'y' })], [x0 + 3, f + 3, z1 + 1, lantern(true)],
  ] as const) b.put(x, y, z, s, 'solid', true);
  // 屋东一小块菜地，篱笆围着
  const gx = x1 + 3;
  for (let z = z0 + 1; z <= z1 + 1; z++) for (let x = gx; x <= gx + 5; x++) {
    const edge = x === gx || x === gx + 5 || z === z0 + 1 || z === z1 + 1, y = groundAt(x, z);
    b.put(x, y, z, edge ? state('minecraft:oak_log', { axis: 'y' }) : x === gx + 2 ? 'minecraft:water' : state('minecraft:farmland', { moisture: 7 }), 'solid', true);
    if (!edge && x !== gx + 2) b.put(x, y + 1, z, x < gx + 2 ? state('minecraft:wheat', { age: 7 }) : x === gx + 3 ? state('farmersdelight:tomatoes', { age: 3, ropelogged: false }) : state('minecraft:carrots', { age: 7 }), 'solid', true);
  }
  for (const [x, z] of [[gx, z0 + 1], [gx + 5, z0 + 1], [gx, z1 + 1], [gx + 5, z1 + 1]] as const) b.put(x, groundAt(x, z) + 1, z, 'minecraft:oak_fence', 'solid', true);
  // 小码头
  const px = x0 + 2;
  for (let z = z1 + 5; z <= z1 + 18; z++) for (const x of [px, px + 1]) {
    const y = 1;
    if (groundAt(x, z) >= y + 1) continue;
    b.put(x, y, z, 'minecraft:spruce_planks', 'solid', true);
    if ((z - z1) % 4 === 1) for (let v = groundAt(x, z) + 1; v < y; v++) b.put(x, v, z, state('minecraft:spruce_log', { axis: 'y' }), 'solid', true);
  }
  b.put(px, 2, z1 + 18, 'minecraft:spruce_fence');
  b.put(px, 3, z1 + 18, lantern(false));
};

const buildMill = (b: Builder) => {
  b.part = '水车坊';
  const { x0, x1, z0, z1, y: g } = mill, f = g + 1, high = 4;
  b.fill([x0, g, z0, x1, g, z1], (x, _y, z) => masonry(x, 2, z), 'solid', true);
  for (let y = f; y <= f + high; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ns = z === z0 || z === z1, ew = x === x0 || x === x1;
    if (!ns && !ew) continue;
    if (x === x1 && z === z1 - 2 && y < f + 2) continue;
    b.put(x, y, z, y === f ? masonry(x, y, z) : ns && ew ? wood.brownPost : y === f + high ? (ns ? wood.brownBeamX : wood.brownBeamZ) : y === f + 2 && (ns ? x === x0 + 3 : z === z0 + 3) ? wall.grid : (ns ? (x - x0) % 4 === 0 : (z - z0) % 4 === 0) ? wood.brownPost : wall.plaster);
  }
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2;
  const roof = gable({ cx, cz, halfX: 5.6, halfZ: 5.6, eave: f + high + 0.5, slope: { start: 0.85, curve: 0.03 }, corner: { lift: 0.4, reach: 2 }, ridge: 'x' });
  for (const x of [x0, x1]) for (let z = z0; z <= z1; z++) for (let y = f + high + 1; y < topOf(roof, x, z)! - 1; y++) b.put(x, y, z, wall.plaster);
  layRoof(b, [x0 - 2, z0 - 2, x1 + 2, z1 + 2], roof, thatchRoof, {});
  // 水车：半径三格半的木轮，立在西墙外的溪里，轴穿进屋
  b.part = '水车';
  const wx = x0 - 2, wy = f + 1, wz = Math.floor(cz);
  for (let dy = -4; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) {
    const d = Math.hypot(dy, dz), spoke = dy === 0 || dz === 0 || Math.abs(dy) === Math.abs(dz);
    if (d > 4.3) continue;
    if (d > 3.4 || spoke) b.put(wx, wy + dy, wz + dz, d > 3.4 ? wood.dark : d < 0.6 ? wood.brownBeamX : dy === 0 ? wood.brownBeamZ : dz === 0 ? wood.brownPost : wood.floor, 'solid', true);
  }
  for (const x of [x0 - 3, x0 - 1]) b.put(x, wy, wz, wood.brownBeamX, 'solid', true);
  b.put(x1 + 1, f, z1, state('farmersdelight:rice_bale', { facing: 'south' }));
  b.put(x1 + 1, f, z1 - 1, state('farmersdelight:rice_bale', { facing: 'east' }));
  b.put(x1 + 1, f + 1, z1, 'farmersdelight:rice_bag');
};

/** 机房门前的石坪、下到水边的台阶、伸进湖里对着大鸟居的栈桥 */
const buildApproach = (b: Builder) => {
  b.part = '参道';
  for (let z = 7; z <= 30; z++) {
    const wide = z <= 18 ? 4 : 5;
    for (let x = -wide; x <= wide; x++) {
      const y = Math.max(1, groundAt(0, z));
      if (groundAt(x, z) < 0 && z > 27) continue;
      for (let v = Math.min(groundAt(x, z), y) - 1; v <= y; v++) if (v >= 0) b.put(x, v, z, v === y ? (Math.abs(x) === wide ? 'minecraft:polished_andesite' : paving(x, z)) : masonry(x, v, z), 'ground');
      for (let v = y + 1; v <= y + 3; v++) if (b.kindAt(x, v, z) !== 3) b.put(x, v, z, '', 'ground');
      const up = Math.max(1, groundAt(0, z - 1));
      if (up > y && b.isEmpty(x, y + 1, z)) b.put(x, y + 1, z, Math.abs(x) === wide ? 'minecraft:polished_andesite' : stairs('minecraft:stone_brick_stairs', 'north'), 'solid');
    }
  }
  for (const z of [20, 25]) for (const s of [-1, 1] as const) stoneLantern(b, s * 7, groundAt(s * 7, z) + 1, z);
  b.part = '栈桥';
  for (let z = 27; z <= 41; z++) for (let x = -2; x <= 2; x++) {
    b.put(x, 1, z, Math.abs(x) === 2 ? wood.redBeamZ : wood.floor, 'solid', true);
    if (Math.abs(x) === 2 && z % 4 === 1) {
      for (let v = groundAt(x, z) + 1; v < 1; v++) b.put(x, v, z, wood.blackPost, 'solid', true);
      if (z > 28) {
        b.put(x, 2, z, wood.redPost);
        b.put(x, 3, z, own('giboshi'));
      }
    } else if (Math.abs(x) === 2 && z > 29) b.put(x, 2, z, wood.redFence);
  }
};

// ---------- 夹层上的生活角 ----------

/** 天桥和夹层南头：对着聚变堆歇脚的沙发、茶、点心，东夹层摆几台独立的机器和工具台 */
export const furnishHall = (b: Builder) => {
  const y = hallBox.mezzanine + 1;
  b.part = '夹层的家当';
  const put = (x: number, dy: number, z: number, s: string) => { if (b.isEmpty(x, y + dy, z)) b.put(x, y + dy, z, s); };
  // 东夹层：地毯上两张沙发夹一张矮桌
  for (let z = -4; z <= 1; z++) for (let x = 12; x <= 17; x++) put(x, 0, z, (x === 12 || x === 17 || z === -4 || z === 1) ? 'minecraft:brown_carpet' : 'minecraft:red_carpet');
  const lay = (x: number, z: number, s: string, dy = 0) => b.put(x, y + dy, z, s, 'solid', true);
  for (const x of [13, 14, 15, 16]) {
    lay(x, -4, state('handcrafted:spruce_couch', { color: 'red', facing: 'south', shape: x === 13 ? 'left' : x === 16 ? 'right' : 'middle', waterlogged: false }));
  }
  for (const x of [14, 15]) for (const z of [-2, -1]) lay(x, z, tableAt(x, z, [14, -2, 15, -1]));
  lay(14, -2, state('youkaishomecoming:kettle', { facing: 'south', support: 'none' }), 1);
  lay(15, -1, state('youkaishomecoming:tarte_lune', { bites: 1, facing: 'south' }), 1);
  lay(15, -2, state('handcrafted:terracotta_cup', { facing: 'south', pieces: 1, waterlogged: false }), 1);
  // 工作台一排：设计桌、神化的宝石台、钟
  for (const [x, z, s] of [[12, -8, 'apotheosis:reforging_table'], [13, -8, 'apotheosis:salvaging_table'], [14, -8, state('apotheosis:gem_cutting_table', { facing: 'south' })], [15, -8, 'mysticalagriculture:tinkering_table'], [16, -8, 'thermal:tinker_bench'], [17, -8, state('supplementaries:clock_block', { facing: 'south', two_faced: false })]] as const) put(x, 0, z, s);
  // 储电：通量网络、致密的末影电池，摆成一小堆
  for (const [x, dy, z, s] of [[13, 0, -13, 'fluxnetworks:flux_controller'], [14, 0, -13, 'fluxnetworks:gargantuan_flux_storage'], [15, 0, -13, 'fluxnetworks:gargantuan_flux_storage'], [14, 1, -13, 'fluxnetworks:gargantuan_flux_storage'], [16, 0, -13, 'enderio:travel_anchor']] as const) put(x, dy, z, s);
  // 西夹层：熔炉一排、工具柜、通用机械的零散件
  const furnaces = ['iron', 'gold', 'diamond', 'emerald', 'obsidian', 'netherite', 'allthemodium', 'vibranium', 'unobtainium'];
  furnaces.forEach((n, i) => put(-19 + i, 0, -9, state(`ironfurnaces:${n}_furnace`, { facing: 'south', jovial: 0, lit: true, type: 0 })));
  for (let x = -19; x <= -11; x++) put(x, 1, -9, x % 2 === 0 ? state('minecraft:candle', { candles: 1, lit: true, waterlogged: false }) : slab(wood.blackSlab));
  for (const [x, z, s] of [[-18, -4, state('mekanism:modification_station', { facing: 'south' })], [-15, -4, state('mekanism:security_desk', { facing: 'south' })], [-13, -13, 'enderio:vacuum_chest'], [-14, -13, state('create:item_vault', { axis: 'x', large: false })], [-15, -13, state('create:item_vault', { axis: 'x', large: false })], [-16, -13, 'create:brass_casing']] as const) put(x, 0, z, s);
  // 楼梯口两盆花、天桥上的灯
  for (const [x, z, s] of [[-10, 3, 'potted_cherry_sapling'], [10, 3, 'potted_cherry_sapling'], [-10, -21, 'potted_bamboo'], [10, -21, 'potted_bamboo']] as const) put(x, 0, z, `minecraft:${s}`);
};

export const buildHouses = (b: Builder) => {
  b.yieldToLines = true;
  buildResidence(b);
  buildForge(b);
  buildGreenhouse(b);
  buildStorehouse(b);
  buildEnchanting(b);
  buildCabin(b);
  buildMill(b);
  buildApproach(b);
  furnishHall(b);
  b.yieldToLines = false;
};
