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
    "音效/block.amethyst_block.break.3": {
      "duration": 1.478125,
      "peakDb": -5.1,
      "loudness": -30.5,
      "sha": "164102bd9f98"
    },
    "音效/block.amethyst_block.hit.1": {
      "duration": 2.800979,
      "peakDb": -11.3,
      "loudness": -36.1,
      "sha": "68ef949f8218"
    },
    "音效/block.amethyst_block.hit.10": {
      "duration": 3.420063,
      "peakDb": -13,
      "loudness": -37,
      "sha": "5877aa40d57d"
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
    "音效/block.azalea_leaves.hit.2": {
      "duration": 0.792208,
      "peakDb": -12.6,
      "loudness": -32.9,
      "sha": "7795e37baf84"
    },
    "音效/block.azalea_leaves.hit.4": {
      "duration": 0.597083,
      "peakDb": -9.2,
      "loudness": -32.4,
      "sha": "2babd9a14a5b"
    },
    "音效/block.basalt.break.1": {
      "duration": 0.501708,
      "peakDb": -0.1,
      "loudness": -24.4,
      "sha": "001ac70316ce"
    },
    "音效/block.basalt.break.2": {
      "duration": 0.500521,
      "peakDb": -0.1,
      "loudness": -27.7,
      "sha": "f02c91f1ce51"
    },
    "音效/block.basalt.break.3": {
      "duration": 0.5,
      "peakDb": -3.9,
      "loudness": -24.3,
      "sha": "fdf089a3962c"
    },
    "音效/block.basalt.break.4": {
      "duration": 0.501083,
      "peakDb": -0.1,
      "loudness": -24.6,
      "sha": "022d077e9e15"
    },
    "音效/block.basalt.break.5": {
      "duration": 0.508104,
      "peakDb": -0.5,
      "loudness": -23.4,
      "sha": "efd129ec4cf8"
    },
    "音效/block.bubble_column.bubble_pop.1": {
      "duration": 0.370612,
      "peakDb": -7.1,
      "loudness": -70,
      "sha": "647ee575b2a0"
    },
    "音效/block.bubble_column.bubble_pop.2": {
      "duration": 0.292426,
      "peakDb": -9.1,
      "loudness": -70,
      "sha": "0e04889f21ac"
    },
    "音效/block.bubble_column.bubble_pop.3": {
      "duration": 0.371701,
      "peakDb": -7.1,
      "loudness": -70,
      "sha": "d8498b03df83"
    },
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
    "音效/block.chain.hit.5": {
      "duration": 0.562521,
      "peakDb": -6.3,
      "loudness": -26.4,
      "sha": "474991543aa8"
    },
    "音效/block.chain.hit.6": {
      "duration": 0.609396,
      "peakDb": -1.3,
      "loudness": -23.1,
      "sha": "b932b0709073"
    },
    "音效/block.deepslate.break.1": {
      "duration": 1,
      "peakDb": -6.4,
      "loudness": -30.5,
      "sha": "13c0c2a22254"
    },
    "音效/block.deepslate.break.2": {
      "duration": 0.866729,
      "peakDb": -6.6,
      "loudness": -32.6,
      "sha": "8c2b92cba456"
    },
    "音效/block.deepslate.break.3": {
      "duration": 0.921708,
      "peakDb": -6.2,
      "loudness": -29.5,
      "sha": "337166a0c5f8"
    },
    "音效/block.deepslate.break.4": {
      "duration": 0.825292,
      "peakDb": -6.4,
      "loudness": -30.5,
      "sha": "49081ba48a64"
    },
    "音效/block.deepslate.fall.1": {
      "duration": 1.002,
      "peakDb": -10.4,
      "loudness": -35.9,
      "sha": "7972b2948e80"
    },
    "音效/block.deepslate.fall.2": {
      "duration": 0.913375,
      "peakDb": -7.1,
      "loudness": -31,
      "sha": "11895f18bea0"
    },
    "音效/block.deepslate.fall.3": {
      "duration": 0.788604,
      "peakDb": -12.3,
      "loudness": -35.3,
      "sha": "8ec1d8211c05"
    },
    "音效/block.deepslate.fall.4": {
      "duration": 0.628938,
      "peakDb": -6.7,
      "loudness": -30,
      "sha": "e0423562e399"
    },
    "音效/block.deepslate.fall.5": {
      "duration": 0.7,
      "peakDb": -14.5,
      "loudness": -37.2,
      "sha": "7f65476a592e"
    },
    "音效/block.deepslate.fall.6": {
      "duration": 0.784458,
      "peakDb": -4.5,
      "loudness": -28.3,
      "sha": "2e71fb598007"
    },
    "音效/block.deepslate_bricks.break.1": {
      "duration": 0.654771,
      "peakDb": -3.1,
      "loudness": -26.3,
      "sha": "d781ffe75aff"
    },
    "音效/block.deepslate_bricks.break.2": {
      "duration": 0.654771,
      "peakDb": -4.1,
      "loudness": -28.6,
      "sha": "d1871587c1fb"
    },
    "音效/block.deepslate_bricks.break.3": {
      "duration": 0.65325,
      "peakDb": -8.7,
      "loudness": -30.8,
      "sha": "52af0e1e797c"
    },
    "音效/block.deepslate_bricks.break.4": {
      "duration": 0.833354,
      "peakDb": -3.7,
      "loudness": -28.2,
      "sha": "5a99e2647b58"
    },
    "音效/block.deepslate_bricks.break.5": {
      "duration": 0.673417,
      "peakDb": -8.1,
      "loudness": -30.1,
      "sha": "54f3895a46a5"
    },
    "音效/block.deepslate_bricks.break.6": {
      "duration": 0.552125,
      "peakDb": -3.2,
      "loudness": -30.3,
      "sha": "54fbeabc94cf"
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
    "音效/block.glass.break.3": {
      "duration": 0.691497,
      "peakDb": -0.4,
      "loudness": -19.5,
      "sha": "062c3175b3ab"
    },
    "音效/block.glass.hit.1": {
      "duration": 0.609388,
      "peakDb": -8.9,
      "loudness": -33.4,
      "sha": "e94a295a8764"
    },
    "音效/block.glass.hit.2": {
      "duration": 0.484376,
      "peakDb": -7,
      "loudness": -33.9,
      "sha": "2cfbf8787436"
    },
    "音效/block.glass.hit.3": {
      "duration": 0.421882,
      "peakDb": -12,
      "loudness": -36.4,
      "sha": "c5d71e8d3251"
    },
    "音效/block.glass.hit.4": {
      "duration": 0.546893,
      "peakDb": -5.9,
      "loudness": -31.8,
      "sha": "95820d0b75e8"
    },
    "音效/block.gravel.break.1": {
      "duration": 0.5,
      "peakDb": -1.5,
      "loudness": -23.9,
      "sha": "55a610c8739c"
    },
    "音效/block.gravel.break.2": {
      "duration": 0.5,
      "peakDb": -0.6,
      "loudness": -27.6,
      "sha": "60ebf0ed49f2"
    },
    "音效/block.gravel.break.3": {
      "duration": 0.5,
      "peakDb": -0.8,
      "loudness": -22.6,
      "sha": "ab5e4b408d1e"
    },
    "音效/block.gravel.break.4": {
      "duration": 0.5,
      "peakDb": -1.9,
      "loudness": -22.9,
      "sha": "fd4aa7553a4f"
    },
    "音效/block.growing_plant.crop": {
      "duration": 0.375011,
      "peakDb": -1.1,
      "loudness": -70,
      "sha": "eef052be8e48"
    },
    "音效/block.lava.ambient": {
      "duration": 8.181837,
      "peakDb": -3.7,
      "loudness": -28.1,
      "sha": "bd2024d6210d"
    },
    "音效/block.lever.click": {
      "duration": 0.279646,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "c8e78aea3a02"
    },
    "音效/block.metal.break.1": {
      "duration": 0.5,
      "peakDb": -4.1,
      "loudness": -28.5,
      "sha": "97f2a8a73b6f"
    },
    "音效/block.metal.break.2": {
      "duration": 0.5,
      "peakDb": -3.5,
      "loudness": -29.2,
      "sha": "98a5c3197845"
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
    "音效/block.metal.hit.6": {
      "duration": 0.609388,
      "peakDb": -5.5,
      "loudness": -29.7,
      "sha": "2b65e1bdb942"
    },
    "音效/block.pointed_dripstone.land.1": {
      "duration": 0.838458,
      "peakDb": -1.7,
      "loudness": -27.5,
      "sha": "bec786aae156"
    },
    "音效/block.pointed_dripstone.land.2": {
      "duration": 0.640521,
      "peakDb": -1.7,
      "loudness": -26.3,
      "sha": "a02358aac946"
    },
    "音效/block.pointed_dripstone.land.3": {
      "duration": 1.040042,
      "peakDb": -4.2,
      "loudness": -29.2,
      "sha": "e590379378c8"
    },
    "音效/block.pointed_dripstone.land.4": {
      "duration": 1.031417,
      "peakDb": -1.9,
      "loudness": -30,
      "sha": "b16d2256cc8b"
    },
    "音效/block.pointed_dripstone.land.5": {
      "duration": 1.119771,
      "peakDb": -2.4,
      "loudness": -29.8,
      "sha": "b433c5ffbd8a"
    },
    "音效/block.stone.break.1": {
      "duration": 0.5,
      "peakDb": -4.1,
      "loudness": -28.5,
      "sha": "97f2a8a73b6f"
    },
    "音效/block.stone.break.2": {
      "duration": 0.5,
      "peakDb": -3.5,
      "loudness": -29.2,
      "sha": "98a5c3197845"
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
    "音效/block.stone.place.1": {
      "duration": 0.5,
      "peakDb": -4.1,
      "loudness": -28.5,
      "sha": "97f2a8a73b6f"
    },
    "音效/block.stone.place.2": {
      "duration": 0.5,
      "peakDb": -3.5,
      "loudness": -29.2,
      "sha": "98a5c3197845"
    },
    "音效/block.stone.place.3": {
      "duration": 0.5,
      "peakDb": -7.2,
      "loudness": -28.6,
      "sha": "19273f0e7e25"
    },
    "音效/block.stone.place.4": {
      "duration": 0.5,
      "peakDb": -2.5,
      "loudness": -27.7,
      "sha": "b164e7324510"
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
    "音效/block.tuff.break.1": {
      "duration": 0.346667,
      "peakDb": -3.3,
      "loudness": -70,
      "sha": "3c9b16961e98"
    },
    "音效/block.tuff.break.2": {
      "duration": 0.345479,
      "peakDb": -3.5,
      "loudness": -70,
      "sha": "f204d88fc164"
    },
    "音效/block.tuff.break.3": {
      "duration": 0.344958,
      "peakDb": -7.6,
      "loudness": -70,
      "sha": "144fa03ff963"
    },
    "音效/block.tuff.break.4": {
      "duration": 0.346042,
      "peakDb": -3.8,
      "loudness": -70,
      "sha": "1e17cd3a6cfb"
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
    "音效/block.wool.step.2": {
      "duration": 0.203469,
      "peakDb": -13.8,
      "loudness": -70,
      "sha": "139fc234e51f"
    },
    "音效/cataclysm.ignis_impact.2": {
      "duration": 0.996689,
      "peakDb": -0.8,
      "loudness": -20.6,
      "sha": "c67a0f0472d1"
    },
    "音效/cataclysm.remnant_shockwave": {
      "duration": 0.576916,
      "peakDb": -4,
      "loudness": -20.4,
      "sha": "57cfaa929963"
    },
    "音效/cataclysm.remnant_stomp": {
      "duration": 2.225918,
      "peakDb": 0.1,
      "loudness": -12.9,
      "sha": "91b39392f53b"
    },
    "音效/cataclysm.remnant_tail_slam_3": {
      "duration": 1.408753,
      "peakDb": 0.1,
      "loudness": -11.9,
      "sha": "2d4d0c1fbd94"
    },
    "音效/cataclysm.strongswingattack.1": {
      "duration": 0.590794,
      "peakDb": -0.5,
      "loudness": -18.8,
      "sha": "41db815caa72"
    },
    "音效/cataclysm.strongswingattack.2": {
      "duration": 0.590794,
      "peakDb": 0.2,
      "loudness": -17.6,
      "sha": "fa478dcb5e15"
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
    "音效/create.contraption_assemble_compounded_1": {
      "duration": 0.515208,
      "peakDb": -0.7,
      "loudness": -14.1,
      "sha": "6b9b0c3672b4"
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
    "音效/create.crafter_craft": {
      "duration": 0.388209,
      "peakDb": -0.9,
      "loudness": -70,
      "sha": "5f6a07395aff"
    },
    "音效/create.cranking.2": {
      "duration": 0.5,
      "peakDb": -5.1,
      "loudness": -28.2,
      "sha": "59edca848409"
    },
    "音效/create.cranking.3": {
      "duration": 0.5,
      "peakDb": -5,
      "loudness": -29.4,
      "sha": "cf6be2314c08"
    },
    "音效/create.crushing_2.1": {
      "duration": 0.5,
      "peakDb": -1.5,
      "loudness": -23.9,
      "sha": "55a610c8739c"
    },
    "音效/create.depot_plop.1": {
      "duration": 0.092833,
      "peakDb": -4.3,
      "loudness": -70,
      "sha": "047c950cb8e0"
    },
    "音效/create.depot_plop.2": {
      "duration": 0.0825,
      "peakDb": -6.9,
      "loudness": -70,
      "sha": "b81d00daa438"
    },
    "音效/create.depot_plop.3": {
      "duration": 0.104333,
      "peakDb": -7.4,
      "loudness": -70,
      "sha": "3937392b76be"
    },
    "音效/create.depot_plop.4": {
      "duration": 0.130833,
      "peakDb": -6,
      "loudness": -70,
      "sha": "2cd3e69f5c03"
    },
    "音效/create.funnel_flap.1": {
      "duration": 0.05375,
      "peakDb": -8.6,
      "loudness": -70,
      "sha": "0a40ef050e7e"
    },
    "音效/create.funnel_flap.2": {
      "duration": 0.05025,
      "peakDb": -10.1,
      "loudness": -70,
      "sha": "8d1db5ecccd1"
    },
    "音效/create.funnel_flap.3": {
      "duration": 0.046,
      "peakDb": -10.3,
      "loudness": -70,
      "sha": "74665050d31e"
    },
    "音效/create.funnel_flap.4": {
      "duration": 0.0445,
      "peakDb": -10.7,
      "loudness": -70,
      "sha": "5d57aaf848dc"
    },
    "音效/create.item_hatch.1": {
      "duration": 0.746396,
      "peakDb": -0.2,
      "loudness": -19.5,
      "sha": "5c04ea680629"
    },
    "音效/create.mechanical_press_activation": {
      "duration": 0.750023,
      "peakDb": 2,
      "loudness": -12,
      "sha": "51b7b453134f"
    },
    "音效/create.mechanical_press_activation_belt_compounded_1": {
      "duration": 0.388209,
      "peakDb": -0.9,
      "loudness": -70,
      "sha": "5f6a07395aff"
    },
    "音效/create.mixing.1": {
      "duration": 0.632167,
      "peakDb": -2.3,
      "loudness": -25.8,
      "sha": "d15ef7e15fcb"
    },
    "音效/create.potato_hit.1": {
      "duration": 0.159333,
      "peakDb": -6.8,
      "loudness": -70,
      "sha": "99c6be830dc1"
    },
    "音效/create.potato_hit.2": {
      "duration": 0.149333,
      "peakDb": -7,
      "loudness": -70,
      "sha": "8fbfc544c10d"
    },
    "音效/create.potato_hit.3": {
      "duration": 0.149,
      "peakDb": -6.9,
      "loudness": -70,
      "sha": "a6f2c17785d0"
    },
    "音效/create.slime_added.1": {
      "duration": 0.755896,
      "peakDb": 0.2,
      "loudness": -26.6,
      "sha": "cbb259fba6ec"
    },
    "音效/create.spout.1": {
      "duration": 0.973968,
      "peakDb": -6.1,
      "loudness": -29.6,
      "sha": "ee027bf31473"
    },
    "音效/create.wrench_rotate.1": {
      "duration": 0.202667,
      "peakDb": 0,
      "loudness": -70,
      "sha": "73cd0175b928"
    },
    "音效/create.wrench_rotate.2": {
      "duration": 0.165333,
      "peakDb": -3.2,
      "loudness": -70,
      "sha": "fa332460b7c3"
    },
    "音效/create.wrench_rotate.3": {
      "duration": 0.156,
      "peakDb": -0.5,
      "loudness": -70,
      "sha": "c0c6ad02d8de"
    },
    "音效/efn.dmc5_jc0": {
      "duration": 1.759615,
      "peakDb": -6.3,
      "loudness": -18.7,
      "sha": "52817fa32988"
    },
    "音效/efn.dmc5_jc1": {
      "duration": 3.131247,
      "peakDb": 0.5,
      "loudness": -15.4,
      "sha": "1c038ab899ed"
    },
    "音效/efn.parry.1": {
      "duration": 0.874667,
      "peakDb": 0.2,
      "loudness": -5.4,
      "sha": "f05c2516737f"
    },
    "音效/efn.parry.2": {
      "duration": 0.874667,
      "peakDb": 0.4,
      "loudness": -6,
      "sha": "dba2a6200256"
    },
    "音效/efn.parry.3": {
      "duration": 1.173333,
      "peakDb": 0.3,
      "loudness": -9,
      "sha": "98f632cab9df"
    },
    "音效/efn.parry.4": {
      "duration": 0.853333,
      "peakDb": 0.2,
      "loudness": -7.2,
      "sha": "a24049e0a859"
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
    "音效/efn.whoosh_heavy_3": {
      "duration": 0.8,
      "peakDb": -7.9,
      "loudness": -26,
      "sha": "c280a0b86fdb"
    },
    "音效/efn.whoosh_heavy_4": {
      "duration": 1.3,
      "peakDb": -9.3,
      "loudness": -23.6,
      "sha": "29d9b3f7894a"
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
    "音效/efn.whoosh_light_3": {
      "duration": 0.8,
      "peakDb": -8.6,
      "loudness": -23.5,
      "sha": "76d4d7e2b404"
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
    "音效/entity.arrow.shoot": {
      "duration": 0.455102,
      "peakDb": -0.1,
      "loudness": -21.4,
      "sha": "9492b5233938"
    },
    "音效/entity.blaze.burn": {
      "duration": 1.82059,
      "peakDb": -3.8,
      "loudness": -36.3,
      "sha": "d7c0af67c932"
    },
    "音效/entity.blaze.shoot": {
      "duration": 0.718753,
      "peakDb": 0.4,
      "loudness": -16.6,
      "sha": "d88d1eea0f64"
    },
    "音效/entity.drowned.shoot.1": {
      "duration": 0.910667,
      "peakDb": -2,
      "loudness": -22.6,
      "sha": "40e19a6a8906"
    },
    "音效/entity.drowned.shoot.2": {
      "duration": 1.464,
      "peakDb": -3.1,
      "loudness": -22.1,
      "sha": "8fd32459f6ef"
    },
    "音效/entity.ender_dragon.flap.3": {
      "duration": 0.875011,
      "peakDb": -1.7,
      "loudness": -19.8,
      "sha": "caa228114ea1"
    },
    "音效/entity.evoker_fangs.attack": {
      "duration": 0.836417,
      "peakDb": -1.9,
      "loudness": -16.1,
      "sha": "eab1ff10c785"
    },
    "音效/entity.experience_orb.pickup": {
      "duration": 0.75,
      "peakDb": -0.6,
      "loudness": -20.3,
      "sha": "5998bf8ee2ee"
    },
    "音效/entity.firework_rocket.large_blast": {
      "duration": 2,
      "peakDb": 0.5,
      "loudness": -21.7,
      "sha": "f54e5fc9a082"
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
    "音效/entity.generic.eat.1": {
      "duration": 0.278027,
      "peakDb": -7.9,
      "loudness": -70,
      "sha": "b2c679f3a7c1"
    },
    "音效/entity.generic.eat.2": {
      "duration": 0.278027,
      "peakDb": -10,
      "loudness": -70,
      "sha": "71a4b8035a72"
    },
    "音效/entity.generic.eat.3": {
      "duration": 0.278027,
      "peakDb": -0.6,
      "loudness": -70,
      "sha": "3c6f012d2ceb"
    },
    "音效/entity.generic.explode.1": {
      "duration": 2.5,
      "peakDb": -0.3,
      "loudness": -12.6,
      "sha": "ec6fe52205a8"
    },
    "音效/entity.generic.explode.2": {
      "duration": 3.25,
      "peakDb": 0.6,
      "loudness": -13.6,
      "sha": "c6438fb756b6"
    },
    "音效/entity.generic.explode.3": {
      "duration": 3.25,
      "peakDb": 1.2,
      "loudness": -14.7,
      "sha": "6178b31e2001"
    },
    "音效/entity.generic.explode.4": {
      "duration": 3.25,
      "peakDb": -0.1,
      "loudness": -16.3,
      "sha": "0524d95e0f8d"
    },
    "音效/entity.ghast.shoot": {
      "duration": 0.718753,
      "peakDb": 0.4,
      "loudness": -16.6,
      "sha": "d88d1eea0f64"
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
    "音效/entity.lightning_bolt.impact.1": {
      "duration": 2.5,
      "peakDb": -0.3,
      "loudness": -12.6,
      "sha": "ec6fe52205a8"
    },
    "音效/entity.player.attack.knockback.1": {
      "duration": 0.538667,
      "peakDb": -0.8,
      "loudness": -20.8,
      "sha": "f8969fdbda1b"
    },
    "音效/entity.player.attack.knockback.2": {
      "duration": 0.502667,
      "peakDb": 0.8,
      "loudness": -19.9,
      "sha": "75e3c3729b37"
    },
    "音效/entity.player.attack.knockback.3": {
      "duration": 0.578667,
      "peakDb": 0.6,
      "loudness": -19.6,
      "sha": "c0c4d1aab90e"
    },
    "音效/entity.player.attack.knockback.4": {
      "duration": 0.608,
      "peakDb": 0.1,
      "loudness": -19.5,
      "sha": "8b4e500dd9a5"
    },
    "音效/entity.player.attack.nodamage.1": {
      "duration": 0.096,
      "peakDb": -3.3,
      "loudness": -70,
      "sha": "efbcbfa5d395"
    },
    "音效/entity.player.attack.nodamage.2": {
      "duration": 0.081333,
      "peakDb": -9.9,
      "loudness": -70,
      "sha": "0eff3fcf7c17"
    },
    "音效/entity.player.attack.nodamage.3": {
      "duration": 0.106667,
      "peakDb": -1.5,
      "loudness": -70,
      "sha": "3348fdc39a68"
    },
    "音效/entity.player.attack.nodamage.4": {
      "duration": 0.094,
      "peakDb": -4.7,
      "loudness": -70,
      "sha": "7a14200bb702"
    },
    "音效/entity.player.attack.strong.1": {
      "duration": 0.182667,
      "peakDb": -0.3,
      "loudness": -70,
      "sha": "4b5d655f7b74"
    },
    "音效/entity.player.attack.strong.2": {
      "duration": 0.226667,
      "peakDb": 0.5,
      "loudness": -70,
      "sha": "f814be39a285"
    },
    "音效/entity.player.attack.strong.6": {
      "duration": 0.181333,
      "peakDb": 0.2,
      "loudness": -70,
      "sha": "4f4febd8ecb5"
    },
    "音效/entity.player.attack.sweep.1": {
      "duration": 0.234667,
      "peakDb": 0.7,
      "loudness": -70,
      "sha": "595f127d896a"
    },
    "音效/entity.player.attack.sweep.2": {
      "duration": 0.215,
      "peakDb": 0.5,
      "loudness": -70,
      "sha": "aba683ef86b1"
    },
    "音效/entity.player.attack.sweep.3": {
      "duration": 0.194,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "737538a8b1f9"
    },
    "音效/entity.player.attack.sweep.4": {
      "duration": 0.158,
      "peakDb": 1,
      "loudness": -70,
      "sha": "b1c96cc6b0e9"
    },
    "音效/entity.player.attack.sweep.5": {
      "duration": 0.197333,
      "peakDb": 0.3,
      "loudness": -70,
      "sha": "4087c81ce1c5"
    },
    "音效/entity.player.attack.sweep.6": {
      "duration": 0.174333,
      "peakDb": 1.1,
      "loudness": -70,
      "sha": "cd09c71ae431"
    },
    "音效/entity.player.attack.sweep.7": {
      "duration": 0.226,
      "peakDb": 0.2,
      "loudness": -70,
      "sha": "b043e15380d6"
    },
    "音效/entity.player.hurt_on_fire.1": {
      "duration": 1.515333,
      "peakDb": 0.3,
      "loudness": -21.3,
      "sha": "d62385b2a203"
    },
    "音效/entity.player.hurt_on_fire.3": {
      "duration": 1.367333,
      "peakDb": 0.1,
      "loudness": -23.3,
      "sha": "4cb79c6e5dad"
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
    "音效/entity.warden.sonic_charge.1": {
      "duration": 1.625011,
      "peakDb": -0.8,
      "loudness": -14.3,
      "sha": "c0bef8632826"
    },
    "音效/entity.warden.sonic_charge.2": {
      "duration": 1.625011,
      "peakDb": -0.8,
      "loudness": -13.7,
      "sha": "2171ff1e7ec7"
    },
    "音效/entity.wither.shoot": {
      "duration": 1,
      "peakDb": 1.9,
      "loudness": -10.7,
      "sha": "a29d10700537"
    },
    "音效/epicfight.entity.hit.blade.1": {
      "duration": 0.552154,
      "peakDb": -0.1,
      "loudness": -14.9,
      "sha": "b2f4851e2177"
    },
    "音效/epicfight.entity.hit.blade.2": {
      "duration": 0.484603,
      "peakDb": 0.1,
      "loudness": -13.1,
      "sha": "5749ebe6f938"
    },
    "音效/epicfight.entity.hit.blunt.1": {
      "duration": 0.583855,
      "peakDb": -2.9,
      "loudness": -18.5,
      "sha": "fc5deda1b3fe"
    },
    "音效/epicfight.entity.hit.blunt.2": {
      "duration": 0.430454,
      "peakDb": -1.8,
      "loudness": -16.8,
      "sha": "d57d23d186cb"
    },
    "音效/epicfight.entity.hit.blunt.3": {
      "duration": 0.611814,
      "peakDb": -2.9,
      "loudness": -18.6,
      "sha": "1c409d53ee9e"
    },
    "音效/epicfight.entity.hit.clash": {
      "duration": 0.7978,
      "peakDb": 5.3,
      "loudness": -10,
      "sha": "1dd02876a9a1"
    },
    "音效/epicfight.sfx.entity_move": {
      "duration": 0.791565,
      "peakDb": -0.3,
      "loudness": -18.7,
      "sha": "d8935fdbb170"
    },
    "音效/epicfight.sfx.slam_light": {
      "duration": 2.238617,
      "peakDb": 1.9,
      "loudness": -18.3,
      "sha": "01ac7273dbd1"
    },
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1": {
      "duration": 0.761338,
      "peakDb": -0.4,
      "loudness": -18.2,
      "sha": "fc4834765861"
    },
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2": {
      "duration": 0.881338,
      "peakDb": 1.5,
      "loudness": -15.8,
      "sha": "cdbb464dadc1"
    },
    "音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3": {
      "duration": 0.771361,
      "peakDb": 0.8,
      "loudness": -16.7,
      "sha": "6e59180d6555"
    },
    "音效/irons_spellbooks.spell.gust.charge": {
      "duration": 1.105782,
      "peakDb": -3.9,
      "loudness": -21.2,
      "sha": "6cd3d2184b1a"
    },
    "音效/irons_spellbooks.spell.sonic_boom.cast": {
      "duration": 2.319841,
      "peakDb": -0.1,
      "loudness": -13.7,
      "sha": "3790c5c2efaa"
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
    "音效/item.bone_meal.use.2": {
      "duration": 1.113375,
      "peakDb": -12.3,
      "loudness": -37.7,
      "sha": "c40d6e47910d"
    },
    "音效/item.book.page_turn.1": {
      "duration": 0.729161,
      "peakDb": -6.9,
      "loudness": -28.2,
      "sha": "ad2082e9f719"
    },
    "音效/item.crossbow.loading_middle.5": {
      "duration": 1.035125,
      "peakDb": -8.6,
      "loudness": -28.3,
      "sha": "b6c63875244b"
    },
    "音效/item.shield.block.3": {
      "duration": 0.291042,
      "peakDb": 0.9,
      "loudness": -70,
      "sha": "39d7721509f3"
    },
    "音效/item.shield.break": {
      "duration": 0.388209,
      "peakDb": -0.9,
      "loudness": -70,
      "sha": "5f6a07395aff"
    },
    "音效/item.spyglass.use.1": {
      "duration": 0.629271,
      "peakDb": -14.2,
      "loudness": -32.3,
      "sha": "28b93002ee6a"
    },
    "音效/item.trident.hit.1": {
      "duration": 0.489833,
      "peakDb": -1,
      "loudness": -21.3,
      "sha": "588390abee8e"
    },
    "音效/item.trident.hit_ground.2": {
      "duration": 0.952917,
      "peakDb": -0.4,
      "loudness": -26.2,
      "sha": "2a45cd8f5199"
    },
    "音效/ui.button.click": {
      "duration": 0.279637,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "f69421ba0522"
    },
    "音效/诡厄巫法/goety.apostle_cast_spell.1": {
      "duration": 1.691995,
      "peakDb": 0.1,
      "loudness": -11.9,
      "sha": "497795f7a0ac"
    },
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": {
      "duration": 3.871746,
      "peakDb": 0.5,
      "loudness": -10.1,
      "sha": "29c8a8dd5c2c"
    },
    "音效/诡厄巫法/goety.apostle_teleport.1": {
      "duration": 0.915714,
      "peakDb": -0.1,
      "loudness": -21.7,
      "sha": "22ea617abb67"
    },
    "音效/诡厄巫法/goety.apostle_teleport.2": {
      "duration": 0.523265,
      "peakDb": 0.5,
      "loudness": -13.3,
      "sha": "af6d05f3202d"
    },
    "音效/诡厄巫法/goety.cast_spell.1": {
      "duration": 1.254603,
      "peakDb": -6.5,
      "loudness": -25,
      "sha": "0aa0cebc1535"
    },
    "音效/诡厄巫法/goety.cast_spell.2": {
      "duration": 1.101859,
      "peakDb": -8,
      "loudness": -27,
      "sha": "e824c6f59409"
    },
    "音效/诡厄巫法/goety.cast_spell.4": {
      "duration": 1.604,
      "peakDb": -5.3,
      "loudness": -21.3,
      "sha": "72e699b3f7d3"
    },
    "音效/诡厄巫法/goety.corrupt_beam_start.1": {
      "duration": 3.55,
      "peakDb": 0.7,
      "loudness": -13.5,
      "sha": "efed0df2e97e"
    },
    "音效/诡厄巫法/goety.dirt_debris.1": {
      "duration": 1.188571,
      "peakDb": 0.1,
      "loudness": -22.4,
      "sha": "074b7cc72455"
    },
    "音效/诡厄巫法/goety.fire_breath_start": {
      "duration": 2.855283,
      "peakDb": 1.6,
      "loudness": -10.8,
      "sha": "138a795a357d"
    },
    "音效/诡厄巫法/goety.frost_prepare_spell.2": {
      "duration": 2.437506,
      "peakDb": -9.5,
      "loudness": -26.3,
      "sha": "758354abdcaa"
    },
    "音效/诡厄巫法/goety.heavy_woosh.1": {
      "duration": 1.48542,
      "peakDb": -0.6,
      "loudness": -15.9,
      "sha": "08042e1e7a4c"
    },
    "音效/诡厄巫法/goety.hell_blast_impact.1": {
      "duration": 1.125011,
      "peakDb": -1.3,
      "loudness": -17.6,
      "sha": "828c48f30777"
    },
    "音效/诡厄巫法/goety.ice_spike_cast": {
      "duration": 1.698005,
      "peakDb": -7.7,
      "loudness": -27.7,
      "sha": "78f61627ea6c"
    },
    "音效/诡厄巫法/goety.ice_spike_hit.1": {
      "duration": 1.05941,
      "peakDb": 0.6,
      "loudness": -21.7,
      "sha": "a6fd1cbe1911"
    },
    "音效/诡厄巫法/goety.necromancer_summon.1": {
      "duration": 1.254603,
      "peakDb": -6.5,
      "loudness": -25,
      "sha": "0aa0cebc1535"
    },
    "音效/诡厄巫法/goety.prepare_spell.1": {
      "duration": 1.573152,
      "peakDb": -3.5,
      "loudness": -20.1,
      "sha": "8c464068f6ca"
    },
    "音效/诡厄巫法/goety.prepare_spell.2": {
      "duration": 1.573152,
      "peakDb": -1.8,
      "loudness": -18.5,
      "sha": "5353f7482db7"
    },
    "音效/诡厄巫法/goety.prepare_summon.1": {
      "duration": 3.488,
      "peakDb": -4.6,
      "loudness": -22.9,
      "sha": "96e683a5590c"
    },
    "音效/诡厄巫法/goety.quick_growing_vine_burst.1": {
      "duration": 1.25,
      "peakDb": -1.8,
      "loudness": -21.2,
      "sha": "f543b7fdb18a"
    },
    "音效/诡厄巫法/goety.rumble.1": {
      "duration": 4.101338,
      "peakDb": -1.7,
      "loudness": -17.9,
      "sha": "f04d3af3b59d"
    },
    "音效/诡厄巫法/goety.rumble.2": {
      "duration": 2.058685,
      "peakDb": -2.5,
      "loudness": -18.3,
      "sha": "938c48788613"
    },
    "音效/诡厄巫法/goety.rumble.3": {
      "duration": 1.981338,
      "peakDb": -2.8,
      "loudness": -17.1,
      "sha": "21b7535f1510"
    },
    "音效/诡厄巫法/goety.shock_cast.2": {
      "duration": 1.131156,
      "peakDb": -1.6,
      "loudness": -16.6,
      "sha": "190d2f9a4e3d"
    },
    "音效/诡厄巫法/goety.soul_bolt_cast": {
      "duration": 0.729977,
      "peakDb": -10.9,
      "loudness": -24.6,
      "sha": "daec572f8f60"
    },
    "音效/诡厄巫法/goety.soul_explode.1": {
      "duration": 5,
      "peakDb": 0.2,
      "loudness": -11.5,
      "sha": "253283e26942"
    },
    "音效/诡厄巫法/goety.teleport_orb_throw": {
      "duration": 0.595556,
      "peakDb": -23.7,
      "loudness": -39.4,
      "sha": "351cd2f48c83"
    },
    "音效/诡厄巫法/goety.thunder_strike_fast.1": {
      "duration": 4.523356,
      "peakDb": 0.5,
      "loudness": -14.9,
      "sha": "e5c5aa0ca425"
    },
    "音效/诡厄巫法/goety.thunderbolt.1": {
      "duration": 2.239433,
      "peakDb": -1.5,
      "loudness": -16.3,
      "sha": "a56afeaa1f69"
    },
    "音效/诡厄巫法/goety.thunderbolt.3": {
      "duration": 2.177256,
      "peakDb": -2.5,
      "loudness": -18.2,
      "sha": "775329eb7749"
    },
    "音效/诡厄巫法/goety.trident_storm_pre.1": {
      "duration": 4.714649,
      "peakDb": -1.5,
      "loudness": -18.8,
      "sha": "a8b253c546ce"
    },
    "音效/诡厄巫法/goety.updraft_blast.1": {
      "duration": 3.25,
      "peakDb": -6.8,
      "loudness": -24.6,
      "sha": "b3b53e71ad84"
    },
    "音效/诡厄巫法/goety.void_prepare_spell.3": {
      "duration": 1.310408,
      "peakDb": -13.3,
      "loudness": -26.6,
      "sha": "23fbc21108a2"
    },
    "音效/诡厄巫法/goety.wall_erupt.1": {
      "duration": 1.239592,
      "peakDb": -3.6,
      "loudness": -19.8,
      "sha": "7cad16462e1d"
    },
    "音效/诡厄巫法/goety.water_jet": {
      "duration": 2.5,
      "peakDb": -3.8,
      "loudness": -12.9,
      "sha": "d4bae443170b"
    },
    "音效/诡厄巫法/goety.whip_swing.1": {
      "duration": 0.5,
      "peakDb": 0.4,
      "loudness": -13.5,
      "sha": "d4657c6be8d3"
    },
    "音效/诡厄巫法/goety.wind.1": {
      "duration": 1.945625,
      "peakDb": -9.7,
      "loudness": -25.9,
      "sha": "99dfe31aad93"
    },
    "音效/诡厄巫法/goety.wind.2": {
      "duration": 1.998292,
      "peakDb": -8.6,
      "loudness": -24.6,
      "sha": "48969cedd3fb"
    },
    "音效/诡厄巫法/goety.wind.3": {
      "duration": 1.886021,
      "peakDb": -9.1,
      "loudness": -26,
      "sha": "09ae3887f11a"
    },
    "音效/诡厄巫法/goety.wind_blast.1": {
      "duration": 2.75,
      "peakDb": -3,
      "loudness": -17,
      "sha": "1db08eb10c93"
    },
    "音效/诡厄巫法/goety.wraith_fire": {
      "duration": 1.203084,
      "peakDb": -0.9,
      "loudness": -18.5,
      "sha": "e36cfe4e0143"
    },
    "音效/诡厄巫法/goety.zap.1": {
      "duration": 1.100385,
      "peakDb": -15.7,
      "loudness": -28.9,
      "sha": "7e0bcfbb3d70"
    },
    "音效/诡厄巫法/goety.zap.2": {
      "duration": 1.207324,
      "peakDb": -18.6,
      "loudness": -31.1,
      "sha": "24aa2db48627"
    },
    "音效/诡厄巫法/goety.zap.3": {
      "duration": 1.09941,
      "peakDb": -14,
      "loudness": -28.5,
      "sha": "b095f6eb31fd"
    },
    "音效/诡厄巫法/goety.zap.6": {
      "duration": 1.158322,
      "peakDb": -17.2,
      "loudness": -31.7,
      "sha": "613a15bdebb8"
    },
    "音效/酒狐不放水/ambient.basalt_deltas.loop": {
      "duration": 43.207521,
      "peakDb": -18.1,
      "loudness": -31.8,
      "sha": "9300bfc674db"
    }
  },
  "lines": {}
};
export default soundTable;
