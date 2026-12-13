// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配乐/天堂陨落长弓-MI-RESPIRAR": {
      "duration": 160.218005,
      "peakDb": 1,
      "loudness": -5.9,
      "sha": "d6a18ecbb91c"
    },
    "音效/block.anvil.land": {
      "duration": 0.750023,
      "peakDb": 2,
      "loudness": -12,
      "sha": "51b7b453134f"
    },
    "音效/block.fire.ambient": {
      "duration": 1.82059,
      "peakDb": -3.8,
      "loudness": -36.3,
      "sha": "d7c0af67c932"
    },
    "音效/create.crafter_click.2": {
      "duration": 0.484375,
      "peakDb": -1.9,
      "loudness": -23.5,
      "sha": "1b6b0036acd0"
    },
    "音效/create.crafter_click.4": {
      "duration": 0.6965,
      "peakDb": -0.3,
      "loudness": -22.5,
      "sha": "9146f5cd2cdc"
    },
    "音效/create.crafter_craft": {
      "duration": 0.388209,
      "peakDb": -0.9,
      "loudness": -70,
      "sha": "5f6a07395aff"
    },
    "音效/ui.button.click": {
      "duration": 0.279637,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "f69421ba0522"
    },
    "音效/天陨/星尘铸成": {
      "duration": 4.92,
      "peakDb": -3.5,
      "loudness": -17.3,
      "sha": "4a632f5da756"
    },
    "音效/天陨/铸台合扣": {
      "duration": 2.87,
      "peakDb": -3.5,
      "loudness": -17.4,
      "sha": "e07ab0a70188"
    }
  },
  "lines": {}
};
export default soundTable;
