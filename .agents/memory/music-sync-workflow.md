---
name: music-sync-workflow
description: 配乐卡点的做法（自己分析定切点、程序里绑音频）、Wasted 的网格和工具、古城一战发布版的 Suno 配乐（12-05，剪辑表叠 −12 dB，Suno 不照提示卡时间）和坑；选配乐、定切点、做带音乐的视频前读
type: feedback
---

## 做法（用户 10-01 要求「记住要这么干」）

- **切点自己分析，不推给用户「听过再定」**：用户纠正过，本地有语音识别、能看波形。拿到配乐先用 whisper.cpp 认歌词位置（用法见全局记忆 local-toolchain），ffmpeg / librosa 看响度、低频进出、BPM 和相位，找前奏、drop、breakdown、乐句尾，再给切点。
- **程序里绑定音频**：Remotion 镜头把那段配乐挂到 Composition 上，画面标出节拍、段落、切点，用户在 `anim studio` 里边看边听。理由：用户要亲耳确认卡点，光给数字没法判断。

## 第六章飞行配乐 Wasted

- 用的是 Huken x Murkish 的 Nightcore remix（3:00），不是 Juice WRLD 原版：mc-anim 资产 `配乐/Wasted`（私有，不进公开版）。拆两半的方案和每段音乐位置见旧仓库 `正篇/06-古城寻卷/脚本规划.md` 第 2 场末「飞行配乐拆成两半」（脚本规划没搬进 mc-anim）。
- 网格：94.25 BPM，第 1 小节第 1 拍在 0.289 秒，军鼓在 2、4 拍。切点第 29 小节第 1 拍（71.59 秒，breakdown 开头）。
- 工具：`工具/配乐分析.py`（还在旧仓库，mc-anim 的 `anim music` 未实现；用法见文件头）；数据和组件在旧仓库 `src/配乐/`（`Wasted.ts` 段落事件、`第六章飞行.ts` 段映射、`配乐音轨.tsx` 给镜头复用、`配乐卡点.tsx` 预览）。Composition `配乐卡点-前一半/后一半/全曲`。
- 换版本：改 `Wasted.ts` 的 import → 重跑分析 → 按 `--表`、`--歌词` 改小节号 → 核对 `第六章飞行.ts` → 同步改脚本那张表。组件不用动。

## 古城一战发布版配乐（12-05）

- 用户看发布版时说「我发现我们这个好像没有背景音乐」，让用 RunningHub 上的 Suno 出几首。三首候选在预览 `1205-0919-古城配乐试听`，分别是史诗管弦、暗黑 Phonk、暗黑电子。用户选「A 史诗那首」，资产是 `配乐/古城借刀-史诗`。
- 走剪辑表顶层的「配乐」，整条叠在成片上，照规矩「配乐」固定 −12 dB、不闪避，14 段不用重渲（mc-anim `docs/决策/0019`）。打起来以后基本被音效盖住，用户没让提音量。
- Suno 不照提示词里写的时间点走：要它在监守者钻出前收静，三首都没收。要卡点只能自己剪、对拍，或挑现成曲子里合适的那段。

## 坑

- 节拍检测：librosa beat_track 会把十六分踩镲当拍（报 123/125.7，错）。用 beat_this（`uv run --python 3.12 --with beat_this`）加「按小节折叠起音包络、看军鼓是否固定在 2、4 拍」核对。
- Remotion 直出 mp4 的音频晚一帧（AAC 预填充）：mc-anim 的切片是画面 mp4 加同一遍出的 wav，`anim film` 再接段。
- 预览用 `@remotion/media` 的 `<Audio>`；旧 `remotion` `<Audio>` 预览会漂 0.45 秒，不能用来判断卡点。
- Studio 里项目外的音频取不到地址（没声音、渲染正常）：旧仓库在 `remotion.config.ts` 把 m4a、wav 改成按内容哈希命名（mc-anim 的打包规则在 `pipeline/资产/webpack.ts`）。
- Remotion 音量按帧取值，淡入淡出取帧中点；段起点取整到帧，比较边界也用取整后的帧号。
- whisper 在无人声段会幻听，歌词只用来认位置。

## 以后可用的转场参考：Hold On

B 站 BV1vTSDBsEex，抽帧在 `~/Developer/company/agent-context/references/stress-rotation-comic/holdon-transition-BV1vTSDBsEex/`。13.5～17.4 秒收住降到约 −19 dB，**17.4 秒重拍**跳到 −10 dB（64.6、127.6 秒同样）。思路是重拍前慢、静、悬着，重拍后快、响、往下砸。原定给边城下坠，用户 10-05 撤了：「一个视频连续放 2 首歌不太好」。

相关：[飞行镜头灵感参考](flight-reference-video.md)、[第六章音效与混音](chapter6-sound-mix.md)。
