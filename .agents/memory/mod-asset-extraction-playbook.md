---
name: mod-asset-extraction-playbook
description: 从游戏和模组 jar 照抄模型、贴图、动作、特效、声音的坑，和用户纠正过的；加新角色、物品、特效、界面前读
type: project
---

2026-11-11 删减。导出步骤和产物以 mc-anim `sourcing/extract.toml`、`anim extract --help`、`docs/新生物.md` 为准；下面的组件名在 mc-anim 里搜得到，旧仓库路径查数据根 `迁移/搬家表.tsv`。管线和取材 mod 见 [游戏取材管线](game-sourcing-pipeline.md)。

原则：能从游戏或模组文件照抄的就照抄（尺寸、贴图、动作都有出处），不凭感觉手搭。导出结果不手改，重导用 `anim extract`。

## 通用
- 贴图存 PNG 文件，不塞 base64 进 JSON（用户 09-30：为了长期可维护）。贴图**同步加载**，不要改成异步：Remotion 逐帧渲染会漏帧。
- 顶点色先从 sRGB 转线性，否则发白。
- 逻辑写在 class 里的常量用 `javap -c -p` 反汇编读。混淆字段名：反汇编注册类，把 `ldc` 字符串和紧随的 `putstatic` 配对。有开源仓库的（Epic Fight）读 GitHub 源码更省事。
- 下模组：Modrinth API 的 `game_versions` 要用 `curl --get --data-urlencode`；CurseForge 独占的用 `api.cfwidget.com/<项目ID>` 查文件 ID，再从 `mediafilez.forgecdn.net/files/<前4位>/<其余去前导0>/<文件名>` 下。
- zsh 里循环变量别叫 `path`。

## 各类资产的坑
- Java 方块、物品模型（`BlockModel`）：按方块状态取朝向（机械动力外壳要 `create:encased_fan[facing=north]`）；`shade:false` 的面用不受光材质，否则自带假阴影再叠光照会黑成一团。原版弓按 pull 换 bow_pulling_0/1/2。
- 游戏实体：模型是客户端代码，召唤拿不到，用字节码小栈机跑 `create()` 导（配方里的 `导出实体模型`）；部件名靠字符串拼接的，要 `javap -v` 才看得到模板。暮色森林 4.3 的 boss 默认用非 New 那套模型；九头蛇的头和脖子是独立实体，`HydraModel` 自带的假头不画。
- 基岩模型：X 轴反；旋转 `[x,y,z]` → 欧拉 `(-x,-y,z)` ZYX；pivot 是绝对坐标；box UV 尺寸取整；动画文件里藏着哪些骨骼显示（不处理会叠出面具和多套五官）；玩家模型再乘 `height_scale`（默认 0.7）。YSM 内置模型在 jar 里明文，酒狐 22 套换路径重导即换装。`.mcpack` 资源包同样处理，manifest 里记作者和转载说明。
- OBJ（拔刀剑）：v 写 `1-v`；行列式为负面会翻。
- 箱子（Lootr）：展开图和生物上下相反；开过以后换 `_opened` 贴图（盖子一开始翻就换、关上不换回）。
- 九胡：YSM「大正女仆酒狐」，身高 1.69 格，CC BY-NC-SA 4.0。李樱见 [李樱 3D 模型](li-ying-3d-model.md)。
- 人形 NPC 皮肤：从三视图逐格取色出 64×64 皮肤；外层只留凸出部件，面甲眼缝留空露里层。
- 粒子：数量照搬会糊屏，可以减数量，不改单粒大小和寿命。
- 方块碎块：BlockMesh 的 `hide` 数组一变就整个重建，每种组合用同一个数组对象。
- 夜幕刀光：拖尾逻辑在 Epic Fight 本体，武器参数在夜幕 jar 的 `item_skins/*.json`；拖尾存世界坐标，按真实刀位取样；泛光在 sRGB 编码后的数值上算。
- 原版受击变红：three 里先把线性贴图转回 sRGB 再混；多节 boss 整条一起红。
- 声音：1.20.1 客户端 jar 里没有声音，原版从 Prism 资源索引取，模组从各自 jar 取。播放规则见 [音效与混音](chapter6-sound-mix.md)。
- 原版 1.21 物品（下界合金长矛）：客户端 jar 从 Mojang piston-meta 下。
- 殖民地蓝图：只留外壳、补回只能从下面看到的格子；院子小品要拿掉重叠的草地体素防闪。12-04 起边城改成机械动力风格（`作品/应力转动/地点/边城/机械动力/`、`布局/`），殖民地蓝图和要塞式城墙停用了，代码还留着。
- 思索界面：版式从 create jar 内嵌的 Ponder 反汇编读出；说明框不支持单词变色，要强调就整框换色。
- 像素字：ascii、nonlatin_european 加 unifont。
- 结构指南针：jar 只有平面贴图，照贴图量尺寸搭成立体。贴图没有的部件不加，加厚只往正面长（用户 10-11「我什么时候说过要挂环了？ 再厚一点吧」）。
- 无缝玻璃窗：在片场高空临时搭、`mcai mesh` 导出再 undo（mesh 能导连接纹理）。自己摆整格镂空方块两面都画会抢深度闪。

## 渲染上的坑
- 自写 ShaderMaterial 要接对数深度，否则整个被挡住看不见：顶点 `#include <common>`（不能省）加 `logdepthbuf_pars_vertex`，`gl_Position` 后 `logdepthbuf_vertex`；片元 `logdepthbuf_pars_fragment` 加 `logdepthbuf_fragment`。
- three.js 的 `alphaTest` 比的是贴图透明度 × `opacity`。
- 找深度抢占闪烁：镜头每帧挪亚像素，看相邻帧哪里在变。
- 对照实机得出的方块渲染规则：受光面加 0.4 倍贴图亮度自发光打底；异形方块的面不接投影。
- 暮色维度永久黄昏，参考模型用白天光照是有意的。

## 用户纠正过的
- **不要给方块生物加红色**（用户 09-30）：断面、碎屑、濒死都不泛红。原版受击变红是游戏行为，照搬。
- 娜迦张嘴动画不是需求，不要再提。
- 角色「看着矮、步频和速度对不上」（用户 09-30）：腿的相位跟跑过的距离走，不跟帧号（李樱一个周期约 2.7 格，冲刺约 8 米/秒）；骨架有膝、肘，髋高由两条腿自动算，不用整体压扁表达下蹲；玩家身高 1.875 格，显矮多半是姿态和草挡腿，跑道上的草要清。

## 动作（史诗战斗）
- 新式动画的 `Coord` 轨道不处理会躺平；不要直接拆欧拉角，先正向运动学再反算骨架参数；手臂 `(angle, roll)` 与 `(180-angle, roll+180)` 等价，插值时挑连续那组。
- 导出脚本还在旧仓库（外置固态），见 mc-anim `docs/待办.md`「搬家收尾」。

## 验证
- 镜头改动抽十几帧看（`anim still` 一次给多个帧号）。要对照实机画面用取材 mod 截图（屏幕截图那条路会被游戏菜单卡死）。
