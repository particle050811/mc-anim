# mc-anim 项目规则

本文件是项目规则的唯一入口，适用于所有 Agent。个人工作习惯与项目约定冲突时，以本仓库约定为准。回复、文档、注释和提交信息用中文。

## 按任务查资料

- 项目用 Remotion 和 three.js 逐帧渲染 Minecraft 动画。先确定目标作品，按 `--work <名>`、当前目录、`anim.local.toml` 的 `work` 依次选择，只有一部时自动选它。作品清单以 `作品/<名>/清单.ts` 为准。
- 从 `.agents/memory/MEMORY.md` 找相关资料。写代码前读 `.agents/memory/代码/命名.md`，按改动查 `.agents/memory/代码/架构.md` 的对应章节。改分层或共用函数查「分层」「共用函数的正本」，改段查「段的形状」「时间」，改渲染或缓存查「指纹、过期和验收」「数据和资产」。改已有系统先查对应的决策记录。
- Mac/Linux 用 `./anim`，Windows 用 `anim.cmd`。命令和参数查 `anim help`、`anim help <命令>`。环境用 `anim doctor`，静帧用 `anim still`，出片用 `anim film`，发布用 `anim release`。Remotion 官方技能只作 API 参考，预览和渲染都走项目命令。
- 碰到对应任务，按 `.claude/skills/<名>/SKILL.md` 执行。派活用 `subagent-brief`，收货用 `intake-check`，试看片或成片交付前用 `review-round`，AI 分层手书或 MV 用 `ai-layered-mv`，用户说「发布」时用 `film-release`。制作可编辑 YSM 角色见 `.agents/skills/ysm-character/SKILL.md`。

## 目录

- `engine/` 放技术实现，`库/` 放跨作品共用的角色、生物、物品、界面和特效。作品用 `@engine/`、`@库/` 引用。作品专有内容留在 `作品/<名>/`。作品默认进公开仓库，需要私有时在 `.gitignore` 单独排除，或放在作品目录外用 `[works]` 登记。
- `pipeline/` 实现 anim 命令，`py/anim_py/` 放 Python 工具，`wasm/` 放 WASM 源码，`sourcing/` 管游戏取材。资产表 `assets/registry/*.toml` 人写，`assets/资产锁/` 由工具生成。
- 数据根默认 `../mc-anim-data/`（`ANIM_DATA`），各 worktree 共用。大文件在 APFS 用 `cp -c` 克隆。资产字节按 id 登记，`store/` 只增不改。作品不商用，取材记录许可，非商用许可可用。
- `预览/` 固定在主检出。Agent 自看的草稿主题以「工作-」开头，放数据根 `run/草稿/`，5 小时没动会清理。静帧默认 1080P JPEG，作证据或逐像素对比用 `--full`。预览夹超过 3 天只归档文字到数据根 `archive/预览/`。
- 发布夹在数据根 `发布/<作品>/<UTC 月日-时分>-<一句话>/`，一版一夹，不编版本号，不删旧版。发布记录写 `发布/<作品>/00-说明.md`，最新在前。
- 文档和项目记忆统一放 `.agents/memory/`，按主题归档并登记到索引，同一件事只写一处。规矩、偏好、教训简洁记录，worktree 也读写主检出那份。发现记忆积压时，按主题把正文和对应索引分批全部本地提交。做法文档与决策记录随相关代码在同一检出修改、提交。内部资料放 `私有/`，不进 Git。

## 两条元规则

1. **看过的实现为准**。用户看过的已实现画面优先于旧规矩、原设计和 Agent 写的规矩。有冲突保留现状，列明规矩出处并说明用户看过现状。用户这次点名才改。
2. **不把局部要求推广到全片**。针对某一处的要求只改那一处。全片通用的建议写进预览的 `00-说明.md`，用户点头后才登记进该作品的 `规矩.toml`。升格到 `rules/通用.toml` 须用户逐条决定。

## 工作纪律

- 逐文件 `git add <文件>`，不用 `-A` 或 `.`，按逻辑拆提交。推送、上传资产包、挂 Release 每次分别先问用户。提交或合并不代表获得推送授权。
- 并行开发在主检出用 `./anim wt new <名>` 创建独立 worktree，位置为 `../mc-anim-wt/<名>`。不手动 `git worktree add`，不在 worktree 里自行装依赖、克隆或软链 `node_modules`，不用跨检出共享的 `git stash`。依赖管理用 pnpm，保留 `pnpm-lock.yaml`。
- **执行任务的 Agent** 在自己的分支上提交、核对并交卷，不自行合入 main、删分支或推送。**负责整合的主 Agent** 收货后在主检出用 `anim wt done <名> --message <说明>` 收尾，先预演，核对后再加 `--apply`。未受托整合时把合并交给用户或主 Agent。
- 合并前在任务 worktree 跑完整的 `anim check --all-works`，不加 `--fast`，必须通过。相关测试依赖与 main 的差异，合并后再跑会漏掉。收尾用 `git merge --no-ff`，确认 `git cherry main <分支>` 没有 `+`、清点被忽略的文件后才清理。合并后在 main 逐条核对用户要求，以代码或静帧为证。
- 改全片默认值用作品的 `默认.ts` 或对应共用模块，段里不覆盖。例外用 `exception('规矩id', 值, { segment, cause })`（场用 `{ scene, cause }`），按 `engine/core/例外.ts` 写字面量，同时登记进规矩表。
- 预期画面不变的改动用 `anim reuse` 验收，认不下的出改前改后并排静帧给用户定。`anim verify frames` 只用来比较同一份代码的不同出图路径。
- 渲染、烘焙地形、开游戏等重任务先过资源闸。两个 MC 客户端不同时开。长任务开始前按 `run/logs/耗时.tsv` 报预计耗时。调整调度要写 `--why`。
- 子 Agent 在 worktree 只出静帧，看动作连出多帧。整段渲染、逐帧校验由主 Agent 合并后用 `anim --low-priority …` 排。改渲染管线必须真渲才能验的，派活时写明例外。看远处、小处一律用 `anim still --tele` 原生渲，裁图放大不能当证据，派活时也要写明。
- 给用户看的内容放 `预览/<月日-时分>-<主题>/`，用 UTC，一层平铺，文件名带编号。换变量另开夹，别覆盖。附 `00-说明.md`，末尾留「你的回复：」。给用户看的片子用 `anim film` 出到交付，不用草稿。交付或发布里已有的大文件用 `![名](绝对路径)` 引用，不复制。
- **版本锁定**。Remotion 4.0.537、three 0.186.1、React 19.3.0、esbuild 0.28.1、Node 24、ffmpeg 9.0.2，升级要用户点名。注释写用途、原因、出处和坑，用户决定注明日期，不写耗时和改动经过。文件头一般不超过 10 行。
