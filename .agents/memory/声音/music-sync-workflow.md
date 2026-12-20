---
name: music-sync-workflow
description: 配乐卡点怎么做（切点自己分析、程序里绑音频给用户边看边听）、Wasted 的网格和工具、古城发布版的 Suno 配乐（12-05）和坑；选配乐、定切点、做带音乐的视频前读
type: feedback
---

## 做法（用户 10-01 要求「记住要这么干」）
- 切点自己分析，不推给用户「听过再定」：whisper.cpp 认歌词位置（见全局记忆 local-toolchain），ffmpeg、librosa 看响度、低频进出、BPM 和相位，找前奏、drop、breakdown、乐句尾再给切点。
- 卡点方案可在核对段挂配乐、标节拍和切点，用 `anim studio` 边看边听。正片用 `anim film` 出到交付。按 [review-round](../../../.claude/skills/review-round/SKILL.md) 用同一段画面和原声复查变动及衔接，听到相关乐句收束（2026-12-13）。

## 第六章飞行配乐 Wasted
- 用 Huken x Murkish 的 Nightcore remix（3:00，资产 `配乐/Wasted`）。两次飞行的配乐见 `作品/应力转动/配乐/第六章飞行.ts`，旧规划在退役仓库 `正篇/06-古城寻卷/脚本规划.md` 第 2 场末。
- 网格：94.25 BPM，第 1 小节第 1 拍在 0.289 秒，军鼓在 2、4 拍；切点第 29 小节第 1 拍（71.59 秒，breakdown 开头）。
- `作品/应力转动/配乐/` 里有 `Wasted.ts`、`Wasted.分析.json` 和 `第六章飞行.ts`。换曲版本时重做分析、按逐拍表和歌词核对小节。`工具/配乐分析.py` 仍在旧仓库，当前没有 `anim music`。一镜到底的分节还留着旧卡点，实际播放以各段 `段.ts` 的 cue 为准，落地衔接见 [飞行轨迹方案](../应力转动/flight-trajectory-scheme.md)。

## 古城发布版配乐（12-05）
- 用户看发布版要加背景音乐，从 RunningHub 上 Suno 出的三首里选了史诗管弦（资产 `配乐/古城借刀-史诗`，试听在预览 `1205-0919-古城配乐试听`），走剪辑表顶层「配乐」整条叠上（`.agents/memory/决策/0019`），淡不淡出见剪辑表注；打起来以后基本被音效盖住，用户没让提音量。
- Suno 不照提示词里的时间点走（要它在监守者钻出前收静，三首都没收）：要卡点只能自己剪、对拍，或挑现成曲子里合适的一段。

## 坑
- librosa beat_track 会把十六分踩镲当拍（报 123/125.7，错）：用 beat_this（`uv run --python 3.12 --with beat_this`）加「按小节折叠起音包络、看军鼓是否固定在 2、4 拍」核对。whisper 在无人声段会幻听，歌词只用来认位置。
- Remotion 直出 mp4 的音频晚一帧（AAC 预填充）；mc-anim 的切片声音是同一遍另出的 wav（`.agents/memory/决策/0014`）。
- 旧 `remotion` 的 `<Audio>` 预览会漂 0.45 秒，判断卡点用 `@remotion/media` 的。
- Studio 里项目外的音频取不到地址（没声音、渲染正常），要按内容哈希命名（`pipeline/资产/webpack.ts`）。
- `engine/段/段画面.tsx` 按秒换算 cue 的起点，保留小数帧。无入点且不循环的声音会补前导静音，起点按样本对齐。有入点或循环的另核切口。增益取每个输出帧开头的值，末尾可能多放不到一帧。

## 以后可用的转场参考：Hold On
- B 站 BV1vTSDBsEex（抽帧在 agent-context `references/stress-rotation-comic/holdon-transition-BV1vTSDBsEex/`）：13.5～17.4 秒收住、降到约 −19 dB，17.4 秒重拍跳到 −10 dB（64.6、127.6 秒同样）；重拍前慢、静、悬着，重拍后快、响、往下砸。原定给边城下坠，10-05 撤了：一个视频不连放两首歌。

相关：[飞行镜头灵感](../参考/flight-reference-video.md)、[音效与混音](chapter6-sound-mix.md)。
