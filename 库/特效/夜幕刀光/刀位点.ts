// 阎魔刀拖尾参数（夜幕 assets/efn/item_skins/yamato_dmc.json 的 trail）和换到李樱刀上的刀根、刀尖（拔刀剑.tsx 出鞘坐标系，MC 像素，刀身沿 +Z）。
// 单放纯模块：刀光拖尾.tsx 引了贴图资产，戏里算刀位（剑技的斩击弧、刀磕箭的刀刃，拔刀剑剑技/刀位.ts）只要这几个数。
export const yamato = {
  color: 120 / 255,
  lifeTicks: 4,
  rootRatio: 0.5 / 2.05,
};

// 李樱的刀：刀尖 21.2，根按阎魔刀的比例
export const liYingTrailPts = { root: 21.2 * yamato.rootRatio, tip: 21.2 };
