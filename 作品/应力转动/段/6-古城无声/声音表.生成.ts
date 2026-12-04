// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/ambient.cave.2": {
      "duration": 6.97585,
      "peakDb": -8.6,
      "loudness": -23.4,
      "sha": "86589a436ade"
    },
    "音效/block.chest.close.3": {
      "duration": 0.623667,
      "peakDb": 0,
      "loudness": -18.4,
      "sha": "b54ef7661015"
    },
    "音效/block.chest.open": {
      "duration": 0.515208,
      "peakDb": -0.7,
      "loudness": -14.1,
      "sha": "6b9b0c3672b4"
    },
    "音效/block.deepslate_bricks.break.6": {
      "duration": 0.552125,
      "peakDb": -3.2,
      "loudness": -30.3,
      "sha": "54fbeabc94cf"
    },
    "音效/block.lava.ambient": {
      "duration": 8.181837,
      "peakDb": -3.7,
      "loudness": -28.1,
      "sha": "bd2024d6210d"
    },
    "音效/block.lava.pop": {
      "duration": 0.131497,
      "peakDb": -5,
      "loudness": -70,
      "sha": "36ea4ed27e7c"
    },
    "音效/block.water.ambient": {
      "duration": 2.578435,
      "peakDb": -23.7,
      "loudness": -43,
      "sha": "80903e62e308"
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
    "音效/block.wool.place.4": {
      "duration": 0.203469,
      "peakDb": -11,
      "loudness": -70,
      "sha": "09d5879722c5"
    },
    "音效/cataclysm.monstrosityland": {
      "duration": 3.3161,
      "peakDb": 0.5,
      "loudness": -12.6,
      "sha": "ebd5a257ed23"
    },
    "音效/epicfight.sfx.slam_light": {
      "duration": 2.238617,
      "peakDb": 1.9,
      "loudness": -18.3,
      "sha": "01ac7273dbd1"
    }
  },
  "lines": {}
};
export default soundTable;
