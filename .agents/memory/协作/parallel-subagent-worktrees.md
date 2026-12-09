---
name: parallel-subagent-worktrees
description: 派并行子 Agent 时文档没写的经验：整合分支、任务书点名新工具、合并核查、协作浪费实测和没定的事、交给 Gemini 怎么交和审、资源；派子 Agent、交接、合并前读
type: project
---

worktree 的开法、合并、清理、谁渲整段、派活写 `--tele` 见 `CLAUDE.md`、[调度.md](../优化/调度.md)、[0012-调度.md](../决策/0012-调度.md)；`anim cues` 生成表的合并冲突见 [新段.md](../代码/新段.md)「anim cues 和生成的两份文件」；子 Agent 的预览怎么并见 [给用户看东西](review-folder-preference.md)。任务书的通用部分见技能 subagent-brief，审交回来的活见技能 intake-check（12-06 起），这里只记技能里没有的教训。

## 派活和合并
- 多分支时先合进一条整合分支，在上面做配音、完整参考，再合进 main。
- 新做的工具要在任务书里点名，子 Agent 多半想不到用（11-15 手里有望远，还是裁图放大）。
- 派前说清它占哪个 worktree、做完就删，不然别的会话删不了（11-06）。
- 冲突多在共用表（段清单和登记文件、mcai help、注释里的段名）：两边都留；有分支改了段名，别的分支在旧段名上改的路径跟着改。
- 合进 main 后另派一个只核查不改的 Agent，逐条对原始要求、抽帧、量电平：它抓到过各组自称没问题的错（响度不够、画面被遮挡、文档没跟着改）。
- `git worktree remove` 会连被忽略的真实文件一起删：删前 `git ls-files --others --ignored --exclude-standard` 清点，没进主检出的挪进数据根 `archive/`。

## 协作浪费实测（11-01～11-06）
- 显卡只有一块，同时派几个出图的 Agent 不会变快（渲染锁排队 4.4 小时）；合并冲突集中在 `分镜.ts`、`清单.ts`、资产锁、资产表、`sourcing/extract.toml`。为此做了 `anim wt new`、资产锁一件一个文件、`分镜.ts` 按串拆、渲染浏览器挪到数据根、整段渲染走 `--low-priority`。
- 资产表不拆：人写的表拆成上千个小文件不好改。git `merge=union` 不行：两边各追加一条时，相同的 `[["资产"]]` 行被并成一行，TOML 就坏了。
- 等用户定（11-06 提，没回）：共用表（`清单.ts`）由一个 Agent 统一登记。

## 交给 Gemini 接手（12-04～05）
- 用户的 Claude 周额度用完时会把活交给 Gemini（在反重力里跑），额度恢复后 Claude 再审。
- 交接夹放 agent-context `references/<项目>/`（会话临时目录会被清），写停在哪、下一步、要用户定的事。
- 任务书写用户原话（改掉识别错字）、帧号对到段、起改的基线提交、先出方案再动大工程的节点（改剧情先出剧本，重做场景先出方案静帧），写明照仓库 CLAUDE.md 的纪律；另附一段能直接贴给 Gemini 的开场提示词。
- 12-04 古城第五轮用户定：Gemini 做完照仓库流程出成片、开预览，用户点头后自己合 main，不等 Claude 审。
- 审它的活照测量和抽帧，不照它的自评：12-05 审五轮，说明里尽是「彻底」「零」「100%」，用户看成片仍报了 13 条；它还改了全片共用的特效，合进 main 别的章也会跟着变（破坏做过头见 [古城一场](../应力转动/ancient-city-arrow.md)）。
- 范围止损与长会话分拆（12-04～06 复盘）：单轮交付完就收口验收，不在同一会话或临睡前顺手扩改未立项范围（12-04 晚做完古城五轮后顺手重做 `第一集前半段` 烧掉 16 个子 Agent、2.87 亿 tokens、2.72h 渲染，次日单发古城后至今未合）；未获用户点名的「疑似画面问题」（如 12-06 爆炸灯压暗 B 版烧 151.5M cache 后全弃）先出单镜对比图让用户判是不是问题，不直接整片重渲；长会话多次压缩后主动换新会话，避免语种漂移和遗忘已定事实（如角色性别）。

## 资源
- 资源允许就并行，负载太大就一个一个来，子 Agent 个数也按负载定（10-04、10-05，`.agents/memory/决策/0012`）；见全局 [并发看资源](~/Developer/company/agent-context/memory/global/resource-concurrency-preference.md)、[Claude Code 工作流的坑](~/Developer/company/agent-context/memory/global/claude-code-workflow-pitfalls.md)。长任务加 `caffeinate -i`。
