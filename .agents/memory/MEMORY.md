# mc-anim 项目记忆

规矩见 `AGENTS.md`。先查这张表，没有的往下找。「入口」页开头另有小表，只点开用得上的那页。

| 要做什么 | 读哪几篇 |
|---|---|
| 写、改打戏 | [打戏怎么做](画面/fight-choreography.md)（要有逻辑、不做回合制、看得清、丝滑的限）、[方块人肢体](画面/blocky-figure-limbs.md)、[方块人姿势](画面/方块人姿势.md)「先看这里」、[创作复盘](优化/创作复盘.md)；配音效加[音效与混音](声音/chapter6-sound-mix.md)，写完跑[动作体检](代码/动作体检.md) |
| 新开一部作品 | [新段](代码/新段.md)、[世界生成](取材/world-generation-rules.md)、[渲染风格](画面/render-style-preference.md)、创作复盘 |
| 改段、改时长 | [架构](代码/架构.md)「段的形状」「时间」、新段、[段长不锁定](代码/segment-length-decoupled.md)；改完跑[影响面](代码/影响面.md) |
| 改渲染、缓存 | [指纹和验收](代码/指纹和验收.md)、[优化总地图](优化/optimization-map.md)、[渲染性能](优化/渲染性能.md)「平时怎么看」「怎么测」「试过不做的」 |
| 从模组取模型、贴图、声音 | [模组资产取材](取材/mod-asset-extraction-playbook.md)；生物加[新生物](取材/新生物.md)，方块加[方块表](取材/方块表.md) |
| 找地形、改世界 | [世界](取材/世界.md)（入口） |
| 加台词、配音 | [配音流程](声音/配音流程.md)、[角色配音](声音/voice-tts.md)、[台词口型](声音/lip-sync.md) |
| 给用户看、出片交付 | 技能 review-round、[给用户看东西](协作/review-folder-preference.md)、[出片流程要快](协作/pipeline-speed-preference.md) |
| 发布 | 技能 film-release、[发布夹](协作/release-folder.md) |
| 派子 Agent、合并 | 技能 subagent-brief、intake-check、[并行子任务](协作/parallel-subagent-worktrees.md) |

## 代码
- [架构](代码/架构.md)（入口）、[命名](代码/命名.md)：写代码前，架构只读对应的一节
- [不攒债](代码/code-health-lessons.md)：做迁移、加依赖、写文档前。[只管结构](代码/architecture-scope.md)：重构前
- [验收比法](代码/verify-comparison.md)：要证明没改画面时。[望远](代码/望远.md)：看远处、小处时
- [数据和资产](代码/数据和资产.md)：找文件、登记资产、腾空间时。[时间轴](代码/时间轴.md)：外部工具读成片时间时
- [管线待办](代码/待办.md)。给外人看的：[从零渲染](代码/从零渲染.md)、[二次开发](代码/二次开发.md)、[外部复用](代码/外部复用.md)

## 优化
- 从总地图挑一页：[渲染速度](优化/optimization-render-speed.md)、[体积和编码](优化/optimization-storage.md)、[画面一致](优化/optimization-determinism.md)、[流程](优化/optimization-flow-scheduling.md)
- [调度](优化/调度.md)：排队、等锁、改资源闸时。[第三轮实测](优化/第三轮实测.md)：只查旧数据

## 取材
- [游戏取材管线](取材/game-sourcing-pipeline.md)：开游戏录制、导结构前。[游戏导表](取材/游戏导表.md)：导群系色和方块表时
- [世界地形](取材/world-real-terrain.md)：改暮色、主世界、边城前。[地面色差](取材/main-world-forest-edge.md)：主世界地面分色时
- [高清材质包](取材/mod-hd-texture-packs.md)：给模组方块换贴图时

## 画面
- [佩刀弯向](画面/katana-orientation.md)：动李樱的刀前。[李樱模型](画面/li-ying-3d-model.md)：改模型、脸前
- [三渲二动画](画面/三渲二动画.md)：做按拍切镜的短片前。[三渲二的坑](画面/three-toon-rendering-pitfalls.md)：写后处理、排闪烁时
- [光照环境](画面/光照环境.md)：调时刻、天气、雾时。[云和天](画面/云.md)：改云时
- [AI 分层图](画面/ai-mv-asset-hierarchy.md)：做 AI 图 MV 前

## 声音和参考
- [场声音](代码/场声音.md)：声音响过段尾时。[配乐卡点](声音/music-sync-workflow.md)：选配乐、定切点前
- [Linker](参考/linker-blender-plugin.md)：定导入、录制、动画的做法前。[给它报问题](参考/给Linker报问题.md)
- 参考片：[打戏](参考/fight-reference-shenshechudi.md)、[飞行](参考/flight-reference-video.md)、[终端 MV](参考/terminal-mv-reference.md)（字幕、界面）、[酒狐 Live2D](参考/live2d-jiuhu-crank-eval.md)
- [参考当场记](协作/reference-intake.md)：用户给了参考时

## 作品（改哪部读哪部）
- 应力转动：[待办](应力转动/pending-work.md)、[第一集重置](应力转动/episode-1-remake.md)、[漫剧改编](应力转动/manju-adaptation.md)（写台词前）、[角色性别](应力转动/character-gender.md)（李樱男、九胡女）、[古城](应力转动/ancient-city-arrow.md)、[边城下坠](应力转动/border-town-fall.md)、[飞行段](应力转动/flight-segments-previs.md)、[一镜到底](应力转动/flight-trajectory-scheme.md)、[打 boss](应力转动/blockout-video-previs.md)
- 四界篇：[定稿](天堂陨落长弓/四界篇.md)、[箭矢参考](参考/heavens-fall-arrow-ref.md)
- 雪傀儡泰坦：[做法](画面/雪傀儡泰坦.md)、[参考片](参考/snow-golem-titan-biomancy-ref.md)
- 酒狐不放水：[现成件](参考/jiuhu-apollyon-dual-blade.md)、`作品/酒狐不放水/需求.md`
- 我参加了我的葬礼：[设定](参考/shenshechudi-tianqiong-mv.md)。每天增加 1%：[已归档](参考/emc-daily-one-percent-trend.md)

## 旧路线和决策
- [纯渲染路线](旧路线/pure-render-route.md)：想用 AI 视频模型前。[旧素材](旧路线/asset-inventory.md)、[迁移](旧路线/迁移.md)：翻旧仓库时。旧段号查 `作品/应力转动/旧名.tsv`
- [开源边界](协作/git-open-source-plan.md)、[内部口径](私有/open-source-internal.md)：写公开文档、改可见性前
- [决策/](决策/)：改系统前读对应的那篇
