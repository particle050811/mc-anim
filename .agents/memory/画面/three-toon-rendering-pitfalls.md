---
name: three-toon-rendering-pitfalls
description: mc-anim 三渲二画面与体素叠加层的 7 个实测渲染坑（Metal MSAA 深度虚线、BlockAssembly 共面 Z-fighting、稀疏环形泛光/景深发糊、STEP=2 地面插值浮空、flicker 细边盲区、同一画布切开光影丢影子、全屏飞雪层距跟着镜头动就满屏闪）；写自定义后处理画布、叠体素或排闪烁前读
type: project
---

记录于 2026-12-07（《雪傀儡泰坦决战血肉》实测踩坑沉淀）。

1. **Apple Silicon Metal/ANGLE MSAA 深度 Blit 伪影**：`WebGLRenderTarget({ samples: 4, resolveDepthBuffer: true })` 挂 `depthTexture` 会产生整屏水平虚线摩尔纹。**正解**：主色目标用 `samples: 4, resolveDepthBuffer: false`，另走无采样 `depthRT` + `colorMask(false)` 单趟写深度（保留镂空草叶 AlphaTest 且零噪点）。
2. **叠加体素与 `VoxelWorld` 共面 Z-fighting**：在真实地形上叠 `BlockAssembly`（血肉壳、雪埋壳等）若不开深度偏移，斜坡交界在慢推镜下会狂闪白边/粉三角。**正解**：克隆网格材质（不改 engine 共享材质缓存），按层设递进 `polygonOffset`（`-1` 到 `-5`），重度表层向下实心封裙防露雪缝。
3. **稀疏环形 DoF / Bloom 重影发糊**：8/12 点稀疏环形采样会在高亮主体周围印出离散重影方块，且在角色胸口叠半透明外扩虚盒或白雾片会糊掉轮廓。**正解**：DoF 与 Bloom 统一改半/四分之一分辨率可分离 9-tap 高斯；无采样深度描边做 5-tap 交叉抗锯齿，远景关掉 `lap` 折痕描边。
4. **生物贴地禁靠 `STEP=2` 双线性 `onGround()`**：2 格抽样插值高度与整数方块顶面存在 `0.5–1.2m` 偏差，且 1 格薄阶会导致四足生物悬蹄浮空。**正解**：建整数顶面查询表（`exactGroundPos`），舞台阶台做 ≥2 格宽实心平顶，生物立于台心且双腿铰链置髋部。
5. **细边闪跳排查补盲**。`anim verify flicker` 缩至 960px、`radius=1` 的邻域容错会漏掉 1–2px 描边爬行与窄条 Z-fighting。慢推镜可用 `ffmpeg tblend=all_mode=difference` 定位疑帧。按 [review-round](../../../.claude/skills/review-round/SKILL.md) 连看变化段原声视频，远处、小处用 `anim still --tele … --full` 原生渲证据。裁图放大只作定位（2026-12-13 依 `AGENTS.md` 核对）。
6. **同一块 `ToonCanvas` 从不开光影切到开光影，第一帧没有影子**（2026-12-22 正侧机位对比图实测，单帧出有、连出没有）。**正解**：给每种光影配置的画布单独的 `key`。对比图里光影那张没影子时先查这个。
7. **全屏飞雪、粒子层满屏乱闪**（2026-12-22《雪傀儡泰坦决战血肉》，16 个风雪镜头全中）。每层雪离镜头多远要是按当拍的浓度、焦距、机位高度现算，花纹早已随风走了几十秒，层距动百分之几，整层就错开大半个画面。**正解**：层距和花纹高度整镜只取一次，只有浓度可以慢慢变，多出来的粒子淡入淡出。查法：先渲一版去掉雪的，闪烁检测剩下的才是真闪。
