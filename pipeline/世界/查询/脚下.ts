// 舞台脚下的高度表：从烘好的地形包读每个舞台周围一块地的整数顶面，写成纯模块给生物落脚用（anim world ground）。
// 顶面 = 最高那格挡路方块的顶，不算脉络、花草、薄雪、树叶树干；半砖、楼梯按整格算，薄雪这类盖在上面的另记一层。
import type { BlockSource } from './源.ts';

export type StageSpot = { at: readonly [number, number, number]; heading: number };
export type StageArea = readonly [number, number, number, number];
export type GroundTable = { x: number; y: number; z: number; rows: string[]; blocks: string[] };

/** 没单独写的舞台盖这么大：48×48 格，往里侧多盖一些（敌人都在主角前方），舞台坐标 [x0, y0, x1, y1] */
export const defaultArea: StageArea = [-24, -10, 24, 38];
const bare = (s: string) => s.replace(/\[.*/, '');
const thin = /^minecraft:(snow|grass|tall_grass|fern|large_fern|dead_bush|vine|glow_lichen|.*_leaves|.*_log)$|^biomancy:(malignant_flesh_veins|primal_bloom|acid_fluid_block)$|^minecraft:water$/;
const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** 舞台上的一块矩形转到场景里，取整格的外接范围 [x0, y0, x1, y1)。斜着的舞台会多盖出四个角 */
export const sceneArea = ({ at, heading }: StageSpot, [x0, y0, x1, y1]: StageArea): [number, number, number, number] => {
  const a = (heading * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)];
  const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [at[0] + x! * c - y! * s, at[1] + x! * s + y! * c] as const);
  const span = (k: 0 | 1) => [Math.floor(Math.min(...corners.map((p) => p[k])) + 1e-6), Math.ceil(Math.max(...corners.map((p) => p[k])) - 1e-6)] as const;
  const [[left, right], [near, far]] = [span(0), span(1)];
  return [left, near, right, far];
};

/** 一个舞台周围的脚下，场景坐标对齐整格。rows[j] 是场景 y = y + j 那一行，每格两位三十六进制的高度（减 z） */
export const groundTable = (source: BlockSource, origin: readonly [number, number, number], stage: StageSpot, palette: string[], area = defaultArea): GroundTable => {
  const [x0, y0, x1, y1] = sceneArea(stage, area), z0 = Math.floor(stage.at[2]) - 200;
  const id = (name: string) => {
    let k = palette.indexOf(name);
    if (k < 0) k = palette.push(name) - 1;
    if (k >= digits.length) throw new Error(`脚下的方块超过 ${digits.length} 种`);
    return digits[k]!;
  };
  const rows: string[] = [], blocks: string[] = [];
  for (let j = 0; j < y1 - y0; j++) {
    let row = '', names = '';
    for (let i = 0; i < x1 - x0; i++) {
      const gx = x0 + i + origin[0], gz = origin[2] - 1 - (y0 + j);
      const column = source.列(gx, gz);
      if (!column) throw new Error(`(${gx}, ${gz}) 没有地形`);
      let cover = 'minecraft:air', ground: { top: number; name: string } | null = null;
      for (const s of column.segment) {
        const name = bare(s.state ?? 'minecraft:stone');
        if (name === 'minecraft:air') continue;
        if (!thin.test(name)) {
          ground = { top: s.topY + 1 - origin[1], name };
          break;
        }
        cover = /_leaves$|_log$/.test(name) ? 'minecraft:air' : name;
      }
      if (!ground) throw new Error(`(${gx}, ${gz}) 没有实心面`);
      row += Math.min(1295, Math.max(0, ground.top - z0)).toString(36).padStart(2, '0');
      names += id(ground.name) + id(cover);
    }
    rows.push(row);
    blocks.push(names);
  }
  return { x: x0, y: y0, z: z0, rows, blocks };
};

export const groundModule = (command: string, tables: Record<string, GroundTable>, palette: readonly string[]) => `// 由 ${command} 生成，不手改。每个舞台周围的脚下，读法见 脚下.ts。
export const groundPalette: readonly string[] = ${JSON.stringify(palette)};
/** 场景坐标：第 j 行第 i 格是 [x + i, y + j]，rows 两位三十六进制 + z = 顶面高；blocks 每格两个字，前一个是踩着的方块、后一个是盖在上面的薄层 */
export const groundTables = {
${Object.entries(tables).map(([name, t]) => `  ${name}: {\n    x: ${t.x}, y: ${t.y}, z: ${t.z},\n    rows: [\n${t.rows.map((r) => `      '${r}',`).join('\n')}\n    ],\n    blocks: [\n${t.blocks.map((r) => `      '${r}',`).join('\n')}\n    ],\n  },`).join('\n')}
} as const;
`;
