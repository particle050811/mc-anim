# 资产

长期复用的素材在共用或作品资产表登记。资产 id 指向内容摘要，字节存放位置、可见性和本次发布范围分开核对（2026-12-13）。

## 目录

| 位置 | 是什么 | 谁写 |
|---|---|---|
| `registry/<类>.toml` | 共用资产表，每件写一个 `[[asset]]` | 手工或 `anim extract --register` |
| `kits/<角色名>.toml` | 角色包：一个角色用到的资产 id、当前基准、生成链、代码位置 | 人写 |
| `src/` | 进 Git 的文字源（提示词 md、生成脚本 py、逐字稿 txt），清单在 `src/来源.toml` | 导入工具拷 |
| `冻结粗高度/`、`配乐分析/` | 进 Git 的小 json | 导入工具拷 |
| `资产锁/` | 按 id 首段分片，`<类>.jsonl` 每行一件 | `anim assets add`、`anim extract --register` |
| `地形版本.json` | 地形区段包用哪一版、整包指纹 | 人写包名和版本，其余导入工具算 |
| `旧路径.tsv` | 旧项目路径 → 新 id（`git:` 开头是进了 Git 的文件，`terrain:` 是地形包） | 导入工具生成 |
| `待确认.md` | 许可、可见性拿不准、等用户定的资产 | 人写 |
| `tools/导入旧项目.py` | 从旧项目导入、核对 | |

数据根（默认是仓库同级的 `mc-anim-data/`，环境变量 `ANIM_DATA` 可改）：

- `store/<sha 前两位>/<sha256>` 与 `私有/<sha 前两位>/<sha256>` 按锁的 `lib` 取原始字节。部分历史资产保留在私有库但已登记为可分发。不要按目录名判断发布范围。
- 随仓库提供的字节在 `<作品根>/字节/<sha 前两位>/<sha256>[.gz]`。文件名取解压后原始摘要。运行 `still`、`film`、`studio` 时自动补进 `store/`，也可用 `anim assets seed`。
- 素材 Release 使用 `<作品根>/发布锁.json`。运行 `anim --work <作品> assets pull`，校验并放回原库。默认拉取非备份地形，`--full` 连完整备份一起取。仅供本机的原件需要自己准备。
- `terrain/<包名>/<版本>/`：地形区段包，版本是内容指纹。换格式（`anim world transcode`）也是出新版本，旧目录不动。

库里的对象按内容寻址，只增不改（文件是只读的）；同一份字节被几条资产引用只存一份。

只有一部作品用的资产可以不进这里，登记在作品那一侧：`<作品根>/资产表/<类>.toml`、`<作品根>/资产锁/`，格式和这里一样，`anim assets add` 按登记在哪一侧写锁。见 `.agents/memory/决策/0004-多作品.md`「作品资产表」。

## 资产表字段

```toml
[[asset]]
id = "贴图/角色/九胡"
category = "贴图"
source = "提取:九胡模型@25b5e902b96f"
license = "CC-BY-NC-SA-4.0"
visibility = "提取"
oldPath = "参考模型库/src/模型/角色/九胡.模型.png"
```

键名与 [资产表读取器](../pipeline/资产/资产表.ts) 一致。`oldPath` 和 `note` 可省略。

- **id**：`<类>/<分组>/<名>`。第一段和所在表的文件名一致。结构段用固定的词，实体名用中文。不能有空格和 Windows 不认的字符 `<>:"|?*\`，不分大小写也不能重名。
- **category**：同 id 第一段。现有的类：体素、动作、动画、字体、数据、模型、碎块、网格、录制、设定图、贴图、配乐、配音、音效、音色、材质包。材质包 是标准 Java 版资源包 zip，作品在 `<作品根>/材质包.toml` 选用，`[segment]` 小节可按段另选或退回原版（`pipeline/资产/资产锁.ts`、`pipeline/取材/材质包.ts`）。动作 是从生物模型类字节码翻出的姿态程序（`.agents/memory/决策/0007-字节码翻译动作.md`）。录制 是在取材客户端里放一遍法术逐刻录下的粒子、实体、声音（`mcai-录制/1`，`.agents/memory/决策/0016-法术录制.md`）。
- **source**：三种开头。
  - `提取:<配方>@<实际输入 sha256 前 12 位>`：从游戏或模组 jar 按取材配方导出，可以重新导出。
    - 用到几个 jar 就把各自的前 12 位用 `+` 连起来，`anim check` 只认这种写法。`jars.toml` 登记的官方映射文件（如 `client-1.20.1-mappings`）也算一个。
    - 原版声音不在 jar 里，`@` 后面写 1.20.1 资源索引 `indexes/5.json` 的 sha256 前 12 位（`f59b7cfef660`），文件按索引里的 hash 取。Mojang 会更新同一个索引文件，`jars.toml` 的 `[[Mojang.assetIndex]]` 在 `oldSha256Prefixes` 里记着历史前缀，许可继承照样认得。
    - `网格图集` 是 mcai mesh 顺带导出的图集，`@` 后面是这张图集里实际出现的贴图所在的 jar（按旧项目 `工具/开源/图集配方.py` 逐格反查的结果）。
  - `手工:<说明>`：人做的，包括用户画的、录的，以及 AI 出图、AI 配音这类不可复现的成品。
  - `派生:<输入>+<工具>`：由仓库里的脚本从别的东西算出来，可以重跑。
- **license**：SPDX 表达式。
  - 第三方照原许可，例如 `CC-BY-NC-SA-4.0`、`MIT`。
  - 自定义的有：`LicenseRef-Minecraft-EULA`（原版游戏文件）、`LicenseRef-Minecraft-Derived`（从游戏世界导出的网格、地形）、`LicenseRef-All-Rights-Reserved`、`LicenseRef-Adapted-Authorized`（小说改编，作者授权）、`LicenseRef-Photon-Shaders`、`LicenseRef-Origin-Unverified`（来源核实不了，原作者要求就撤下）。
  - 用户自己做的默认 `LicenseRef-用户保留`。
  - `LicenseRef-LGPL-Unversioned`：mods.toml 只写了「LGPL」没写版本（冰与火、Citadel 的代码）。
  - 拿不准写 `LicenseRef-待定`，同时在 `待确认.md` 加一行。`jars.toml` 里知道大概、版本没核的写 `LicenseRef-待核-<大概>`（如 `LicenseRef-待核-CC-BY-NC-SA`），按 jar 继承时当没定。
  - 从 jar 提取的（来源 `提取:`）不用手填：`anim extract --licenses --write` 按 `jars.toml` 每个 jar 的 `license`（代码、资源，可选 声音、结构、模型）继承，几个 jar 拼的用 `AND` 连；`anim extract <配方> --register` 登记新产物时同样继承。脚本写了 `{产物来源}` 的配方（音效），每件只记字节真正取自的那个 jar 或资源索引；按锁反推的配方要导锁里还没有的新件，加 `--new <id>`（如 `anim extract 音效 --new 音效/block.anvil.land --register`）。
- **visibility** 可取 `公开`、`提取`、`发布` 或 `私有`。私有不分发。其他三类是否入包还要看选段和依赖。随仓库的 `字节/` 只收 `store` 中符合条件的字节，素材 Release 可包含历史私有库里的非私有资产。
- 发素材按作品的 `随发布.toml` 及 [本机保留规则](../.agents/memory/决策/0006-挂Release发字节.md) 核对。仅本机使用的源文件照常登记、写锁，不能从另一 id 或另一个库带出去。
- **oldPath** 是旧项目里的相对路径，仅供旧导入工具使用。**note** 可写当前用途或来源说明。

## 资产锁

共用 `assets/资产锁/` 和作品 `作品/<名>/资产锁/` 都只认顶层 `<类>.jsonl`。每行包含 `id`、`sha256`、`size`、`lib`、`suffix`。按 id 排序，重复 id、旧版单件 JSON 或放错分片都会报错。用命令增补或替换单件，禁止删除整个分片来重录一件。

音频还有可选的 `duration`、`peakDb`、`loudness`。入库时测量，早先缺项可先用 `anim assets measure --check` 看范围，再用 `anim assets measure` 补齐。

## 角色包

`kits/<角色名>.toml` 把一个角色常用的东西收在一起：做这个角色的镜头、改模型、补配音时先看这里。字段：

- `character`、`aliases`、`appearances`、`note` 记录角色及出场信息。
- `renderCode`、`usage`、`verify` 记录组件、用法与核对依据。
- `[[baseline]]` 使用 `purpose`、`asset`、`state`、`note` 区分当前基准、旧版和参考。
- `[[assetGroups]]` 可写 `purpose`、`asset`、`match`、`textSources`、`note`。
- `[[generationChain]]` 记录 `artifacts`、`steps`、`reproducible`、`verify`、`note`。
- `[[code]]` 记录 `oldLocation`、`newLocation`、`state`、`note`。按 [九胡](kits/九胡.toml) 或 [李樱](kits/李樱.toml) 的实际结构填写。

导入工具最后会核对角色包里的 id、匹配和文字源都找得到，渲染代码和「已搬」的新位置在仓库里。

## 导入和核对

`python3 assets/tools/导入旧项目.py [--只核对]`：从旧项目导入字节、文字源、地形，写锁和 `旧路径.tsv` 再全量回读；`--只核对` 不拷不写。只用标准库，可重跑，旧项目只读。旧项目已退役、打包在外置硬盘（`.agents/memory/旧路线/迁移.md`），要用先解到仓库同级的 `机械动力应力转动-AI漫画/`（`ANIM_OLD` 可改）。

新资产走 `anim assets add`；拿不准许可的同时写进 `待确认.md`。

## 没收进来的

- 已删段的素材、剪掉的台词的配音（清单见 `待确认.md`「没导入、要不要补」）；`杂项/演示/`（演示包保持自包含）；旧的 `区段包版本.json`（由 `地形版本.json` 代替）。
- 只有不进成片的 Composition 用、但能从 jar 提取或以后会复用的模型、贴图、网格照样登记，说明里写清正式段没用到。
