// 山崖里的机房：挖空、地板和玻璃盖的地沟、两侧夹层和南边的天桥、楼梯、收集器墙两边的隔墙、朝湖的玻璃幕墙、灯。机器和线路在 机器.ts。
// 先放机器再搭壳：线从地板、夹层板里穿过去的那几格由线占着，壳只填空着的格。
import { facadeZ, hallBox, skylight } from './布局.ts';
import { type Box, type Builder, hash, type Horizontal, state } from './搭建.ts';
import { hall, wall, wood } from './材料.ts';
import { buildMachines, craftAltar, reactor } from './机器.ts';
import type { Lines } from './线路.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);
const { x0, x1, z0, z1, floor: f, ceiling: c, mezzanine: m } = hallBox;
const glass = 'jiuhu_base:window';

/** 地沟：挖开、盖玻璃，底下点灯，看得见里面的线。[x0, z0, x1, z1, 沟底 y] */
const trenches: readonly (readonly [number, number, number, number, number])[] = [
  [-22, -8, 22, -6, 2], [-22, -5, -20, 5, 2], [2, -2, 15, 0, 2], [-1, -26, 1, -21, 3], [-1, -15, 1, -15, 3],
];
const inTrench = (x: number, z: number) => trenches.find(([a, d, e, g]) => x >= a && x <= e && z >= d && z <= g);

/** 夹层板：两侧各一片，南边一道天桥；楼梯口空着 */
const stairWell = (x: number, z: number) => Math.abs(x) >= 15 && Math.abs(x) <= 20 && z <= -21;
export const onMezzanine = (x: number, z: number) => x >= x0 && x <= x1 && z <= z1 && ((Math.abs(x) >= 9 && z >= -22 && !stairWell(x, z)) || (Math.abs(x) < 9 && z >= 4));

export const buildHall = (b: Builder, lines: Lines) => {
  b.part = '机房';
  b.carve([x0, f + 1, z0, x1, c - 1, facadeZ]);
  for (const [a, d, e, g, y] of trenches) b.carve([a, y, d, e, f, g]);
  buildMachines(b, lines);
  b.part = '机房';
  /** 只填空着或还是地形的格 */
  const fillFree = (box: Box, s: (x: number, y: number, z: number) => string) => b.fill(box, (x, y, z) => (b.kindAt(x, y, z) === 3 && b.get(x, y, z) ? '' : s(x, y, z)));

  // 地沟的沟底和沟壁
  for (const [a, d, e, g, y] of trenches)
    fillFree([a - 1, y - 1, d - 1, e + 1, f - 1, g + 1], (x, yy, z) => (inTrench(x, z) && yy >= inTrench(x, z)![4] ? '' : yy === y - 1 && (x + z) % 4 === 0 ? 'minecraft:sea_lantern' : hall.smooth));
  // 地板：地沟上是玻璃，别处深板岩，过道边一圈铁
  fillFree([x0, f, z0, x1, f, facadeZ], (x, _y, z) => (inTrench(x, z) ? glass : (x + 100) % 5 === 0 && (z + 100) % 5 === 0 ? hall.light : (x + 100) % 5 === 0 || (z + 100) % 5 === 0 ? hall.floor : hall.floorTile));
  // 四壁和顶
  const panel = (u: number, y: number) => (y === f + 1 || y === m ? hall.smooth : y === c - 1 ? hall.iron : u % 6 === 0 ? wood.redPost : hash(u, y, 5, 9) < 0.12 ? hall.wallFine : hall.wall);
  for (let y = f; y <= c; y++) {
    fillFree([x0 - 1, y, z0 - 1, x0 - 1, y, z1 + 1], (_x, _y, z) => panel(z + 60, y));
    fillFree([x1 + 1, y, z0 - 1, x1 + 1, y, z1 + 1], (_x, _y, z) => panel(z + 60, y));
    fillFree([x0, y, z0 - 1, x1, y, z0 - 1], (x) => panel(x + 60, y));
  }
  fillFree([x0, c, z0, x1, c, facadeZ], (x, _y, z) => ((x + 100) % 4 === 0 && (z + 100) % 4 === 0 ? state('ochre_froglight', { axis: 'y' }) : hall.wall));
  for (let z = z0 + 3; z <= z1; z += 6) fillFree([x0, c - 1, z, x1, c - 1, z], () => wood.darkBeamX);
  for (const y of [c, c + 1]) b.put(skylight.x, y, skylight.z, glass, 'solid', true);

  // 收集器墙两边的隔墙：到顶，正中开着收集器那一块
  const { x0: cx0, x1: cx1 } = { x0: -4, x1: 4 };
  fillFree([-12, f + 1, -21, 12, c - 1, -21], (x, y) => {
    const ax = Math.abs(x);
    if (ax <= cx1 && x >= cx0) return y === f + 1 ? 'avaritia:crystal_matrix' : y === f + 10 ? wood.blackBeamX : ax === 0 ? hall.iron : (y - f) % 2 === 0 ? hall.wallFine : hall.wall;
    if (ax === 5 || ax === 12) return y === f + 1 || y === c - 1 ? wall.gold : wood.redPost;
    return y === f + 1 || y === m || y === c - 1 ? hall.iron : hash(x, y, 3, 4) < 0.15 ? hall.wallFine : hall.wall;
  });
  for (let x = -4; x <= 4; x++) b.put(x, f + 10, -20, own('shimenawa', { axis: 'x', part: 'mid' }));

  // 终焉合成的坛：抬高一级，边上镶金
  fillFree([-2, f + 1, craftAltar.z - 2, 2, f + 1, craftAltar.z + 2], (x, _y, z) => {
    const e = Math.max(Math.abs(x), Math.abs(z - craftAltar.z));
    return e === 2 ? state('minecraft:polished_blackstone_slab', { type: 'bottom' }) : e === 1 ? (x === 0 || z === craftAltar.z ? 'avaritia:crystal_matrix' : 'minecraft:gilded_blackstone') : 'avaritia:neutron';
  });
  buildMezzanine(b, fillFree);
  buildFacade(b, fillFree);
  // 吊灯：中庭两排红纸灯，后廊一排灯笼
  b.part = '机房灯';
  for (const x of [-5, 5]) for (const z of [-17, -9, 1]) {
    for (let y = c - 1; y > c - 4; y--) if (b.isEmpty(x, y, z)) b.put(x, y, z, state('chain', { axis: 'y', waterlogged: false }));
    b.put(x, c - 4, z, 'mcwlights:red_paper_lamp');
  }
  for (const x of [-12, -6, 6, 12]) b.put(x, c - 1, -25, state('lantern', { hanging: true, waterlogged: false }));
  // 后墙和两侧墙上几排石英灯：后廊、机器架背面都照得到
  const fixture = (facing: Horizontal) => state('ae2:quartz_fixture', { facing, odd: false, waterlogged: false });
  for (let x = -22; x <= 22; x += 2) for (const y of [f + 6, c - 3]) if (b.isEmpty(x, y, z0)) b.put(x, y, z0, fixture('south'));
  for (const s of [-1, 1] as const) for (let z = z0 + 1; z <= z1; z += 2) if (b.isEmpty(s * x1, m - 1, z)) b.put(s * x1, m - 1, z, fixture(s > 0 ? 'west' : 'east'));
  // 夹层：顶上两排纸灯笼，机器架上方的墙上一溜石英灯
  for (const s of [-1, 1] as const) {
    for (const x of [13, 19]) for (const z of [-18, -12, -6, 0]) {
      b.put(s * x, c - 1, z, state('chain', { axis: 'y', waterlogged: false }), 'solid', true);
      if (b.isEmpty(s * x, c - 2, z)) b.put(s * x, c - 2, z, state('quark:paper_lantern'));
    }
    for (let z = -18; z <= 3; z += 2) if (b.isEmpty(s * 23, c - 2, z)) b.put(s * 23, c - 2, z, state('ae2:quartz_fixture', { facing: s > 0 ? 'west' : 'east', odd: false, waterlogged: false }));
  }
  buildReactorEnclosure(b);
  // 夹层板底下也吊几盏
  for (const x of [-20, -14, 14, 20]) for (const z of [-17, -9, -1, 4]) if (b.isEmpty(x, m - 1, z)) b.put(x, m - 1, z, state('lantern', { hanging: true, waterlogged: false }));
};

/** 聚变堆当御神体供着：四角黑漆柱顶金宝珠，柱间拉注连绳，地上一圈金边 */
const buildReactorEnclosure = (b: Builder) => {
  b.part = '聚变堆的结界';
  const { x: rx, z: rz } = reactor, r = 4;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const x = rx + sx * r, z = rz + sz * r - (sz > 0 ? 0 : -1);
    for (let y = f + 1; y <= f + 3; y++) b.put(x, y, z, wood.blackPost);
    b.put(x, f + 4, z, own('giboshi'));
  }
  // 绳子只拉左右两边，前后留着走人
  for (const s of [-1, 1] as const) for (let z = rz - r + 2; z < rz + r; z++) if (b.isEmpty(rx + s * r, f + 3, z)) b.put(rx + s * r, f + 3, z, own('shimenawa', { axis: 'z', part: 'mid' }));
};

const buildMezzanine = (b: Builder, fillFree: (box: Box, s: (x: number, y: number, z: number) => string) => void) => {
  b.part = '夹层';
  const edge = (x: number, z: number) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dz]) => x + dx >= x0 && x + dx <= x1 && z + dz <= z1 && z + dz >= z0 && !onMezzanine(x + dx, z + dz));
  fillFree([x0, m, -22, x1, m, z1], (x, _y, z) => {
    if (!onMezzanine(x, z)) return '';
    if (edge(x, z)) return Math.abs(x) === 9 && z < 4 ? wood.redBeamZ : wood.redBeamX;
    return (x + 100) % 6 === 0 ? wood.dark : wood.floor;
  });
  // 栏杆：临空的边上一圈，楼梯口留开；管子穿过去的格不放
  for (let z = -22; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      if (!onMezzanine(x, z) || !edge(x, z)) continue;
      if (Math.abs(x) === 14 && z <= -21) continue;
      if (!b.isEmpty(x, m + 1, z)) continue;
      const post = (Math.abs(x) === 9 && (z + 60) % 5 === 0) || (Math.abs(x) < 9 && x % 4 === 0) || (z === -20 && Math.abs(x) % 4 === 0);
      b.put(x, m + 1, z, post ? wood.redPost : wood.redFence);
      if (post && b.isEmpty(x, m + 2, z)) b.put(x, m + 2, z, own('giboshi'));
    }
  // 立柱
  for (const s of [-1, 1] as const) for (const z of [4, -8, -15]) for (let y = f + 1; y < m; y++) b.put(s * 9, y, z, y === f + 1 ? wall.gold : wood.redPost);
  // 楼梯：贴着后廊，东西各一道
  for (const s of [-1, 1] as const)
    for (let i = 0; i < 6; i++) {
      const x = s * (20 - i), up: Horizontal = s < 0 ? 'east' : 'west';
      for (const z of [-22, -21]) {
        b.put(x, f + 1 + i, z, state('minecraft:dark_oak_stairs', { facing: up, half: 'bottom' }));
        if (i > 0) b.put(x, f + i, z, state('minecraft:dark_oak_stairs', { facing: up === 'east' ? 'west' : 'east', half: 'top' }));
      }
    }
};

/** 朝湖的玻璃幕墙：黑漆竖梃对着舞台的柱子，横档在夹层那一高，正中开门 */
const buildFacade = (b: Builder, fillFree: (box: Box, s: (x: number, y: number, z: number) => string) => void) => {
  b.part = '幕墙';
  const z = facadeZ, mullions = new Set([3, 8, 13, 18, 23]);
  fillFree([x0 - 1, f + 1, z, x1 + 1, c, z], (x, y) => {
    const ax = Math.abs(x);
    if (ax === 24) return hall.wall;
    if (mullions.has(ax)) return y === f + 1 ? wall.gold : wood.blackPost;
    if (ax <= 2 && y <= f + 4) return '';
    if (y === f + 5 && ax <= 2) return wood.redBeamX;
    if (y === m) return wood.blackBeamX;
    if (y >= c - 1) return wood.redBeamX;
    if (y === f + 1) return hall.smooth;
    return 'jiuhu_base:window';
  });
  for (let x = -2; x <= 2; x++) b.put(x, f + 4, z, own('shimenawa', { axis: 'x', part: 'mid' }));
};
