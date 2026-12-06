---
name: optimization-flow-scheduling
description: mc-anim 流程、代码和调度：11-30 现状（check 全绿、已做完的 11-11 项、剩余流程/代码债和调度现状与教训）；改流程、整理代码、派 Agent 前读
type: project
---

2026-11-30 更新。总入口 [optimization-map](optimization-map.md)（用户 11-11 定流程和代码的优化最重要）。调度细则在 mc-anim `docs/调度.md`、`docs/决策/0012`、`0013`、`0014`。用户偏好见 [pipeline-speed-preference](pipeline-speed-preference.md)、全局记忆 `resource-concurrency-preference`。

## 已完成（11-11～11-28 落地）
- **发布锁不再卡平时检查**：平时 `anim check` 只提示，推送/发布前 `anim check --release` 才算违规（11-16 定）；三部作品 `anim check` 在 main 上全绿。
- **核对段**：已全部补 dpr（0 个遗漏），43/56 个已接入 `核对画面` / `useCheckView` 共用骨架。
- **时间与命名**：硬编码 `FPS = 24` 已清理，`anim check time` 守住按秒写；命令与大量标识符已改英文，新增中文标识符被 `anim check idents` 拦住；`pipeline/` 已建 15 层分层门禁（`anim check layers`）。
- **对比与排障工具**：`anim diff`、`anim still --vs`、`anim still --tele`、`anim still --trial --contact`、`anim preview grid`、`anim impact`、`verify frames --compare` 差值汇报均已落地。

## 11-30 已合并与剩余痛点
- **11-30 已合并落地**：
  1. 修 `main` 上 3 个 Vitest 失败（`预生成.test.ts` 回归 + 亚波伦 3 个慢测试热路径零误差优化 8.7×～41.8×，全量 310 文件 2353 用例稳定全绿）；`anim check --all-works` 一次查三部作品；补 `anim still --vs` 与未捕获异常错误事件；`engine/core/拼段.tsx` 迁进 `engine/段/` 清空分层例外。
  2. `anim reuse` 改回贴合 11-11 口径的四档放行（0 差 / ≤2 级微差自动放行并记段签 / 块差阈值内默认提示并支持 `--accept-within-threshold` / 超阈值拒认）。
  3. 存储与直出：`anim film` 支持 `--draft` / `--delivery` 直出（`--name 工作-` 默认进草稿）；`cache gc` 草稿收紧至 4 天、列段 14 天，新增 `旧母版` / `旧地形` / `旧交付` 回收类，调度旧协议 `.主机`/mtime 退役；净释放磁盘 143 GiB。
  4. 烘焙 `transcodeDir` 改为多线程（远地标包 3.65×，逐字节一致）；清 `pipeline/` 3 处死代码 + 119 处多余 `export`；精确锁死 `package.json` 全部 24 项依赖。
  5. 全局方块表换表（通用模组入全局表 + 334 种真半透明重判 + 物理拦截 7 种高危不透明/同位叠层 + 亚波伦附加表与 Faithful 64x 重建）；387 件 `LicenseRef-待定` 全部确权清零。
  6. 架构新增 `篇/<篇名>/` 封箱隔离层（`作品公共 ← 篇 ← 场 ← 段`），12 个第 6–7 章跨场剧情目录迁入 `作品/应力转动/篇/古城寻卷/` 并退役 `r2Temp`，`地点/` 收拢为一地一夹（43/43 段零指纹漂移）。
- **后续仍待消化**：
  - `engine/` 除 `core/` 外未定层，存在 7 对子目录双向依赖（最重是 `light <-> voxel`）。
  - Vitest 尚未接进 `anim check` 或提交前自动门禁；`anim still` 多 worktree 间互抢渲染锁（近 18 天等锁 9.73h）。
  - 天/云/水/太阳共用组件化、`亚波伦/法术表.ts`（2067 行）拆名录与调研、通用件下沉进 `库/`。
  - 剩余 1029 个中文标识符基线、68 处共用函数旧副本、第 8 章开工前实渲带台词的新段框架样板。

## 调度现状与教训
- 现状：出片只有 `anim film`（切片 = 4K60 成片）；子 Agent 只出静帧，整段渲染由主 Agent 合并后 `--low-priority` 排；低优先长段仍只能段间让路；30% 内存线未校准；Windows 取消是硬杀。
- 教训：「优化全流程」先看墙钟，转存别卡在闸里；改闸要数「无竞争、锁被占、等内存、等放行」四种场景；看日志分清常态和单次事件。
