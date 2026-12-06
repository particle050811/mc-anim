# mc-anim 记忆

本项目的记忆：用户的原话、决定、偏好、教训、背景。规范以 `CLAUDE.md`、`docs/`、`规矩.toml` 为准；同一件事只写一处，docs 写怎么做，记忆写为什么、用户说过什么（12-06 定）。worktree 里也读写主检出这份，只改文件、不单独提交。旧段号查 `作品/应力转动/旧名.tsv`；资料原件在 agent-context `references/stress-rotation-comic/`。

## 管线（所有作品通用）
- [架构只管结构](architecture-scope.md) — 重构不顺带改画面和规矩；做架构、派重构前读
- [代码怎么写不攒债](code-health-lessons.md) — 命名、外部冲突从根上修、不复制躲过期、上新删旧、合前跑 vitest；写代码、迁移前读
- [并行子任务](parallel-subagent-worktrees.md) — 隔离交付、合并核查、交给 Gemini 怎么交和审；派子 Agent、交接前读
- [出片流程要快](pipeline-speed-preference.md) — 先查重复渲染、在等的先交、赶发布先做要紧的但诡异画面照修（12-05）；改流程、赶发布前读
- [发布夹](release-folder.md) — 新夹放成片、16:9 封面、简介，tar 挂 Release；发布版为完播率剪、封面要激烈（12-05）；发布前读
- [给用户看东西](review-folder-preference.md) — 先给成片再要意见（12-04）、分享版要了才出、预览夹规矩；交付预览前读
- [段长不锁定](segment-length-decoupled.md) — 段长按戏定、不必接帧
- [优化总地图](optimization-map.md) — 流程和代码先于渲染时间（11-11）；分页：[渲染速度](optimization-render-speed.md)、[体积和编码](optimization-storage.md)、[画面一致](optimization-determinism.md)、[流程和调度](optimization-flow-scheduling.md)
- [验收比法](verify-comparison.md) — 优化用 `anim reuse` 验，过期段攒到出片前一次认；认指纹前读
- [世界生成规则](world-generation-rules.md) — 导入真实游戏世界、原版群系大小、不整平；建存档前读
- [游戏取材管线](game-sourcing-pipeline.md) — 取材 mod、mcai、地形导入（方块画不对修兼容，12-01）；导数据前读
- [模组资产取材做法](mod-asset-extraction-playbook.md) — 从 jar 照抄模型、贴图、动作、声音的坑
- [角色配音](voice-tts.md) — IndexTTS、生成配音能不用就不用（12-05）、用户录语气；配音、写台词前读
- [台词口型](lip-sync.md) — 对齐 + Rhubarb、九胡藏 ω、没嘴的点头
- [李樱 3D 模型](li-ying-3d-model.md) — 体素生成源、外观基准
- [参考资料当场记](reference-intake.md) — 用户给的参考当场记，不等要求
- [打戏怎么做](fight-choreography.md) — 快招、不回合制、靠编排分镜不靠整段变速（12-05）、古城原话；做打斗前必读
- [方块人肢体](blocky-figure-limbs.md) — 肘膝连续弯、髋不连、「伪人」姿势要像真人（12-05）；摆姿势前读
- [打戏参考片《设身处地10》](fight-reference-shenshechudi.md) — 打中扭曲、镜头、招式的时间点
- [Linker（开源 Blender 插件）](linker-blender-plugin.md) — 很重要的同定位参考（不叫竞品）；定做法前先读
- [Git 与开源](git-open-source-plan.md) — 素材全部公开（10-30、11-15 重申）；以 `docs/决策/0002` 为准

## 作品·应力转动
- [角色性别](character-gender.md) — 李樱是男的（12-02 纠正），九胡是女的；写台词、注释前读
- [待办](pending-work.md) — 没做完、等用户定、已撤不再提的事；问"还剩什么"时读
- [漫剧改编规则](manju-adaptation.md) — 不照原文、强者风范、角色只说自己知道的；写脚本、台词前读
- [佩刀弯向](katana-orientation.md) — 刃朝下朝外、往下凹；动刀、鞘前读
- [渲染风格偏好](render-style-preference.md) — 画面、自制模型要细腻、古城起要强特效；做模型、灯光、特效前读
- [模组高清材质包](mod-hd-texture-packs.md) — 11-05 调研结论；做材质包前读
- [镜头做法](blockout-video-previs.md) — 6-斩娜迦 要点、伤害数字
- [飞行段](flight-segments-previs.md) — 暮色、主世界飞行段的定值和坑
- [一镜到底航线与镜头](flight-trajectory-scheme.md) — 6-穿塔斩首领；改航线、镜头前必读
- [世界地形](world-real-terrain.md) — 暮色 4 倍、主世界史诗地形、边城机械动力风格（12-04）
- [主世界地面色差](main-world-forest-edge.md) — 没修好的原因；再碰前读
- [边城下坠](border-town-fall.md) — 边城一场的决定和坑
- [古城一场](ancient-city-arrow.md) — 古城借刀到 12-05 发布、剧情和打斗要求、硬限制；改古城任何一段前读
- [音效与混音](chapter6-sound-mix.md) — 只用游戏原声、分档、峰值封顶、放箭要狂风（12-05）；配音效前读
- [配乐卡点](music-sync-workflow.md) — 自己分析切点、Wasted 网格、古城 Suno 配乐
- [飞行镜头灵感](flight-reference-video.md) — 超远视距高速飞行 + Wasted
- [终端 MV 灵感](terminal-mv-reference.md) — world.execute(me)；做字幕、界面前读

## 旧仓库与已停用路线
- [纯渲染路线](pure-render-route.md) — 不用 AI 出片的理由（AI 出图出视频的经验在 image-flow 项目记忆）；想用 AI 视频模型前读
- [资产清单](asset-inventory.md) — 旧仓库资料、设定库的位置
