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
    "音效/block.amethyst_block.break.1": {
      "duration": 1.237729,
      "peakDb": -3.2,
      "loudness": -29.4,
      "sha": "c86214405f18"
    },
    "音效/block.amethyst_block.break.2": {
      "duration": 1.282333,
      "peakDb": -3.3,
      "loudness": -30,
      "sha": "d2ae7351b635"
    },
    "音效/block.amethyst_block.hit.1": {
      "duration": 2.800979,
      "peakDb": -11.3,
      "loudness": -36.1,
      "sha": "68ef949f8218"
    },
    "音效/block.amethyst_block.hit.2": {
      "duration": 2.982375,
      "peakDb": -12.6,
      "loudness": -36.9,
      "sha": "21806d31b55f"
    },
    "音效/block.amethyst_block.hit.3": {
      "duration": 2.849729,
      "peakDb": -11.5,
      "loudness": -36.9,
      "sha": "bb10dc0b6e5a"
    },
    "音效/block.amethyst_block.hit.4": {
      "duration": 3.420063,
      "peakDb": -14.5,
      "loudness": -33.3,
      "sha": "70d33ca533db"
    },
    "音效/block.amethyst_block.hit.5": {
      "duration": 3.400542,
      "peakDb": -13.8,
      "loudness": -36.4,
      "sha": "39ea92f805bf"
    },
    "音效/block.amethyst_block.hit.6": {
      "duration": 2.868375,
      "peakDb": -10.8,
      "loudness": -34.3,
      "sha": "3b111be34b9f"
    },
    "音效/block.amethyst_block.hit.7": {
      "duration": 2.800979,
      "peakDb": -16.8,
      "loudness": -41.9,
      "sha": "a4cfb4da7865"
    },
    "音效/block.amethyst_block.hit.8": {
      "duration": 2.982375,
      "peakDb": -13.8,
      "loudness": -40.4,
      "sha": "c4c3840b8272"
    },
    "音效/block.amethyst_block.hit.9": {
      "duration": 2.849729,
      "peakDb": -13.6,
      "loudness": -41.2,
      "sha": "db5236910c34"
    },
    "音效/block.anvil.land": {
      "duration": 0.750023,
      "peakDb": 2,
      "loudness": -12,
      "sha": "51b7b453134f"
    },
    "音效/block.chain.hit.4": {
      "duration": 0.546896,
      "peakDb": -2.4,
      "loudness": -24.6,
      "sha": "2626277da373"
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
    "音效/block.metal.hit.5": {
      "duration": 0.562517,
      "peakDb": -9.1,
      "loudness": -31.3,
      "sha": "67b1e50426b2"
    },
    "音效/block.respawn_anchor.set_spawn.1": {
      "duration": 3.086438,
      "peakDb": -5.3,
      "loudness": -21.9,
      "sha": "b769af8720ac"
    },
    "音效/create.contraption_assemble.1": {
      "duration": 0.169,
      "peakDb": -8.3,
      "loudness": -70,
      "sha": "694aed779e9c"
    },
    "音效/create.contraption_assemble.2": {
      "duration": 0.190667,
      "peakDb": -5.9,
      "loudness": -70,
      "sha": "193857660758"
    },
    "音效/create.contraption_assemble.3": {
      "duration": 0.241333,
      "peakDb": -8.3,
      "loudness": -70,
      "sha": "e3182cb743ef"
    },
    "音效/create.contraption_assemble.4": {
      "duration": 0.216,
      "peakDb": -6.3,
      "loudness": -70,
      "sha": "64eb93fa99fe"
    },
    "音效/create.contraption_assemble.5": {
      "duration": 0.224542,
      "peakDb": -8.3,
      "loudness": -70,
      "sha": "304ee739eaf8"
    },
    "音效/create.crafter_click.1": {
      "duration": 0.609708,
      "peakDb": -2.8,
      "loudness": -27,
      "sha": "9f9ca939e188"
    },
    "音效/create.crafter_click.2": {
      "duration": 0.484375,
      "peakDb": -1.9,
      "loudness": -23.5,
      "sha": "1b6b0036acd0"
    },
    "音效/create.crafter_click.3": {
      "duration": 0.505208,
      "peakDb": -2.9,
      "loudness": -27.8,
      "sha": "d08c0390a790"
    },
    "音效/create.crafter_click.4": {
      "duration": 0.6965,
      "peakDb": -0.3,
      "loudness": -22.5,
      "sha": "9146f5cd2cdc"
    },
    "音效/create.crafter_click.5": {
      "duration": 0.564208,
      "peakDb": -5.4,
      "loudness": -27.6,
      "sha": "a42314944b5d"
    },
    "音效/create.crafter_click.6": {
      "duration": 0.343708,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "ac8d90d8e0a1"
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
    "音效/efn.whoosh_light_4": {
      "duration": 0.8,
      "peakDb": -11.1,
      "loudness": -25.5,
      "sha": "54c16b85d6eb"
    },
    "音效/efn.yamato_in": {
      "duration": 0.424521,
      "peakDb": -2.3,
      "loudness": -18.8,
      "sha": "c6f980009b6c"
    },
    "音效/entity.firework_rocket.large_blast": {
      "duration": 2,
      "peakDb": 0.5,
      "loudness": -21.7,
      "sha": "f54e5fc9a082"
    },
    "音效/entity.illusioner.mirror_move.1": {
      "duration": 2.201333,
      "peakDb": -0.1,
      "loudness": -22.8,
      "sha": "a5aed63ca4e0"
    },
    "音效/entity.illusioner.prepare_mirror": {
      "duration": 2.794667,
      "peakDb": -11.5,
      "loudness": -25.5,
      "sha": "0c5191a18513"
    },
    "音效/entity.item.pickup": {
      "duration": 0.173923,
      "peakDb": -1.2,
      "loudness": -70,
      "sha": "5e3baf518a01"
    },
    "音效/irons_spellbooks.spell.gust.charge": {
      "duration": 1.105782,
      "peakDb": -3.9,
      "loudness": -21.2,
      "sha": "6cd3d2184b1a"
    },
    "音效/irons_spellbooks.spell.shockwave.cast": {
      "duration": 6.55712,
      "peakDb": 2.1,
      "loudness": -13.9,
      "sha": "3540a3606cf0"
    },
    "音效/item.armor.equip_generic.2": {
      "duration": 0.215333,
      "peakDb": -7.8,
      "loudness": -70,
      "sha": "3f1fda9cf4a1"
    },
    "音效/item.armor.equip_iron.2": {
      "duration": 0.437,
      "peakDb": -11.1,
      "loudness": -28.1,
      "sha": "6139bb0f595a"
    },
    "音效/item.armor.equip_iron.5": {
      "duration": 0.414667,
      "peakDb": -9.1,
      "loudness": -27.2,
      "sha": "bd3e0777b987"
    },
    "音效/item.totem.use": {
      "duration": 3.422667,
      "peakDb": 1.7,
      "loudness": -10.7,
      "sha": "9d3a53dd9c60"
    },
    "音效/ui.button.click": {
      "duration": 0.279637,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "f69421ba0522"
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
