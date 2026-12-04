// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/block.chain.hit.1": {
      "duration": 0.609396,
      "peakDb": -7.3,
      "loudness": -28.8,
      "sha": "5bc4079a3d3d"
    },
    "音效/block.chain.hit.2": {
      "duration": 0.484375,
      "peakDb": -2.4,
      "loudness": -24.8,
      "sha": "307e0de8e074"
    },
    "音效/block.chain.hit.3": {
      "duration": 0.421875,
      "peakDb": -10.6,
      "loudness": -28.8,
      "sha": "8baf2b8a594a"
    },
    "音效/block.chain.hit.4": {
      "duration": 0.546896,
      "peakDb": -2.4,
      "loudness": -24.6,
      "sha": "2626277da373"
    },
    "音效/block.grindstone.use.1": {
      "duration": 0.642979,
      "peakDb": -7,
      "loudness": -20,
      "sha": "9c6f49cc006f"
    },
    "音效/block.grindstone.use.2": {
      "duration": 0.869771,
      "peakDb": -9.2,
      "loudness": -21.9,
      "sha": "6ac3593fc592"
    },
    "音效/block.metal.hit.1": {
      "duration": 0.609388,
      "peakDb": -8.9,
      "loudness": -33.4,
      "sha": "e94a295a8764"
    },
    "音效/block.metal.hit.2": {
      "duration": 0.484376,
      "peakDb": -7,
      "loudness": -33.9,
      "sha": "2cfbf8787436"
    },
    "音效/block.metal.hit.3": {
      "duration": 0.421882,
      "peakDb": -12,
      "loudness": -36.4,
      "sha": "c5d71e8d3251"
    },
    "音效/block.metal.hit.4": {
      "duration": 0.546893,
      "peakDb": -5.9,
      "loudness": -31.8,
      "sha": "95820d0b75e8"
    },
    "音效/block.stone.step.1": {
      "duration": 0.609388,
      "peakDb": -8.9,
      "loudness": -33.4,
      "sha": "e94a295a8764"
    },
    "音效/block.stone.step.2": {
      "duration": 0.484376,
      "peakDb": -7,
      "loudness": -33.9,
      "sha": "2cfbf8787436"
    },
    "音效/block.stone.step.3": {
      "duration": 0.421882,
      "peakDb": -12,
      "loudness": -36.4,
      "sha": "c5d71e8d3251"
    },
    "音效/block.stone.step.4": {
      "duration": 0.546893,
      "peakDb": -5.9,
      "loudness": -31.8,
      "sha": "95820d0b75e8"
    },
    "音效/block.stone.step.5": {
      "duration": 0.562517,
      "peakDb": -9.1,
      "loudness": -31.3,
      "sha": "67b1e50426b2"
    },
    "音效/block.stone.step.6": {
      "duration": 0.609388,
      "peakDb": -5.5,
      "loudness": -29.7,
      "sha": "2b65e1bdb942"
    },
    "音效/block.wood.hit.1": {
      "duration": 0.492208,
      "peakDb": -6.5,
      "loudness": -27.5,
      "sha": "9f6425b71baa"
    },
    "音效/block.wood.hit.2": {
      "duration": 0.562521,
      "peakDb": -8.1,
      "loudness": -30.1,
      "sha": "5da109e455b3"
    },
    "音效/block.wood.step.1": {
      "duration": 0.492208,
      "peakDb": -6.5,
      "loudness": -27.5,
      "sha": "9f6425b71baa"
    },
    "音效/create.cogs": {
      "duration": 6.141678,
      "peakDb": -9.5,
      "loudness": -26.9,
      "sha": "35596e32c8a6"
    },
    "音效/create.fwoomp": {
      "duration": 1.23932,
      "peakDb": -3.5,
      "loudness": -24.8,
      "sha": "4b6b3599d0c1"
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
    "音效/efn.whoosh_light_2": {
      "duration": 0.97,
      "peakDb": -9,
      "loudness": -24.9,
      "sha": "04d7931e3efd"
    },
    "音效/epicfight.sfx.entity_move": {
      "duration": 0.791565,
      "peakDb": -0.3,
      "loudness": -18.7,
      "sha": "d8935fdbb170"
    },
    "音效/item.armor.equip_iron.1": {
      "duration": 0.456,
      "peakDb": -7.3,
      "loudness": -27.2,
      "sha": "0cc22f07f8d4"
    },
    "音效/item.armor.equip_iron.2": {
      "duration": 0.437,
      "peakDb": -11.1,
      "loudness": -28.1,
      "sha": "6139bb0f595a"
    },
    "音效/item.armor.equip_iron.3": {
      "duration": 0.482667,
      "peakDb": -6.2,
      "loudness": -30,
      "sha": "176682e472be"
    },
    "音效/item.armor.equip_iron.4": {
      "duration": 0.476,
      "peakDb": -13.4,
      "loudness": -30.3,
      "sha": "58bb9340e855"
    }
  },
  "lines": {}
};
export default soundTable;
