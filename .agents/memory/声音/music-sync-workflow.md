---
name: music-sync-workflow
description: 配乐卡点怎么做（切点自己分析、程序里绑音频给用户边看边听）、Wasted 的网格和工具、古城发布版的 Suno 配乐（12-05）和坑；选配乐、定切点、做带音乐的视频前读
type: feedback
---

## 做法（用户 10-01 要求「记住要这么干」）
- 切点自己分析，不推给用户「听过再定」：whisper.cpp 认歌词位置（见全局记忆 local-toolchain），ffmpeg、librosa 看响度、低频进出、BPM 和相位，找前奏、drop、breakdown、乐句尾再给切点。
- 配乐挂到 Composition 上，画面标出节拍、段落、切点，让用户在 `anim studio` 里边看边听：用户要亲耳确认，光给数字判断不了。

## 第六章飞行配乐 Wasted
- 用 Huken x Murkish 的 Nightcore remix（3:00，资产 `配乐/Wasted`），不是 Juice WRLD 原版；拆两半的方案在旧仓库 `正篇/06-古城寻卷/脚本规划.md` 第 2 场末。
- 网格：94.25 BPM，第 1 小节第 1 拍在 0.289 秒，军鼓在 2、4 拍；切点第 29 小节第 1 拍（71.59 秒，breakdown 开头）。
- 分析工具 `工具/配乐分析.py` 和组件 `src/配乐/`（`Wasted.ts`、`第六章飞行.ts` 等）都在旧仓库，`anim music` 没实现。换版本：改 `Wasted.ts` 的 import → 重跑分析 → 按 `--表`、`--歌词` 改小节号 → 核对 `第六章飞行.ts` → 同步改脚本那张表，组件不用动。

## 古城发布版配乐（12-05）
- 用户看发布版要加背景音乐，从 RunningHub 上 Suno 出的三首里选了史诗管弦（资产 `配乐/古城借刀-史诗`，试听在预览 `1205-0919-古城配乐试听`），走剪辑表顶层「配乐」整条叠上（`.agents/memory/决策/0019`），淡不淡出见剪辑表注；打起来以后基本被音效盖住，用户没让提音量。
- Suno 不照提示词里的时间点走（要它在监守者钻出前收静，三首都没收）：要卡点只能自己剪、对拍，或挑现成曲子里合适的一段。

## 坑
- librosa beat_track 会把十六分踩镲当拍（报 123/125.7，错）：用 beat_this（`uv run --python 3.12 --with beat_this`）加「按小节折叠起音包络、看军鼓是否固定在 2、4 拍」核对。whisper 在无人声段会幻听，歌词只用来认位置。
- Remotion 直出 mp4 的音频晚一帧（AAC 预填充）；mc-anim 的切片声音是同一遍另出的 wav（`.agents/memory/决策/0014`）。
- 旧 `remotion` 的 `<Audio>` 预览会漂 0.45 秒，判断卡点用 `@remotion/media` 的。
- Studio 里项目外的音频取不到地址（没声音、渲染正常），要按内容哈希命名（`pipeline/资产/webpack.ts`）。
- Remotion 音量按帧取值，淡入淡出取帧中点；段起点取整到帧，比较边界也用取整后的帧号。

## 以后可用的转场参考：Hold On
- B 站 BV1vTSDBsEex（抽帧在 agent-context `references/stress-rotation-comic/holdon-transition-BV1vTSDBsEex/`）：13.5～17.4 秒收住、降到约 −19 dB，17.4 秒重拍跳到 −10 dB（64.6、127.6 秒同样）；重拍前慢、静、悬着，重拍后快、响、往下砸。原定给边城下坠，10-05 撤了：一个视频不连放两首歌。

相关：[飞行镜头灵感](../参考/flight-reference-video.md)、[音效与混音](chapter6-sound-mix.md)。
