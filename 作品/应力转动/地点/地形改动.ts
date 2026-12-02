// 本作品对导入地形的改动（挖框、整平，游戏坐标），按世界列；暮色离线烘成独立覆盖层。烘焙、转码的可见变换（docs/世界.md「可见变换」）把埋住的格换成石头、
// 封死的腔填实，挖开以后会露出来，所以这些改动碰到的区段要原样保留：anim check 核这里每一处都落在世界声明的 [[烘焙.保真]] 盒里。
// 这里只汇总，不让渲染代码引它（免得每段都打包进全部地点）：各处数组还在原处定义，新加一处挖框、整平要来这里补一行。
// 边城的竖井、古城挖框要算 6-3 的物理轨迹（打包要拖进角色、贴图），这里只登记整平罩，6-3-下坠/地形.ts 加载时核挖框落在整平罩的外框里。
// structures：贴进覆盖层的结构（只有暮色认，pipeline/世界/远景/贴结构.ts），at 是 .schem 最小角摆到的游戏坐标。
// 终焉高原城堡（用户 12-01 从叠画的网格改成贴方块）：取材客户端片场存档（暮色森林维度）里旧世界的城堡，平移 castleShift 摆到新世界的终焉高原。导出命令（数据根下的存档）：
//   anim world structure 暮色放大-1752 -600 96 -640 425 205 -325 --raw --save-dir game/实例/取材客户端/.minecraft/saves/片场 \
//     --skip '*thorns,*leaves*,*_log,*_wood,grass,tall_grass,fern,large_fern,*mushroom*,moss*,*root*' --hide -13,96,-541,88,205,-448 --to 终焉高原城堡.方块.schem
//   范围同旧网格（sourcing/extract.toml 的 网格/终焉高原城堡），只取台地面（plateauTopY）以上：台地是新世界自己的；skip 掉周围森林的树、草和一圈荆棘（新世界这些照原样留着，见 地标表.ts 的 台地留）；
//   hide 是西边旧世界的巨魔云（新世界的云在南边，见 地标表.ts 的 云中小屋）。打出的最小角填进下面的 castleBlocksMin，重导了要跟着改
import type { LandmarkCutout, FlattenArea } from '@engine/voxel/导入地形.ts';
import { baseIslandDigBoxes } from './基地/基地小岛挖框.ts';
import { borderTownFlatten } from './边城/边城地基.ts';
import { overworldPackName } from './主世界/主世界116.ts';
import { allCutouts, allFlattens } from './暮色新世界/摆放.ts';
import { castleShift } from './暮色新世界/地标表.ts';

/** 城堡 .schem 在片场存档里的最小角（anim world structure 打的） */
const castleBlocksMin = [128, 96, -640] as const;

export const terrainEdits: {
  name: string;
  pack: string;
  digBoxes: LandmarkCutout[];
  flattenAreas: FlattenArea[];
  structures?: { name: string; file: string; at: [number, number, number]; seedAt?: [number, number, number] }[];
}[] = [
  { name: '基地小岛', pack: overworldPackName, digBoxes: baseIslandDigBoxes, flattenAreas: [] },
  { name: '边城（竖井、古城挖框在整平罩里，见上）', pack: overworldPackName, digBoxes: [], flattenAreas: borderTownFlatten() },
  {
    name: '暮色地标',
    pack: '暮色放大-1752',
    digBoxes: allCutouts,
    flattenAreas: allFlattens,
    // seedAt：随机模型（符文砖、屋顶瓦……）照片场存档里的原坐标挑，和叠画网格时看到的一样（用户看过的为准）
    structures: [{ name: '终焉高原城堡', file: 'asset:数据/场景/终焉高原城堡/方块', at: [castleBlocksMin[0] + castleShift[0], castleBlocksMin[1] + castleShift[1], castleBlocksMin[2] + castleShift[2]], seedAt: [...castleBlocksMin] }],
  },
];
