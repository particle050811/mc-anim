# 给 Codex、Gemini 这类非 Claude 的 Agent

本仓库的规矩以 `CLAUDE.md` 为准，动手前先读它（再按它说的读 `.agents/memory/代码/架构.md`、`.agents/memory/代码/命名.md`）。和你自己的全局配置冲突时，照本仓库的做。

最容易出错的两条：
- worktree 一律在主检出跑 `./anim wt new <名>`（Windows 用 `anim.cmd`），开在 `../mc-anim-wt/<名>` 并备好依赖；不开在 `~/.codex/worktrees`，不手动 `git worktree add`。
- 不自己合进 main，不 push：在自己的分支上提交，合并交给用户或主 Agent。

用户说「发布」时照 `.claude/skills/film-release/SKILL.md` 的顺序做（命令是 `anim release`，推送、挂 Release 每次先问用户）。

其余流程技能也在 `.claude/skills/`，每个一份 `SKILL.md`，碰到对应的事照里面的步骤做：`review-round`（复看一轮：试看片、成片交给用户前怎么复看画面和声音）、`subagent-brief`（派活任务书的通用部分）、`intake-check`（收货核查：审别人交回来的活）、`ai-layered-mv`（AI 分层底图 + Remotion 2.5D 手书/MV：四层血缘防漂移、image-flow 生图与局部贴片、比例核查和发布）。
