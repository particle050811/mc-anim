// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配乐/雪傀儡泰坦决战血肉-BAIXO_XEQUE": {
      "duration": 65.410625,
      "peakDb": -6.7,
      "loudness": -12,
      "sha": "b27fd580adb8"
    },
    "音效/block.amethyst_block.hit.1": {
      "duration": 2.800979,
      "peakDb": -11.3,
      "loudness": -36.1,
      "sha": "68ef949f8218"
    },
    "音效/block.amethyst_block.hit.3": {
      "duration": 2.849729,
      "peakDb": -11.5,
      "loudness": -36.9,
      "sha": "bb10dc0b6e5a"
    },
    "音效/block.glass.hit.6": {
      "duration": 0.609388,
      "peakDb": -5.5,
      "loudness": -29.7,
      "sha": "2b65e1bdb942"
    },
    "音效/block.growing_plant.crop": {
      "duration": 0.375011,
      "peakDb": -1.1,
      "loudness": -70,
      "sha": "eef052be8e48"
    },
    "音效/block.lava.pop": {
      "duration": 0.131497,
      "peakDb": -5,
      "loudness": -70,
      "sha": "36ea4ed27e7c"
    },
    "音效/block.powder_snow.break.1": {
      "duration": 0.616625,
      "peakDb": -25.2,
      "loudness": -45.9,
      "sha": "0e383d388b60"
    },
    "音效/block.powder_snow.break.2": {
      "duration": 0.587271,
      "peakDb": -27.2,
      "loudness": -43.9,
      "sha": "920395de91cc"
    },
    "音效/block.powder_snow.break.3": {
      "duration": 0.631688,
      "peakDb": -23.3,
      "loudness": -43.8,
      "sha": "c61eb2dcd4b2"
    },
    "音效/block.powder_snow.break.4": {
      "duration": 0.59125,
      "peakDb": -20.7,
      "loudness": -43.3,
      "sha": "12a5dab48ec7"
    },
    "音效/block.powder_snow.break.5": {
      "duration": 0.566167,
      "peakDb": -26.2,
      "loudness": -43.4,
      "sha": "836fb4b5fd76"
    },
    "音效/block.powder_snow.break.6": {
      "duration": 0.565958,
      "peakDb": -21.4,
      "loudness": -41.1,
      "sha": "ec98b5de75f4"
    },
    "音效/block.wood.break.1": {
      "duration": 0.5,
      "peakDb": -1.9,
      "loudness": -26.3,
      "sha": "cb6071c83a7f"
    },
    "音效/block.wood.break.2": {
      "duration": 0.5,
      "peakDb": -5.1,
      "loudness": -28.2,
      "sha": "59edca848409"
    },
    "音效/block.wood.break.3": {
      "duration": 0.5,
      "peakDb": -5,
      "loudness": -29.4,
      "sha": "cf6be2314c08"
    },
    "音效/block.wood.hit.5": {
      "duration": 0.689958,
      "peakDb": -6.4,
      "loudness": -28.4,
      "sha": "f950e9c56383"
    },
    "音效/block.wood.hit.6": {
      "duration": 0.518563,
      "peakDb": -2.8,
      "loudness": -27.7,
      "sha": "38ad366819ad"
    },
    "音效/cataclysm.heavy_smash": {
      "duration": 2.142857,
      "peakDb": 0.2,
      "loudness": -10.5,
      "sha": "1c5319f2ace4"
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
    "音效/create.slime_added.3": {
      "duration": 0.687506,
      "peakDb": 0,
      "loudness": -23.7,
      "sha": "980752f0ae5c"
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
    "音效/entity.cow.ambient.1": {
      "duration": 0.88644,
      "peakDb": -0.2,
      "loudness": -12.9,
      "sha": "24acaae2e89c"
    },
    "音效/entity.cow.ambient.3": {
      "duration": 1.375011,
      "peakDb": -4.4,
      "loudness": -17.5,
      "sha": "4c693c4cf382"
    },
    "音效/entity.evoker_fangs.attack": {
      "duration": 0.836417,
      "peakDb": -1.9,
      "loudness": -16.1,
      "sha": "eab1ff10c785"
    },
    "音效/entity.ravager.attack.1": {
      "duration": 0.832604,
      "peakDb": -0.1,
      "loudness": -16.1,
      "sha": "c8664a79f71d"
    },
    "音效/entity.ravager.roar.1": {
      "duration": 2.79975,
      "peakDb": 0.1,
      "loudness": -9.6,
      "sha": "494f5b80fc4c"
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
    "音效/entity.warden.heartbeat.4": {
      "duration": 1.099167,
      "peakDb": -1.2,
      "loudness": -19.8,
      "sha": "0b4e5b512905"
    },
    "音效/item.elytra.flying": {
      "duration": 10.220333,
      "peakDb": -12.3,
      "loudness": -24.9,
      "sha": "0f51f0fd6647"
    },
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1": {
      "duration": 0.411905,
      "peakDb": -8.4,
      "loudness": -26.6,
      "sha": "b28254916701"
    },
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.growl": {
      "duration": 1.018889,
      "peakDb": -10.6,
      "loudness": -23.5,
      "sha": "e4c92e592f35"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.1": {
      "duration": 0.346145,
      "peakDb": -7.1,
      "loudness": -70,
      "sha": "46a8ca9fb1d7"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.2": {
      "duration": 0.346145,
      "peakDb": -7.2,
      "loudness": -70,
      "sha": "28884a7910ce"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.3": {
      "duration": 0.346145,
      "peakDb": -7.4,
      "loudness": -70,
      "sha": "1de90f9d085e"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.4": {
      "duration": 0.346145,
      "peakDb": -7.3,
      "loudness": -70,
      "sha": "bb46f0ad1260"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.1": {
      "duration": 0.346145,
      "peakDb": -4.4,
      "loudness": -70,
      "sha": "236383a2cef9"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.2": {
      "duration": 0.346145,
      "peakDb": -4.4,
      "loudness": -70,
      "sha": "64409eedf931"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.3": {
      "duration": 0.346145,
      "peakDb": -4.3,
      "loudness": -70,
      "sha": "2e70ccc4b134"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.4": {
      "duration": 0.346145,
      "peakDb": -4.9,
      "loudness": -70,
      "sha": "765133006e34"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.1": {
      "duration": 0.230771,
      "peakDb": -9.6,
      "loudness": -70,
      "sha": "55d53c307376"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.2": {
      "duration": 0.346145,
      "peakDb": -6.2,
      "loudness": -70,
      "sha": "80dc7f914fc4"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.3": {
      "duration": 0.346145,
      "peakDb": -4.8,
      "loudness": -70,
      "sha": "10443fe5e2bb"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.step.4": {
      "duration": 0.230771,
      "peakDb": -4,
      "loudness": -70,
      "sha": "1ba906980156"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_door.open.1": {
      "duration": 0.346145,
      "peakDb": -4.9,
      "loudness": -70,
      "sha": "39eef0ef2501"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_door.open.2": {
      "duration": 0.346145,
      "peakDb": -4.9,
      "loudness": -70,
      "sha": "c6e391a36cec"
    },
    "音效/雪傀儡泰坦/block.glass.break.1": {
      "duration": 0.691497,
      "peakDb": 2.5,
      "loudness": -17.7,
      "sha": "ac96668c1b15"
    },
    "音效/雪傀儡泰坦/block.glass.break.2": {
      "duration": 0.691497,
      "peakDb": -1,
      "loudness": -22.8,
      "sha": "7288bb874add"
    },
    "音效/雪傀儡泰坦/block.glass.break.3": {
      "duration": 0.691497,
      "peakDb": -0.4,
      "loudness": -19.5,
      "sha": "062c3175b3ab"
    },
    "音效/雪傀儡泰坦/block.snow.break.1": {
      "duration": 0.437506,
      "peakDb": -12.7,
      "loudness": -33,
      "sha": "f7e03bb5bcc4"
    },
    "音效/雪傀儡泰坦/block.snow.break.2": {
      "duration": 0.437506,
      "peakDb": -19.8,
      "loudness": -38,
      "sha": "a0d603f69ad5"
    },
    "音效/雪傀儡泰坦/block.snow.break.3": {
      "duration": 0.437506,
      "peakDb": -9.8,
      "loudness": -34.9,
      "sha": "ae97513c5bca"
    },
    "音效/雪傀儡泰坦/block.snow.break.4": {
      "duration": 0.437506,
      "peakDb": -14.4,
      "loudness": -36.6,
      "sha": "c7918a0b58c4"
    },
    "音效/雪傀儡泰坦/block.snow.step.1": {
      "duration": 0.437506,
      "peakDb": -12.7,
      "loudness": -33,
      "sha": "f7e03bb5bcc4"
    },
    "音效/雪傀儡泰坦/block.snow.step.2": {
      "duration": 0.437506,
      "peakDb": -19.8,
      "loudness": -38,
      "sha": "a0d603f69ad5"
    },
    "音效/雪傀儡泰坦/block.snow.step.3": {
      "duration": 0.437506,
      "peakDb": -9.8,
      "loudness": -34.9,
      "sha": "ae97513c5bca"
    },
    "音效/雪傀儡泰坦/block.snow.step.4": {
      "duration": 0.437506,
      "peakDb": -14.4,
      "loudness": -36.6,
      "sha": "c7918a0b58c4"
    },
    "音效/雪傀儡泰坦/entity.generic.eat.1": {
      "duration": 0.278027,
      "peakDb": -7.9,
      "loudness": -70,
      "sha": "b2c679f3a7c1"
    },
    "音效/雪傀儡泰坦/entity.generic.eat.2": {
      "duration": 0.278027,
      "peakDb": -10,
      "loudness": -70,
      "sha": "71a4b8035a72"
    },
    "音效/雪傀儡泰坦/entity.generic.eat.3": {
      "duration": 0.278027,
      "peakDb": -0.6,
      "loudness": -70,
      "sha": "3c6f012d2ceb"
    },
    "音效/雪傀儡泰坦/entity.generic.explode.2": {
      "duration": 3.25,
      "peakDb": 0.6,
      "loudness": -13.6,
      "sha": "c6438fb756b6"
    },
    "音效/雪傀儡泰坦/entity.generic.explode.3": {
      "duration": 3.25,
      "peakDb": 1.2,
      "loudness": -14.7,
      "sha": "6178b31e2001"
    },
    "音效/雪傀儡泰坦/entity.generic.explode.4": {
      "duration": 3.25,
      "peakDb": -0.1,
      "loudness": -16.3,
      "sha": "0524d95e0f8d"
    },
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.1": {
      "duration": 7,
      "peakDb": 0.4,
      "loudness": -17.5,
      "sha": "a361a1586e1c"
    },
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.2": {
      "duration": 7.25,
      "peakDb": -0.4,
      "loudness": -22.4,
      "sha": "c6618caf8747"
    },
    "音效/雪傀儡泰坦/entity.lightning_bolt.thunder.3": {
      "duration": 8,
      "peakDb": 0.2,
      "loudness": -20.9,
      "sha": "236cf94a6582"
    },
    "音效/雪傀儡泰坦/entity.snowball.throw": {
      "duration": 0.455102,
      "peakDb": -0.1,
      "loudness": -21.4,
      "sha": "9492b5233938"
    },
    "音效/雪傀儡泰坦/entity.warden.roar.1": {
      "duration": 3.312646,
      "peakDb": -0.3,
      "loudness": -15.5,
      "sha": "91c99a664d85"
    },
    "音效/雪傀儡泰坦/entity.warden.roar.2": {
      "duration": 3.274729,
      "peakDb": -0.3,
      "loudness": -16.9,
      "sha": "93cdf2bb795d"
    },
    "音效/雪傀儡泰坦/entity.warden.roar.3": {
      "duration": 3.357375,
      "peakDb": -0.3,
      "loudness": -15.9,
      "sha": "413d47b1d639"
    },
    "音效/雪傀儡泰坦/entity.warden.roar.5": {
      "duration": 4.049771,
      "peakDb": -1.6,
      "loudness": -15.7,
      "sha": "75e6bc26dbc5"
    },
    "音效/雪傀儡泰坦/item.totem.use": {
      "duration": 3.422667,
      "peakDb": 1.7,
      "loudness": -10.7,
      "sha": "9d3a53dd9c60"
    }
  },
  "lines": {}
};
export default soundTable;
