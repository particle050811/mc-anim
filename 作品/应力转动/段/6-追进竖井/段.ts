// 6-追进竖井（6-3-10）：第五轮 B5 机械动力立体跑酷音频景（段长 4.500s = 270 帧 @ 60fps），
// 严格对齐 边城追兵/编排/二人.ts 的 PARKOUR_BEATS 与 卫兵.ts 围坑脚步：
// 边城齿轮运转底噪 + 铜瓦屋顶踏击 + Create 6.0 铁链滑索抓挂摩擦 + 5m 大水车木轮连踏借力 + 龙门铁台蹬跳 + 俯冲破空 + 卫兵铠甲围拢粗糙竖井。
import { defineSeg } from '@engine/段/段定义.ts';

export default defineSeg({ scene: '6-边城', sec: 4.5, width: 1280, height: 720, terrain: ["主世界-116"], sound: [
  // 边城运河大水车与齿轮传动底噪（柔和淡出防段缝截断，支撑全段与卫兵后段声场饱满度）
  { sec: 0, asset: '音效/create.cogs', name: '边城机械运转底噪', 档: '脚步 -30', 长秒: 4.38, 增益: 0.68, fadeOutSec: 0.45 },
  // 0.00～0.34s：双人高空俯冲切入，黄叛砸踏铜瓦挑台、刘心忠踏第 1 座 5m 大水车（实测调校至整段 -17.5~-18.0 LUFS, TP <= -1.5 dBTP）
  { sec: 0.02, asset: '音效/efn.whoosh_light_1', name: '高空俯冲切入风声', 档: '中 -20', 长秒: 0.8, 增益: 1.12 },
  { sec: 0.22, asset: '音效/block.metal.hit.1', name: '黄叛落踏铜瓦挑台', 档: '中 -20', 长秒: 0.609, 速率: 1.15, 增益: 1.52 },
  { sec: 0.28, asset: '音效/block.metal.hit.2', name: '黄叛蹬瓦起跃', 档: '中 -20', 长秒: 0.484, 速率: 1.2, 增益: 1.44 },
  { sec: 0.29, asset: '音效/efn.whoosh_light_2', name: '黄叛扑向滑索破空', 档: '中 -20', 长秒: 0.72, 增益: 1.08, fadeOutSec: 0.14 },
  { sec: 0.34, asset: '音效/block.wood.hit.1', name: '刘心忠踏第1座大水车', 档: '中 -20', 长秒: 0.492, 增益: 1.38 },
  { sec: 0.36, asset: '音效/create.fwoomp', name: '刘心忠水车借力弹跃1', 档: '中 -20', 长秒: 0.56, 速率: 1.2, 增益: 0.82, fadeOutSec: 0.14 },
  // 0.56～1.32s：黄叛双跨 Create 6.0 铁链滑索高速飞掠 + 刘心忠连踏第 2、3 座大水车（waterwheelRimPad）
  { sec: 0.56, asset: '音效/block.chain.hit.1', name: '黄叛抓扣滑索铁链1', 档: '中 -20', 长秒: 0.609, 速率: 1.15, 增益: 1.62 },
  { sec: 0.57, asset: '音效/block.grindstone.use.1', name: '铁链滑索高速摩擦1', 档: '中 -20', 长秒: 0.27, 速率: 1.35, 增益: 1.02, fadeOutSec: 0.06 },
  { sec: 0.72, asset: '音效/block.wood.hit.2', name: '刘心忠踏第2座大水车', 档: '中 -20', 长秒: 0.563, 增益: 1.46 },
  { sec: 0.74, asset: '音效/epicfight.sfx.entity_move', name: '刘心忠水车连跃破空', 档: '中 -20', 长秒: 0.55, 增益: 0.8, fadeOutSec: 0.12 },
  { sec: 0.82, asset: '音效/block.chain.hit.2', name: '黄叛甩跃跨中继链轮', 档: '中 -20', 长秒: 0.484, 速率: 1.2, 增益: 1.04 },
  { sec: 0.84, asset: '音效/efn.whoosh_light_1', name: '黄叛跨轮换索破空', 档: '中 -20', 长秒: 0.52, 增益: 1.05, fadeOutSec: 0.12 },
  { sec: 1.0, asset: '音效/block.chain.hit.3', name: '黄叛再扣滑索铁链2', 档: '中 -20', 长秒: 0.422, 速率: 1.1, 增益: 1.75 },
  { sec: 1.01, asset: '音效/block.grindstone.use.2', name: '铁链滑索高速摩擦2', 档: '中 -20', 长秒: 0.33, 速率: 1.3, 增益: 1.12, fadeOutSec: 0.08 },
  { sec: 1.12, asset: '音效/block.wood.step.1', name: '刘心忠踏核心大水车轮顶', 档: '中 -20', 长秒: 0.492, 增益: 1.48 },
  { sec: 1.13, asset: '音效/block.wood.hit.1', name: '大水车木轮受力回响', 档: '中 -20', 长秒: 0.492, 速率: 0.9, 增益: 1.28 },
  { sec: 1.2, asset: '音效/create.fwoomp', name: '刘心忠借轮冲天爆发', 档: '中 -20', 长秒: 0.78, 速率: 1.1, 增益: 1.06, fadeOutSec: 0.18 },
  { sec: 1.21, asset: '音效/efn.whoosh_heavy_1', name: '刘心忠跃向龙门疾风', 档: '中 -20', 长秒: 0.9, 增益: 1.4, fadeOutSec: 0.18 },
  { sec: 1.32, asset: '音效/block.chain.hit.4', name: '黄叛甩离铁链滑索', 档: '中 -20', 长秒: 0.547, 增益: 1.04 },
  { sec: 1.33, asset: '音效/efn.whoosh_heavy_2', name: '黄叛飞跃龙门破空', 档: '中 -20', 长秒: 0.95, 增益: 1.44, fadeOutSec: 0.2 },
  // 1.56～2.24s：双人先后落踏井北龙门南挑实心铁台 gantryLaunch 并凌空俯冲扎入粗糙塌陷竖井
  { sec: 1.56, asset: '音效/block.metal.hit.3', name: '刘心忠落踏龙门铁台', 档: '中 -20', 长秒: 0.422, 增益: 1.82 },
  { sec: 1.66, asset: '音效/block.metal.hit.4', name: '刘心忠蹬龙门台起跃', 档: '中 -20', 长秒: 0.547, 增益: 1.54 },
  { sec: 1.67, asset: '音效/epicfight.sfx.entity_move', name: '刘心忠俯冲扎井破空', 档: '中 -20', 长秒: 0.65, 增益: 0.84, fadeOutSec: 0.14 },
  { sec: 1.74, asset: '音效/block.metal.hit.1', name: '黄叛砸落龙门铁台', 档: '中 -20', 长秒: 0.609, 增益: 1.76 },
  { sec: 1.88, asset: '音效/block.metal.hit.2', name: '黄叛蹬龙门台纵跃', 档: '中 -20', 长秒: 0.484, 增益: 1.7 },
  { sec: 1.89, asset: '音效/efn.whoosh_heavy_1', name: '黄叛俯冲扎井疾风', 档: '中 -20', 长秒: 0.95, 增益: 1.56, fadeOutSec: 0.2 },
  // 2.45～3.95s：9 名钻石甲卫兵穿过龙门下方大道奔至粗糙竖井沿围拢刹停
  { sec: 2.48, asset: '音效/block.stone.step.4', name: '卫兵主街奔袭1', 档: '脚步 -30', 长秒: 0.547, 增益: 0.85 },
  { sec: 2.64, asset: '音效/block.stone.step.2', name: '卫兵主街奔袭2', 档: '脚步 -30', 长秒: 0.484, 增益: 1.02 },
  { sec: 2.78, asset: '音效/item.armor.equip_iron.1', name: '卫兵铠甲围拢1', 档: '脚步 -30', 长秒: 0.456, 增益: 1.12 },
  { sec: 2.85, asset: '音效/block.stone.step.5', name: '北侧卫兵抵坑刹停1', 档: '脚步 -30', 长秒: 0.563, 增益: 1.38 },
  { sec: 2.98, asset: '音效/block.stone.step.1', name: '北侧卫兵抵坑刹停2', 档: '脚步 -30', 长秒: 0.609, 增益: 1.38 },
  { sec: 3.06, asset: '音效/item.armor.equip_iron.2', name: '卫兵铠甲围拢2', 档: '脚步 -30', 长秒: 0.437, 增益: 1.25 },
  { sec: 3.16, asset: '音效/block.stone.step.3', name: '中侧卫兵抵坑刹停1', 档: '脚步 -30', 长秒: 0.422, 增益: 1.42 },
  { sec: 3.3, asset: '音效/block.stone.step.6', name: '中侧卫兵抵坑刹停2', 档: '脚步 -30', 长秒: 0.609, 增益: 1.26 },
  { sec: 3.38, asset: '音效/item.armor.equip_iron.3', name: '卫兵铠甲围拢3', 档: '脚步 -30', 长秒: 0.483, 增益: 1.18 },
  { sec: 3.48, asset: '音效/block.stone.step.4', name: '南侧卫兵抵坑刹停1', 档: '脚步 -30', 长秒: 0.547, 增益: 1.26 },
  { sec: 3.64, asset: '音效/block.stone.step.2', name: '南侧卫兵抵坑刹停2', 档: '脚步 -30', 长秒: 0.484, 增益: 1.18 },
  { sec: 3.74, asset: '音效/item.armor.equip_iron.4', name: '卫兵铠甲蹲伏收拢', 档: '脚步 -30', 长秒: 0.476, 增益: 1.15 },
  { sec: 3.82, asset: '音效/block.stone.step.5', name: '末位卫兵抵坑收脚', 档: '脚步 -30', 长秒: 0.563, 增益: 1.1 },
] });
