// 娜迦庭院：方块从片场存档导成 .schem 贴进作品覆盖层（地点/地形改动.ts，试做、待用户看对比定），这里只画会动的火，再给编排报刷怪笼、火、传送门的位置。
// 位置取自旧网格的头文件（网格/娜迦庭院/头 的 markers；网格本身不再画）。旧网格的导出记录照留，范围、skip 和 .schem 的导出一样。本体约 95×95 格、轮廓不是正方形。
// 导出（取材mod 目录下，暮色森林维度，镜头先到庭院和西边直道的上空）：
//   ./mcai cam pos=180,120,496 pitch=90 yaw=180 dim=twilightforest:twilight_forest
//   ./mcai mesh from=0,-6,393 to=359,70,600 origin=264.5,5,488.5 out=../参考模型库/src/模型/场景/娜迦庭院.网格 'skip=fire,firefly,naga_boss_spawner,*chest*' mark=twilightforest:naga_boss_spawner,minecraft:fire,twilightforest:twilight_portal
// 火不导（这里用会动的 `Flame` 画），刷怪笼、萤火虫不导；庭院里本来有两个木箱（中心空地边上）不导，免得和斩杀后弹出的战利品箱混在一起。
// 庭院东边（x 31 往东）是黑暗森林，树冠连成近黑色的屋顶，是游戏里本来的样子，照导。
// 坐标：庭院中心在原点，草地表面 z=0（游戏 y=5；围墙顶约 z=7.5，树篱顶 z=6），南 = -Y。
// 范围：x -264.5～94.5、y -111.5～95.5。东、北两面带约 48 格地面和树；西面带到返回传送门再往西约 96 格（6-1-2 的助跑直道在这里；6-1-1 有从门东边朝西拍的镜头，只带 30 格时远处会露出平的垫地，地平线上一道黑边）。
// 片场存档在导出前改过（工具/游戏取材/开直道.py）：
// - 从庭院正西沿东西中轴（y≈0）开了一条 8 格宽的助跑直道，x≈-224 到水沟边 x -93，只砍挡路的树，草和花留着；水沟前的起跳区连树冠清空；
// - 直道上搭了暮色森林的返回传送门（场景中心 (-167.5, -0.5)，游戏 x 96～97、z 488～489，北边几格是一棵大树）：2×2 传送门方块，外圈草方块上一圈杂色花，照自动生成的返回传送门。
//   6-1-1 结尾二人从门里跃出落在门东边约 4 格的空地上，6-1-2 从落地处起跑，两段共用这个场景。人不能站在传送门方块上（会被传回去）。门以西那段直道没补树，就当林间小路。
//   用户 10-08 要门挪近一半：不回游戏重导（客户端装了夸克，重导会让整片庭院的草叶被 Greener Grass 调绿），把传送门连花圈那块原样搬到东边 33 格，见 娜迦庭院挪门.ts。
// - 西边林地比庭院低一格（传送门一带草地在 z=-1），墙外有一道水沟（x -92～-66）。
import React from 'react';
import { type BlockMeshInfo, fromGame } from '@engine/voxel/方块网格.tsx';
import type { V3 } from '@engine/model/parts.tsx';
import { Flame } from './娜迦迷宫.tsx';
import { portalShift } from './娜迦庭院挪门.ts';
import raw from 'asset:网格/娜迦庭院/头';

const INFO = raw as unknown as BlockMeshInfo;
// 返回传送门 2×2 的中心（挪过以后；传送门表面，比周围草地低 0.19 格）
function NAGA_PORTAL_CENTER(): V3 {
  const ps = INFO.markers['twilightforest:twilight_portal'].map(fromGame);
  const center = ps.reduce((a, p) => [a[0] + p[0] / ps.length, a[1] + p[1] / ps.length, a[2] + p[2] / ps.length], [0, 0, 0]);
  return [center[0] + portalShift[0], center[1] + portalShift[1], center[2] + 0.8125 + portalShift[2]];
}
// 围墙外沿的范围（不含外面带的一圈地面）：游戏坐标 x 217～311、z 441～535
const BOUNDS = { x: [-47.5, 47.5], y: [-47.5, 47.5] };
const inside = ([x, y]: number[]) => x > BOUNDS.x[0] && x < BOUNDS.x[1] && y > BOUNDS.y[0] && y < BOUNDS.y[1];

export const NAGA_COURTYARD = {
  bounds: BOUNDS,
  spawner: fromGame(INFO.markers['twilightforest:naga_boss_spawner'][0]),
  fires: INFO.markers['minecraft:fire'].map(fromGame).filter(inside) as V3[],
  portal: NAGA_PORTAL_CENTER(),
};

// 庭院里的火（t：时间，秒，驱动火焰闪动）
export const NagaCourtyardFires: React.FC<{ t: number }> = ({ t }) => (
  <group>
    {NAGA_COURTYARD.fires.map((p, i) => (
      <group key={i} position={p}>
        <Flame t={t} seed={i * 1.7} />
      </group>
    ))}
  </group>
);
