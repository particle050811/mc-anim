// 基地的总平面：各层地面高、各处占哪块地。坐标照游戏（x 东、y 上、z 南），正中轴是 x = 0，正面朝南对着湖。
// 从南往北、从低往高：湖里的大鸟居 → 岸边 → 机房正门前的石坪 → 山崖里的机房（玻璃幕墙朝南）→ 崖顶庭院（方尖碑、舞台、本殿）→ 后山的祭坛庭。

/** 一块地的四至，两头都算在内。写成 number，不收成字面量，免得拿循环变量跟它比时类型检查报「不可能相等」 */
export type Plot = Readonly<{ x0: number; x1: number; z0: number; z1: number }>;

export const bounds = { min: [-96, -12, -130], max: [96, 92, 100] } as const;

/** 各层地面方块的 y（人站在它上面一格） */
export const level = { lake: 0, plaza: 5, court: 21, altar: 29 } as const;

/** 机房里能走的空间（不含墙）：地板方块在 y = floor，天花在 y = ceiling */
export const hallBox = { x0: -23, x1: 23, z0: -27, z1: 5, floor: 5, ceiling: 20, mezzanine: 12 } as const;
/** 玻璃幕墙在这一列 */
export const facadeZ = 6;

/** 清水舞台：从崖顶挑出去 */
export const stage: Plot = { x0: -14, x1: 14, z0: 6, z1: 17 };
/** 尖啸方尖碑：四层高头骨的底座 9×9，正中在这里 */
export const obelisk = { x: 0, z: -4 } as const;
/** 本殿的墙身（不含檐和回廊） */
export const mainHall: Plot = { x0: -9, x1: 9, z0: -35, z1: -22 };
export const pagoda = { x: 28, z: -28 } as const;
export const residence: Plot = { x0: -34, x1: -18, z0: -35, z1: -23 };
export const forge: Plot = { x0: 16, x1: 27, z0: -15, z1: -7 };
export const greenhouse: Plot = { x0: -34, x1: -24, z0: -15, z1: -4 };
/** 土藏：门对着千本鸟居的石阶，西边和锻冶场的檐隔开两格 */
export const storehouse: Plot = { x0: 32, x1: 38, z0: -15, z1: -8 };
/** 千本鸟居的石阶：从石坪东头上到崖顶 */
export const toriiStairs = { x: 35, bottomZ: 21, topZ: -3 } as const;
/** 祭坛庭：圆坛中心和半径 */
export const altarCourt = { x: 0, z: -71, r: 24 } as const;
export const cabin: Plot & { readonly y: number } = { x0: 48, x1: 56, z0: 15, z1: 21, y: 2 };
export const mill: Plot & { readonly y: number } = { x0: -40, x1: -33, z0: 15, z1: 22, y: 2 };
/** 夹层上太阳能中子活化器的头顶：从机房顶到庭院开一方天窗 */
export const skylight = { x: -10, z: 1 } as const;
/** 湖里的大鸟居 */
export const lakeTorii = { x: 0, z: 50 } as const;
