// 核对-封面渲染 里李樱的姿势（纯数据）：刚从右往左横扫完、站着、右臂往身后伸着握刀，刀身水平、刀尖朝身后。
// 照 .agents/memory/画面/方块人姿势.md 摆：站着不半蹲（两腿一前一后小分开、膝只微屈），拿刀时躯干立直（前倾 −5）；头大，转角收在 ±35 以内。
// 臂往身后靠肩后伸（armR −55，真人到 60）、略往外张：胸不往镜头那边拧，镜头在右侧看得到整条胳膊；
// 拧胸把胳膊带到身后试过（twist −26 加侧平举往后张 28°），胸口转向镜头，侧身成了半正面。
import type { FigurePose } from '@库/角色/骨架姿势.ts';

export const coverPose: Omit<FigurePose, 'loc'> = {
  pitch: -5,
  squash: 1,
  ground: 1,
  twist: -8,
  // 脸往镜头那边偏一点（胸 −8，头再 −2）
  headYaw: -2,
  headPitch: -4,
  // 右臂：往身后摆 55°、往外张 25°，肘几乎伸直
  armR: -55,
  armRRoll: -25,
  elbowR: 6,
  // 左手垂在左腰鞘口边（在身子另一侧，镜头里给身子挡住；往前抬就从胸前戳出来）
  armL: 8,
  armLRoll: -6,
  elbowL: 22,
  // 右脚在前、左脚在后，小步分开
  legR: 14,
  kneeR: 8,
  legL: -16,
  kneeL: 16,
  legRRoll: -4,
  legLRoll: -3,
};

/** 刀向（骨架.tsx 的 bladeInHand：angle 90 = 往身后、在身子前倾后的坐标里，所以 90 − pitch 才是世界里水平；side 正 = 刀尖往右偏，刃口一直朝下） */
export const coverBlade = { angle: 90 - coverPose.pitch, side: 6 };
