// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": {
      "duration": 65.410625,
      "peakDb": -6.7,
      "loudness": -12,
      "sha": "b27fd580adb8"
    }
  },
  "lines": {}
};
export default soundTable;
