// 古城借刀用到的地点（游戏坐标从片场 片场-古城4x幽匿 导出的方块里量的，见 剧本.md「地点」；场景坐标用 G4 换）。纯数。
// 尖啸体、感测体、箱子的方块位置是实有的方块（片场里剧情补过的几格也在网格里）。
import { G4 } from '../../../地点/古城4x/古城4x坐标.ts';
import type { BlockPos } from '../../../地点/古城4x/布局/换算.ts';

/** 方块格 → 底面中心（场景） */
export const cellFloor = ([x, y, z]: BlockPos) => G4(x + 0.5, y, z + 0.5);
/** 方块格 → 中心（场景） */
export const cellMid = ([x, y, z]: BlockPos) => G4(x + 0.5, y + 0.5, z + 0.5);

export const spots = {
  // 西边兵营 #210：箱子靠东墙，屋里地面方块 y −48（脚底 −47）；屋子中间一排尖啸体、感测体
  barracks: {
    chest: [-1087, -47, 195] as BlockPos,
    chestId: 210,
    sensor: [-1092, -47, 191] as BlockPos,
    shrieker: [-1091, -47, 191] as BlockPos,
    floorFeetY: -47,
  },
  // 城心东院竖井底（6-举锤砸穿 落点就在这一列），旁边感测体 (−707, −50, 239)、(−708, −50, 237)，尖啸体 (−708, −50, 228)
  shaft: {
    column: [-710, 240] as [number, number],
    floorFeetY: -50,
    sensor: [-708, -50, 237] as BlockPos,
    shrieker: [-708, -50, 228] as BlockPos,
  },
  portalBeam: [-720, -34, 235] as BlockPos, // 传送门框底梁，黄叛射风矢的脚底格
  // 场子
  arena: {
    bounds: [-907, 214, -842, 246] as [number, number, number, number],
    floorFeetY: -51, // 地面方块 y −52（第二版各段的站位、交接.ts 都是 −51）
    northWallTopFeetY: -45,
    thirdShrieker: [-855, -51, 227] as BlockPos,
    thirdSensor: [-850, -51, 226] as BlockPos,
    fourthShrieker: [-869, -51, 218] as BlockPos,
    fourthSensor: [-868, -51, 218] as BlockPos,
    wardenEmerge: G4(-873.5, -51, 217.5),
  },
  // #240：保护古卷
  tomeChest: { chest: [-953, -50, 228] as BlockPos, chestId: 240, shrieker: [-955, -50, 226] as BlockPos, sensor: [-956, -47, 229] as BlockPos },
};
