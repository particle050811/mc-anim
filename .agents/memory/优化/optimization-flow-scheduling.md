---
name: optimization-flow-scheduling
description: mc-anim 流程、代码和调度：还没消化的代码债、调度教训，做完的流程改动指向架构.md 等文档；改流程、整理代码、派 Agent 前读
type: project
---

总入口 [optimization-map](optimization-map.md)（流程和代码的优化最重要，11-11）；用户偏好见 [出片流程要快](../协作/pipeline-speed-preference.md)、全局记忆 `resource-concurrency-preference`。11-11～11-30 做完的改动（发布锁只在发布时卡、按秒写、改英文、pipeline 分层、对比和望远工具、`reuse` 四档、`film --draft/--delivery`、`cache gc` 扩类、`--all-works`）做法在 [架构.md](../代码/架构.md)、[命名.md](../代码/命名.md)、[调度.md](调度.md)、`.agents/memory/决策/0006`、`0012`、`0013` 和 CLAUDE.md 命令表。

## 还没消化（11-30）
- `engine/` 除 `core/` 外没定层（[架构.md](../代码/架构.md)「pipeline 分层」末），当时有 7 对子目录双向依赖，最重是 `light <-> voxel`。
- `anim still` 多 worktree 互抢渲染锁，等锁的数见总入口。
- `作品/亚波伦不放水/法术/法术表.ts`（2067 行）要拆开名录和调研，通用件下沉进 `库/`。
- 中文标识符基线（`pipeline/检查/中文标识符基线.txt`，约千个）、共用函数旧副本（`pipeline/检查/副本表.tsv`）没清完；天云水共用、第 8 章新段框架实渲见 [待办.md](../代码/待办.md)。

## 调度教训
- 「优化全流程」先看墙钟；转存别卡在闸里。
- 改闸要数四种场景：无竞争、锁被占、等内存、等放行。
- 看日志分清常态和单次事件。
