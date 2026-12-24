---
name: mod-asset-extraction-playbook
description: 从游戏和模组 jar 照抄模型、贴图、动作、特效、声音：jar 去哪下、各类资产怎么取、渲染上的坑、用户纠正过的；加新角色、物品、特效、界面前读
type: project
---

能从游戏或模组文件照抄的就照抄（尺寸、贴图、动作都有出处），不凭感觉手搭；导出结果不手改，重导用 `anim extract`。步骤和产物以 `sourcing/extract.toml`、`anim help extract`、[新生物.md](新生物.md) 为准；做过的资产（九头蛇、九胡、弓、箱子、结构指南针、夜幕刀光、方块崩碎、像素字等）取法和坑在各自文件头（`库/`），基岩模型的轴和旋转换算在 `engine/model/基岩模型.tsx` 文件头；旧仓库路径查数据根 `迁移/搬家表.tsv`。取材 mod 见 [游戏取材管线](game-sourcing-pipeline.md)，李樱见 [李樱 3D 模型](../画面/li-ying-3d-model.md)。

## 通用
- 贴图存 PNG 文件，不把 base64 塞进 JSON（09-30，为长期好维护）；贴图同步加载，别改异步（Remotion 逐帧渲会漏帧）。
- class 里的常量用 `javap -c -p` 反汇编读；混淆字段名：反汇编注册类，把 `ldc` 字符串和紧随的 `putstatic` 配对；有开源仓库的（Epic Fight）直接读源码。
- 2026-12-13《天堂陨落长弓》取材复盘。先查用户给的原包、`sourcing/jars.toml` 和数据根 `game/缓存/mods/`，缺版本再查 Modrinth、CurseForge。确认来源、用途与许可后，提取走 `anim extract`。缺导入器时先核对原件格式。把导出的模型和实机或 Wiki 同视角对照，逐项看比例、朝向、贴图、发光层和动作。别用手搭建筑、相近怪物替换点名的天境地牢、雏型蜂巢思维。
- 下模组：Modrinth API 的 `game_versions` 要 `curl --get --data-urlencode`；CurseForge 独占的用 `api.cfwidget.com/<项目ID>` 查文件 ID，再从 `mediafilez.forgecdn.net/files/<前4位>/<其余去前导0>/<文件名>` 下。
- zsh 循环变量别叫 `path`。
- 镜头变动按 [review-round](../../../.claude/skills/review-round/SKILL.md) 看片。只核模型时用 `anim still` 对照相同姿态、角度与光照，细处用 `--tele`。实机参考用取材模组截图，避免被游戏菜单干扰（2026-12-13）。

## 各类资产
- Java 方块、物品模型（`BlockModel`）：按方块状态取朝向；`shade:false` 的面用不受光材质，否则假阴影叠光照黑成一团。
- 游戏实体：模型是客户端代码，召唤拿不到，用字节码小栈机跑 `create()` 导（配方 `导出实体模型`）；部件名靠字符串拼的要 `javap -v` 看模板；暮色 4.3 的 boss 默认用非 New 那套模型。
- 基岩模型：pivot 是绝对坐标，box UV 尺寸取整；动画文件里定哪些骨骼显示，不处理会叠出面具和多套五官；YSM 玩家模型再乘 `height_scale`（默认 0.7）。YSM 内置模型在 jar 里明文，酒狐 22 套换路径重导即换装；`.mcpack` 同样，manifest 里记作者和转载说明。
- OBJ（拔刀剑）：v 写成 `1-v`；行列式为负的面会翻。
- 人形 NPC 皮肤：从三视图逐格取色出 64×64；外层只留凸出部件，面甲眼缝留空露出里层。
- 粒子：照搬数量会糊屏，可以减数量，不改单粒大小和寿命。
- BlockMesh 的 `hide` 数组一变就整个重建，每种组合复用同一个数组对象。
- 声音：1.20.1 客户端 jar 里没有声音，原版从 Prism 资源索引取，模组从各自 jar 取；播放规则见 [音效与混音](../声音/chapter6-sound-mix.md)。
- 原版 1.21 物品（下界合金长矛）：客户端 jar 从 Mojang piston-meta 下。
- 殖民地蓝图（边城 12-04 起停用，见 [世界地形](world-real-terrain.md)）：只留外壳、补回只能从下面看到的格子；院子小品拿掉重叠的草地体素防闪。
- 思索界面：版式照 create jar 内嵌的 Ponder 反汇编（`库/界面/思索.tsx`）；说明框不支持单词变色，要强调就整框换色。
- 结构指南针：贴图没有的部件不加，加厚只往正面长（10-11）。
- 无缝玻璃窗：在片场高空临时搭、`mcai mesh` 导出再 undo（mesh 能导连接纹理）；自己摆整格镂空方块两面都画会抢深度闪。

## 渲染上的坑
- 顶点色先从 sRGB 转线性，否则发白。
- 自写 ShaderMaterial 要接对数深度，否则整个被挡住：顶点 `#include <common>`（不能省）加 `logdepthbuf_pars_vertex`，`gl_Position` 后接 `logdepthbuf_vertex`；片元 `logdepthbuf_pars_fragment` 加 `logdepthbuf_fragment`。
- three.js 的 `alphaTest` 比的是贴图透明度 × `opacity`。
- 找深度抢占闪烁：镜头每帧挪亚像素，看相邻帧哪里在变。
- 对照实机定的方块规则：受光面加 0.4 倍贴图亮度的自发光打底；异形方块的面不接投影。
- 暮色维度永久黄昏，参考模型用白天光照是有意的。

## 用户纠正过的
- 不给方块生物加红色：断面、碎屑、濒死都不泛红（09-30）；原版受击变红是游戏行为，照搬（多节 boss 整条一起红，three 里怎么混见 `engine/model/贴图方盒.tsx` 文件头）。
- 娜迦张嘴动画不是需求，别再提。
- 角色看着矮、步频和速度对不上（09-30）：腿的相位跟跑过的距离走，不跟帧号；下蹲靠膝、髋（髋高由两条腿自动算），不整体压扁；玩家身高 1.875 格，显矮多半是姿态和草挡腿，跑道上的草要清。

## 动作（史诗战斗）
- 新式动画的 `Coord` 轨道不处理会躺平；别直接拆欧拉角，先正向运动学再反算骨架参数；手臂 `(angle, roll)` 与 `(180-angle, roll+180)` 等价，插值时挑连续那组。
- 导出脚本还在旧仓库，见 [待办.md](../代码/待办.md)「搬家收尾」。
