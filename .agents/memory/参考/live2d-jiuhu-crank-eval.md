---
name: live2d-jiuhu-crank-eval
description: 酒狐摇曲柄（BV1XVrvBREPB）与 Nano Banana 3 WebGL2 Live2D（BV1vgCez2Ekv / langcore-live2d-studio）调研与可行性评估；考虑做二次元酒狐 Live2D 皮套或复刻摇曲柄动画前读
type: reference
---

2026-12-10 评估（注：用户首条语音输入将「酒狐」识别为「酒壶」，后续已确认为二次元风格大正女仆酒狐）。原片与抽帧在 `~/Developer/company/agent-context/references/stress-rotation-comic/live2d-jiuhu-eval/`（可按目录内 `README.md` 用 `yt-dlp` 重下）。

- **BV1XVrvBREPB《酒狐摇曲柄一分钟》**（Wone_J，60s，YSM + BBS Mod + 机械动力）：固定斜前方 3/4 机位、零切镜、约 1.8~2 秒单周期循环 60 秒。核心动作含 90°+ 深弯腰（最低点面部完全朝下消失、镜头露出金发头顶与双耳）、狐狸面具随头旋转约 90°、双手握曲柄在斜 45° 透视平面画 360° 椭圆（有显著前后纵深与臂长透视缩短）、大狐尾向上翻折约 90°~110° 露出背面/底面、大正红袖垂直重力下垂。
- **BV1vgCez2Ekv《Nano Banana 3 Live2D直出，有点夸张啊》**（御坂16561号，35s）：对应开源仓库 `Misakago/langcore-live2d-studio`（2026-12-09 开源，AGPL-3.0；在线演示 `langcore-live2d-studio.togetherconsider.workers.dev`，含 Agent Skill `.agents/skills/nb3-live2d-studio/` 与多角色包如「大肥鱼」117 件含尾与梗道具）。
  - 实质：1 张正面左右对称 A-pose 立绘 → Nano Banana 3 分组生图拆出 ~47 组像素对齐 RGBA 图层 → 自研零官方 SDK 的 WebGL2（4×4 贝塞尔 FFD + Stencil 蒙版 + Physics3 10 链摆锤 + 本地 MediaPipe ARKit 52 面捕 + Electron 桌宠），**不导出 Live2D 官方 `.moc3`**。
  - 硬上限（`src/types/live2d.ts` 与渲染规范）：头 `±30°`（演示限 `±20°/±15°/±12°`）、身左右 `±15°`、前后仰 `±10°`、倾斜 `±12°`，双臂仅轻幅摆动，无腰部折叠/肘腕 IK/多视角顶视图切换。
- **评估结论**：
  - **原样复刻「二次元酒狐 90° 深弯腰摇曲柄」**：**不适合用 Live2D**（`langcore-live2d-studio` 无法复用；Live2D Cubism 需补画多套透视贴图并手 K 360° 曲柄防脱手，投入产出比极差）。更对口的路线：Spine 2D 纯侧视骨骼+IK、12~16 帧循环小动画、3D 二次元模型（VRM/MMD/Blender 三渲二）、或 AI 视频动作参考抽单周期无缝循环。
  - **把二次元酒狐做成「网页/桌宠互动 Live2D 皮套」**：**非常适合**直接套 `langcore-live2d-studio`（狐耳、大尾摆锤、表情、侧戴面具很契合），若要带「摇曲柄」彩蛋，应改成正面/半身轻幅晃动 + 鼠标/点击交互加速的 Live2D 友好版。
- **许可注意**：酒狐原型 `WineFoxModel` 为 CC BY-NC-SA 4.0（非商用、禁擦边血腥）；`langcore-live2d-studio` 代码为 AGPL-3.0（公开部署改版需开源代码）。
- **官方二次元酒狐人设源**：酒石酸菌开源仓 `TartaricAcid/WineFoxModel`（已拉取关键图到 `references/stress-rotation-comic/live2d-jiuhu-eval/winefox-official/`），含轻厚涂插画版（`AI 人设图/大正女仆酒狐.png`）、正面 A-pose 全身标准版与三视图（`酒狐小漫画/第二集/00-大正女仆酒狐参考图.png`、`第一集/00-酒狐设定图.png`）、赛璐璐立绘（`豆包反推的人物立绘.png`）以及官方正面胸前摇曲柄梗图（`印云/苦力.png`、`01-摇曲柄的酒狐.jpg`）。本项目本地 `设定图/九胡/` 里的 4 张全为 MC 方块风，无二次元版。
