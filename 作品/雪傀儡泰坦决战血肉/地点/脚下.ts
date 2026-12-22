// 舞台脚下多高、踩着什么：生物、脚印按它落在地形顶面上。i、j 是舞台坐标的整格，高度返回比舞台原点高多少米。
// 表由 anim world ground 从「雪谷血肉」包里读出来（高度.生成.ts），改了选点或换了包版本要重出。表外的格子取表边上最近的一格。
import { clamp } from '@engine/core/数学.ts';
import { onStage } from '../演出/舞台.ts';
import { groundPalette, groundTables } from './高度.生成.ts';
import { stages } from './选点.ts';

type StageName = keyof typeof stages;
type Table = { x: number; y: number; z: number; rows: readonly string[]; blocks: readonly string[] };
const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** 舞台格 → 表里第几行第几格。先取格子中心再转，朝哪边都落在同一格里 */
const cellAt = (name: StageName, table: Table, i: number, j: number) => {
  const [x, y] = onStage(stages[name], [i + 0.5, j + 0.5, 0]);
  const row = clamp(Math.floor(y) - table.y, 0, table.rows.length - 1);
  return { row, col: clamp(Math.floor(x) - table.x, 0, table.rows[row]!.length / 2 - 1) };
};

export const groundUnder = (name: StageName) => {
  const table: Table = groundTables[name], base = stages[name].at[2];
  return (i: number, j: number): number => {
    const { row, col } = cellAt(name, table, Math.floor(i), Math.floor(j));
    return parseInt(table.rows[row]!.slice(col * 2, col * 2 + 2), 36) + table.z - base;
  };
};

/** 抹平的地面：周围 reach 米按远近加权平均，随位置连续变。雪浪这种十几米的大块贴地走时用它，只看脚下一格的话，路过一条窄缝整道浪就沉下去几帧 */
export const softGround = (ground: (i: number, j: number) => number, reach = 8) => (x: number, y: number): number => {
  let sum = 0, weight = 0;
  for (let j = Math.ceil((y - reach) / 2) * 2; j <= y + reach; j += 2) for (let i = Math.ceil((x - reach) / 2) * 2; i <= x + reach; i += 2) {
    const w = Math.max(0, 1 - ((i - x) ** 2 + (j - y) ** 2) / reach ** 2) ** 2;
    sum += w * ground(i, j);
    weight += w;
  }
  return sum / weight;
};

/** 那一格踩着的方块和盖在上面的薄层（薄雪、脉络），没有薄层是 minecraft:air */
export const blockUnder = (name: StageName) => {
  const table: Table = groundTables[name];
  return (i: number, j: number) => {
    const { row, col } = cellAt(name, table, Math.floor(i), Math.floor(j));
    const [ground, cover] = [0, 1].map((k) => groundPalette[digits.indexOf(table.blocks[row]![col * 2 + k]!)]!);
    return { ground: ground!, cover: cover! };
  };
};
