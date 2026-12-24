---
name: li-ying-3d-model
description: 李樱体素模型：用户定的外观、模型文件头没写的结构、怎么照参考图量脸、Blender 出展示图的坑；改李樱的模型和脸、用 Blender 出图前读
type: project
---

生成链和设定图基准（3D 校准照 `三视图`，用户 09-30 指定，比例误差 5% 以内）在 `assets/kits/李樱.toml`，模型结构在 `assets/src/角色/李樱/3D模型/build_li_ying.py` 文件头。外观通用要求见规矩「角色像参考图」和 [渲染风格偏好](render-style-preference.md)。

## 外观（用户定的）
- 不加设定图里没有的东西，比如背包（09-30）。设定图正背面矛盾时按正面和侧面做（铜管在左臂）。

## 结构（文件头没写的）
- 12-05 起肘、膝、肩、脖子在 `库/角色/李樱.tsx` 画时连续地弯、补出来，体素源没变（[方块人肢体](blocky-figure-limbs.md)）。
- 脸的贴面只出正面，离头骨 0.02 像素。头发由 `side_lim`/`back_lim`/`front_lim`/`top_lim` 围成；刘海、眼、嘴在 `LOCKS`、`EYES`、`MOUTH`，调色板 `P`。
- 闭着的嘴 10-15 改小（用户嫌大），体素重导了，Blender 展示图、李樱对照当时没重渲；说话的嘴见 [台词口型](../声音/lip-sync.md)。
- `李樱.tsx` 的 `liftForNeutral` 是给 Neutral 色调映射补的亮度，改色调映射要一起撤掉。

## 量脸
- 靠像素剖面量参考图，不靠目测。换算（`（手持海王剑）` 图头部裁图）：x = (px − 411.5)/74.1，z = 24 + (758 − py)/74.1。按裁图同比例正交渲染（ortho = 裁图像素 / 74.1 × 1/16 米）和参考图并排比；自然光版曝光 -0.7，校准到皮肤正面约 #CD9F7E。
- 还可以改进：扳手比参考图简单；侧面头发块在 3/4 视角偏碎；参考图三个视角本身不一致，侧视按正视折中。

## Blender（只剩出展示图在用）
- `/opt/homebrew/bin/blender`（5.2.2）后台跑 `blender -b --python 脚本.py -- 参数`，不用 GUI 和 MCP。exec 脚本时把模块字典存进 `bpy.app.driver_namespace["LY"]` 再调。
- 色彩管理直接赋 `view_transform = "Standard"`、包 `try/except TypeError`；先判断「在列表里才设」会静默留着 AgX，颜色发灰。
- `images.load(png).pixels` 已是 sRGB，别再编码；着色器节点按类型找，不按名字（本地化会改名）。
- 描边：Solidify 设 `use_even_offset=False`；Freestyle 线帽用 SQUARE，体素网格不做贪婪合并（T 形接缝会被描成线）。Cycles（M5 Metal）首张先编译内核、等得久；Bevel、AO 只在 Cycles 生效。
