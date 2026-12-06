---
name: linker-blender-plugin
description: Linker（BaiGave 的开源 Blender 插件，和 mc-anim 同一定位、用户大概率要参考它的做法）是什么、10-30 对比的结论、借了什么、11-15 地形体积和 11-16 面合并实测（选项没文档、精简模式、借来的合并键修复）；用户说「那个 Blender 插件」、定做法、做打戏或录制前先读
type: reference
---

用户说「那个 Blender 插件」「和我类似定位的 Blender 插件」，指的就是 **Linker**。

用户 11-11：「这个是非常重要的 和我们同一定位的东西 我大概率要参考他的做法 也不能说竞品吧 因为我们两个都是开源的」。所以不要叫它竞品，要当同一定位的参考项目：做新功能、定做法（导入、动画、录制、打戏 K 帧）之前，先看 Linker 是怎么做的。

## 是什么（2026-10-30 看了 B 站宣传片后整理）

用户 11-11：B 站视频只是介绍插件功能。做法要从插件本身找：官网下载的插件包里有给 Agent 用的 skill，打戏怎么 K 帧就写在里面。


- 作者 BaiGave（B 站）。宣传片 BV1B8xq6BEQc（https://www.bilibili.com/video/BV1B8xq6BEQc/），标题：「Blender 直接加载 MC 光影包！还能导入模组地图、实体、实体动作和方块实体｜Linker 宣传片」，约 2 分半，没有旁白，功能是按字幕逐帧读出来的。
- 配套的渲染器叫 **Nacre**：在 Blender 里实时跑 MC 光影包（Photon、IterationRP、Revelation 都行），也能路径追踪。
- 能做的：
  - 导入 MC 世界，含模组方块、实体、方块实体；在地图上框选范围导入（演示过 5100 区块的整城）。
  - 通用 GeckoLib 动画。
  - 实体外观变体。
  - 游戏内录制。
- 许可（11-11 读 beta.1.0.17 包）：
  - Blender 插件开源，GPL-3.0-or-later，Python 源码在安装包里。
  - 游戏端 mod 是 All Rights Reserved。
  - Nacre 是专有软件，有「个人专业版」订阅和永久授权的「创始人版」。
  - 源码仓库不公开；安装包从官方发布仓库 GitHub `Linker-DEV-Team/linker-releases` 下载。官网 baigave.cn 从本机连不上，连接被重置。
- **给 AI 用的 skill 在插件包里**：没有 SKILL.md，起 skill 作用的是 `AI_PROMPT.md`、`AGENTS.md`、`features/automation/knowledge/` 下 10 份文档。打戏在 `animation.md` 第 7 节。存了一份在 `~/Developer/company/agent-context/references/stress-rotation-comic/linker-skill/`，要点并进了 [打戏怎么做](fight-choreography.md)。
- **动作从哪来**：
  - 游戏内录制：最高 60 fps，停录后曲线改 LINEAR 并稀疏化。
  - 原版和模组自带的动作：含 GeckoLib，攻击可以按事件排进时间轴。
  - 导入 Bedrock、GeckoLib、Blockbench 动画文件。
  - 手 K：文档说表演以手 K 为主。
  - 没适配 Epic Fight。
- **rig**：游戏实体（包括原版玩家）照游戏的几块，没有肘和膝。YSM 等文件角色点选肩、肘来绑：两段用两骨 IK（带极向目标），三段以上用链 IK。
- 包里带 YSM 2.6.5 默认动作库（CC0），存在 `~/Developer/company/agent-context/references/stress-rotation-comic/linker-skill/ysm-默认动作/`。

## 作者在宣传片评论区的说明（置顶评论，2026-10-30 20:22；用户 11-11 贴来）

用户 11-11 嫌 10-30 看完宣传片没记下来：「这么重要的信息 不要我再提了」。

- **官网**：baigave.cn（下载在这里）。
- **收费**：只有 Nacre 光影渲染器要开通 Pro，其它都免费。宣传片面板上的「Personal Pro activated」就是这个。
- **环境**：Windows x64，Blender 5.0–5.2。本机是 macOS，跑不了；要试就用 Windows 渲染笔记本（[Windows 渲染笔记本](~/Developer/company/agent-context/memory/global/windows-render-laptop.md)）。
- **状态**：Beta 测试版，作者自己说「bug 肯定也不少」。
  - 只有 NeoForge 1.21.1 稳定支持，其他版本还在实验，可能导不全或报错。我们取材用的是 Forge 1.20.1（Goety、启示录），正好不在稳定范围里。
  - 模组和光影包没法一个个适配：有些模组的方块、实体、动作，某些光影包和选项会缺东西或跑不起来。
  - 片里标「实验性」的功能还很不稳定：节点材质、在视口里玩 MC、编辑运行中的世界、逐层看地形。
  - 片子里的渲染设置开得比较高，实际速度和画质看显卡和场景大小。
- **反馈渠道**：B 站评论区，或 QQ 群 1060350010。反馈要带版本号、报错截图和出问题的 .blend 文件。
- 片里用到的模组、光影、模型、音乐都写在视频简介里。

## 10-30 对比的结论（当时给用户的建议）

- 画面上限 Blender + Linker 更高：真光影包、路径追踪，还有 MCprep、Mine-imator 那一圈的生态。
- 做连载漫剧这种长篇，我们的路更合适：
  - Agent 写 TS 就是在做片子，能 diff。
  - 台词、音效、字幕、指纹、交付在一条管线里。
  - 渲染结果确定。
- 建议两边一起用：Remotion 当主干，要写实光影的镜头单独用 Blender 渲成帧序列，登记成资产再放进段里。
- 值得借的四项，按投入产出排：
  1. 通用 GeckoLib、基岩动画播放器
  2. mcai 能录制
  3. 实体外观变体
  4. 生物批量导入

## 后来借了什么

- 录制路线：用户 11-10「可以弄录制路线，我看那个 Blender 插件也是录制路线」→ `docs/决策/0016-法术录制.md`。
- 11-11 用户嫌打戏是「老奶奶回合式战斗」，让看 Linker 的工作流里打戏怎么 K 帧，调研报告在 `~/Developer/company/agent-context/references/stress-rotation-comic/linker-打戏调研-20261111.md`；结论并进 [打戏怎么做](fight-choreography.md)。

## 代码质量和兼容做法（2026-11-15 读 beta.1.0.20 包）

- 发布仓库开着 issue，但作者认的反馈渠道是 B 站和 QQ 群；GitHub 组织下只公开这一个仓库。
- Blender 插件 Python 47.9 万行、2085 个文件。函数中位 8 行，重复 0.6%，没有裸 except、没有 TODO，按模块写了说明，不算屎山。
- 弱点：
  - 复杂度集中在 Nacre 渲染器和 nlang 编辑器，最长的函数 1140 行，最高复杂度 242。
  - 吞异常 1541 处，参数类型标注只有 8%。
  - 测试没随包发。
- 游戏端 mod 不开源，只看了类名。
- 兼容分两层：
  - 通用路：`PoseBytecodeCompiler` 把已装模组渲染器、tick 的 JVM 字节码编成 Pose IR，在 Blender 里解释执行。
  - 再加按模组特判：jar 声明 54 个模组，`compat/mods` 下 64 个包，按字节占 18.4%；Python 侧 12 个模组；部分模组锁死窄版本区间。
- 原生代码（同日看包）：
  - C++（GPL，源码在包里的 `gpl-source.zip`）照每个 Blender 小版本单独编一份 dll，直接写 Blender 内部结构，绕开 Python API 提速；从 5.0.0 到 5.3.0 每版各一份，Blender 每出一版就要重编。
  - Rust：粒子模拟（rayon 并行）和 Pose IR 虚拟机。
  - 闭源二进制：Nacre 的 Vulkan 渲染器、Hydra 渲染代理、DLSS、RIFE 补帧、授权进程、更新器。

## 地形体积和耗时对比（2026-11-15，笔记本实测）

同一台笔记本（7940H）、同一份存档快照：原版 NeoForge 1.21.1 测试世界，种子 20261107，`D:\linker-test`。比的是两块 1024×1024、全高的地：稀疏（海加平原，x −256～767、z −448～575）和密集（山地，x −2048～−1025、z −2352～−1329）。我们这边用临时世界声明烘包，放在 `D:\mc-anim-linker-cmp`，脚本 `量框.ts`。

| | 稀疏 | 密集 |
|---|---:|---:|
| MC 存档 .mca（框内 4096 区块） | 34.5 MB | 36.3 MB |
| Linker 1.0.20 不剔洞穴（ALL 分组，.blend） | 606.6 MB / 158 s | 857.3 MB / 164 s |
| Linker 1.0.20 `cull_caves` | 369.4 MB / 79 s | 470.6 MB / 85 s |
| 我们默认（只存地表附近）第 0 级 | 1.05 MB | 1.63 MB |
| 我们全高 第 0 级 | 2.65 MB | 4.19 MB |

- 我们这边的耗时：默认版烘焙两块共 40 s，全高版 75 s，按整个区域文件烘、比框稍大。第 0 级单线程解码 0.17～0.90 s，解码加出网格 1.9～8.1 s。
- 平原那块逐步拆（11-15 实测，框内第 0 级，MB = 10⁶）：.mca 34.46 → 只留方块和群系 15.68 → 换我们的区段（格式 1，每列分段 + gzip，全高）19.34 → 只存地表附近 5.27 → 逐格预测（未训练）2.14 → 每包训练 1.79 → 可见变换 1.05。全高那一路：19.34 → 7.99 → 6.99 → 2.65。格式 1 比 MC 自己的位压缩还大（多了邻圈、群系按格存）。脚本是 scratchpad 的 `逐步.ts`，在笔记本对照代码里跑，烘焙要临时留训练输入。
- Linker 的 .blend（平原不剔洞穴）：1565 万面、全是 1×1 不合并，不压缩 4.63 GB、zstd 604 MB，贴图只占 0.88 MB，所以换高清材质包几乎不变大。
- Linker 存的是做好的网格（.blend，zstd 压缩），我们存的是方块、渲染时现出网格，所以体积差两三个数量级。
- `cull_caves` 是用户让作者加的，1.0.20 起有。`world.import` 的参数，只在实际编译区块时生效，读 Voxy 缓存时不起作用。
  - 11-15 第一次测时山地剔洞穴「卡住」，起初以为是 cull_caves 的 bug，查下来根因是测试玩家（生存模式）刚被幻翼打死：服务端发现玩家已被移除，就悄悄结束任务、不通知客户端，客户端等满 5 分钟报 `range_bake_progress_stalled`，source_capture 0/N。死亡状态存在 level.dat 里，所以重启客户端也一直卡。在游戏里点「重生」就恢复。和 cull_caves 无关，玩家活着时剔洞穴正常。
  - 测试世界的玩家还是生存模式，客户端开久了（约 3 个游戏日不睡）会再刷幻翼；遇到 `range_bake_progress_stalled` 加 0/N，先看玩家是不是死了。
  - 11-15 报给了作者：https://github.com/Linker-DEV-Team/linker-feedback/issues/2 。作者的反馈仓库每两小时由 AI 自动查一遍、尝试修复，回复会写在原 issue 里；补充材料也回复在原 issue，不新开。报问题的做法写在 mc-anim `docs/给Linker报问题.md`。
  - 诊断包：automation_client 没有导出诊断包的子命令，11-15 在 #2 请作者加了。临时办法是在后台 Blender 里 register 插件，再调 `bpy.ops.linker.export_diagnostics(filepath=…, reveal=False)`，会同步写出 ZIP。这样导的包没连游戏，游戏端那几项是空的。包里的用户目录已换成 `<USER>`、令牌已换成 `<REDACTED>`。

## 面合并（2026-11-16 实测，平原 1024）

- **Linker 的选项文档里基本没写**：插件包没有说明，只有界面悬停提示和中文翻译。要知道有什么选项、怎么起作用，得读插件 Python 源码，或在笔记本上用 javap 看游戏端 jar（解开的在 `D:\linker-test\inspect\jar-1.0.20`）。
- **Blender 里后处理合并**（默认 UNIVERSAL 导的文件）：平原面 −19%、zstd −10%，山地面 −8%、zstd −6%；要 18～25 GB 内存。合得少是因为 AO 和群系色烘在每个角的颜色里，41%～61% 的面四角不同色。预览 `预览/1116-0552-Linker面合并/`，代码在笔记本 `D:\linker-test\merge\`。
- **Linker 自带的「Blender 精简」兼容模式**（`BLENDER_OPTIMIZED`）：面只少 9.5%，体积 −2%，顶点反而 +21%；但导入 158 → 115 s、打开 7.2 → 4.2 s、EEVEE 近景渲染快 25%～38%，主要是丢了光照图 UV、每角颜色这些属性。画面几乎一样，只有岸边草丛几小块（植物换成「植被 · 双面」材质）。丢了光照图，方块光源（火把、萤石）的影响没测。数字和图在 `预览/1116-0636-Linker精简模式/`。
  - 命令行导入用不上它：`world.import` 没这个参数，它是场景属性 `scene.linker_bake_compatibility_mode`，而 automation_client 起的 Blender 带 `--factory-startup`，永远是 UNIVERSAL。绕法：做一个这项设好的空 .blend，请求里加 `"input_blend": "<路径>"`（笔记本上现成的 `D:\linker-test\精简输入.blend`）。
  - 游戏端合并在 `RenderableBakeGreedyMesher`，合并键 `GreedyGroupKey` 要求：同一 16³ 区段、面的深度（plane）相同、四角 UV 相同（草方块顶随机转向，相邻只有 1/4 能合）、四角颜色相同（AO）、染色和发光相同。
- **我们自己的渲染器早就在合并**（`engine/voxel/网格.ts`，32×32 区段贪心合并，照 Voxy）：随机转向在着色器里按世界坐标算、AO 走屏幕空间、朝向明暗交给灯光，都不进网格，所以大片草地能并成一张。同一块平原 394 万面（Linker 1566 万），但我们的包先做了可见变换、没有洞穴面，不能全归功于合并。剩下的面六成是花草。预览 `预览/1116-0628-我们的面合并/`。
- **从 Linker 借来的修复**：照它的合并键，我们的合并键补上了面深度和面内 UV 映射（mc-anim 提交 9d42b4d0），修了下半砖挨上半砖时顶面错半格、横放原木 x 挨 z 时树皮纹转错 90° 两个 bug。全片 `anim reuse` 时认不下的地形段先查是不是这条。
- **借来的优化想法，用户定先不做**：花草改双面面片（Linker 精简模式就是给植物用双面材质），每株 4 面变 2 面，抽样省 13%～30% 的面。做法和量法记在 mc-anim `docs/待办.md`「管线速度」和 [渲染速度](optimization-render-speed.md) 第 6 条。
- 用户 11-16 问「只有 bug 修复 没有值得借鉴的优化吗？」：拿 Linker 对比时，除了找出我们的 bug，也要主动列出它值得借的优化（哪怕暂时不做），一起报。
