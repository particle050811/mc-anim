// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配音/7-刘心忠-速报城主": {
      "duration": 5.143,
      "peakDb": -1.5,
      "loudness": -19.8,
      "sha": "b34e0e1ffe32"
    },
    "配音/7-黄叛-活不成": {
      "duration": 2.948938,
      "peakDb": -2.7,
      "loudness": -18,
      "sha": "7e294895194a"
    },
    "音效/block.chest.open": {
      "duration": 0.515208,
      "peakDb": -0.7,
      "loudness": -14.1,
      "sha": "6b9b0c3672b4"
    },
    "音效/block.stone.fall.2": {
      "duration": 0.484376,
      "peakDb": -7,
      "loudness": -33.9,
      "sha": "2cfbf8787436"
    },
    "音效/block.stone.fall.5": {
      "duration": 0.562517,
      "peakDb": -9.1,
      "loudness": -31.3,
      "sha": "67b1e50426b2"
    },
    "音效/block.stone.step.2": {
      "duration": 0.484376,
      "peakDb": -7,
      "loudness": -33.9,
      "sha": "2cfbf8787436"
    },
    "音效/block.stone.step.5": {
      "duration": 0.562517,
      "peakDb": -9.1,
      "loudness": -31.3,
      "sha": "67b1e50426b2"
    },
    "音效/block.wood.step.1": {
      "duration": 0.492208,
      "peakDb": -6.5,
      "loudness": -27.5,
      "sha": "9f6425b71baa"
    },
    "音效/block.wood.step.3": {
      "duration": 0.562521,
      "peakDb": -5.6,
      "loudness": -30.6,
      "sha": "dc6f1450bd37"
    },
    "音效/block.wood.step.5": {
      "duration": 0.689958,
      "peakDb": -6.4,
      "loudness": -28.4,
      "sha": "f950e9c56383"
    },
    "音效/create.cogs": {
      "duration": 6.141678,
      "peakDb": -9.5,
      "loudness": -26.9,
      "sha": "35596e32c8a6"
    },
    "音效/efn.whoosh_heavy_1": {
      "duration": 1.22,
      "peakDb": -8.8,
      "loudness": -23.3,
      "sha": "95a84facdccc"
    },
    "音效/efn.whoosh_heavy_2": {
      "duration": 1.3,
      "peakDb": -7.8,
      "loudness": -23.8,
      "sha": "1207a2cc64fa"
    },
    "音效/efn.whoosh_light_1": {
      "duration": 0.8,
      "peakDb": -8.7,
      "loudness": -26.3,
      "sha": "59556b7733a6"
    },
    "音效/entity.firework_rocket.large_blast_far": {
      "duration": 2.5,
      "peakDb": 0.5,
      "loudness": -25.9,
      "sha": "19310246b566"
    },
    "音效/entity.generic.big_fall": {
      "duration": 0.25,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "abd98f860210"
    },
    "音效/entity.generic.small_fall": {
      "duration": 0.25,
      "peakDb": 0.3,
      "loudness": -70,
      "sha": "f6c607669ba7"
    },
    "音效/entity.villager.work_cartographer.1": {
      "duration": 0.716395,
      "peakDb": -19.3,
      "loudness": -33,
      "sha": "9c04646035a3"
    },
    "音效/entity.villager.work_cartographer.2": {
      "duration": 0.624989,
      "peakDb": -17.9,
      "loudness": -31.3,
      "sha": "2d08fc179561"
    },
    "音效/entity.villager.work_cartographer.3": {
      "duration": 0.75,
      "peakDb": -16.1,
      "loudness": -29.3,
      "sha": "b033cd33b977"
    },
    "音效/item.armor.equip_generic.3": {
      "duration": 0.198667,
      "peakDb": -10.2,
      "loudness": -70,
      "sha": "90485f3c3a5d"
    },
    "音效/item.armor.equip_iron.2": {
      "duration": 0.437,
      "peakDb": -11.1,
      "loudness": -28.1,
      "sha": "6139bb0f595a"
    },
    "音效/item.armor.equip_iron.4": {
      "duration": 0.476,
      "peakDb": -13.4,
      "loudness": -30.3,
      "sha": "58bb9340e855"
    },
    "音效/item.book.page_turn.3": {
      "duration": 0.537483,
      "peakDb": -15.6,
      "loudness": -36.3,
      "sha": "4715e14e54c5"
    },
    "音效/item.book.put.1": {
      "duration": 0.306984,
      "peakDb": -15.4,
      "loudness": -70,
      "sha": "c91d829d8e7b"
    },
    "音效/item.book.put.2": {
      "duration": 0.35102,
      "peakDb": -14.6,
      "loudness": -70,
      "sha": "15335aead59d"
    }
  },
  "lines": {
    "7-刘心忠-速报城主": {
      "voice": "配音/7-刘心忠-速报城主",
      "mouthOpen": 0,
      "duration": 5.143
    },
    "7-黄叛-活不成": {
      "voice": "配音/7-黄叛-活不成",
      "mouthOpen": 0,
      "duration": 2.948938
    }
  }
};
export default soundTable;
