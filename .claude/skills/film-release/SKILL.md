---
name: film-release
description: 用户说「发布」「发这一版」「挂 Release 留存」时用：开发布夹（成片、封面、标题简介、00-说明）和 GitHub 留存的先后顺序，哪几步每次先问用户。命令每一步查什么、做什么看 anim help release。
---

# 发布一版成片

命令是 `anim release new|upload`，每一步查什么、做什么只写在 `anim help release`（设计和没做的见 `.agents/memory/决策/0020-发布命令.md`）。封面、标题、简介、发布版剪法的规矩在项目记忆 `.agents/memory/协作/release-folder.md`。

## 顺序

1. 出交付：`anim film …` 或发布版剪辑 `anim film --cut <剪辑表>`，不加 `--draft`；用户看过、说发这一版。用户或负责整合的主 Agent 先把代码合进 main，再在主检出跑后面的步骤。
2. 备封面：1920×1080 一张（画面没变就用上一版那张）。
3. `anim release new <交付夹> --name <一句话> --cover <图>`，第一次发布加 `--blurb <文件>`。它说交付和代码对不上，就照现在的代码重出交付，不要绕过。
4. 填 00-说明 那一条的「（待填）」：内容、用户原话、封面画面和做法、比上一版改了什么。标题、简介用户没让改就不动。
5. 把命令打出来的投稿前提醒转给用户：传 B 站、抖音是用户自己做。
6. GitHub 留存，每一步都等用户点头：
   1. `anim check --all-works --release`；发布锁对不上，问用户后 `anim assets pack --upload`。
   2. 问用户后推送 main。
   3. `anim release upload <作品>/<夹>` 预演，写几句内容摘要用 `--notes` 给（不放用户原话，仓库公开），把预演给用户看。
   4. 用户点头再加 `--apply`。

## 每次先问用户

- `git push`、`anim assets pack --upload`、`anim release upload --apply` 都是对外的，每次都问；上一次点过头不算这一次。
- 没真发出去的发布夹要删，先问。
