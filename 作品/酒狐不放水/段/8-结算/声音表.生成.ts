// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配乐/结算舞/DreamFunk忘情牛肉面": {
      "duration": 89.071927,
      "peakDb": 0.2,
      "loudness": -8.4,
      "sha": "d63001f27774"
    },
    "音效/block.sculk_shrieker.shriek.1": {
      "duration": 6.484146,
      "peakDb": -1.7,
      "loudness": -17.9,
      "sha": "c37d06dbd69b"
    },
    "音效/entity.ender_dragon.flap.3": {
      "duration": 0.875011,
      "peakDb": -1.7,
      "loudness": -19.8,
      "sha": "caa228114ea1"
    },
    "音效/entity.ender_dragon.flap.6": {
      "duration": 1,
      "peakDb": -1.7,
      "loudness": -21.3,
      "sha": "3152395288f2"
    }
  },
  "lines": {}
};
export default soundTable;
