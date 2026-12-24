// 本作品对导入地形的改动（挖框、整平，游戏坐标），按世界列；暮色离线烘成独立覆盖层。烘焙、转码的可见变换（.agents/memory/取材/地形包格式.md「可见变换」）把埋住的格换成石头、
// 封死的腔填实，挖开以后会露出来，所以这些改动碰到的区段要原样保留：anim check 核这里每一处都落在世界声明的 [[烘焙.保真]] 盒里。
// 这里只汇总，不让渲染代码引它（免得每段都打包进全部地点）：各处数组还在原处定义，新加一处挖框、整平要来这里补一行。
// 边城的竖井、古城挖框要算 6-3 的物理轨迹（打包要拖进角色、贴图），这里只登记整平罩，6-3-下坠/地形.ts 加载时核挖框落在整平罩的外框里。
// structures：贴进覆盖层的结构（只有暮色认，pipeline/世界/远景/贴结构.ts），at 是 .schem 最小角摆到的游戏坐标。
// 终焉高原城堡（用户 12-01 从叠画的网格改成贴方块）：取材客户端片场存档（暮色森林维度）里旧世界的城堡，平移 castleShift 摆到新世界的终焉高原。导出命令（数据根下的存档）：
//   anim world structure 暮色放大-1752 -600 96 -640 425 205 -325 --raw --save-dir game/实例/取材客户端/.minecraft/saves/片场 \
//     --skip '*thorns,*leaves*,*_log,*_wood,grass,tall_grass,fern,large_fern,*mushroom*,moss*,*root*' --hide -13,96,-541,88,205,-448 --to 终焉高原城堡.方块.schem
//   范围同旧网格（sourcing/extract.toml 的 网格/终焉高原城堡），只取台地面（plateauTopY）以上：台地是新世界自己的；skip 掉周围森林的树、草和一圈荆棘（新世界这些照原样留着，见 地标表.ts 的 台地留）；
//   hide 是西边旧世界的巨魔云（新世界的云在南边，见 地标表.ts 的 云中小屋）。打出的最小角填进下面的 castleBlocksMin，重导了要跟着改
// 娜迦庭院（试做，待用户看对比定）：同一个片场存档，范围、skip 同旧网格（娜迦庭院.tsx 文件头的导出命令）：
//   anim world structure 暮色放大-1752 0 -6 393 359 70 600 --raw --save-dir game/实例/取材客户端/.minecraft/saves/片场 --skip 'fire,firefly,naga_boss_spawner,*chest*' --to 娜迦庭院.方块.schem
//   叠画网格时按方块藏的（核心外、归边、起跳区，摆放.ts 的 landmarkHideOutsideCore）和挪门（娜迦庭院挪门.ts）照做成贴结构的 hide、only：
//   整块贴（藏掉的、新旧门位不贴）、门那块挪过去贴、东边 6 格的草地抄到旧门坑。火照旧由 娜迦庭院.tsx 的 Flame 画（不导）
import type { LandmarkCutout, FlattenArea } from '@engine/voxel/导入地形.ts';
import { sceneToGame, type V3 } from '@engine/core/坐标.ts';
import { baseIslandDigBoxes } from './基地/基地小岛挖框.ts';
import { borderTownFlatten } from './边城/边城地基.ts';
import { overworldPackName } from './主世界/主世界116.ts';
import { allCutouts, allFlattens } from './暮色新世界/摆放.ts';
import { castleShift, landmarkDefs } from './暮色新世界/地标表.ts';
import { landmarkHideOutsideCore } from './暮色新世界/摆放.ts';
import { portalShift, portalBox, oldPortalHide, newPortalHide, patchShift, patchSource } from './暮色新世界/娜迦庭院挪门.ts';

/** 城堡 .schem 在片场存档里的最小角（anim world structure 打的） */
const castleBlocksMin = [128, 96, -640] as const;
/** 娜迦庭院 .schem 在片场存档里的最小角 */
const nagaBlocksMin: [number, number, number] = [0, -6, 393];

type Box6 = [number, number, number, number, number, number];
type Paste = { name: string; file: string; at: [number, number, number]; seedAt?: [number, number, number]; only?: Box6; hide?: Box6[] };
// 网格本地盒（场景轴，原点 o = 网格原点的游戏坐标，方块边界落在整数游戏坐标上）→ 游戏坐标的方块盒（两端都含）
const meshBoxToGame = (o: readonly number[], b: number[]): Box6 => {
  const origin: V3 = [o[0]!, o[1]!, o[2]!];
  const lo = sceneToGame([b[0]!, b[4]!, b[2]!], origin), hi = sceneToGame([b[3]!, b[1]!, b[5]!], origin);
  return [lo[0], lo[1], lo[2], hi[0] - 1, hi[1] - 1, hi[2] - 1];
};
const nagaPastes = (): Paste[] => {
  const { note, newOrigin } = landmarkDefs.娜迦庭院;
  const shift = [0, 1, 2].map((i) => newOrigin[i]! - note.origin[i]!);
  const atWith = (extra: number[]) => nagaBlocksMin.map((v, i) => v + shift[i]! + extra[i]!) as [number, number, number];
  const file = 'asset:数据/场景/娜迦庭院/方块';
  return [
    { name: '娜迦庭院', file, at: atWith([0, 0, 0]), seedAt: nagaBlocksMin, hide: [...landmarkHideOutsideCore.娜迦庭院, oldPortalHide, newPortalHide].map((b) => meshBoxToGame(note.origin, b)) },
    { name: '娜迦庭院（挪过去的返回传送门）', file, at: atWith(sceneToGame(portalShift)), seedAt: nagaBlocksMin, only: meshBoxToGame(note.origin, portalBox) },
    { name: '娜迦庭院（旧门坑抄东边的草地）', file, at: atWith(sceneToGame(patchShift)), seedAt: nagaBlocksMin, only: meshBoxToGame(note.origin, patchSource) },
  ];
};

export const terrainEdits: {
  name: string;
  pack: string;
  digBoxes: LandmarkCutout[];
  flattenAreas: FlattenArea[];
  structures?: Paste[];
}[] = [
  { name: '基地小岛', pack: overworldPackName, digBoxes: baseIslandDigBoxes, flattenAreas: [] },
  { name: '边城（竖井、古城挖框在整平罩里，见上）', pack: overworldPackName, digBoxes: [], flattenAreas: borderTownFlatten() },
  {
    name: '暮色地标',
    pack: '暮色放大-1752',
    digBoxes: allCutouts,
    flattenAreas: allFlattens,
    // seedAt：随机模型（符文砖、屋顶瓦……）照片场存档里的原坐标挑，和叠画网格时看到的一样（用户看过的为准）
    structures: [
      { name: '终焉高原城堡', file: 'asset:数据/场景/终焉高原城堡/方块', at: [castleBlocksMin[0] + castleShift[0], castleBlocksMin[1] + castleShift[1], castleBlocksMin[2] + castleShift[2]], seedAt: [...castleBlocksMin] },
      ...nagaPastes(),
    ],
  },
];
