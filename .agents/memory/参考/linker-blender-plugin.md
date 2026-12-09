---
name: linker-blender-plugin
description: Linker（BaiGave 的开源 Blender 插件，和 mc-anim 同一定位的参考项目）：用户定的态度和做法、是什么（许可、环境、skill、动作来源、rig）、10-30 对比结论、借了什么、11-15 代码和地形体积、11-16 面合并实测；用户说「那个 Blender 插件」、定做法、做打戏或录制、拿它比优化前读
type: reference
---

用户说「那个 Blender 插件」「和我类似定位的 Blender 插件」，就是 **Linker**。

## 用户定的
- 不叫竞品（两边都开源），当同一定位的参考项目：做新功能、定做法（导入、动画、录制、打戏 K 帧）前先看它怎么做（11-11）。
- 做法从插件包里找：B 站视频只介绍功能，给 Agent 用的 skill 在包里（11-11）。
- 拿它对比时，除了找出我们的 bug，也主动列出它值得借的优化（哪怕暂时不做）一起报（11-16）。
- 它的资料当场记进来，不等用户再提（[参考资料当场记](../协作/reference-intake.md)）。给它报问题照 [给Linker报问题.md](给Linker报问题.md)。

## 是什么
- 作者 BaiGave（B 站），宣传片 BV1B8xq6BEQc。能导入 MC 世界（含模组方块、实体，框选范围，演示过 5100 区块整城）、通用 GeckoLib 动画、实体外观变体、游戏内录制；配套渲染器 **Nacre** 在 Blender 里实时跑 MC 光影包（Photon、IterationRP、Revelation），也能路径追踪。
- 许可：插件 GPL-3.0-or-later（Python 源码在安装包里）；游戏端 mod All Rights Reserved；Nacre 专有，只有它收费（「个人专业版」订阅、永久的「创始人版」）。源码仓库不公开，安装包从 GitHub `Linker-DEV-Team/linker-releases` 下；官网 baigave.cn 本机连不上。
- 环境：Windows x64、Blender 5.0–5.2，本机跑不了，用 [Windows 渲染笔记本](~/Developer/company/agent-context/memory/global/windows-render-laptop.md)。Beta（作者 10-30 置顶评论）：只有 NeoForge 1.21.1 稳定，我们取材用的 Forge 1.20.1（Goety、启示录）不在稳定范围；有的模组、光影包会缺东西，标「实验性」的功能很不稳定。
- 给 AI 的 skill：没有 SKILL.md，起作用的是 `AI_PROMPT.md`、`AGENTS.md`、`features/automation/knowledge/` 下 10 份文档；存了一份在 `~/Developer/company/agent-context/references/stress-rotation-comic/linker-skill/`，打戏要点并进了 [打戏怎么做](../画面/fight-choreography.md)。
- 动作来源：游戏内录制（最高 60 fps，停录后曲线改 LINEAR、稀疏化）；原版和模组自带动作（含 GeckoLib，攻击按事件排进时间轴）；导入 Bedrock、GeckoLib、Blockbench 动画；手 K（文档说表演以手 K 为主）。没适配 Epic Fight。
- rig：游戏实体（含原版玩家）照游戏的几块，没有肘膝；YSM 等文件角色点选肩、肘来绑，两段两骨 IK（带极向目标），三段以上链 IK。包里的 YSM 2.6.5 默认动作库（CC0）存在上面 `linker-skill/ysm-默认动作/`。

## 10-30 对比结论
- 画面上限 Blender + Linker 更高（真光影包、路径追踪、MCprep 和 Mine-imator 那一圈生态）；做连载长篇我们的路更合适：Agent 写 TS 就是在做片子、能 diff，台词、音效、字幕、指纹、交付在一条管线，渲染结果确定。
- 建议两边一起用：Remotion 当主干，要写实光影的镜头单独用 Blender 渲成帧序列、登记成资产放进段里。
- 值得借的四项（按投入产出）：通用 GeckoLib、基岩动画播放器；mcai 录制；实体外观变体；生物批量导入。

## 借了什么
- 录制路线（用户 11-10 说它也是录制路线）：[0016-法术录制.md](../决策/0016-法术录制.md)；字节码翻译动作的想法来源见 `.agents/memory/决策/0007`。
- 打戏 K 帧（11-11）：调研 `~/Developer/company/agent-context/references/stress-rotation-comic/linker-打戏调研-20261111.md`，结论在 [打戏怎么做](../画面/fight-choreography.md)。
- 我们的合并键照它补上了面的深度和面内 UV 映射（提交 9d42b4d0，修了两个 bug，[待办.md](../代码/待办.md)「世界」）；花草改两面画（11-16 用户定做、已合，[渲染性能.md](../优化/渲染性能.md)「花草两面画」）。

## 代码（11-15 读 beta.1.0.20 包）
- 插件 Python 47.9 万行，不算屎山（函数中位 8 行、重复 0.6%、无裸 except）；复杂度集中在 Nacre 和 nlang 编辑器，吞异常 1541 处，类型标注 8%，测试没随包发。游戏端 mod 不开源，只看了类名。
- 兼容两层：通用路 `PoseBytecodeCompiler` 把已装模组渲染器、tick 的 JVM 字节码编成 Pose IR 在 Blender 里解释执行；再按模组特判（jar 声明 54 个模组、`compat/mods` 64 个包，部分锁死窄版本）。
- 原生代码：C++ 照每个 Blender 小版本各编一份 dll、直接写 Blender 内部结构绕开 Python API，Blender 每出一版就要重编；Rust 做粒子模拟和 Pose IR 虚拟机；Nacre 渲染器、DLSS、RIFE 补帧、授权进程等闭源。

## 地形体积（11-15 笔记本实测）
- 同一份原版存档（`D:\linker-test`，种子 20261107）两块 1024×1024 全高的地，稀疏（海加平原，x −256～767、z −448～575）、密集（山地，x −2048～−1025、z −2352～−1329）：.mca 35～36 MB；Linker 1.0.20 .blend 不剔洞穴 607～857 MB（导入 158～164 s）、`cull_caves` 369～471 MB（79～85 s）；我们第 0 级默认 1.05～1.63 MB、全高 2.65～4.19 MB，两块烘焙 40 s（全高 75 s）。对照代码在 `D:\mc-anim-linker-cmp`（`量框.ts`）；平原那块逐步拆见 [0011-地形压缩.md](../决策/0011-地形压缩.md)。
- 差两三个数量级是因为它存做好的网格（平原 1565 万面全 1×1 不合并，zstd 604 MB，贴图只占 0.88 MB），我们存方块、渲染时现出网格。
- `cull_caves` 是用户让作者加的（1.0.20 起），只在实际编译区块时生效，读 Voxy 缓存时不起作用。
- 坑（docs 没写）：测试玩家被幻翼打死后，服务端悄悄结束任务、不通知客户端（`source_capture` 0/N）；死亡状态存在 level.dat，重启客户端也一直卡；约 3 个游戏日不睡就会再刷幻翼。

## 面合并（11-16 实测，平原 1024）
- 选项基本没文档（只有界面悬停提示和中文翻译）：读插件 Python 源码，或在笔记本上 javap 游戏端 jar（解开的在 `D:\linker-test\inspect\jar-1.0.20`）。
- Blender 里后处理合并：平原面 −19%、山地 −8%，要 18～25 GB 内存；合得少是因为 AO 和群系色烘在每角颜色里，41%～61% 的面四角不同色。预览 `1116-0552-Linker面合并`，代码在笔记本 `D:\linker-test\merge\`。
- 自带「Blender 精简」模式（`BLENDER_OPTIMIZED`）：面只少 9.5%、顶点反而 +21%，但导入 158 → 115 s、打开 7.2 → 4.2 s、EEVEE 近景快 25%～38%（丢了光照图 UV、每角颜色），画面几乎一样，方块光源的影响没测。预览 `1116-0636-Linker精简模式`。命令行用不上（场景属性，automation_client 起的 Blender 带 `--factory-startup`）：请求里加 `"input_blend"` 指向设好这项的空 .blend（笔记本 `D:\linker-test\精简输入.blend`）。
- 游戏端合并键 `GreedyGroupKey`：同一 16³ 区段、面深度相同、四角 UV 相同（草方块顶随机转向，相邻只有 1/4 能合）、四角颜色（AO）、染色和发光都相同。
- 我们的渲染器早在合并（`engine/voxel/网格.ts`，照 Voxy）：随机转向、AO、朝向明暗都不进网格，同一块平原 394 万面对它 1566 万；但我们先做了可见变换、没洞穴面，不全是合并的功劳，剩下的面六成是花草。预览 `1116-0628-我们的面合并`。
