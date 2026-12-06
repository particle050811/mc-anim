---
name: mod-hd-texture-packs
description: 各模组 16x 以上高清材质包的初步调研（2026-11-05）：只有 Create 有同系列 32x，其余没有；套模组包前要改兼容层；做材质包、提画质前读
type: project
---

记录于 2026-11-05，**初步调研**，用户说后面还会做更详细的调研。做了两轮，原报告里有每个模组用了哪些贴图和全部来源链接：
- 第一轮只查了 Faithful 系列，因为现在套的是 Faithful 32x：`~/Developer/company/agent-context/references/stress-rotation-comic/模组高清材质包-初步调研-1105.md`。
- 用户指出「为什么只调研了 Faithful」以后补了第二轮，查非 Faithful 系列：`~/Developer/company/agent-context/references/stress-rotation-comic/模组高清材质包-非Faithful系-1105.md`。
- 第三轮查 Faithful 模组支持停掉以后有没有人接着做 1.20.1：`~/Developer/company/agent-context/references/stress-rotation-comic/模组高清材质包-Faithful续作-1105.md`。

## Faithful 续作（第三轮）
- 停掉的是老模组支持（F32Organization，1.12.2 及更早）。官方模组库到 1.18.2 为止。1.20.x 官方说在「rebooting」，实际只有 Create（408 张）和 Farmer's Delight。
- Juknum（Faithful 主要开发者）的 Faithful Modded 组织 2026-10-24 建了仓库，但还是空的，faithfulmods.net 打不开。以后可以回头看。
- 社区续作（Vubsagwer 的 Faithful 32x Modded 等）只做 1.12.2。按图像内容配到我们的 jar，能复用的很少：暮色 31、匠魂 27、夸克 0、冰火 1。
- 新找到 Upscaled Mods 32x（CHERIZOXOR），只覆盖 JEI、AppleSkin、Jade。DaintyOrder 是扁平重画风，不是照原图描细的。
- 结论不变：只有 Create 和 JEI 有 Faithful 风格的 1.20.1 包。

## 用户 11-05 看过整帧对比
看了 `预览/1105-1042-材质包整帧对比`（《把回忆拼好给你》6 个镜头，Faithful 32x 和 Sphax 32x 各渲一张），用户说「Faithful32x 这个质感好很多」。Sphax 不换，模组也按 Faithful 的画风找包。

## 非 Faithful 系列（第二轮）
- **Sphax PureBDcraft**（中文俗称「五边形」）覆盖最多，每个都有 32x 到 512x，都是真手绘：
  - Create 6 BDCraft：1.20.1，实测方块图集 618 格里 617 格是 2 倍；
  - Quark BDCraft：379/389 格；
  - Waystones、JEI 也有。
  - 暮色只到 1.12。匠魂、冰火、Lootr 等论坛补丁被 Cloudflare 拦了，版本没核成。
- Sphax 的风格是漫画卡通风，和 Faithful 不搭，要换只能整套换（原版也换）。许可上做视频可以，署名 BDcraft.net；禁止再分发，字节只能放 `私有/`，不能进仓库。
- 别的系列都不划算：
  - Soartex Modded 64x：2024 年停更，匠魂只覆盖一部分；
  - Conquest：只有老版 Create 和 JEI；
  - Create-PBR-Beyond：颜色贴图只是最近邻放大；
  - Patrix、Dokucraft、John Smith、Stay True、Jicklus、Xali's、Bare Bones、Mizuno：要么没有我们的模组，要么只有 16x 或者只到老版本；
  - Universal Retexture 覆盖了暮色、冰火、车万女仆，但是 16x。
- 两轮下来，下面这些模组在任何系列都没有 1.20.1 的 32x 以上手绘包：暮色、冰火、车万女仆、万法皆通、铁魔法、灾变、夜幕、Lootr、Explorer's Compass、MineColonies 系。

## 现状
- 模组都是 1.20.1 Forge。只有《把回忆拼好给你》套了材质包：Faithful 32x（1.20.1-june-2026，Faithful License v4）。《应力转动》没套。
- `pipeline/资产/材质包.ts` 只换原版（minecraft 命名空间）贴图，模组贴图不换。要套模组包得先改这里。
- 方块图集共 2478 格：原版 841、create 521、quark 362、twilightforest 357、tconstruct 281、iceandfire 116。

## 结论
- **Create**：有 Improved Create 32x（作者 ILAORE，1.20.1，2025-12）。和 Faithful 32x 同系列，作者也建议两个一起配。拿 v0.06.1 逐张比过本机 jar：1289 张里 1103 张是 2 倍且真画了细节，160 张还是 16x，24 张缺。方块图集 521 格里 514 格到了 2 倍以上。页面标 MIT，但里面混了 Faithful 贴图，又是 Create 美术的二创，所以字节只放数据根的 `私有/`，署名写 Faithful 和 ILAORE。https://modrinth.com/resourcepack/improved-create-32x
- Faithful 官方的 Faithful-32x-Mods 仓库（1.20.x 分支）有 Create 的 407 张，已经被上面那个包含。64x 的模组包基本是空的。
- **JEI**：有 Faithfuled JEI 32x，是 Faithful 的附加包。
- **没有同系列高清包的**：暮色森林、匠魂 3、夸克、冰火传说、车万女仆、万法皆通、铁魔法、Lootr、探险家指南针、灾变、夜幕、传送石碑、殖民地系。
  - Faithful 32x Modded 只到 1.12.2。
  - 暮色森林的 JAPPA 包只有 16x。
  - 暮色、夸克、冰火有 AI 放大的 32x 包（kozhin 的「-32x- Mods Resources」），版权保留、风格对不上，不推荐。真要用，先出静帧给用户看。
- 车万女仆的模型贴图本身就有 128～512 像素见方，未必是 16 像素一格，要按 UV 核过才知道值不值得管。
- 用户给的 B 站合集 BV1Zg411i7jA（2022）里没有能对上 1.20.1 的 32x 模组包。网盘表格要登录，没取到。mizuno 的 16 Craft 是 16x。

## 还没做（详细调研时接着做）
- 改兼容层，让它也换非原版贴图；Create 包里还是 16x 的那 160 张，按现有的 2 倍放大补上。
- 套上以后出静帧给用户看质感。
- 网盘表格、faithfulpack.net/mods 没取到；车万女仆的高清包没搜到。
- 用户 11-02 已接受原版和模组的清晰度混着（见 [render-style-preference](render-style-preference.md)）。
