// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/block.sculk_shrieker.shriek.4": {
      "duration": 6.493375,
      "peakDb": -2.3,
      "loudness": -16.8,
      "sha": "38828b02caa7"
    },
    "音效/entity.warden.emerge": {
      "duration": 8.526063,
      "peakDb": -0.1,
      "loudness": -12.7,
      "sha": "db6fdfe8d155"
    },
    "音效/entity.warden.heartbeat.1": {
      "duration": 1.26225,
      "peakDb": -1.2,
      "loudness": -20.9,
      "sha": "f920fe98e871"
    },
    "音效/entity.warden.heartbeat.2": {
      "duration": 1.381146,
      "peakDb": -2.1,
      "loudness": -20.1,
      "sha": "90d28738336c"
    },
    "音效/entity.warden.heartbeat.3": {
      "duration": 1.271417,
      "peakDb": -1.1,
      "loudness": -19.9,
      "sha": "ef4f0afb84ae"
    },
    "音效/entity.warden.heartbeat.4": {
      "duration": 1.099167,
      "peakDb": -1.2,
      "loudness": -19.8,
      "sha": "0b4e5b512905"
    },
    "音效/entity.warden.sniff.1": {
      "duration": 2.891979,
      "peakDb": -6.6,
      "loudness": -21.5,
      "sha": "5e3b76231804"
    }
  },
  "lines": {}
};
export default soundTable;
