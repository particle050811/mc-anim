---
name: mod-hd-texture-packs
description: 模组高清材质包的初步调研（11-05）：只有 Create、JEI 有 Faithful 同系列包，用户定按 Faithful 画风找、不换 Sphax，套模组包要先改兼容层；做材质包、提画质前读
type: project
---

11-05 的初步调研，用户说以后还要细查。每个模组用了哪些贴图、全部来源链接在三份报告里（`~/Developer/company/agent-context/references/stress-rotation-comic/` 下的 `模组高清材质包-初步调研-1105.md`、`模组高清材质包-非Faithful系-1105.md`、`模组高清材质包-Faithful续作-1105.md`）。

## 用户定的
- 按 Faithful 的画风找模组包，不换 Sphax：用户看了《把回忆拼好给你》6 个镜头 Faithful 32x 和 Sphax 32x 的整帧对比，说 Faithful 质感好很多（11-05，预览 `1105-1042-材质包整帧对比`）。
- 原版和模组的清晰度混着可以接受（11-02，见 [render-style-preference](../画面/render-style-preference.md)）。
- 细查时别只查 Faithful 一系（11-05 用户指出过，才补查了非 Faithful 系）。

## 结论
- Create：Improved Create 32x（ILAORE，1.20.1，2025-12），和 Faithful 32x 同系列、作者建议一起配；v0.06.1 对本机 jar，1289 张里 1103 张是真画了细节的 2 倍，160 张还是 16x，24 张缺。页面标 MIT，但混了 Faithful 贴图、又是 Create 美术的二创，字节只放数据根 `私有/`，署名写 Faithful 和 ILAORE。https://modrinth.com/resourcepack/improved-create-32x
- JEI：Faithfuled JEI 32x（Faithful 的附加包）。Faithful 官方 1.20.x 的模组支持实际只有 Create（已被上面那个包含）和 Farmer's Delight，64x 的模组包基本是空的；Juknum 的 Faithful Modded 组织 10-24 建的仓库还空着，以后可以回头看。
- 没有 Faithful 同系列包：暮色、匠魂 3、夸克、冰火、车万女仆、万法皆通、铁魔法、Lootr、探险家指南针、灾变、夜幕、传送石碑、殖民地系（Faithful 32x Modded 只到 1.12.2，暮色的 JAPPA 包只有 16x）。其中暮色、冰火、车万女仆、万法皆通、铁魔法、灾变、夜幕、Lootr、探险家指南针、殖民地系在任何系列都没有 1.20.1 的 32x 以上手绘包。
- 暮色、夸克、冰火有 kozhin 的 AI 放大 32x 包：版权保留、风格对不上，不推荐；真要用先出静帧给用户看。
- Sphax PureBDcraft（「五边形」）覆盖最多，Create 6、夸克、Waystones、JEI 都有 32x～512x 真手绘；但漫画卡通风和 Faithful 不搭，要换只能连原版整套换。做视频可以、署名 BDcraft.net，禁止再分发，字节只能放 `私有/`。
- 别的系列（Soartex、Conquest、Create-PBR-Beyond、Universal Retexture 等）都不划算，理由见第二轮报告；用户给的 B 站合集 BV1Zg411i7jA 里也没有对得上 1.20.1 的 32x 模组包。
- 车万女仆的模型贴图本身就有 128～512 像素见方，要按 UV 核过才知道值不值得管。

## 现状
- 只有《把回忆拼好给你》套材质包（Faithful，11-07 起 64x，见该作品 `材质包.toml`），《应力转动》没套；模组都是 1.20.1 Forge。
- `pipeline/取材/材质包.ts` 只换原版（minecraft 命名空间）贴图，要套模组包得先改这里。
- 11-05 时方块图集共 2478 格：原版 841、create 521、quark 362、twilightforest 357、tconstruct 281、iceandfire 116。之后并进了别的模组，现数看 `anim check assets`。

## 还没做（细查时接着做）
- 改兼容层让它也换模组贴图；Create 包里还是 16x 的 160 张按现有的 2 倍放大补上；套上以后出静帧给用户看质感。
- 没取到：网盘表格（要登录）、faithfulpack.net/mods、Sphax 的匠魂、冰火、Lootr 补丁版本（论坛被 Cloudflare 拦）；车万女仆的高清包没搜到。
