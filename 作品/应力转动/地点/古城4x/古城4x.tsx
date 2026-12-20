// 古城4x（放大 4 倍的远古城市）：第 6 章第 4 场、第 7 章的场景（镜头换场景时照这里，老的 古城.tsx 逐步淘汰）。
// 用户 10-13 要求古城改 4x（原来太小发展不开，还要把人拉到城外射箭）：建筑是原版尺寸、原版模板，城的布局铺大到约 4 倍宽（拼图多拼几层、半径放大），不是把方块放大。
// 和老五块一样由取材 mod 的 mesh 动作导出（游戏渲染器实际画的面，含箱子等方块实体），1 = 一格。古城4x-*.网格.* 都不要手改。
// 城底下铺成深暗之域（取材mod 的 FillBiome，用户要有幽匿地形），片场里补了 4 格剧情用的感测体/尖啸体（../../镜头/古城4x布局.ts 的 `storyPatchBlocks`）。无幽匿的第一版网格在 归档/参考模型库/古城4x-无幽匿-1013/。
//
// 取的是新世界 古城放大幽匿-20260930（game/取材服务端/，种子 20260930 同老片场，只多挂数据包 取材mod/数据包/古城放大4倍），/locate 仍是 (-720, ~, 240)，起点、城心件（传送门）、中心大院和老城一样，城心没挪。
//   拼图参数：size 40（原版 7）、max_distance_from_center 440（原版 116）；mod 的 `mcai.BigJigsaw` 放开原版 8 区块上限（四处，见 sourcing/mod/MANUAL.md「古城放大 4 倍」），引用半径 34 区块。
//   结构 1311 件（老城 74 件，其中 56 件原样还在：城心、中心大院、6-4-1 箱子屋 B、6-4-3 石屋 C），范围 x -1162～-294、z -200～676，地面仍是 y -51 层（顶面 y -50）。离线拼城核对见 取材mod/测试/古城测试.sh。
//   新世界多了夸克的世界生成：结构里的箱子被换成 quark:ancient_chest（401 个），城外天然洞里有夸克的萤光蘑菇、刚玉、石灰岩、碧玉。城上面的地表和老片场一样（竖井那列地表在 y 134）。
//
// 分块：游戏 x、z 按 128 格切成 7×7 格，中间那格「中」的中心是城心 (-720, 240)：x 边界 -1168 + 128k、z 边界 -208 + 128k。
//   块名按离「中」几格写：「西2北1」= 往西两格、往北一格。有城的 42 格各导一块，一件都碰不到的 7 格不导，只有西3北1 例外（导出网格.py 的 无件也导：6-4-2、6-4-3a/b/c、6-4-5 往西北看得到它南沿那堵洞壁，没导会露出平的底色）。
//   高度 y -60 到这格「从城地面往上连着的空气」最高处 + 2（至少 4）；大多数块到 y 4，有天然高洞厅的十来块到 y 5～42。各块范围见 工具/游戏取材/古城4x/分块.json。
//   另有两块补洞的（导出网格.py 的 补块）：中顶（中 那格洞顶上的一个高洞）、西4（城的洞在 西3 西边伸出格外的一截），镜头看得到、没导会露底。
//   画哪些块：画布按视锥挑（`tilesInView`，视距 512 格），没画的块不取 .bin。
// 导出命令（要先开游戏：取材mod 下 ./mcai game copyworld name=片场-古城4x幽匿 from=古城放大幽匿-20260930，./mcai game start world=片场-古城4x幽匿）：
//   python3 工具/游戏取材/古城4x/导出网格.py [块名 ...]（参考模型库 下）—— 每块一条
//   ./mcai batch "cam pos=<格心x>,<顶+6>,<格心z> pitch=90 yaw=180 dim=minecraft:overworld" \
//     "mesh from=<x0>,-60,<z0> to=<x1>,<顶>,<z1> origin=-720,-50,240 out=../参考模型库/src/模型/场景/古城4x-<块名>.网格 mark=minecraft:chest,quark:ancient_chest,minecraft:sculk_shrieker,minecraft:sculk_sensor,minecraft:reinforced_deepslate"
//   俯视总览、选址量测的脚本在 工具/游戏取材/古城4x/。
//
// 坐标：原点和老五块一样 = 游戏 (-720, -50, 240)，和 古城.tsx 的 `G`、`toGame` 同一套：场景 (x, y, z) = (游戏 x + 720, 240 - 游戏 z, 游戏 y + 50)，Z 朝上、北 = +Y；方块边界落在整数上，中心 .5。
// 夜视光照同老城（古城.tsx 的 `GuchengLight`）；雾照游戏最大视距，见 `FOG_4X`。
import React, { useRef } from 'react';
import * as THREE from 'three';
import { BlockMesh, type BlockMeshInfo, type TimedHideGroup, fromGame } from '@engine/voxel/方块网格.tsx';
import { dedupeTimedHideGroups } from '@engine/voxel/方块网格补面.ts';
import type { V3 } from '@engine/model/parts.tsx';
import { VIEW_DISTANCE, VIEW_FOG } from '@engine/voxel/视距.ts';
import { assetDir } from '@engine/core/资产目录.ts';
import { ORIGIN, GUCHENG4X_LANDMARKS } from './古城4x坐标.ts';

export { G4, toGame4 } from './古城4x坐标.ts';
import ancientCity4xEast1Mesh from 'asset:网格/古城4x/东1/头';
import ancientCity4xEast1North1Mesh from 'asset:网格/古城4x/东1北1/头';
import ancientCity4xEast1North2Mesh from 'asset:网格/古城4x/东1北2/头';
import ancientCity4xEast1North3Mesh from 'asset:网格/古城4x/东1北3/头';
import ancientCity4xEast1South1Mesh from 'asset:网格/古城4x/东1南1/头';
import ancientCity4xEast1South2Mesh from 'asset:网格/古城4x/东1南2/头';
import ancientCity4xEast2Mesh from 'asset:网格/古城4x/东2/头';
import ancientCity4xEast2North1Mesh from 'asset:网格/古城4x/东2北1/头';
import ancientCity4xEast2North2Mesh from 'asset:网格/古城4x/东2北2/头';
import ancientCity4xEast2North3Mesh from 'asset:网格/古城4x/东2北3/头';
import ancientCity4xEast2South1Mesh from 'asset:网格/古城4x/东2南1/头';
import ancientCity4xEast2South2Mesh from 'asset:网格/古城4x/东2南2/头';
import ancientCity4xEast3Mesh from 'asset:网格/古城4x/东3/头';
import ancientCity4xEast3North1Mesh from 'asset:网格/古城4x/东3北1/头';
import ancientCity4xEast3North2Mesh from 'asset:网格/古城4x/东3北2/头';
import ancientCity4xEast3South1Mesh from 'asset:网格/古城4x/东3南1/头';
import ancientCity4xCenterMesh from 'asset:网格/古城4x/中/头';
import ancientCity4xCenterTopMesh from 'asset:网格/古城4x/中顶/头';
import ancientCity4xNorth1Mesh from 'asset:网格/古城4x/北1/头';
import ancientCity4xNorth2Mesh from 'asset:网格/古城4x/北2/头';
import ancientCity4xNorth3Mesh from 'asset:网格/古城4x/北3/头';
import ancientCity4xSouth1Mesh from 'asset:网格/古城4x/南1/头';
import ancientCity4xSouth2Mesh from 'asset:网格/古城4x/南2/头';
import ancientCity4xSouth3Mesh from 'asset:网格/古城4x/南3/头';
import ancientCity4xWest1Mesh from 'asset:网格/古城4x/西1/头';
import ancientCity4xWest1North1Mesh from 'asset:网格/古城4x/西1北1/头';
import ancientCity4xWest1North2Mesh from 'asset:网格/古城4x/西1北2/头';
import ancientCity4xWest1North3Mesh from 'asset:网格/古城4x/西1北3/头';
import ancientCity4xWest1South1Mesh from 'asset:网格/古城4x/西1南1/头';
import ancientCity4xWest1South2Mesh from 'asset:网格/古城4x/西1南2/头';
import ancientCity4xWest1South3Mesh from 'asset:网格/古城4x/西1南3/头';
import ancientCity4xWest2Mesh from 'asset:网格/古城4x/西2/头';
import ancientCity4xWest2North1Mesh from 'asset:网格/古城4x/西2北1/头';
import ancientCity4xWest2North2Mesh from 'asset:网格/古城4x/西2北2/头';
import ancientCity4xWest2North3Mesh from 'asset:网格/古城4x/西2北3/头';
import ancientCity4xWest2South1Mesh from 'asset:网格/古城4x/西2南1/头';
import ancientCity4xWest2South2Mesh from 'asset:网格/古城4x/西2南2/头';
import ancientCity4xWest2South3Mesh from 'asset:网格/古城4x/西2南3/头';
import ancientCity4xWest3HeadJson from 'asset:网格/古城4x/西3/头';
import ancientCity4xWest3North1HeadJson from 'asset:网格/古城4x/西3北1/头';
import ancientCity4xWest3North2HeadJson from 'asset:网格/古城4x/西3北2/头';
import ancientCity4xWest3North3HeadJson from 'asset:网格/古城4x/西3北3/头';
import ancientCity4xWest3South1HeadJson from 'asset:网格/古城4x/西3南1/头';
import ancientCity4xWest3South2HeadJson from 'asset:网格/古城4x/西3南2/头';
import ancientCity4xWest4HeadJson from 'asset:网格/古城4x/西4/头';
import ancientCity4xEast1VertsBin from 'asset:网格/古城4x/东1/顶点';
import ancientCity4xEast1North1VertsBin from 'asset:网格/古城4x/东1北1/顶点';
import ancientCity4xEast1North2VertsBin from 'asset:网格/古城4x/东1北2/顶点';
import ancientCity4xEast1North3VertsBin from 'asset:网格/古城4x/东1北3/顶点';
import ancientCity4xEast1South1VertsBin from 'asset:网格/古城4x/东1南1/顶点';
import ancientCity4xEast1South2VertsBin from 'asset:网格/古城4x/东1南2/顶点';
import ancientCity4xEast2VertsBin from 'asset:网格/古城4x/东2/顶点';
import ancientCity4xEast2North1VertsBin from 'asset:网格/古城4x/东2北1/顶点';
import ancientCity4xEast2North2VertsBin from 'asset:网格/古城4x/东2北2/顶点';
import ancientCity4xEast2North3VertsBin from 'asset:网格/古城4x/东2北3/顶点';
import ancientCity4xEast2South1VertsBin from 'asset:网格/古城4x/东2南1/顶点';
import ancientCity4xEast2South2VertsBin from 'asset:网格/古城4x/东2南2/顶点';
import ancientCity4xEast3VertsBin from 'asset:网格/古城4x/东3/顶点';
import ancientCity4xEast3North1VertsBin from 'asset:网格/古城4x/东3北1/顶点';
import ancientCity4xEast3North2VertsBin from 'asset:网格/古城4x/东3北2/顶点';
import ancientCity4xEast3South1VertsBin from 'asset:网格/古城4x/东3南1/顶点';
import ancientCity4xCenterVertsBin from 'asset:网格/古城4x/中/顶点';
import ancientCity4xCenterTopVertsBin from 'asset:网格/古城4x/中顶/顶点';
import ancientCity4xNorth1VertsBin from 'asset:网格/古城4x/北1/顶点';
import ancientCity4xNorth2VertsBin from 'asset:网格/古城4x/北2/顶点';
import ancientCity4xNorth3VertsBin from 'asset:网格/古城4x/北3/顶点';
import ancientCity4xSouth1VertsBin from 'asset:网格/古城4x/南1/顶点';
import ancientCity4xSouth2VertsBin from 'asset:网格/古城4x/南2/顶点';
import ancientCity4xSouth3VertsBin from 'asset:网格/古城4x/南3/顶点';
import ancientCity4xWest1VertsBin from 'asset:网格/古城4x/西1/顶点';
import ancientCity4xWest1North1VertsBin from 'asset:网格/古城4x/西1北1/顶点';
import ancientCity4xWest1North2VertsBin from 'asset:网格/古城4x/西1北2/顶点';
import ancientCity4xWest1North3VertsBin from 'asset:网格/古城4x/西1北3/顶点';
import ancientCity4xWest1South1VertsBin from 'asset:网格/古城4x/西1南1/顶点';
import ancientCity4xWest1South2VertsBin from 'asset:网格/古城4x/西1南2/顶点';
import ancientCity4xWest1South3VertsBin from 'asset:网格/古城4x/西1南3/顶点';
import ancientCity4xWest2VertsBin from 'asset:网格/古城4x/西2/顶点';
import ancientCity4xWest2North1VertsBin from 'asset:网格/古城4x/西2北1/顶点';
import ancientCity4xWest2North2VertsBin from 'asset:网格/古城4x/西2北2/顶点';
import ancientCity4xWest2North3VertsBin from 'asset:网格/古城4x/西2北3/顶点';
import ancientCity4xWest2South1VertsBin from 'asset:网格/古城4x/西2南1/顶点';
import ancientCity4xWest2South2VertsBin from 'asset:网格/古城4x/西2南2/顶点';
import ancientCity4xWest2South3VertsBin from 'asset:网格/古城4x/西2南3/顶点';
import ancientCity4xWest3VertsBin from 'asset:网格/古城4x/西3/顶点';
import ancientCity4xWest3North1VertsBin from 'asset:网格/古城4x/西3北1/顶点';
import ancientCity4xWest3North2VertsBin from 'asset:网格/古城4x/西3北2/顶点';
import ancientCity4xWest3North3VertsBin from 'asset:网格/古城4x/西3北3/顶点';
import ancientCity4xWest3South1VertsBin from 'asset:网格/古城4x/西3南1/顶点';
import ancientCity4xWest3South2VertsBin from 'asset:网格/古城4x/西3南2/顶点';
import ancientCity4xWest4VertsBin from 'asset:网格/古城4x/西4/顶点';
import ancientCity4xEast1AtlasPng from 'asset:网格/古城4x/东1/图集';
import ancientCity4xEast1North1AtlasPng from 'asset:网格/古城4x/东1北1/图集';
import ancientCity4xEast1North2AtlasPng from 'asset:网格/古城4x/东1北2/图集';
import ancientCity4xEast1North3AtlasPng from 'asset:网格/古城4x/东1北3/图集';
import ancientCity4xEast1South1AtlasPng from 'asset:网格/古城4x/东1南1/图集';
import ancientCity4xEast1South2AtlasPng from 'asset:网格/古城4x/东1南2/图集';
import ancientCity4xEast2AtlasPng from 'asset:网格/古城4x/东2/图集';
import ancientCity4xEast2North1AtlasPng from 'asset:网格/古城4x/东2北1/图集';
import ancientCity4xEast2North2AtlasPng from 'asset:网格/古城4x/东2北2/图集';
import ancientCity4xEast2North3AtlasPng from 'asset:网格/古城4x/东2北3/图集';
import ancientCity4xEast2South1AtlasPng from 'asset:网格/古城4x/东2南1/图集';
import ancientCity4xEast2South2AtlasPng from 'asset:网格/古城4x/东2南2/图集';
import ancientCity4xEast3AtlasPng from 'asset:网格/古城4x/东3/图集';
import ancientCity4xEast3North1AtlasPng from 'asset:网格/古城4x/东3北1/图集';
import ancientCity4xEast3North2AtlasPng from 'asset:网格/古城4x/东3北2/图集';
import ancientCity4xEast3South1AtlasPng from 'asset:网格/古城4x/东3南1/图集';
import ancientCity4xCenterAtlasPng from 'asset:网格/古城4x/中/图集';
import ancientCity4xCenterTopAtlasPng from 'asset:网格/古城4x/中顶/图集';
import ancientCity4xNorth1AtlasPng from 'asset:网格/古城4x/北1/图集';
import ancientCity4xNorth2AtlasPng from 'asset:网格/古城4x/北2/图集';
import ancientCity4xNorth3AtlasPng from 'asset:网格/古城4x/北3/图集';
import ancientCity4xSouth1AtlasPng from 'asset:网格/古城4x/南1/图集';
import ancientCity4xSouth2AtlasPng from 'asset:网格/古城4x/南2/图集';
import ancientCity4xSouth3AtlasPng from 'asset:网格/古城4x/南3/图集';
import ancientCity4xWest1AtlasPng from 'asset:网格/古城4x/西1/图集';
import ancientCity4xWest1North1AtlasPng from 'asset:网格/古城4x/西1北1/图集';
import ancientCity4xWest1North2AtlasPng from 'asset:网格/古城4x/西1北2/图集';
import ancientCity4xWest1North3AtlasPng from 'asset:网格/古城4x/西1北3/图集';
import ancientCity4xWest1South1AtlasPng from 'asset:网格/古城4x/西1南1/图集';
import ancientCity4xWest1South2AtlasPng from 'asset:网格/古城4x/西1南2/图集';
import ancientCity4xWest1South3AtlasPng from 'asset:网格/古城4x/西1南3/图集';
import ancientCity4xWest2AtlasPng from 'asset:网格/古城4x/西2/图集';
import ancientCity4xWest2North1AtlasPng from 'asset:网格/古城4x/西2北1/图集';
import ancientCity4xWest2North2AtlasPng from 'asset:网格/古城4x/西2北2/图集';
import ancientCity4xWest2North3AtlasPng from 'asset:网格/古城4x/西2北3/图集';
import ancientCity4xWest2South1AtlasPng from 'asset:网格/古城4x/西2南1/图集';
import ancientCity4xWest2South2AtlasPng from 'asset:网格/古城4x/西2南2/图集';
import ancientCity4xWest2South3AtlasPng from 'asset:网格/古城4x/西2南3/图集';
import ancientCity4xWest3AtlasPng from 'asset:网格/古城4x/西3/图集';
import ancientCity4xWest3North1AtlasPng from 'asset:网格/古城4x/西3北1/图集';
import ancientCity4xWest3North2AtlasPng from 'asset:网格/古城4x/西3北2/图集';
import ancientCity4xWest3North3AtlasPng from 'asset:网格/古城4x/西3北3/图集';
import ancientCity4xWest3South1AtlasPng from 'asset:网格/古城4x/西3南1/图集';
import ancientCity4xWest3South2AtlasPng from 'asset:网格/古城4x/西3南2/图集';
import ancientCity4xWest4AtlasPng from 'asset:网格/古城4x/西4/图集';

const meshJsonFiles = assetDir({ './古城4x-东1.网格.json': ancientCity4xEast1Mesh, './古城4x-东1北1.网格.json': ancientCity4xEast1North1Mesh, './古城4x-东1北2.网格.json': ancientCity4xEast1North2Mesh, './古城4x-东1北3.网格.json': ancientCity4xEast1North3Mesh, './古城4x-东1南1.网格.json': ancientCity4xEast1South1Mesh, './古城4x-东1南2.网格.json': ancientCity4xEast1South2Mesh, './古城4x-东2.网格.json': ancientCity4xEast2Mesh, './古城4x-东2北1.网格.json': ancientCity4xEast2North1Mesh, './古城4x-东2北2.网格.json': ancientCity4xEast2North2Mesh, './古城4x-东2北3.网格.json': ancientCity4xEast2North3Mesh, './古城4x-东2南1.网格.json': ancientCity4xEast2South1Mesh, './古城4x-东2南2.网格.json': ancientCity4xEast2South2Mesh, './古城4x-东3.网格.json': ancientCity4xEast3Mesh, './古城4x-东3北1.网格.json': ancientCity4xEast3North1Mesh, './古城4x-东3北2.网格.json': ancientCity4xEast3North2Mesh, './古城4x-东3南1.网格.json': ancientCity4xEast3South1Mesh, './古城4x-中.网格.json': ancientCity4xCenterMesh, './古城4x-中顶.网格.json': ancientCity4xCenterTopMesh, './古城4x-北1.网格.json': ancientCity4xNorth1Mesh, './古城4x-北2.网格.json': ancientCity4xNorth2Mesh, './古城4x-北3.网格.json': ancientCity4xNorth3Mesh, './古城4x-南1.网格.json': ancientCity4xSouth1Mesh, './古城4x-南2.网格.json': ancientCity4xSouth2Mesh, './古城4x-南3.网格.json': ancientCity4xSouth3Mesh, './古城4x-西1.网格.json': ancientCity4xWest1Mesh, './古城4x-西1北1.网格.json': ancientCity4xWest1North1Mesh, './古城4x-西1北2.网格.json': ancientCity4xWest1North2Mesh, './古城4x-西1北3.网格.json': ancientCity4xWest1North3Mesh, './古城4x-西1南1.网格.json': ancientCity4xWest1South1Mesh, './古城4x-西1南2.网格.json': ancientCity4xWest1South2Mesh, './古城4x-西1南3.网格.json': ancientCity4xWest1South3Mesh, './古城4x-西2.网格.json': ancientCity4xWest2Mesh, './古城4x-西2北1.网格.json': ancientCity4xWest2North1Mesh, './古城4x-西2北2.网格.json': ancientCity4xWest2North2Mesh, './古城4x-西2北3.网格.json': ancientCity4xWest2North3Mesh, './古城4x-西2南1.网格.json': ancientCity4xWest2South1Mesh, './古城4x-西2南2.网格.json': ancientCity4xWest2South2Mesh, './古城4x-西2南3.网格.json': ancientCity4xWest2South3Mesh, './古城4x-西3.网格.json': ancientCity4xWest3HeadJson, './古城4x-西3北1.网格.json': ancientCity4xWest3North1HeadJson, './古城4x-西3北2.网格.json': ancientCity4xWest3North2HeadJson, './古城4x-西3北3.网格.json': ancientCity4xWest3North3HeadJson, './古城4x-西3南1.网格.json': ancientCity4xWest3South1HeadJson, './古城4x-西3南2.网格.json': ancientCity4xWest3South2HeadJson, './古城4x-西4.网格.json': ancientCity4xWest4HeadJson });
const meshBinFiles = assetDir({ './古城4x-东1.网格.bin': ancientCity4xEast1VertsBin, './古城4x-东1北1.网格.bin': ancientCity4xEast1North1VertsBin, './古城4x-东1北2.网格.bin': ancientCity4xEast1North2VertsBin, './古城4x-东1北3.网格.bin': ancientCity4xEast1North3VertsBin, './古城4x-东1南1.网格.bin': ancientCity4xEast1South1VertsBin, './古城4x-东1南2.网格.bin': ancientCity4xEast1South2VertsBin, './古城4x-东2.网格.bin': ancientCity4xEast2VertsBin, './古城4x-东2北1.网格.bin': ancientCity4xEast2North1VertsBin, './古城4x-东2北2.网格.bin': ancientCity4xEast2North2VertsBin, './古城4x-东2北3.网格.bin': ancientCity4xEast2North3VertsBin, './古城4x-东2南1.网格.bin': ancientCity4xEast2South1VertsBin, './古城4x-东2南2.网格.bin': ancientCity4xEast2South2VertsBin, './古城4x-东3.网格.bin': ancientCity4xEast3VertsBin, './古城4x-东3北1.网格.bin': ancientCity4xEast3North1VertsBin, './古城4x-东3北2.网格.bin': ancientCity4xEast3North2VertsBin, './古城4x-东3南1.网格.bin': ancientCity4xEast3South1VertsBin, './古城4x-中.网格.bin': ancientCity4xCenterVertsBin, './古城4x-中顶.网格.bin': ancientCity4xCenterTopVertsBin, './古城4x-北1.网格.bin': ancientCity4xNorth1VertsBin, './古城4x-北2.网格.bin': ancientCity4xNorth2VertsBin, './古城4x-北3.网格.bin': ancientCity4xNorth3VertsBin, './古城4x-南1.网格.bin': ancientCity4xSouth1VertsBin, './古城4x-南2.网格.bin': ancientCity4xSouth2VertsBin, './古城4x-南3.网格.bin': ancientCity4xSouth3VertsBin, './古城4x-西1.网格.bin': ancientCity4xWest1VertsBin, './古城4x-西1北1.网格.bin': ancientCity4xWest1North1VertsBin, './古城4x-西1北2.网格.bin': ancientCity4xWest1North2VertsBin, './古城4x-西1北3.网格.bin': ancientCity4xWest1North3VertsBin, './古城4x-西1南1.网格.bin': ancientCity4xWest1South1VertsBin, './古城4x-西1南2.网格.bin': ancientCity4xWest1South2VertsBin, './古城4x-西1南3.网格.bin': ancientCity4xWest1South3VertsBin, './古城4x-西2.网格.bin': ancientCity4xWest2VertsBin, './古城4x-西2北1.网格.bin': ancientCity4xWest2North1VertsBin, './古城4x-西2北2.网格.bin': ancientCity4xWest2North2VertsBin, './古城4x-西2北3.网格.bin': ancientCity4xWest2North3VertsBin, './古城4x-西2南1.网格.bin': ancientCity4xWest2South1VertsBin, './古城4x-西2南2.网格.bin': ancientCity4xWest2South2VertsBin, './古城4x-西2南3.网格.bin': ancientCity4xWest2South3VertsBin, './古城4x-西3.网格.bin': ancientCity4xWest3VertsBin, './古城4x-西3北1.网格.bin': ancientCity4xWest3North1VertsBin, './古城4x-西3北2.网格.bin': ancientCity4xWest3North2VertsBin, './古城4x-西3北3.网格.bin': ancientCity4xWest3North3VertsBin, './古城4x-西3南1.网格.bin': ancientCity4xWest3South1VertsBin, './古城4x-西3南2.网格.bin': ancientCity4xWest3South2VertsBin, './古城4x-西4.网格.bin': ancientCity4xWest4VertsBin });
const atlasFiles = assetDir({ './古城4x-东1.网格.png': ancientCity4xEast1AtlasPng, './古城4x-东1北1.网格.png': ancientCity4xEast1North1AtlasPng, './古城4x-东1北2.网格.png': ancientCity4xEast1North2AtlasPng, './古城4x-东1北3.网格.png': ancientCity4xEast1North3AtlasPng, './古城4x-东1南1.网格.png': ancientCity4xEast1South1AtlasPng, './古城4x-东1南2.网格.png': ancientCity4xEast1South2AtlasPng, './古城4x-东2.网格.png': ancientCity4xEast2AtlasPng, './古城4x-东2北1.网格.png': ancientCity4xEast2North1AtlasPng, './古城4x-东2北2.网格.png': ancientCity4xEast2North2AtlasPng, './古城4x-东2北3.网格.png': ancientCity4xEast2North3AtlasPng, './古城4x-东2南1.网格.png': ancientCity4xEast2South1AtlasPng, './古城4x-东2南2.网格.png': ancientCity4xEast2South2AtlasPng, './古城4x-东3.网格.png': ancientCity4xEast3AtlasPng, './古城4x-东3北1.网格.png': ancientCity4xEast3North1AtlasPng, './古城4x-东3北2.网格.png': ancientCity4xEast3North2AtlasPng, './古城4x-东3南1.网格.png': ancientCity4xEast3South1AtlasPng, './古城4x-中.网格.png': ancientCity4xCenterAtlasPng, './古城4x-中顶.网格.png': ancientCity4xCenterTopAtlasPng, './古城4x-北1.网格.png': ancientCity4xNorth1AtlasPng, './古城4x-北2.网格.png': ancientCity4xNorth2AtlasPng, './古城4x-北3.网格.png': ancientCity4xNorth3AtlasPng, './古城4x-南1.网格.png': ancientCity4xSouth1AtlasPng, './古城4x-南2.网格.png': ancientCity4xSouth2AtlasPng, './古城4x-南3.网格.png': ancientCity4xSouth3AtlasPng, './古城4x-西1.网格.png': ancientCity4xWest1AtlasPng, './古城4x-西1北1.网格.png': ancientCity4xWest1North1AtlasPng, './古城4x-西1北2.网格.png': ancientCity4xWest1North2AtlasPng, './古城4x-西1北3.网格.png': ancientCity4xWest1North3AtlasPng, './古城4x-西1南1.网格.png': ancientCity4xWest1South1AtlasPng, './古城4x-西1南2.网格.png': ancientCity4xWest1South2AtlasPng, './古城4x-西1南3.网格.png': ancientCity4xWest1South3AtlasPng, './古城4x-西2.网格.png': ancientCity4xWest2AtlasPng, './古城4x-西2北1.网格.png': ancientCity4xWest2North1AtlasPng, './古城4x-西2北2.网格.png': ancientCity4xWest2North2AtlasPng, './古城4x-西2北3.网格.png': ancientCity4xWest2North3AtlasPng, './古城4x-西2南1.网格.png': ancientCity4xWest2South1AtlasPng, './古城4x-西2南2.网格.png': ancientCity4xWest2South2AtlasPng, './古城4x-西2南3.网格.png': ancientCity4xWest2South3AtlasPng, './古城4x-西3.网格.png': ancientCity4xWest3AtlasPng, './古城4x-西3北1.网格.png': ancientCity4xWest3North1AtlasPng, './古城4x-西3北2.网格.png': ancientCity4xWest3North2AtlasPng, './古城4x-西3北3.网格.png': ancientCity4xWest3North3AtlasPng, './古城4x-西3南1.网格.png': ancientCity4xWest3South1AtlasPng, './古城4x-西3南2.网格.png': ancientCity4xWest3South2AtlasPng, './古城4x-西4.网格.png': ancientCity4xWest4AtlasPng });
const url = (m: string | { default: string }) => (typeof m === 'string' ? m : m.default);

type MeshPart = { name: string; info: BlockMeshInfo; bin: string; atlas: string; x: [number, number]; z: [number, number]; y: [number, number] };
const BLOCKS: Record<string, MeshPart> = Object.fromEntries(
  meshJsonFiles.keys().map((k) => {
    const partName = k.slice('./古城4x-'.length, -'.网格.json'.length);
    const info = meshJsonFiles(k) as unknown as BlockMeshInfo;
    return [
      partName,
      { name: partName, info, bin: url(meshBinFiles(`./古城4x-${partName}.网格.bin`)), atlas: url(atlasFiles(`./古城4x-${partName}.网格.png`)),
        x: [info.from[0], info.to[0]], z: [info.from[2], info.to[2]], y: [info.from[1], info.to[1]] },
    ];
  }),
);

// 游戏 (x, z) 在哪一块（不在任何一块里返回 undefined）；补洞的块（中顶）和 中 平面上重叠，只认含城地面 y -50 的块
export const partAt = (x: number, z: number) => Object.values(BLOCKS).find((b) => x >= b.x[0] && x <= b.x[1] + 1 && z >= b.z[0] && z <= b.z[1] + 1 && b.y[0] <= -50 && b.y[1] >= -50)?.name;
// 游戏 (x, z) 周围 r 格（正方形）碰到的块
export const partsAround = (x: number, z: number, r: number) =>
  Object.values(BLOCKS).filter((b) => b.x[0] <= x + r && b.x[1] + 1 >= x - r && b.z[0] <= z + r && b.z[1] + 1 >= z - r).map((b) => b.name);
// 视距、雾：全片通用的满视距（lib/视距.ts）。雾色照 1.20.1 FogRenderer：
// - setupColor 雾色（清屏色同它）：群系雾色 deep_dark 0xC0D8FF × 白天亮度系数（白天 1）；32 区块时不混天色；地下按镜头高度压暗（(y+64)/32 再平方）；
//   夜视再把最大分量拉回 1（项目按夜视画，见 古城.tsx），压暗就被抵掉，结果就是 #C0D8FF。身上有黑暗时不提亮，见 模型/特效/黑暗效果.tsx。
export const VIEW_DISTANCE_4X = VIEW_DISTANCE;
export const FOG_4X = { color: '#c0d8ff', ...VIEW_FOG };

// 各块的包围盒（three.js 坐标：画布里场景组绕 X 转 −90°，场景 (x, y, z) → three (x, z, −y)，即 three = (游戏 x + 720, 游戏 y + 50, 游戏 z − 240)）
const TILE_BOXES = Object.values(BLOCKS).map((b) => ({
  name: b.name,
  box: new THREE.Box3(new THREE.Vector3(b.x[0] - ORIGIN[0], b.y[0] - ORIGIN[1], b.z[0] - ORIGIN[2]), new THREE.Vector3(b.x[1] + 1 - ORIGIN[0], b.y[1] + 1 - ORIGIN[1], b.z[1] + 1 - ORIGIN[2])),
}));
const frustum = new THREE.Frustum();
const viewProj = new THREE.Matrix4();
// 相机视锥（远裁剪面 = 视距）碰到的块
export const tilesInView = (camera: THREE.PerspectiveCamera): string[] => {
  const far = camera.far;
  camera.far = VIEW_DISTANCE_4X;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  camera.far = far;
  camera.updateProjectionMatrix();
  return TILE_BOXES.filter((t) => frustum.intersectsBox(t.box)).map((t) => t.name);
};

// 某种方块在各块里的位置（方块底面中心，场景坐标）
const marks = (ids: string[]): V3[] => Object.values(BLOCKS).flatMap((b) => ids.flatMap((id) => (b.info.markers[id] ?? []).map(fromGame)));

export const GUCHENG4X = {
  ...GUCHENG4X_LANDMARKS,
  // 箱子：城里的是 quark:ancient_chest；minecraft:chest 是城外地牢、矿井里的。镜头里换成战利品箱（朝向另读，见 镜头/6-4-1/古城画面.tsx 的 `chests4x`）
  chest: marks(['quark:ancient_chest']),
  outerChests: marks(['minecraft:chest']),
  sculkShrieker: marks(['minecraft:sculk_shrieker']),
  sculkSensor: marks(['minecraft:sculk_sensor']),
};

// 按块筛盒子：参考模型坐标 [x0,y0,z0,x1,y1,z1] → 游戏 x + 720、240 − y、z − 50；留 1 格边界余量，确保贴在块边上的面也被覆盖。
// 不碰这块时直接返回 undefined，整块跳过 arrangeFaces 扫描；同一组输入按 WeakMap 缓存返回稳定引用。
const boxHitsTile = (b: MeshPart, [x0, y0, z0, x1, y1, z1]: readonly number[], pad = 1) =>
  x1 + ORIGIN[0] > b.x[0] - pad &&
  x0 + ORIGIN[0] < b.x[1] + 1 + pad &&
  ORIGIN[2] - y0 > b.z[0] - pad &&
  ORIGIN[2] - y1 < b.z[1] + 1 + pad &&
  z1 + ORIGIN[1] > b.y[0] - pad &&
  z0 + ORIGIN[1] < b.y[1] + 1 + pad;

const tileBoxCache = new WeakMap<readonly number[][], Map<string, number[][] | null>>();
const filterTileBoxes = (tile: string, boxes: readonly number[][] | undefined): number[][] | undefined => {
  if (!boxes?.length) return undefined;
  let perTile = tileBoxCache.get(boxes);
  if (!perTile) tileBoxCache.set(boxes, (perTile = new Map()));
  let mine = perTile.get(tile);
  if (mine === undefined) {
    const b = BLOCKS[tile];
    const hits = b ? boxes.filter((box) => boxHitsTile(b, box)) : [];
    mine = hits.length ? hits : null;
    perTile.set(tile, mine);
  }
  return mine ?? undefined;
};

const combinedCache = new WeakMap<number[][], WeakMap<object, number[][]>>();
const noBase = {};
const mergeTileBoxes = (base: number[][] | undefined, extra: number[][] | undefined): number[][] | undefined => {
  if (!extra) return base;
  if (!base) return extra;
  let byBase = combinedCache.get(extra);
  if (!byBase) combinedCache.set(extra, (byBase = new WeakMap()));
  let combined = byBase.get(base ?? noBase);
  if (!combined) byBase.set(base ?? noBase, (combined = [...base, ...extra]));
  return combined;
};

const tileTimedCache = new WeakMap<readonly TimedHideGroup[], Map<string, TimedHideGroup[] | null>>();
const filterTileTimed = (tile: string, groups: readonly TimedHideGroup[] | undefined): TimedHideGroup[] | undefined => {
  if (!groups?.length) return undefined;
  let perTile = tileTimedCache.get(groups);
  if (!perTile) tileTimedCache.set(groups, (perTile = new Map()));
  let mine = perTile.get(tile);
  if (mine === undefined) {
    const b = BLOCKS[tile];
    if (!b) mine = null;
    else {
      const raw: TimedHideGroup[] = [];
      for (const g of groups) {
        const hits = g.boxes.filter((box) => boxHitsTile(b, box));
        if (hits.length) raw.push({ sec: g.sec, boxes: hits });
      }
      const deduped = dedupeTimedHideGroups(raw);
      mine = deduped.length ? deduped : null;
    }
    perTile.set(tile, mine);
  }
  return mine ?? undefined;
};

// 已挂上并建好的块按 LRU 留着只切 visible，镜头晃动/摇镜进出视锥时不卸载重建；上限 28 块兜住显存
const maxKeptTiles = 28;

// 块：画哪几块（默认只画「中」）；范围：游戏 [x0, z0, x1, z1]，画碰到这个矩形的块（和 块 一起给就取并集）；
// hide / hideBlocks / timedHideBlocks 同 BlockMesh（参考模型坐标的盒子），各自按块筛过再传，不碰到的块不重建
export const Gucheng4x: React.FC<{
  parts?: string[];
  gameRect?: number[];
  hide?: number[][];
  hideBlocks?: number[][];
  extraHideBlocks?: number[][];
  timedHideBlocks?: readonly TimedHideGroup[];
  timeSec?: number;
}> = ({ parts: parts, gameRect: gameRect, hide, hideBlocks, extraHideBlocks, timedHideBlocks, timeSec }) => {
  const ks = new Set(parts ?? (gameRect ? [] : ['中']));
  if (gameRect) for (const k of partsAround((gameRect[0] + gameRect[2]) / 2, (gameRect[1] + gameRect[3]) / 2, Math.max(gameRect[2] - gameRect[0], gameRect[3] - gameRect[1]) / 2)) ks.add(k);
  const keptTilesRef = useRef<Map<string, number>>(new Map());
  const tickRef = useRef(0);
  const tick = ++tickRef.current;
  const keptTiles = keptTilesRef.current;
  for (const k of ks) if (BLOCKS[k]) keptTiles.set(k, tick);
  if (keptTiles.size > maxKeptTiles) {
    const victims = [...keptTiles.entries()].filter(([k]) => !ks.has(k)).sort((a, b) => a[1] - b[1]);
    for (const [k] of victims) {
      if (keptTiles.size <= maxKeptTiles) break;
      keptTiles.delete(k);
    }
  }
  return (
    <group>
      {[...keptTiles.keys()].map((k) => (
        <group key={k} visible={ks.has(k)}>
          <BlockMesh
            info={BLOCKS[k].info}
            bin={BLOCKS[k].bin}
            atlas={BLOCKS[k].atlas}
            hide={filterTileBoxes(k, hide)}
            hideBlocks={mergeTileBoxes(filterTileBoxes(k, hideBlocks), filterTileBoxes(k, extraHideBlocks))}
            timedHideBlocks={filterTileTimed(k, timedHideBlocks)}
            timeSec={timeSec}
          />
        </group>
      ))}
    </group>
  );
};
