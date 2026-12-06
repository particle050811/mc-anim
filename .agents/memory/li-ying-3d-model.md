---
name: li-ying-3d-model
description: 李樱体素模型：唯一生成源 build_li_ying.py、外观基准与用户纠正、结构和量测方法；改李樱模型前读
type: project
---

## 文件与流程

- mc-anim 里在 `assets/src/角色/李樱/3D模型/`（旧仓库 `设定/角色/李樱/3D模型/`）。`build_li_ying.py` 是唯一生成源（建模、材质、灯光、渲染函数），不手改模型文件。
- 镜头里的李樱（`李樱.tsx`）也从它来：改脚本 → `python3 assets/src/角色/李樱/3D模型/李樱体素导出.py <输出>`（不需要 Blender）→ `anim assets add 体素/李樱 <输出> --replace` 入库。
- 展示图（展示卡、三视图、面部对比等 PNG）要在 Blender 里跑脚本出，再用 `make_showcase.py` 拼图（Pillow，只缩不放）。
  - 命令：`uv run --offline --with pillow python make_showcase.py <素材目录> <输出目录> [后缀]`。
  - 在 Blender 里 exec 脚本，把模块字典存进 `bpy.app.driver_namespace["LY"]`，再调 `set_style("natural"|"toon")`、`render_showcase_parts`、`render_sheet`。
- `.blend` 在旧仓库 `归档/Blender/李樱3D模型/`；重跑脚本会重新生成。

## 外观基准（用户的决定）

- 基准图是 `设定/角色/李樱/李樱三视图.png`（用户 09-30 指定，不是 `（手持海王剑）` 那张）。比例实测和模型误差在 5% 以内。
- 不加设定图里没有的东西，比如背包（用户 09-30 嫌「不对劲」的原因之一）。
- 细节要做成真实凸起的几何，不能只是表面色块（用户 09-30：「建模精细一点，符合原图，而不是单单只是贴图」）。
- 设定图正背面矛盾时按正面和侧面做（铜管在左臂）。
- 拔刀剑刀身要设定图那种亮银，不要太白（用户 09-30）。调色在旧仓库 `工具/游戏取材/导出拔刀剑.py`（还在旧仓库），自发光在 `拔刀剑.tsx`。
- `李樱.tsx` 的 `liftForNeutral` 是为 Neutral 色调映射补的亮度；以后改色调映射要一起撤掉。
- 对照：Composition `李樱对照`、`工具/李樱对照.py`（还在旧仓库）。

## 结构（v3）

- 1 像素 = 1/16 米，人物 32 像素高。部件原点在关节，姿势预设 `POSES`。
- 12-05 起肘、膝、肩、脖子在 `库/角色/李樱.tsx` 画的时候按骨架连续地弯、补出来，体素源没变。用户的要求见 [方块人肢体](blocky-figure-limbs.md)。
- 扳手在右手，太刀在左手；`LY_Katana_Sword` 沿本地 -X 平移就是拔刀。
- 精度分层：身体、头发、武器 0.25 像素体素；护目镜 1/8；脸是 1/16 像素贴面、只出正面，离头骨 0.02 像素；眉毛是斜切的怒眉小方块。
- 头发由 `side_lim`/`back_lim`/`front_lim`/`top_lim` 四个外沿函数围成；刘海、眼、嘴在 `LOCKS`、`EYES`、`MOUTH` 表，调色板在 `P`。闭着的嘴 10-15 改小成 1.25 × 0.25（用户嫌大），说话的嘴见 [台词口型](lip-sync.md)。
- 体素颜色可以按面给 dict。材质按部位分槽，`set_style` 只重建节点树。

## 量测方法

- 脸对上靠像素剖面量参考图，不靠目测。
- 换算（`（手持海王剑）` 图头部裁图，约 74.1 px = 1 模型像素）：x = (px − 411.5)/74.1，z = 24 + (758 − py)/74.1。
- 验证：按裁图同比例正交渲染（ortho = 裁图像素 / 74.1 × 1/16 米），和参考图并排比。
- 自然光版曝光 -0.7，校准到皮肤正面约 #CD9F7E。

## 还可以改进

- 扳手造型比参考图 `扳手.png` 简单。
- 侧面头发块在 3/4 视角下偏碎。
- 参考图三个视角本身不完全一致，侧视细节按正视取折中。

## Blender（只剩出展示图在用）

- `/opt/homebrew/bin/blender`（5.2.2）。后台跑 `blender -b --python 脚本.py -- 参数`，不需要 GUI 和 MCP；blender-mcp 插件只在 GUI 模式监听 `127.0.0.1:9876`。
- 色彩管理直接赋值 `view_transform = "Standard"`，包在 `try/except TypeError` 里；先判断「在列表里才设」会静默留着 AgX，颜色发灰。
- `images.load(png).pixels` 读出来已是 sRGB 值，别再编码一次。着色器节点按类型找，不按名字（界面本地化会改名）。
- 描边：Solidify 设 `use_even_offset=False`；Freestyle 线帽用 SQUARE，体素网格不做贪婪合并（T 形接缝会被描成线）。
- Cycles（M5 Metal）首张要先编译内核，等得久；Bevel、AO 只在 Cycles 生效。
