# mc-anim：MC 动画项目

用 Remotion + three.js，拿 Minecraft 和模组里的真实模型、地形逐帧渲染动画。现在在做的作品是小说《机械动力应力转动》改编的漫剧：第 6、7 章从旧项目 `机械动力应力转动-AI漫画`（tag `冻结-1021` = `7d077904`）搬来，第 8 章起在这里做。回复、文档、注释、提交信息一律用中文。

## 目录
- `.agents/memory/`：项目的文档和记忆都在这一处，不另设 `docs/`（用户 12-06 定「不用维护 docs 和记忆两份」，12-08 让把 docs 挪进来）。按类分子目录：协作、代码（架构、命名、新段、时间轴、望远、从零渲染、二次开发、外部复用、`待办.md` 做完就删）、优化（渲染性能、调度）、取材（世界、游戏导表、新生物）、画面、声音、参考、应力转动、旧路线（迁移）、决策（决策记录 `决策/00xx`）。动手前先读 `.agents/memory/代码/架构.md`、`.agents/memory/代码/命名.md`。用户定的规矩、偏好、教训写成简洁的规矩、不堆原话（用户 12-06 定）；做法文档照原样写全。同一件事只写一处。索引 `MEMORY.md` 由 agent-context 的 hook 自动注入，新文件放进对应子目录、在索引里加一行。规矩、偏好、教训在 worktree 里也读写主检出那份，只改文件、不单独提交；跟着代码一起改的做法文档和决策记录在改代码的那份检出里改、随代码提交（不然合并前主检出的文档和代码对不上）。仓库是公开的：用户定过不放公开仓库的（开源方针的内部口径等）写进 `.agents/memory/私有/`，不进 Git
- `作品/<名>/`：一部作品自带的一切：`清单.ts`（唯一的段顺序表）、`篇/<篇名>/`（跨场共用剧情编排）、`场/<场键>/`、`段/<段键>/`、`核对/`、`注册.tsx`、`index.ts`、`台词.toml`、`旧名.tsv`、`默认.ts`（全片默认值）、`认可/<平台>/<段键>.toml`（用户认可的画面指纹），和本作品专有的角色、地点、配乐、配音。现有 `应力转动`、`把回忆拼好给你`、`亚波伦不放水`（Goety 短片，11-19、11-20 已发 3 版）。命令选作品：`--work <名>` > 当前目录 > `anim.local.toml` 的 `work` > 只有一部就用它（`.agents/memory/决策/0004-多作品.md`）。作品默认进 Git、开源（用户 10-22 定）；要私有的逐个挡：`.gitignore` 加 `/作品/<名>/`，或放 `作品/` 外用 `[works]` 登记
- `作品/应力转动/规矩.toml`：本作品的成片规矩（默认值、级别、原话、出处、落点、例外）。**规矩只登记在这里，不写进本文件**；`rules/通用.toml` 放各作品都守的（11-10 起有 1 条，`anim check rules` 每部作品都查），升格要用户逐条定
- `engine/`：纯技术，不含剧情；`engine/段/` 是各作品共用的段框架。`库/`：多部作品会用的角色、生物、物品、界面、特效（原版、模组照原样做）。作品里引用写 `@engine/`、`@库/`
- `pipeline/`：`anim` 的实现。`py/anim_py/`：Python 叶子工具。`wasm/`：编成 WASM 的源码
- `sourcing/`：取材 mod、mcai、世界声明、jar 和提取配方
- `assets/registry/*.toml`：资产表（人写）；`assets/资产锁/<id>.json`：工具生成，不手改
- 数据根 `../mc-anim-data/`（`ANIM_DATA`，Git 外，各 worktree 共用）：`store/ 私有/ terrain/ cache/ game/ 基线/ 交付/ 发布/ archive/ run/`，缓存、交付按作品分子目录。发 B 站、抖音的成片（连封面、标题简介）放 `发布/<作品>/<UTC 月日-时分>-<一句话>/`：像软件发布一样一次一个夹，不编 V1、V2，旧版不删（用户 11-02 定）；`发布/<作品>/00-说明.md` 是发布记录，最新的写最前（用户 11-03 定）
- `预览/`：在主检出下，不进 Git；worktree 里生成的也写回主检出。Agent 自己看的中间稿，主题以「工作-」开头，写到数据根 `run/草稿/`，不进 `预览/`（用户 10-24 定）。草稿只留 5 小时（用户 12-06 定）：夹里最新改动超过 5 小时的，建草稿夹时顺手删；草稿只给 Agent 自己看；给用户看的片子出到交付（`anim film` 不加 `--draft`），在预览 `.md` 里按绝对路径引用（用户 12-06 定）。预览 `.md` 万一引用了草稿，兜底不删，跟着预览夹留到它 3 天后归档（规则见 `pipeline/环境/草稿.ts`）。Agent 自己看的图默认 1080P JPEG（`anim still`、`anim preview frames`；看细节照旧 `--tele`，当证据、逐像素比加 `--full` 出原样）。冗余的自动删（用户 11-02 定）：`anim preview new` 顺手清，超过 3 天的夹只留文字挪进数据根 `archive/预览/`（规则见 `pipeline/预览/清理.ts`）；仓库里引用的 `预览/<夹>` 不在主检出就去那里找
- 路径语言：结构层（顶层目录、固定层级）用英文 ASCII；篇、场、段、资产 id、台词 id、角色名用中文

## 常用命令（Mac/Linux 用 `anim`，Windows 用 `anim.cmd`；以 `anim help` 和各子命令 `--help` 为准）
```
anim sched [--json|--oneline] | sched watch | sched estimate <选择器> | sched lock-waits [--from <时刻>]    改调度必填 --why（.agents/memory/优化/调度.md）
anim --low-priority <命令>                      排在全部普通票后面，给静帧让路（合并后统一渲用）
anim env | doctor | check [--fast|--deep|--all-works] | studio   全局 --debug 打调用栈（或 ANIM_DEBUG=1）
anim film <选择器…> [--rerender] [--level 视频|预览] [--share] [--draft|--delivery] [--name <名>]   唯一的出片路：缺的段当场渲成切片再接成片；--draft（或 --name 以「工作-」开头）直出草稿夹不写交付（.agents/memory/决策/0014-单一出片路.md）
anim film --cut <剪辑表> [--draft|--delivery] [--name <名>] [--share] [--no-cut-cache]   发布版剪辑：照作品 发布/<名>.toml 截段头尾、插高光、黑场、定格，各截从切片截出重压再接，截和源切片没变的直接用 cache/剪辑截/ 里上次压的（.agents/memory/决策/0019-发布剪辑表.md）
anim release new <交付夹> --name <一句话> --cover <图> | release upload <发布夹> [--apply]   开发布夹（交付和代码对不上不开），挂 GitHub Release 留存（默认预演，--apply 每次先问用户）；顺序见技能 film-release（.agents/memory/决策/0020-发布命令.md）
REMOTION_ANIM_TRIAL='{…}' anim film <段> [--frames a-b]   试看片：编码同切片、能和成片比，出到数据根 run/草稿/，不写切片、段签、交付（engine/core/试看.ts）
anim trial list                                 试看名字、「关」能关的项、调试环境变量的登记表（engine/core/调试开关.ts，新名字先登记）
anim still <段> <帧…> --to-preview <主题> [--per-frame] [--tele …]   多帧默认同页连出，逐像素比用 --per-frame；看远处细节用 --tele 原生渲，不要裁图放大（.agents/memory/代码/望远.md）
anim still <段> <帧…> --to-preview <主题> --trial '[<名字>=]<JSON>' [--trial …] [--baseline | --baseline-name <名字>] [--contact]   一次会话出几组试看参数，图名带名字或短名，可拼接触表
anim preview grid --out <png> [--title …] [--cols n] <图> '<名字>\n<说明>' … | preview grid --from <清单.toml>   把几张图拼一张、每格写自定标签（渲染和拼图分开，用户 11-24 定）
anim stale [<选择器>] [--strict]  |  anim bench <段> [--frames a-b]  |  anim timing [<段>] [--last n]
anim reuse <选择器…> --reason "…" [--sample N] [--accept-within-threshold] [--dry-run]   过期段抽帧四档比（0 差/≤2 级微差自动放行，块差阈值内可选批量确认，不比声音，.agents/memory/决策/0013-认指纹.md）
anim verify [<段>] [--render]  |  verify accept <段…> --reason …  |  verify backfill [<选择器>]
anim verify frames <选择器…> [--frames a-b] --save <名> | --compare <名> [--keep-images <目录>]   不写切片，不碰段签和认可
anim verify collide [<段…>]   古城借刀的碰撞、机位体检：穿模、悬空陷地、撞了没碎、镜头入墙贴墙、主体被挡太小出画，刀的刀穿身、砍中够不着、碎早了、火花离刀（用户 12-05），不渲染（用户 12-03 定留）
anim verify flicker <成片|段…> | verify loudness <成片|段…>   复看用：闪烁检测（光流对齐后找一两帧跳变的像素团，按段内帧报、带 --tele 复查命令，粒子会误报）、逐段响度（积分、真峰、最响最静、长静），报告出到 run/草稿/
anim probe <脚本.ts> [参数…]   跑一段探针 TS（认 @engine/、@库/ 和 JSON 的 asset:，作品文件按 ANIM_WORK_ROOT 拼路径）查数，不自己写加载脚本
anim diff <A旧> <B新> [--to-preview <主题>] [--frames …|--every n] [--offset ±n]  |  anim still <段> <帧…> --to-preview <主题> --vs <检出|分支|main>   改前改后对比：出旧｜新｜差、块统计、最差几处的 --tele 复查命令
anim impact [--vs <检出|分支|提交>] [--at …] [<段选择器…>] [--json]   改动影响面：两份代码各算全片快照（段长、声音、切镜、动作轨），不渲染列出连锁平移和平移以外真变了的（.agents/memory/代码/时间轴.md）
anim assets add <id> <文件> | measure [--check] | vendor | seed | pack [--upload] | pull   （0005、0006）
anim extract <配方|组…> | --all [--print-only|--check] [--register] | --licenses | --backfill-mesh | --download | --particle-frames […]
anim preview new <主题> | preview clean [--apply] | preview frames <视频> <帧…> --to-preview <主题> [--full]   anim cache gc [--apply]
anim backup [--only <块>]… [--apply]   数据根里丢了拿不回来的几块 rsync 到外置盘，只增不删；默认预演（要传多少、盘、exFAT 存不了的名字、符号链接、取材服务端开没开），--apply 才写盘（用户 12-06 定插上盘手动跑）
anim new work <作品> | new seg <段键> [--scene <场键>]   anim cues [--check]   段框架（.agents/memory/代码/新段.md）
anim wt new <名> [--from <分支>] | wt list | wt done <名> --message <说明> | --merged-into <分支> [--apply]   开 worktree 并备好依赖；盘点；照收尾流程合并、清点、删（默认预演）
anim voice list|check|gen|review|use|lip|backends   配音链（台词.toml 一句一处）
anim world <子命令>   世界：烘焙（含远景、叠层）、预生成、取材服务端、编辑、切片等，子命令多、以 anim help world 为准（.agents/memory/取材/世界.md）
anim mcai <动作…>  |  anim gamedata export|verify    取材 mod 的命令行、从游戏导群系色和方块表
anim platform import <json>  |  anim platform analyze     B 站、抖音创作中心数据
```
还没实现：`anim music`、`anim assets import|verify`（字节核对用 `anim check --deep`）。取材 mod 的录制（`mcai record`）见 `.agents/memory/决策/0016-法术录制.md`。

Remotion 官方 skill `remotion-best-practices` 只当 API 参考：它说的 `npx remotion …` 一律换成 `anim studio|film|still`，不照它自行升级 Remotion；装法和其余差别见 `.agents/memory/代码/新段.md`「Remotion skill」。

## 两条元规则（用户 10-21）
1. **看过的实现为准**：用户看过的已实现画面，优先于旧规矩、原设计和 Agent 写的规矩。冲突时留现状，列给用户，写清规矩出处和「现状是用户看过的」；用户这次点名才改。
2. **Agent 不得把规矩推广到全片**：用户针对某一处说的话，只按那一处做。觉得该全片通用的，在预览的 `00-说明.md` 里提议，用户点头后再登记进 `作品/应力转动/规矩.toml`。

## 工作纪律
- 逐文件 `git add <文件>`，不用 `-A` 或 `.`；按逻辑拆提交。不 push，要推送先问用户。
- 并行任务（包括子 Agent）各开 worktree，一律用 `anim wt new <名>`：不手动 `git worktree add`、不在 worktree 里自己装依赖、不整份克隆 `node_modules`（缓存会跟过去，一个 worktree 涨到 25 GB）、不软链主检出的（用户 11-06 定）。worktree 里不用 `git stash`：stash 列表各 worktree 共用，别人会 pop 走你的改动；要暂存就提交临时提交或拷到 scratchpad（用户 11-17 定）。依赖用 pnpm（用户 11-06 定），只留 `pnpm-lock.yaml`，加减依赖用 `pnpm add`，不用 npm 装。做完当次用 `anim wt done <名> --message …` 收尾，先预演，没问题再加 `--apply`：跑完整检查、`git merge --no-ff` 合进 main、`git cherry main <分支>` 没有 `+` 才删分支和 worktree，删前清点被忽略的文件。不留没合并的分支。
- 子 Agent 在 worktree 里只出静帧看效果（看动作可 `anim still` 连出几帧），不渲整段、不做逐帧校验；这些由主 Agent 合并后用 `anim --low-priority …` 排（用户 11-06 定，依据见 `.agents/memory/决策/0012-调度.md`）。改渲染管线本身、必须真渲才验得了的活例外，派活时写明。
- 合并前在 worktree 里跑完整的 `anim check --all-works`（不加 `--fast`），必须过：它会跑和 main 分叉以来改动相关的 vitest，改到 `py/` 等再跑 pytest；合进 main 后再跑就没有改动、测试不会跑（基建梳理 12-05，用户 12-06 让做）。说「改好了」之前在 main 上核对：用户这次定的每一条都要在代码里查到，或者出静帧确认。
- 预期不改画面的改动（重构、搬代码、提速）用 `anim reuse` 验收，不要求逐字节不变（用户 11-11 定）；认不下的出改前改后并排静帧给用户定。`anim verify frames` 只用来查同一份代码走不同路径出的图是否一致。
- 要看清远处或小处的细节（自己判断、给用户看都算），一律用 `anim still --tele` 原生渲（`.agents/memory/代码/望远.md`），不把整张静帧裁一块放大；裁图放大的图不能当证据（用户 11-15 定）。派子 Agent 出静帧时，任务书里写上这条。
- 给用户看的东西放 `预览/<月日-时分>-<主题>/`，时间用 UTC（`date -u +%m%d-%H%M`，代码里用 `time.gmtime()`）。一层平铺，文件名带编号，附 `00-说明.md`，末尾留「你的回复：」。数据根 `交付/`、`发布/` 里已有的大文件（成片、整段视频）不复制进来，在 `00-说明.md` 里写 `![名](绝对路径)`，用户在 image-flow 侧栏「本页引用」里看（用户 11-05 定）；给用户看的片子不用草稿，出到交付再引用（用户 12-06 定）。不覆盖旧的；换了变量就另开一个文件夹。
- **版本锁死**：Remotion 4.0.537（用户 10-22 定）、three 0.186.1、react 19.3.0、esbuild 0.28.1、Node 24、ffmpeg 9.0.2（`brew pin`，`anim doctor` 核），升级要用户点名。
- 全片默认值改在共用的地方（`作品/应力转动/默认.ts` 或对应的共用模块），段里不覆盖。确实要例外的，写成 `exception('规矩id', 值, {段, 原因})`（`engine/core/例外.ts`），同时登记进规矩表。
- 渲染、烘焙地形、开游戏这类重任务，先过资源闸。两个 MC 客户端不同时开。长任务开跑前，按 `run/logs/耗时.tsv` 报预计耗时。
- 作品不商用（用户 11-05 说没商用过）：取材、材质包、模组资产只记许可是什么，不问用户会不会商用、会不会踩线；非商用许可（如 CC BY-NC）照用。
- 大文件复制用 `cp -c`（APFS 克隆）。`store/` 只增不改；不进 Git 的字节一律按资产 id 登记（`.agents/memory/决策/0002-资产标准.md`）。
- 代码注释只写看代码看不出来的：用途、为什么（用户的决定写「用户 MM-DD 定」）、出处、坑。不写耗时和改动经过（这些看 git log）。文件头一般不超过 10 行。
- 旧项目 10-31 退役（用户定，以后只用 mc-anim），打包在外置硬盘，见 `.agents/memory/旧路线/迁移.md`。
