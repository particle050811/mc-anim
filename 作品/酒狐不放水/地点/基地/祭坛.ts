// 后山的祭坛庭：诡厄巫法的仪式一种一座，黑暗祭坛压在诅咒之笼上、外面一圈基座，周边方块照黑书（goety 2.5.60.6 rituals/*.json）的条件摆，八格内够数。
// 正中是安息仪式（召亚波伦就用它），其余十一座绕一圈，南边留门。下界初级、下界高级、末地三种仪式得在对应维度做，主世界摆了也用不了，没有放。
// 坐标：每座祭坛自己的小坐标 u 往右、v 往外（背对庭心）。
import { altarCourt, level } from './布局.ts';
import { type Builder, clockwise, hash, type Horizontal, idOf, opposite, state, step } from './搭建.ts';
import { wall, wood } from './材料.ts';
import { groundAt } from './地形.ts';
import { stoneLantern } from './神社.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);
const slab = (id: string, type: 'top' | 'bottom' = 'bottom') => state(id, { type });
const ground = level.altar;

type Site = {
  /** 祭坛正中（方块坐标）和背对庭心的方向 */
  x: number;
  z: number;
  out: Horizontal;
  put: (u: number, dy: number, v: number, s: string, replace?: boolean) => void;
  /** 小坐标里的方向换成游戏里的：f 朝庭心、b 朝外、l 左、r 右 */
  dir: (d: 'f' | 'b' | 'l' | 'r') => Horizontal;
  floor: (r: number, s: (u: number, v: number, d: number) => string) => void;
};
const pedestals: readonly (readonly [number, number])[] = [[3, 0], [2, 2], [0, 3], [-2, 2], [-3, 0], [-2, -2], [0, -3], [2, -2]];

const siteAt = (b: Builder, x: number, z: number, out: Horizontal): Site => {
  const right = clockwise[out], o = step[out], r = step[right];
  const at = (u: number, v: number) => [x + o[0] * v + r[0] * u, z + o[2] * v + r[2] * u] as const;
  return {
    x, z, out,
    put: (u, dy, v, s, replace = false) => {
      const [px, pz] = at(u, v);
      b.put(px, ground + dy, pz, s, 'solid', replace);
    },
    dir: (d) => (d === 'b' ? out : d === 'f' ? (opposite[out] as Horizontal) : d === 'r' ? right : (opposite[right] as Horizontal)),
    floor: (radius, s) => {
      for (let v = -radius; v <= radius; v++) for (let u = -radius; u <= radius; u++) {
        const d = Math.hypot(u, v);
        if (d > radius + 0.4) continue;
        const [px, pz] = at(u, v), t = s(u, v, d);
        if (t) b.put(px, ground, pz, t, 'solid', true);
      }
    },
  };
};
/** 笼子嵌在地里，祭坛压在上面，外面八个基座 */
const altar = (s: Site, kind: string, stand = kind.replace('dark_altar', 'pedestal')) => {
  s.put(0, 0, 0, 'goety:cursed_cage', true);
  s.put(0, 1, 0, state(`goety:${kind}`, { lit: true }));
  for (const [u, v] of pedestals) s.put(u, 1, v, `goety:${stand}`);
};
const each = <T,>(list: readonly T[], f: (t: T, i: number) => void) => list.forEach(f);

type Plan = { id: string; name: string; build: (s: Site) => void };
const plans: readonly Plan[] = [
  {
    id: 'necroturgy', name: '死灵', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'goety:crypt_tiles' : Math.abs(u) === 4 ? 'goety:crypt_bricks' : hash(u + s.x, 0, v + s.z, 31) < 0.4 ? 'minecraft:sculk' : 'goety:grave_soil'));
      altar(s, 'dark_altar_crypt_stone');
      // 三座坟：石板盖、墓碑，碑前两盆花
      each([-3, 0, 3], (u) => {
        s.put(u, 1, 5, state('goety:shade_gravestone', { powered: true }));
        for (const v of [4]) s.put(u, 1, v, slab('minecraft:cobbled_deepslate_slab'));
      });
      each(['potted_wither_rose', 'potted_azure_bluet', 'potted_red_tulip', 'potted_white_tulip', 'potted_blue_orchid', 'potted_cornflower', 'potted_poppy', 'potted_lily_of_the_valley'], (p, i) => {
        const u = [-4, -2, -1, 1, 2, 4, -4, 4][i]!, v = i < 6 ? 5 : 2;
        s.put(u, 1, v, `minecraft:${p}`);
      });
      for (let i = -5; i <= 5; i++) s.put(i, 1, 6, slab('minecraft:deepslate_brick_slab'));
      each([-5, 5], (u) => { for (let v = 3; v <= 5; v++) s.put(u, 1, v, slab('minecraft:deepslate_brick_slab')); });
    },
  },
  {
    id: 'forge', name: '锻造', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'minecraft:polished_blackstone_bricks' : hash(u, 1, v, 32) < 0.25 ? 'minecraft:magma_block' : 'minecraft:blackstone'));
      altar(s, 'dark_altar_blackstone');
      for (let u = -2; u <= 2; u++) for (let y = 1; y <= 4; y++) if (y < 3 || Math.abs(u) < 2) s.put(u, y, 5, Math.abs(u) === 1 && y === 1 ? state('minecraft:blast_furnace', { facing: s.dir('f'), lit: true }) : u === 0 && y <= 2 ? 'minecraft:magma_block' : 'minecraft:bricks');
      for (let y = 5; y <= 7; y++) s.put(0, y, 5, 'minecraft:brick_wall');
      s.put(0, 1, 4, 'minecraft:lava_cauldron');
      s.put(3, 1, 4, state('minecraft:anvil', { facing: s.dir('l') }));
      s.put(-3, 1, 4, state('goety:dark_anvil', { facing: s.dir('l') }));
      each([-3, 3], (u) => s.put(u, 1, 5, state('minecraft:barrel', { facing: 'up', open: false })));
    },
  },
  {
    id: 'geoturgy', name: '地术', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'minecraft:deepslate_tiles' : hash(u, 2, v, 33) < 0.3 ? 'minecraft:cobbled_deepslate' : state('minecraft:deepslate', { axis: 'y' })));
      altar(s, 'dark_altar_deepslate');
      // 劈开的半个紫晶洞
      for (let v = 3; v <= 7; v++) for (let u = -5; u <= 5; u++) for (let y = 1; y <= 6; y++) {
        const d = Math.hypot(u / 1.05, y - 1, (v - 4) * 1.25);
        if (d > 5.1 || d < 2.7 || v < 4) continue;
        s.put(u, y, v, d > 4.3 ? 'minecraft:smooth_basalt' : d > 3.6 ? 'minecraft:calcite' : hash(u, y, v, 34) < 0.2 ? 'minecraft:budding_amethyst' : 'minecraft:amethyst_block');
      }
      each([[-2, 4], [1, 5], [2, 4]] as const, ([u, v]) => s.put(u, 1, v, state('minecraft:amethyst_cluster', { facing: 'up', waterlogged: false })));
      s.put(4, 1, 1, 'minecraft:smithing_table');
    },
  },
  {
    id: 'magic', name: '魔法', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'minecraft:chiseled_bookshelf' : (u + v) % 2 === 0 ? 'minecraft:dark_oak_planks' : 'minecraft:spruce_planks'));
      s.floor(4, (_u, _v, d) => (d > 3.6 ? 'goety:shade_tiles' : ''));
      altar(s, 'dark_altar');
      for (let u = -4; u <= 4; u++) for (let y = 1; y <= 4; y++) {
        const v = 5 - (Math.abs(u) === 4 ? 1 : 0), high = 4 - (Math.abs(u) === 4 ? 2 : Math.abs(u) === 3 ? 1 : 0);
        if (y <= high) s.put(u, y, v, hash(u, y, 1, 35) < 0.2 ? 'goety:haunted_bookshelf' : 'minecraft:bookshelf');
      }
      s.put(3, 1, 4, 'minecraft:enchanting_table');
      s.put(-3, 1, 4, state('minecraft:lectern', { facing: s.dir('r'), has_book: true, powered: false }));
      each([-2, 0, 2], (u) => s.put(u, 5, 5, state('minecraft:candle', { candles: 3, lit: true, waterlogged: false })));
    },
  },
  {
    id: 'divination', name: '占卜', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'minecraft:purple_terracotta' : d < 1.5 ? 'minecraft:gilded_blackstone' : hash(u, 3, v, 36) < 0.2 ? 'minecraft:crying_obsidian' : 'minecraft:polished_blackstone'));
      altar(s, 'dark_altar_ominous_stone');
      // 紫布棚：四根柱、一层顶
      each([[-4, 2], [4, 2], [-4, 6], [4, 6]] as const, ([u, v]) => { for (let y = 1; y <= 4; y++) s.put(u, y, v, wood.blackPost); });
      for (let v = 1; v <= 7; v++) for (let u = -5; u <= 5; u++) {
        const e = Math.max(Math.abs(u) / 5, Math.abs(v - 4) / 3);
        s.put(u, e > 0.99 ? 4 : e > 0.6 ? 5 : 6, v, Math.abs(u) % 2 === 0 ? 'minecraft:purple_wool' : 'minecraft:black_wool', true);
      }
      each([[-4, 2], [4, 2], [-4, 6], [4, 6]] as const, ([u, v]) => s.put(u, 4, v, wood.blackPost, true));
      for (let u = -1; u <= 1; u++) s.put(u, 1, 5, 'minecraft:purple_wool');
      s.put(0, 2, 5, 'goety:crystal_ball');
      s.put(-1, 2, 5, own('skeleton_skull', { facing: s.dir('f') }));
      let n = 0;
      for (const [u, v] of [[1, 5], [-3, 5], [3, 5], [-2, 5], [2, 5], [-3, 4], [3, 4], [-3, 6], [3, 6], [-1, 4], [1, 4], [-2, 6], [2, 6], [0, 6], [-1, 6], [1, 6], [-3, 3], [3, 3]] as const) s.put(u, u === 1 && v === 5 ? 2 : 1, v, state(`minecraft:${['purple_candle', 'candle', 'magenta_candle'][n % 3]}`, { candles: 1 + (n++ % 4), lit: true, waterlogged: false }));
    },
  },
  {
    id: 'animation', name: '活化', build: (s) => {
      s.floor(5, (u, v, d) => (d > 4.6 ? 'minecraft:cobblestone' : hash(u, 4, v, 37) < 0.4 ? 'minecraft:gravel' : 'minecraft:coarse_dirt'));
      altar(s, 'dark_altar_stone');
      // 一圈矿车道
      const r = 4, turn = { f: s.dir('f'), b: s.dir('b'), l: s.dir('l'), r: s.dir('r') };
      const flat = (d: Horizontal) => (d === 'north' || d === 'south' ? 'north_south' : 'east_west');
      const corner = (a: Horizontal, c: Horizontal) => (a === 'north' || a === 'south' ? `${a}_${c}` : `${c}_${a}`);
      for (let i = -r; i <= r; i++) for (const side of [-1, 1] as const) {
        if (Math.abs(i) === r) continue;
        s.put(i, 1, side * r, state('minecraft:rail', { shape: flat(turn.r), waterlogged: false }));
        s.put(side * r, 1, i, state('minecraft:rail', { shape: flat(turn.b), waterlogged: false }));
      }
      s.put(-r, 1, -r, state('minecraft:rail', { shape: corner(turn.b, turn.r), waterlogged: false }));
      s.put(r, 1, -r, state('minecraft:rail', { shape: corner(turn.b, turn.l), waterlogged: false }));
      s.put(-r, 1, r, state('minecraft:rail', { shape: corner(turn.f, turn.r), waterlogged: false }));
      s.put(r, 1, r, state('minecraft:rail', { shape: corner(turn.f, turn.l), waterlogged: false }));
      // 井架：四根柱、三面梯子，架顶一只雕刻南瓜
      for (const u of [-2, 0, 2]) for (let y = 1; y <= 6; y++) s.put(u, y, 6, wood.brownPost);
      for (const u of [-2, 0, 2]) for (let y = 1; y <= 5; y++) s.put(u, y, 5, state('minecraft:ladder', { facing: s.dir('f'), waterlogged: false }));
      for (let u = -3; u <= 3; u++) s.put(u, 7, 6, s.out === 'north' || s.out === 'south' ? wood.brownBeamX : wood.brownBeamZ);
      s.put(0, 8, 6, state('minecraft:carved_pumpkin', { facing: s.dir('f') }));
      each([-3, 3], (u) => s.put(u, 6, 6, state('minecraft:lantern', { hanging: true, waterlogged: false })));
    },
  },
  {
    id: 'overgrown', name: '蔓生', build: (s) => {
      s.floor(5, (u, v, d) => (d > 4.6 ? 'minecraft:mossy_cobblestone' : (Math.abs(u) + Math.abs(v)) % 2 === 1 && d > 1.2 && d < 4.2 ? 'goety:overgrown_roots' : 'minecraft:moss_block'));
      altar(s, 'dark_altar_stone');
      // 藤架：两根歪树干搭一道花拱
      for (const side of [-1, 1] as const) for (let y = 1; y <= 5; y++) s.put(side * (y > 3 ? 3 : 4), y, 4, state('minecraft:jungle_wood', { axis: 'y' }));
      for (let u = -6; u <= 6; u++) for (let v = 3; v <= 5; v++) for (let y = 4; y <= 7; y++) {
        const d = Math.hypot(u / 1.2, (y - 3.2) * 1.25, (v - 4) * 1.4);
        if (d < 3.2 || d > 5.2 || (v === 4 && ((Math.abs(u) === 3 && y > 3 && y < 6) || (Math.abs(u) === 4 && y <= 3)))) continue;
        s.put(u, y, v, hash(u, y, v, 38) < 0.35 ? state('minecraft:flowering_azalea_leaves') : state('minecraft:jungle_leaves'));
      }
      each([[-4, 2], [4, 1], [-4, -1], [4, -2]] as const, ([u, v], i) => s.put(u, 1, v, i % 2 === 0 ? 'minecraft:fern' : 'minecraft:flowering_azalea'));
    },
  },
  {
    id: 'deep', name: '深海', build: (s) => {
      // 下挖一格灌水，花岗岩沿、海晶石柱
      s.floor(4, (_u, _v, d) => (d > 3.5 ? 'minecraft:polished_granite' : d > 2.4 ? 'minecraft:prismarine_bricks' : 'minecraft:water'));
      altar(s, 'dark_altar_prismarine');
      each([[-4, 3], [4, 3], [-4, -3], [4, -3]] as const, ([u, v]) => {
        for (let y = 1; y <= 4; y++) s.put(u, y, v, y === 3 ? 'minecraft:sea_lantern' : y === 4 ? 'minecraft:prismarine_wall' : 'minecraft:prismarine');
      });
      for (let u = -3; u <= 3; u++) s.put(u, 1, 5, Math.abs(u) === 3 ? 'minecraft:granite' : slab('minecraft:prismarine_brick_slab'));
      each([[-2, 4, 'tube_coral_block'], [2, 4, 'fire_coral_block'], [-3, 4, 'brain_coral_block'], [3, 4, 'horn_coral_block']] as const, ([u, v, c]) => s.put(u, 1, v, `minecraft:${c}`));
    },
  },
  {
    id: 'storm', name: '风暴', build: (s) => {
      skyFloor(s, 'goety:highrock_bricks');
      altar(s, 'dark_altar_highrock');
      // 四根铜柱顶避雷针，锁链在柱子之间拉一圈
      const posts = [[-4, -4], [4, -4], [4, 4], [-4, 4]] as const, copper = ['minecraft:copper_block', 'minecraft:exposed_copper', 'minecraft:weathered_copper', 'minecraft:oxidized_copper'];
      each(posts, ([u, v]) => {
        for (let y = 1; y <= 5; y++) s.put(u, y, v, y === 1 ? 'goety:highrock_bricks' : copper[y - 2]!);
        s.put(u, 6, v, state('minecraft:lightning_rod', { facing: 'up', powered: false, waterlogged: false }));
      });
      const across = step[s.dir('r')][0] !== 0 ? 'x' : 'z', deep = across === 'x' ? 'z' : 'x';
      for (let i = -3; i <= 3; i++) {
        for (const v of [-4, 4]) s.put(i, 5, v, state('minecraft:chain', { axis: across, waterlogged: false }));
        for (const u of [-4, 4]) s.put(u, 5, i, state('minecraft:chain', { axis: deep, waterlogged: false }));
      }
    },
  },
  {
    id: 'sky', name: '天空', build: (s) => {
      skyFloor(s, 'goety:marble');
      altar(s, 'dark_altar_marble');
      // 白石圆亭：六根大理石柱、玉瓦环
      const ring = [[-4, 1], [-3, 4], [0, 5], [3, 4], [4, 1]] as const;
      each(ring, ([u, v]) => { for (let y = 1; y <= 5; y++) s.put(u, y, v, y === 5 ? 'goety:indented_gold' : state('minecraft:quartz_pillar', { axis: 'y' })); });
      for (let v = 0; v <= 6; v++) for (let u = -5; u <= 5; u++) {
        const d = Math.hypot(u, v - 0.6);
        if (d > 3.7 && d < 5.4) s.put(u, 6, v, d > 4.7 ? slab('goety:marble_slab') : 'goety:jade_tiles');
      }
    },
  },
  {
    id: 'frost', name: '冰霜', build: (s) => {
      s.floor(4, (u, v, d) => (d > 3.6 ? 'minecraft:snow_block' : hash(u, 5, v, 39) < 0.3 ? 'minecraft:blue_ice' : 'minecraft:packed_ice'));
      altar(s, 'dark_altar_marble');
      // 冰锥
      each([[-4, 4, 6], [-2, 5, 4], [1, 5, 7], [3, 5, 5], [5, 3, 4]] as const, ([u, v, h]) => {
        for (let y = 1; y <= h; y++) {
          s.put(u, y, v, y > h - 2 ? 'minecraft:blue_ice' : 'minecraft:packed_ice');
          if (y < h - 2) for (const [du, dv] of [[1, 0], [0, 1]] as const) s.put(u + du, y, v + dv, y === h - 3 ? 'minecraft:snow_block' : 'minecraft:packed_ice', true);
        }
      });
      each([[-4, -2], [4, -2], [-4, 1], [4, 1]] as const, ([u, v]) => {
        s.put(u, 1, v, 'minecraft:snow_block');
        s.put(u, 2, v, state('goety:freezing_lamp', { lit: true }));
      });
    },
  },
];
/** 天空、风暴两种共用的地面：大理石八、玉瓦十六、刻金块四，照黑书的数铺 */
const skyFloor = (s: Site, edge: string) =>
  s.floor(4, (u, v, d) => (d > 3.6 ? edge : Math.abs(u) === 1 && Math.abs(v) === 1 ? 'goety:indented_gold' : d <= 1.1 || (Math.abs(u) + Math.abs(v)) % 2 === 1 ? 'goety:marble' : 'goety:jade_tiles'));

/** 正中：安息仪式。黑曜石和哭泣黑曜石铺成环，四角灵魂火，十二个基座 */
const buildSabbath = (b: Builder) => {
  b.part = '安息祭坛';
  const { x: cx, z: cz } = altarCourt, y = ground + 1;
  for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > 8.4) continue;
    b.put(cx + dx, ground, cz + dz, 'goety:shade_stone_bricks', 'solid', true);
    if (d > 6.4) {
      if (d < 7.6) b.put(cx + dx, y, cz + dz, slab('goety:shade_tiles_slab'));
      continue;
    }
    const star = Math.abs(Math.sin(Math.atan2(dz, dx) * 3)) > 0.93;
    b.put(cx + dx, y, cz + dz, d < 1.6 ? 'minecraft:obsidian' : d > 5.4 ? 'minecraft:obsidian' : star ? 'minecraft:crying_obsidian' : d > 3.5 && d < 4.5 ? 'minecraft:gilded_blackstone' : 'minecraft:polished_blackstone');
  }
  b.put(cx, y, cz, 'goety:cursed_cage', 'solid', true);
  b.put(cx, y + 1, cz, state('goety:dark_altar', { lit: true }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, px = cx + Math.round(Math.cos(a) * 4), pz = cz + Math.round(Math.sin(a) * 4);
    b.put(px, y + 1, pz, 'goety:pedestal', 'solid', true);
  }
  // 四角：灵魂土上点灵魂火，再外面四根高柱，柱间垂锁链
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    b.put(cx + sx * 5, y, cz + sz * 5, 'minecraft:soul_soil', 'solid', true);
    b.put(cx + sx * 5, y + 1, cz + sz * 5, 'minecraft:soul_fire');
    const px = cx + sx * 7, pz = cz + sz * 7;
    for (let v = ground; v <= y + 7; v++) b.put(px, v, pz, v === y + 7 || v < y + 1 ? 'goety:shade_tiles' : state('goety:shade_pillar', { axis: 'y' }), 'solid', true);
    b.put(px, y + 8, pz, state('goety:shade_soul_brazier', { lit: true, waterlogged: false }));
    for (const [ddx, ddz] of [[-sx, 0], [0, -sz]] as const) {
      b.put(px + ddx, y + 6, pz + ddz, state('goety:shade_tiles_stairs', { facing: ddx ? (sx > 0 ? 'east' : 'west') : sz > 0 ? 'south' : 'north', half: 'top' }));
      b.put(px + ddx, y + 5, pz + ddz, state('minecraft:soul_lantern', { hanging: true, waterlogged: false }));
    }
  }
};

/** 十二座祭坛的位置和名字，正中那座排第一（测试照它数方块） */
export const altarSites: { id: string; name: string; x: number; y: number; z: number }[] = [
  { id: 'sabbath', name: '安息', x: altarCourt.x, y: ground + 2, z: altarCourt.z },
  ...plans.map((p, i) => {
    // 从南门右手边起，每三十度一座，绕到南门左手边
    const a = ((i + 1) * 30 * Math.PI) / 180;
    return { id: p.id, name: p.name, x: altarCourt.x + Math.round(Math.sin(a) * 18.5), y: ground + 1, z: altarCourt.z + Math.round(Math.cos(a) * 18.5) };
  }),
];
const outwardOf = (x: number, z: number): Horizontal => {
  const dx = x - altarCourt.x, dz = z - altarCourt.z;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north';
};

const buildPlaza = (b: Builder) => {
  b.part = '祭坛庭';
  const { x: cx, z: cz, r } = altarCourt;
  for (let z = cz - r - 2; z <= cz + r + 2; z++) for (let x = cx - r - 2; x <= cx + r + 2; x++) {
    const d = Math.hypot(x - cx, z - cz), h = hash(x, 0, z, 91);
    if (d > r + 0.5) continue;
    const s = d > r - 0.6 ? 'goety:shade_tiles' : d > 9 && d < 10.2 ? 'goety:shade_tiles' : h < 0.1 ? 'minecraft:cracked_deepslate_bricks' : h < 0.16 ? 'minecraft:mossy_cobblestone' : h < 0.5 ? 'minecraft:deepslate_bricks' : 'minecraft:polished_deepslate';
    b.put(x, ground, z, s, 'ground');
  }
  // 从本殿背后上来的石阶：两边灵魂石灯笼，三道黑鸟居
  b.part = '祭坛石阶';
  for (let z = cz + r + 1; z <= -37; z++) {
    const y = groundAt(cx, z), next = groundAt(cx, z - 1);
    for (let dx = -3; dx <= 3; dx++) {
      for (let v = y + 1; v <= y + 6; v++) b.put(cx + dx, v, z, '', 'solid', true);
      b.put(cx + dx, y, z, Math.abs(dx) === 3 ? 'goety:shade_tiles' : hash(dx, 0, z, 92) < 0.3 ? 'minecraft:cracked_deepslate_bricks' : 'minecraft:deepslate_bricks', 'solid', true);
      if (next > y) b.put(cx + dx, y + 1, z, Math.abs(dx) === 3 ? 'goety:shade_tiles' : state('minecraft:deepslate_brick_stairs', { facing: 'north', half: 'bottom' }));
    }
  }
  const dark = (z: number, half: number, height: number) => {
    const y = groundAt(cx, z) + 1, beam = wood.blackBeamX;
    for (const s of [-1, 1] as const) for (let v = y; v < y + height; v++) b.put(cx + s * half, v, z, v === y ? wall.gold : wood.blackPost, 'solid', true);
    for (let u = -half - 1; u <= half + 1; u++) b.put(cx + u, y + height - 3, z, beam, 'solid', true);
    for (let u = -half - 2; u <= half + 2; u++) {
      b.put(cx + u, y + height, z, beam, 'solid', true);
      b.put(cx + u, y + height + 1, z, slab(wood.redSlab), 'solid', true);
    }
    b.put(cx, y + height - 2, z, wall.gold, 'solid', true);
    b.put(cx, y + height - 1, z, beam, 'solid', true);
  };
  dark(-40, 4, 8);
  dark(cz + r, 4, 9);
  for (const z of [-42, -46]) for (const dx of [-5, 5]) stoneLantern(b, cx + dx, groundAt(cx + dx, z) + 1, z, true);
};

export const buildAltars = (b: Builder) => {
  buildPlaza(b);
  buildSabbath(b);
  plans.forEach((p, i) => {
    const at = altarSites[i + 1]!;
    b.part = `${p.name}祭坛`;
    p.build(siteAt(b, at.x, at.z, outwardOf(at.x, at.z)));
  });
};

// ---------- 仪式条件（黑书原文），给测试用 ----------

const count = (b: Builder, at: { x: number; y: number; z: number }, ok: (id: string, s: string) => boolean) => {
  let n = 0;
  b.each([at.x - 8, at.y - 8, at.z - 8, at.x + 8, at.y + 8, at.z + 8], (x, y, z) => {
    const s = b.get(x, y, z);
    if (s && ok(idOf(s), s)) n++;
  });
  return n;
};
const rules: Record<string, readonly (readonly [string, number, (id: string, s: string) => boolean])[]> = {
  sabbath: [['哭泣黑曜石', 8, (id) => id === 'minecraft:crying_obsidian'], ['黑曜石', 16, (id) => id === 'minecraft:obsidian'], ['灵魂火', 4, (id) => id === 'minecraft:soul_fire']],
  necroturgy: [['非木半砖', 16, (id) => id.endsWith('_slab') && !/spruce|oak|vermilion|lacquer/.test(id)], ['幽匿块或墓土', 16, (id) => id === 'minecraft:sculk' || id === 'goety:grave_soil'], ['种了花的花盆', 8, (id) => id.startsWith('minecraft:potted_')]],
  forge: [['装满岩浆的炼药锅', 1, (id) => id === 'minecraft:lava_cauldron'], ['熔炉或高炉', 2, (id) => /:(blast_)?furnace$/.test(id)], ['铁砧', 1, (id) => /^minecraft:.*anvil$/.test(id)]],
  geoturgy: [['锻造台', 1, (id) => id === 'minecraft:smithing_table'], ['紫水晶块', 8, (id) => id === 'minecraft:amethyst_block'], ['深板岩', 16, (id) => /deepslate/.test(id)]],
  magic: [['书架', 16, (id) => id.endsWith('bookshelf')], ['附魔台', 1, (id) => id === 'minecraft:enchanting_table'], ['放了书的讲台', 1, (_id, s) => /^minecraft:lectern.*has_book=true/.test(s)]],
  divination: [['水晶球', 1, (id) => id.endsWith('crystal_ball')], ['点着的蜡烛', 16, (_id, s) => /candle\[.*lit=true/.test(s)], ['骷髅头', 1, (id) => id === 'jiuhu_base:skeleton_skull']],
  animation: [['梯子', 15, (id) => id === 'minecraft:ladder'], ['铁轨', 15, (id) => id === 'minecraft:rail'], ['雕刻南瓜', 1, (id) => id === 'minecraft:carved_pumpkin']],
  overgrown: [['树叶', 32, (id) => id.endsWith('_leaves')], ['蔓生根', 16, (id) => id === 'goety:overgrown_roots'], ['苔石', 16, (id) => /moss/.test(id)]],
  deep: [['海晶灯', 4, (id) => id === 'minecraft:sea_lantern'], ['海晶石', 16, (id) => /prismarine/.test(id) && !id.startsWith('goety:')], ['花岗岩', 16, (id) => /granite/.test(id)]],
  sky: [['大理石', 8, (id) => id === 'goety:marble'], ['玉瓦', 16, (id) => id === 'goety:jade_tiles'], ['刻金块', 4, (id) => id === 'goety:indented_gold']],
  frost: [['冰', 16, (id) => /ice$/.test(id)], ['雪块', 8, (id) => id === 'minecraft:snow_block'], ['冰冻灯', 4, (id) => id === 'goety:freezing_lamp']],
};
rules.storm = [...rules.sky!, ['避雷针', 4, (id) => id === 'minecraft:lightning_rod'], ['锁链', 20, (id) => id === 'minecraft:chain'], ['铜块', 12, (id) => /copper/.test(id) && !/shingle|slab/.test(id)]];

/** 每座祭坛的条件够不够：返回缺什么 */
export const checkRituals = (b: Builder) => {
  const problems: string[] = [];
  for (const at of altarSites) {
    if (!idOf(b.get(at.x, at.y, at.z)).startsWith('goety:dark_altar')) problems.push(`${at.name}：(${at.x}, ${at.y}, ${at.z}) 没有黑暗祭坛`);
    if (idOf(b.get(at.x, at.y - 1, at.z)) !== 'goety:cursed_cage') problems.push(`${at.name}：祭坛底下没有诅咒之笼`);
    for (const [what, need, ok] of rules[at.id]!) {
      const n = count(b, at, ok);
      if (n < need) problems.push(`${at.name}：${what} 要 ${need}，八格内只有 ${n}`);
    }
  }
  return problems;
};
