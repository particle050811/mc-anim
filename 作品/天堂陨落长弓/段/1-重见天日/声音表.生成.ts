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
    "音效/block.amethyst_block.hit.3": {
      "duration": 2.849729,
      "peakDb": -11.5,
      "loudness": -36.9,
      "sha": "bb10dc0b6e5a"
    },
    "音效/block.anvil.land": {
      "duration": 0.750023,
      "peakDb": 2,
      "loudness": -12,
      "sha": "51b7b453134f"
    },
    "音效/block.glass.break.1": {
      "duration": 0.691497,
      "peakDb": 2.5,
      "loudness": -17.7,
      "sha": "ac96668c1b15"
    },
    "音效/block.glass.break.2": {
      "duration": 0.691497,
      "peakDb": -1,
      "loudness": -22.8,
      "sha": "7288bb874add"
    },
    "音效/block.stone.break.1": {
      "duration": 0.5,
      "peakDb": -4.1,
      "loudness": -28.5,
      "sha": "97f2a8a73b6f"
    },
    "音效/block.stone.break.3": {
      "duration": 0.5,
      "peakDb": -7.2,
      "loudness": -28.6,
      "sha": "19273f0e7e25"
    },
    "音效/block.stone.break.4": {
      "duration": 0.5,
      "peakDb": -2.5,
      "loudness": -27.7,
      "sha": "b164e7324510"
    },
    "音效/cataclysm.ignis_impact.2": {
      "duration": 0.996689,
      "peakDb": -0.8,
      "loudness": -20.6,
      "sha": "c67a0f0472d1"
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
    "音效/entity.arrow.shoot": {
      "duration": 0.455102,
      "peakDb": -0.1,
      "loudness": -21.4,
      "sha": "9492b5233938"
    },
    "音效/entity.ender_dragon.flap.3": {
      "duration": 0.875011,
      "peakDb": -1.7,
      "loudness": -19.8,
      "sha": "caa228114ea1"
    },
    "音效/entity.firework_rocket.large_blast_far": {
      "duration": 2.5,
      "peakDb": 0.5,
      "loudness": -25.9,
      "sha": "19310246b566"
    },
    "音效/entity.generic.explode.4": {
      "duration": 3.25,
      "peakDb": -0.1,
      "loudness": -16.3,
      "sha": "0524d95e0f8d"
    },
    "音效/entity.lightning_bolt.impact.1": {
      "duration": 2.5,
      "peakDb": -0.3,
      "loudness": -12.6,
      "sha": "ec6fe52205a8"
    },
    "音效/entity.lightning_bolt.thunder.2": {
      "duration": 7.25,
      "peakDb": -0.4,
      "loudness": -22.4,
      "sha": "c6618caf8747"
    },
    "音效/item.armor.equip_iron.1": {
      "duration": 0.456,
      "peakDb": -7.3,
      "loudness": -27.2,
      "sha": "0cc22f07f8d4"
    },
    "音效/twilightforest.block.twilightforest.portal.whoosh": {
      "duration": 4.970952,
      "peakDb": -0.2,
      "loudness": -18.6,
      "sha": "e99e59707905"
    },
    "音效/ui.button.click": {
      "duration": 0.279637,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "f69421ba0522"
    },
    "音效/天陨/天岛风铃": {
      "duration": 3.87,
      "peakDb": -3.5,
      "loudness": -16.7,
      "sha": "a88d7b1fb299"
    },
    "音效/天陨/天际金雨": {
      "duration": 3.6,
      "peakDb": -3.5,
      "loudness": -14.2,
      "sha": "c85acbda954e"
    },
    "音效/天陨/日出微风": {
      "duration": 2.72,
      "peakDb": -3.5,
      "loudness": -14.7,
      "sha": "3c5e389ae15b"
    },
    "音效/天陨/星尘铸成": {
      "duration": 4.92,
      "peakDb": -3.5,
      "loudness": -17.3,
      "sha": "4a632f5da756"
    },
    "音效/天陨/星弦回鸣": {
      "duration": 2.63,
      "peakDb": -3.5,
      "loudness": -14.1,
      "sha": "c4dcda4973c8"
    },
    "音效/天陨/晨光震地": {
      "duration": 1.56,
      "peakDb": -3.5,
      "loudness": -16.8,
      "sha": "78e4b4d30b03"
    },
    "音效/天陨/末地折跃": {
      "duration": 1.39,
      "peakDb": -3.5,
      "loudness": -15.2,
      "sha": "e1d5343d9a20"
    },
    "音效/天陨/水晶蓄势": {
      "duration": 6.42,
      "peakDb": -3.5,
      "loudness": -15.3,
      "sha": "db44db3b455b"
    },
    "音效/天陨/浮岛崩散": {
      "duration": 1.56,
      "peakDb": -3.5,
      "loudness": -16.3,
      "sha": "824c6be1377e"
    },
    "音效/天陨/熔岩迸裂": {
      "duration": 1.56,
      "peakDb": -3.5,
      "loudness": -17.1,
      "sha": "69845c78b9d5"
    },
    "音效/天陨/离弦穿云": {
      "duration": 3.45,
      "peakDb": -3.5,
      "loudness": -14.8,
      "sha": "bfeee5a8f3d5"
    },
    "音效/天陨/群岛回声": {
      "duration": 2.16,
      "peakDb": -3.5,
      "loudness": -14.9,
      "sha": "7097430e177b"
    },
    "音效/天陨/虚空回震": {
      "duration": 1.56,
      "peakDb": -3.5,
      "loudness": -16.9,
      "sha": "4a7aabbf44e8"
    },
    "音效/天陨/血月碎裂": {
      "duration": 2.87,
      "peakDb": -3.5,
      "loudness": -16.2,
      "sha": "5d9765c50c9d"
    }
  },
  "lines": {}
};
export default soundTable;
