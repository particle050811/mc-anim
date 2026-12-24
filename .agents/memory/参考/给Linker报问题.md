---
name: 给Linker报问题
description: 给 Linker 插件提 issue 的步骤：先查重、缩小原因、收集哪些日志和诊断包、怎么脱敏、草稿怎么写；用户要给 Linker 报问题时读
type: project
---

# 给 Linker 报问题

Linker 是 BaiGave 的 Blender 插件，公开反馈仓库是 `Linker-DEV-Team/linker-feedback`。按用户 11-15 介绍，当时作者每两小时自动查重、分析和尝试修复，测试评审后在原 issue 回复，群聊消息不进入这个流程。

第一次按这份文档报的是 [#2](https://github.com/Linker-DEV-Team/linker-feedback/issues/2)（导入卡住，起初以为是 `cull_caves`，查下来是玩家死了），可以照着写。

## 先查重，一次一题

```
gh issue list -R Linker-DEV-Team/linker-feedback --state all --search "<脱敏后的报错关键词>"
```

- 已有同题时整理补充材料，记下原 issue 链接。新问题一题一份草稿。

## 先初步查一下原因

不要只报现象（用户 11-15 说）。报之前先缩小范围：哪一步开始坏、换参数或范围还坏不坏、重启后能不能恢复，再看日志和覆盖报告里卡在哪个阶段。把观察和推测分开写进草稿。

## 要收集的信息

按当时的 `.github/ISSUE_TEMPLATE/bug.yml` 整理模块、版本、环境、复现步骤、预期和实际结果。提交前核对模板，不涉及的写「不适用」，不知道的写「未知」。

| 项 | 写什么、去哪找 |
|---|---|
| Linker 版本 | 插件包和游戏端 jar 的完整文件名，比如 `linker_blender-1.0.20-windows-x64-blender-5.zip`、`linker-1.0.20-neoforge-1.21.1.jar`。核过 Release 上的 SHA-256 才写核对结果 |
| Blender | 版本和构建号（启动日志第一行，如 `5.2.3 LTS (hash e13b728c6880)`）。注明是界面里操作，还是用自动化命令行（`transport/automation_client run --request …`） |
| MC 与加载器 | MC 版本、加载器版本、Java 版本；单人还是服务器 |
| 环境 | 相关的系统、CPU、显卡、驱动、内存，模组、光影与资源包版本。用可公开的最小测试世界，说明结构和区块预生成情况 |
| 复现步骤 | 按顺序列成功和失败的步骤、耗时、产物大小。只摘录复现必需的请求参数。强制结束过游戏或 Blender 时，注明第一次出错在这之前还是之后 |
| 预期、实际 | 保留脱敏后的报错原文，另写观察到的行为 |

## 证据从哪拿

| 证据 | 位置 |
|---|---|
| 命令行跑的结果 | 输出目录里的 `result.json`：`failures`、`counts`（`source_chunks_processed`、`tiles_received`、`polygons`）、`effective_options`；还有 `blender.log` |
| 游戏端导入报告 | 游戏目录 `linker-reports/world-import/coverage-*.jsonl`。第一行是摘要（`stage`、`reason`、`elapsed_ms`、`expected_sections`、`processed_sections`），后面每行一个区块。文件名 0～7 循环覆盖，按时间认是哪一次的 |
| 游戏日志 | 游戏目录 `logs/latest.log`、`debug.log`，取出错时刻前后的几行。每次导入结束都有 `SocketException: Connection reset`，那是 Blender 断开连接，成功的导入也有，不算问题 |
| 诊断包 | Blender 顶栏「Linker 诊断包」可导出 ZIP。1.0.20 当时没有对应子命令（见 [#2](https://github.com/Linker-DEV-Team/linker-feedback/issues/2#issuecomment-6906190884)），可用下面的后台脚本导出。未连过游戏时游戏端数据为空，需要注明 |
| 截图、录屏 | 仅保留能复现画面问题的区域，检查窗口标题、通知、聊天框等内容 |

命令行导诊断包：把下面的脚本存成 `导诊断包.py`，然后运行 `blender.exe --background --factory-startup --disable-autoexec --python 导诊断包.py -- <插件包里的 linker_blender 目录> <输出.zip>`。

```python
import sys, pathlib, bpy
pkg, out = sys.argv[sys.argv.index("--") + 1:][:2]
sys.path.insert(0, str(pathlib.Path(pkg).parent))
import linker_blender
linker_blender.register()
print(bpy.ops.linker.export_diagnostics(filepath=out, reveal=False))
```

## 整理脱敏草稿（2026-12-13 按 [AGENTS.md 工作纪律](../../../AGENTS.md#工作纪律) 核对）

1. 本地整理最小复现。先核对游戏模式、难度、`pauseOnLostFocus`、启动参数和玩家状态。#2 的生存模式玩家死亡后，导入空等 5 分钟报 `range_bake_progress_stalled`。先重生再复测。
2. 日志和 JSON 只摘录复现必需的几行。把本机绝对路径替换成 `%LOCALAPPDATA%`、`<游戏目录>` 或 `<输出目录>`，去掉个人标识、主机名、网络地址和敏感字段。检查截图、录屏、文件名和元数据。
3. 诊断包留在本地。即使工具已做过替换，也逐项检查准备引用的摘录。无法确认脱敏的内容不放进草稿。
4. 正文按模板整理。故障标题以 `[Bug] ` 开头，兼容问题用 `compatibility.yml`，功能建议另用 `feature.yml`。判断有变时先在草稿开头说明更正，再更新标题和正文，旧判断折叠留底。
5. issue 正文、评论和附件均公开。新建、修改、评论、上传只在用户明确授权的目标和内容范围内操作。实际提交后核对公开内容，给用户链接。
