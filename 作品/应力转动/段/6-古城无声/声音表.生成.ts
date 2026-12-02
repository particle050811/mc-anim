// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配音/6-李樱-不是保护": {
      "duration": 0.92,
      "peakDb": -5.3,
      "loudness": -18,
      "sha": "0a4f45550258"
    },
    "音效/ambient.cave.2": {
      "duration": 6.97585,
      "peakDb": -8.6,
      "loudness": -23.4,
      "sha": "86589a436ade"
    },
    "音效/block.chest.close.2": {
      "duration": 0.631375,
      "peakDb": 0,
      "loudness": -16.5,
      "sha": "08c2e383401f"
    },
    "音效/block.chest.open": {
      "duration": 0.515208,
      "peakDb": -0.7,
      "loudness": -14.1,
      "sha": "6b9b0c3672b4"
    },
    "音效/block.deepslate_bricks.break.1": {
      "duration": 0.654771,
      "peakDb": -3.1,
      "loudness": -26.3,
      "sha": "d781ffe75aff"
    },
    "音效/block.wool.place.2": {
      "duration": 0.203469,
      "peakDb": -13.8,
      "loudness": -70,
      "sha": "139fc234e51f"
    },
    "音效/efn.whoosh_heavy_3": {
      "duration": 0.8,
      "peakDb": -7.9,
      "loudness": -26,
      "sha": "c280a0b86fdb"
    },
    "音效/entity.generic.big_fall": {
      "duration": 0.25,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "abd98f860210"
    },
    "音效/epicfight.skill.rocket_jump": {
      "duration": 2.706644,
      "peakDb": -3.7,
      "loudness": -18.8,
      "sha": "37714094bed5"
    },
    "音效/item.elytra.flying": {
      "duration": 10.220333,
      "peakDb": -12.3,
      "loudness": -24.9,
      "sha": "0f51f0fd6647"
    }
  },
  "lines": {
    "6-李樱-不是保护": {
      "voice": "配音/6-李樱-不是保护",
      "mouthOpen": 0,
      "duration": 0.92
    }
  }
};
export default soundTable;
