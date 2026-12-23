// 看穿那一镜的地下（纯数据）：镜头从她脚边扎进基岩，穿过一口参差的竖井，掉进一个大洞。洞底是岩浆湖，湖心立着一根石柱，藏着的黑曜石柱就在柱头上，紫线从那儿一直连到地面。
// 只在镜头进了地面以下才画，那时候地面上的场地整个不画，所以这里连顶上的基岩一起搭。游戏坐标（x 东、y 上、z 南），和 战场.ts 同一套。
import { Builder, fractal, hash, noise } from '../../地点/基地/搭建.ts';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';

const min: readonly [number, number, number] = [28, -34, 104], max: readonly [number, number, number] = [78, groundY, 154];
/** 岩浆面（顶面高度） */
export const lavaY = -19;
const cx = pillar.x, cz = pillar.z;
/** 井口（格）：包住镜头和紫线 */
const well = { x0: 50, x1: 54, z0: 128, z1: 132 };

const rock = (x: number, y: number, z: number) => {
  const vein = noise(x * 1.1 + y * 0.8, z - y * 1.4, 7, 181), r = hash(x, y, z, 182);
  if (vein > 0.44) return r < 0.06 ? 'minecraft:gilded_blackstone' : 'minecraft:blackstone';
  if (vein < -0.52) return 'minecraft:basalt';
  return r < 0.02 ? 'minecraft:nether_quartz_ore' : r > 0.988 ? 'minecraft:nether_gold_ore' : 'minecraft:netherrack';
};
/** 洞壁离洞心多远（1 是壁）：上面收成一个喉，底下敞开 */
const hollow = (x: number, y: number, z: number) => {
  const h = (y + 9) / 11, r = 17 * Math.sqrt(Math.max(0.02, 1 - Math.max(0, h) ** 2)), wide = y < -9 ? 17 + (y + 9) * 0.25 : r;
  const rough = 2.6 * fractal(x + y * 0.7, z - y * 0.6, 9, 183) + 1.1 * noise(x - y, z + y, 3, 184);
  return (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) + rough) / wide;
};
/** 湖心那根石柱：顶上平，往下越来越粗 */
const spire = (x: number, y: number, z: number) => {
  const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), depth = pillar.y - 1 - y;
  return depth >= 0 && d < 1.45 + depth * 0.13 + 0.8 * noise(x * 1.3 + y, z * 1.3 - y, 3, 185);
};

export const buildUnderground = (): Builder => {
  const b = new Builder(min, max);
  for (let y = min[1]; y < max[1]; y++)
    for (let z = min[2]; z < max[2]; z++)
      for (let x = min[0]; x < max[0]; x++) {
        const depth = groundY - 1 - y, bed = depth < 5 && (depth === 0 || hash(x, y, z, 80) < 1 - depth * 0.2);
        const inWell = x >= well.x0 && x < well.x1 && z >= well.z0 && z < well.z1 && y > -6;
        // 井壁参差：每层缩进来一点，刷过去有层次；紫线那一格让开
        const jut = inWell && (x === well.x0 || x === well.x1 - 1 || z === well.z0 || z === well.z1 - 1) && hash(x, y, z, 91) < 0.4 && !(Math.abs(x + 0.5 - cx) < 1 && Math.abs(z + 0.5 - cz) < 1);
        if (spire(x, y, z)) {
          const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), top = y === pillar.y - 1, r = hash(x, y, z, 186);
          b.put(x, y, z, top ? (d < 1.1 ? 'minecraft:crying_obsidian' : 'minecraft:obsidian') : r < 0.1 ? 'minecraft:crying_obsidian' : r < 0.42 ? 'minecraft:obsidian' : 'minecraft:blackstone', 'ground');
          continue;
        }
        if ((inWell && !jut) || (y < 1 && hollow(x, y, z) < 1)) {
          if (y < lavaY) b.put(x, y, z, 'minecraft:lava', 'ground');
          continue;
        }
        b.put(x, y, z, bed ? 'minecraft:bedrock' : y <= lavaY + 1 && hash(x, y, z, 187) < 0.3 ? 'minecraft:magma_block' : rock(x, y, z), 'ground');
      }
  // 洞顶垂下来的石锥，几根尖上挂着萤石
  for (let i = 0; i < 70; i++) {
    const a = hash(i, 1, 0, 188) * Math.PI * 2, r = 4.5 + hash(i, 2, 0, 188) * 11, x = Math.floor(cx + Math.cos(a) * r), z = Math.floor(cz + Math.sin(a) * r);
    let y = 1;
    while (y > -14 && b.get(x, y, z)) y--;
    const long = 1 + Math.floor(hash(i, 3, 0, 188) * 5), tip = hash(i, 4, 0, 188);
    for (let k = 0; k < long; k++) {
      b.put(x, y - k, z, k === long - 1 && tip < 0.16 ? 'minecraft:glowstone' : tip < 0.5 ? 'minecraft:basalt' : 'minecraft:blackstone', 'ground');
      if (k < long - 2) b.put(x + (tip < 0.5 ? 1 : -1), y - k, z, 'minecraft:netherrack', 'ground');
    }
  }
  b.finish();
  return b;
};
