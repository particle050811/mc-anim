// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配乐/战斗/雨爱DJ": {
      "duration": 197.137188,
      "peakDb": 0.9,
      "loudness": -7.2,
      "sha": "74a53f40a1e8"
    },
    "音效/block.grass.step.1": {
      "duration": 0.5,
      "peakDb": -23.9,
      "loudness": -38.6,
      "sha": "2959b1742d6f"
    },
    "音效/block.grass.step.2": {
      "duration": 0.609388,
      "peakDb": -21.5,
      "loudness": -39.1,
      "sha": "226e6e9270b4"
    },
    "音效/block.grass.step.3": {
      "duration": 0.484376,
      "peakDb": -21.4,
      "loudness": -36.2,
      "sha": "6e06a73583c8"
    },
    "音效/block.grass.step.4": {
      "duration": 0.53127,
      "peakDb": -21.9,
      "loudness": -38.1,
      "sha": "ba77cb905a84"
    },
    "音效/block.wool.place.1": {
      "duration": 0.203469,
      "peakDb": -6.9,
      "loudness": -70,
      "sha": "8a716f2a3cbf"
    },
    "音效/block.wool.place.2": {
      "duration": 0.203469,
      "peakDb": -13.8,
      "loudness": -70,
      "sha": "139fc234e51f"
    },
    "音效/item.armor.equip_generic.2": {
      "duration": 0.215333,
      "peakDb": -7.8,
      "loudness": -70,
      "sha": "3f1fda9cf4a1"
    },
    "音效/诡厄巫法/goety.heavy_woosh.1": {
      "duration": 1.48542,
      "peakDb": -0.6,
      "loudness": -15.9,
      "sha": "08042e1e7a4c"
    }
  },
  "lines": {}
};
export default soundTable;
