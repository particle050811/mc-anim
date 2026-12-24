// 教堂正门外的战场：空基岩、四周的樱花林、基岩底下藏黑曜石柱的空腔，和世界斩劈出来的竖槽。纯数据，Node 能直接跑。
// 坐标照教堂结构（x 东、y 上、z 南），和 粉色教堂 的网格同一套：教堂占 x 0～87、z 0～97，正门朝南，基岩顶面 y 7。
// 用户 12-22：战斗「直接就在基岩那边」，四周「就用那个樱花树」，不要下界的暗红雾和绯红菌林。教堂底下照下界顶上的样子：基岩五层，越往下越稀，再往下是下界岩。
// 场子里头什么都不立，碎石、石灯、灯笼、枯枝都在场边；灯的光跟方块一起烘进网格。
import { smoothstep } from '@engine/core/数学.ts';
import { Builder, fractal, hash, noise, pick, state } from '../基地/搭建.ts';

export const bounds = { min: [-96, -30, -64], max: [200, 34, 216] } as const;
/** 站人的高度：基岩顶面 */
export const groundY = 7;
/** 教堂网格自己带地面的范围（格，不含右边） */
export const churchPlot = { x0: 0, x1: 87, z0: 0, z1: 97 } as const;
/** 打斗用的空基岩：这一片不长草、不种树 */
export const arena = { x0: -26, x1: 122, z0: 97, z1: 172 } as const;

/** 黑曜石柱：0.875×3.125 格（诡厄巫法的巨柱），底面中心。她下界魔杖放的障碍聚晶，隔着基岩放不下去，所以底下先有个空腔 */
export const pillar = { x: 52.5, y: -8, z: 129, width: 0.875, height: 3.125 } as const;
export const cavity = { x: 52.5, y: -4.5, z: 129, rx: 9, ry: 4.6, rz: 9 } as const;
/** 世界斩的竖槽：从酒狐身前往正东，直到网格外的天边；正穿过柱子。z 是槽中线 */
export const trench = { x0: 39, z: 129, half: 4, bottom: -30 } as const;

export const inPlot = (x: number, z: number) => x >= churchPlot.x0 && x < churchPlot.x1 && z >= churchPlot.z0 && z < churchPlot.z1;
/** 离打斗场地（和教堂南沿那条通道）多远，场内是负的 */
export const arenaGap = (x: number, z: number) => Math.max(arena.x0 - x, x - arena.x1, arena.z0 - 14 - z, z - arena.z1);
/** 草地：场地外面成片，边上参差 */
const grassy = (x: number, z: number) => !inPlot(x, z) && arenaGap(x, z) > 3 + 7 * fractal(x, z, 18, 71);
/** 场边烧过的那一圈：参差着的离场距离，3 以内烧得最焦，10 往外没烧着 */
export const burnGap = (x: number, z: number) => arenaGap(x, z) + 7 * fractal(x, z, 7, 443);

/** 石灯立在哪（格）：正门那条路两边一对，场子西、东、南三边隔开十几格一盏，给暗处几个暖点；避开竖槽 */
export const stoneLamps: readonly (readonly [x: number, z: number])[] = [
  [38, 98], [48, 98], ...[107, 121, 143, 161].flatMap((z) => [[arena.x0 - 3, z], [arena.x1 + 2, z]] as const), ...[-15, 3, 22, 41, 59, 77, 95, 113].map((x) => [x, arena.z1 + 2] as const),
];
const nearLamp = (x: number, z: number, d: number) => stoneLamps.some(([a, c]) => Math.max(Math.abs(a - x), Math.abs(c - z)) <= d);

/** 樱花树：主干带一两根斜枝，树冠是几片扁平的云 */
export const cherry = (b: Builder, x: number, z: number, seed: number) => {
  const h = 5 + Math.floor(hash(x, 1, z, seed) * 3), log = (axis: string) => state('cherry_log', { axis });
  for (let i = 0; i < h; i++) b.put(x, groundY + i, z, log('y'), 'plant');
  const arms = 2 + Math.floor(hash(x, 2, z, seed) * 2), turn = hash(x, 3, z, seed) * Math.PI * 2;
  const blob = (cx: number, cy: number, cz: number, r: number, ry: number, k: number) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let bz = Math.floor(cz - r); bz <= cz + r; bz++)
        for (let bx = Math.floor(cx - r); bx <= cx + r; bx++) {
          const d = ((bx - cx) / r) ** 2 + ((y - cy) / ry) ** 2 + ((bz - cz) / r) ** 2;
          if (d > 1 || (d > 0.6 && hash(bx, y, bz, seed + k) < (d - 0.6) * 1.4)) continue;
          b.put(bx, y, bz, 'minecraft:cherry_leaves', 'plant');
        }
  };
  for (let a = 0; a < arms; a++) {
    const ang = turn + (a * Math.PI * 2) / arms + (hash(x, 5 + a, z, seed) - 0.5), len = 3 + hash(x, 9 + a, z, seed) * 2.4;
    for (let t = 0; t <= 1; t += 0.2) b.put(Math.round(x + Math.cos(ang) * len * t), Math.round(groundY + h - 3 + 3.4 * t), Math.round(z + Math.sin(ang) * len * t), log(t < 0.4 ? 'y' : Math.abs(Math.cos(ang)) > 0.7 ? 'x' : 'z'), 'plant');
    blob(x + Math.cos(ang) * len, groundY + h + 1.6, z + Math.sin(ang) * len, 3.7, 1.9, a);
  }
  blob(x, groundY + h + 2.4, z, 4.3, 2.2, 7);
  // 场子边上那一圈树：有的枝头底下挂一盏灯笼
  if (arenaGap(x, z) > 18) return;
  for (let a = 0; a < arms; a++) {
    if (hash(x, 13 + a, z, seed) > 0.42) continue;
    const ang = turn + (a * Math.PI * 2) / arms + (hash(x, 5 + a, z, seed) - 0.5), out = 2.6 + 1.6 * hash(x, 15 + a, z, seed), lx = Math.round(x + Math.cos(ang) * out), lz = Math.round(z + Math.sin(ang) * out);
    let y = groundY + h + 3;
    while (y > groundY + 3 && b.get(lx, y, lz)) y--;
    if (b.get(lx, y + 1, lz) !== 'minecraft:cherry_leaves') continue;
    b.put(lx, y, lz, state('chain', { axis: 'y', waterlogged: false }), 'plant');
    b.put(lx, y - 1, lz, state('lantern', { hanging: true, waterlogged: false }), 'plant');
  }
};

const rock = (x: number, y: number, z: number) => {
  const n = noise(x + y * 1.7, z - y * 1.3, 9, 81);
  if (n > 0.52) return 'minecraft:blackstone';
  const r = hash(x >> 1, y >> 1, z >> 1, 82);
  return r < 0.012 ? 'minecraft:nether_quartz_ore' : r > 0.992 ? 'minecraft:magma_block' : r > 0.985 ? 'minecraft:nether_gold_ore' : 'minecraft:netherrack';
};

export const buildField = (cut = false): Builder => {
  const b = new Builder(bounds.min, bounds.max);
  const [x0, y0, z0] = bounds.min, [x1, , z1] = bounds.max;
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) {
      // 地下只填用得到的那一块（空腔四周、竖槽两边），别处只铺最上面两层
      const deep = x >= 14 && Math.abs(z - trench.z) < 24;
      for (let y = deep ? y0 : groundY - 2; y < groundY; y++) {
        const depth = groundY - 1 - y;
        if (depth === 0 && inPlot(x, z)) continue;
        const bed = depth < 5 && (depth === 0 || hash(x, y, z, 80) < 1 - depth * 0.2);
        b.put(x, y, z, bed ? 'minecraft:bedrock' : rock(x, y, z), 'ground');
      }
      const gap = arenaGap(x, z), burnt = burnGap(x, z), r = hash(x, 0, z, 73);
      // 场边的碎石：成堆，场子里头一块都不立
      const heap = fractal(x, z, 4.5, 97), stone = pick(hash(x, 5, z, 98), [['minecraft:blackstone', 0.45], ['minecraft:cobbled_deepslate', 0.4], ['minecraft:basalt[axis=y]', 0.15]]);
      if (!inPlot(x, z) && gap > 2 && gap < 13 && heap > 0.36 && !nearLamp(x, z, 1)) b.put(x, groundY, z, hash(x, 6, z, 99) < 0.62 ? `${stone.startsWith('minecraft:basalt') ? 'minecraft:blackstone' : stone}_slab[type=bottom,waterlogged=false]` : stone, 'ground');
      if (!inPlot(x, z) && !grassy(x, z)) {
        // 基岩边上嵌着碎石，隔好远有一块还烫着
        if (gap > -9 && heap * 0.9 + 0.6 * smoothstep(-9, 3, gap) > 0.62) b.put(x, groundY - 1, z, hash(x, 7, z, 100) < 0.05 ? 'minecraft:magma_block' : stone, 'ground', true);
      } else if (grassy(x, z) && hash(x, 4, z, 95) < 0.85 * smoothstep(8, 1.5, burnt)) {
        // 烧秃了，露出焦土，剩几丛枯枝
        b.put(x, groundY - 1, z, r < 0.55 ? 'minecraft:coarse_dirt' : r < 0.8 ? 'minecraft:soul_soil' : 'minecraft:blackstone', 'ground', true);
        if (gap > 0 && hash(x, 8, z, 101) < 0.11) b.put(x, groundY, z, 'minecraft:dead_bush', 'plant');
      } else if (grassy(x, z)) {
        b.put(x, groundY - 1, z, state('grass_block', { snowy: false }), 'ground', true);
        if (r < 0.5) b.put(x, groundY, z, state('pink_petals', { facing: ['north', 'east', 'south', 'west'][Math.floor(hash(x, 1, z, 74) * 4)]!, flower_amount: 1 + Math.floor(hash(x, 2, z, 75) * 4) }), 'plant');
        else if (r < 0.58) b.put(x, groundY, z, 'minecraft:grass', 'plant');
      }
    }
  b.part = '空腔';
  b.each([Math.floor(cavity.x - cavity.rx), Math.floor(cavity.y - cavity.ry), Math.floor(cavity.z - cavity.rz), Math.ceil(cavity.x + cavity.rx), Math.ceil(cavity.y + cavity.ry), Math.ceil(cavity.z + cavity.rz)], (x, y, z) => {
    const d = ((x + 0.5 - cavity.x) / cavity.rx) ** 2 + ((y + 0.5 - cavity.y) / cavity.ry) ** 2 + ((z + 0.5 - cavity.z) / cavity.rz) ** 2;
    if (d < 0.9 + 0.22 * noise(x + y, z - y, 4, 83) && y >= pillar.y) b.put(x, y, z, '', 'ground', true);
  });
  for (const [x, y, z] of [[46, -1, 124], [46, -1, 125], [47, -1, 124], [58, -1, 134], [59, -1, 134], [58, -2, 134]] as const) b.put(x, y, z, 'minecraft:glowstone', 'ground', true);
  b.part = '石灯';
  for (const [x, z] of stoneLamps) for (const [i, part] of (['lower', 'warm'] as const).entries()) b.put(x, groundY + i, z, state('jiuhu_base:stone_lantern', { part }), 'ground', true);
  b.part = '樱花';
  // 按六格的格子撒点，抖一下位置：不挤、也不成行
  for (let gz = z0; gz < z1; gz += 6)
    for (let gx = x0; gx < x1; gx += 6) {
      const x = gx + Math.floor(hash(gx, 0, gz, 90) * 5), z = gz + Math.floor(hash(gx, 1, gz, 91) * 5), gap = arenaGap(x, z);
      if (!grassy(x, z) || !grassy(x + 2, z) || !grassy(x - 2, z) || inPlot(x + 6, z) || inPlot(x - 6, z) || inPlot(x, z + 6) || inPlot(x, z - 6) || nearLamp(x, z, 2)) continue;
      if (hash(gx, 2, gz, 92) < 0.35 + 0.45 * smoothstep(4, 22, gap)) cherry(b, x, z, 200 + gx * 7 + gz);
    }
  if (cut) {
    b.part = '竖槽';
    b.carve([trench.x0, y0, trench.z - trench.half, x1 - 1, bounds.max[1] - 1, trench.z + trench.half - 1]);
  }
  b.finish();
  return b;
};
