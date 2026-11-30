// 雪怪洞窟：用取材 mod 的 mesh 动作从「地标片场」存档导出（含画、箱子等实体），实际比例（1 = 一格），merge=0 一格一个面（撞洞、核心外按面藏）。
// 地标片场是 取材客户端-远景 的「片场」（09-30 以后没动过；九头蛇巢穴那一片的区块只有它有，旧网格多半也是从它导的）复制进 取材客户端 的：anim mcai game copyworld name=地标片场 from=<远景实例>/saves/片场。
// 导出：游戏开着地标片场，anim extract 雪怪洞窟网格（步骤见 sourcing/extract.toml），再 anim assets add 网格/雪怪洞窟/<图集|头|顶点> … --replace。
// 坐标：原点在导出范围底面中心，南 = -Y；范围见 雪怪洞窟.网格.json。三个 雪怪洞窟.网格.* 不要手改。
import React from 'react';
import { BlockMesh, type BlockMeshInfo, fromGame } from '@engine/voxel/方块网格.tsx';
import raw from 'asset:网格/雪怪洞窟/头';
import bin from 'asset:网格/雪怪洞窟/顶点';
import atlas from 'asset:网格/雪怪洞窟/图集';

const INFO = raw as unknown as BlockMeshInfo;
/** 顶点文件地址：拼段切点前先取（engine/voxel/方块网格.tsx 的 preloadBlockMeshes） */
export const YetiCave_BIN = bin;

export const YETI_CAVE = {
  spawner: fromGame(INFO.markers['twilightforest:alpha_yeti_boss_spawner'][0]),
  size: [INFO.to[0] - INFO.from[0] + 1, INFO.to[2] - INFO.from[2] + 1, INFO.to[1] - INFO.from[1] + 1],
};

// hide：这些盒子里的面不画（一镜到底里撞开的洞，见 特效/方块飞溅.tsx）；clearPlants：这些矩形里不画花草
// hideBlocks：按方块藏（暮色新世界.tsx 的 地标核心外藏 放这里，不放 hide）；patchEdges：补边，地标默认开（见 lib/方块网格.tsx）
export const YetiCave: React.FC<{ hide?: number[][]; clearPlants?: number[][]; hideBlocks?: number[][]; patchEdges?: boolean | number }> = ({
  hide,
  clearPlants,
  hideBlocks,
  patchEdges = true,
}) => <BlockMesh info={INFO} bin={bin} atlas={atlas} hide={hide} clearPlants={clearPlants} hideBlocks={hideBlocks} patchEdges={patchEdges} />;
// 图集：碎块特效用同一张贴图
export const YetiCave_ATLAS = atlas;
