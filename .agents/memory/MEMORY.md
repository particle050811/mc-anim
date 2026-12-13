# mc-anim 项目记忆

规矩和文档维护方式见 `AGENTS.md`。旧段号查 `作品/应力转动/旧名.tsv`。

## 协作
- [给用户看东西](协作/review-folder-preference.md) — 先给成片再要意见、预览夹规矩；交付预览前读
- [发布夹](协作/release-folder.md) — 成片、封面、简介、Release；发布版和封面怎么做；发布前读
- [出片流程要快](协作/pipeline-speed-preference.md) — 先查重复渲染、在等的先交、诡异画面照修
- [并行子任务](协作/parallel-subagent-worktrees.md) — 隔离交付、合并核查、交给 Gemini；派子 Agent 前读
- [参考资料当场记](协作/reference-intake.md)
- [Git 与开源](协作/git-open-source-plan.md) — 素材、记忆公开；内部口径在 [私有/](私有/open-source-internal.md)；写公开文档前读

## 代码
- [架构只管结构](代码/architecture-scope.md) — 重构不顺带改画面和规矩
- [代码怎么写不攒债](代码/code-health-lessons.md) — 写代码、迁移前读
- [验收比法](代码/verify-comparison.md) — 优化用 `anim reuse` 验；认指纹前读
- [段长不锁定](代码/segment-length-decoupled.md)
- 文档：[架构](代码/架构.md)（按主题查）、[命名](代码/命名.md)（写代码前读）、[新段](代码/新段.md)、[时间轴](代码/时间轴.md)、[望远](代码/望远.md)、[动作体检](代码/动作体检.md)、[外部复用](代码/外部复用.md)、[从零渲染](代码/从零渲染.md)、[二次开发](代码/二次开发.md)、[管线待办](代码/待办.md)

## 优化
- [总地图](优化/optimization-map.md) — 流程和代码先于渲染时间；分页 [渲染速度](优化/optimization-render-speed.md)、[体积和编码](优化/optimization-storage.md)、[画面一致](优化/optimization-determinism.md)、[流程和调度](优化/optimization-flow-scheduling.md)
- 文档：[渲染性能](优化/渲染性能.md)、[第三轮实测](优化/第三轮实测.md)（原始数据在 `优化/实测/`）、[调度](优化/调度.md)

## 取材
- [世界生成](取材/world-generation-rules.md) — 导入真实游戏世界、不整平；建存档前读
- [游戏取材管线](取材/game-sourcing-pipeline.md) — mcai、地形导入；导数据前读
- [模组资产取材](取材/mod-asset-extraction-playbook.md) — 从 jar 抄模型、贴图、动作、声音
- [模组高清材质包](取材/mod-hd-texture-packs.md)
- [世界地形](取材/world-real-terrain.md) — 暮色 4 倍、主世界史诗地形、边城
- [主世界地面色差](取材/main-world-forest-edge.md) — 没修好的原因
- 文档：[世界和地形](取材/世界.md)、[地形调试](取材/地形调试.md)、[游戏导表](取材/游戏导表.md)、[新生物](取材/新生物.md)

## 画面
- [打戏怎么做](画面/fight-choreography.md) — 照古城重做来，之前的打戏经验不作参考；做打斗前必读
- [方块人肢体](画面/blocky-figure-limbs.md) — 摆姿势前读
- [渲染风格](画面/render-style-preference.md) — 做模型、灯光、特效前读
- [三渲二渲染避坑](画面/three-toon-rendering-pitfalls.md) — MSAA 深度、Z-fighting、高斯泛光/景深、实体贴地与细边排查；写自定义画布或叠体素前读
- [AI 手书生图血缘与防漂移](画面/ai-mv-asset-hierarchy.md) — L0→L3 四层资产血缘、严禁叠改与借构图不垫外部图；做 AI 分层图 MV 前必读
- [李樱 3D 模型](画面/li-ying-3d-model.md)
- [佩刀弯向](画面/katana-orientation.md) — 动刀、鞘前读
- 文档：[云和天](画面/云.md)、[方块人姿势](画面/方块人姿势.md)

## 声音
- [角色配音](声音/voice-tts.md) — 生成配音能不用就不用；配音前读
- [台词口型](声音/lip-sync.md)
- [音效与混音](声音/chapter6-sound-mix.md) — 配音效前读
- [配乐卡点](声音/music-sync-workflow.md)

## 参考
- [Linker](参考/linker-blender-plugin.md) — 定做法前读，报问题见 [给 Linker 报问题](参考/给Linker报问题.md)
- [打戏参考片《设身处地10》](参考/fight-reference-shenshechudi.md)
- [飞行镜头灵感](参考/flight-reference-video.md)；另有飞出大气层参考 BV1PDCYz8E5v、视场角提速参考 BV1KuCWzqEhZ
- [天堂陨落长弓箭矢参考](参考/heavens-fall-arrow-ref.md) — BV1gasC6qEiY 6:43 的箭雨特效和声音；做离弦、箭雨、命中前读
- [终端 MV 灵感](参考/terminal-mv-reference.md) — 做字幕、界面前读
- [天穹葬礼 MV 参考](参考/shenshechudi-tianqiong-mv.md) — 原片、AI 素材和音频口径
- [雪傀儡泰坦 vs 血肉重铸参考](参考/snow-golem-titan-biomancy-ref.md) — 画风、血肉山体、冰雪魔法与变身
- [酒狐摇曲柄与 Live2D 评估](参考/live2d-jiuhu-crank-eval.md) — BV1XVrvBREPB（摇曲柄）与 BV1vgCez2Ekv（`langcore-live2d-studio`）拆解及可行性结论

## 天堂陨落长弓
- [四界篇定稿与复查](天堂陨落长弓/四界篇.md) — 3 号断星定稿、星银与山海余晖旧版、同机位选型、封面与接弓、月爆、群岛命中、连续配乐与片尾。改镜头或再发布前读

## 应力转动
- [待办](应力转动/pending-work.md) — 问「还剩什么」时读
- [角色性别](应力转动/character-gender.md) — 李樱男、九胡女；写台词、注释前读
- [漫剧改编](应力转动/manju-adaptation.md) — 写脚本、台词前读
- [古城一场](应力转动/ancient-city-arrow.md) — 改古城任何一段前读
- [边城下坠](应力转动/border-town-fall.md)
- [飞行段](应力转动/flight-segments-previs.md)
- [一镜到底航线](应力转动/flight-trajectory-scheme.md) — 改 6-穿塔斩首领 前读
- [镜头做法](应力转动/blockout-video-previs.md) — 6-斩娜迦、骑扫帚打 boss 这几段自己的定值，不作新打戏的参考

## 旧路线
- [纯渲染路线](旧路线/pure-render-route.md) — 想用 AI 视频模型前读
- [资产清单](旧路线/asset-inventory.md) — 旧仓库资料位置
- [迁移](旧路线/迁移.md) — 旧项目退役、搬过来改了什么

## 决策
- [决策记录 0001～0020](决策/) — 一篇一个定下的做法和为什么，文件名就是题目；改相关系统前读那篇
