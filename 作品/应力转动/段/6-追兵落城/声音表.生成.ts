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
    "音效/ambient.cave.4": {
      "duration": 6.4,
      "peakDb": -8.4,
      "loudness": -24.7,
      "sha": "d54c4c5037ed"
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
    "音效/block.deepslate.fall.2": {
      "duration": 0.913375,
      "peakDb": -7.1,
      "loudness": -31,
      "sha": "11895f18bea0"
    },
    "音效/block.deepslate_bricks.break.1": {
      "duration": 0.654771,
      "peakDb": -3.1,
      "loudness": -26.3,
      "sha": "d781ffe75aff"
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
    "音效/block.deepslate_bricks.break.6": {
      "duration": 0.552125,
      "peakDb": -3.2,
      "loudness": -30.3,
      "sha": "54fbeabc94cf"
    },
    "音效/block.deepslate_bricks.step.1": {
      "duration": 1.002,
      "peakDb": -6.3,
      "loudness": -28.8,
      "sha": "d0117ebce49e"
    },
    "音效/block.deepslate_bricks.step.2": {
      "duration": 0.7,
      "peakDb": -2.3,
      "loudness": -26.8,
      "sha": "bce7e98a5aae"
    },
    "音效/block.deepslate_bricks.step.3": {
      "duration": 0.788604,
      "peakDb": -5.2,
      "loudness": -28.5,
      "sha": "bd931cae809d"
    },
    "音效/block.deepslate_bricks.step.4": {
      "duration": 0.628938,
      "peakDb": -1.8,
      "loudness": -25.1,
      "sha": "8d875af80c1f"
    },
    "音效/block.gravel.break.4": {
      "duration": 0.5,
      "peakDb": -1.9,
      "loudness": -22.9,
      "sha": "fd4aa7553a4f"
    },
    "音效/block.gravel.hit.1": {
      "duration": 0.522971,
      "peakDb": -0.8,
      "loudness": -22.6,
      "sha": "0ab687ad7407"
    },
    "音效/block.gravel.hit.3": {
      "duration": 0.522971,
      "peakDb": -1.2,
      "loudness": -24.5,
      "sha": "cffef11c1c93"
    },
    "音效/block.gravel.hit.4": {
      "duration": 0.522971,
      "peakDb": -0.7,
      "loudness": -22,
      "sha": "ec03b8fedb57"
    },
    "音效/block.lava.pop": {
      "duration": 0.131497,
      "peakDb": -5,
      "loudness": -70,
      "sha": "36ea4ed27e7c"
    },
    "音效/block.pointed_dripstone.land.1": {
      "duration": 0.838458,
      "peakDb": -1.7,
      "loudness": -27.5,
      "sha": "bec786aae156"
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
    "音效/block.sculk_sensor.clicking.1": {
      "duration": 1.295333,
      "peakDb": -3.2,
      "loudness": -23,
      "sha": "0cf5bf9d988f"
    },
    "音效/block.sculk_sensor.clicking.2": {
      "duration": 1.448896,
      "peakDb": -3.5,
      "loudness": -19.4,
      "sha": "cd05b445dea7"
    },
    "音效/block.sculk_sensor.clicking.3": {
      "duration": 0.943896,
      "peakDb": -1.6,
      "loudness": -17.8,
      "sha": "3003e277b377"
    },
    "音效/block.sculk_sensor.clicking.5": {
      "duration": 1.223583,
      "peakDb": -3.1,
      "loudness": -24,
      "sha": "59efe9756a0d"
    },
    "音效/block.sculk_sensor.clicking.6": {
      "duration": 1.024104,
      "peakDb": -2,
      "loudness": -24.9,
      "sha": "f568609506ab"
    },
    "音效/block.sculk_sensor.clicking_stop.1": {
      "duration": 1.451896,
      "peakDb": -16.3,
      "loudness": -37.4,
      "sha": "ec119c7a8526"
    },
    "音效/block.sculk_sensor.clicking_stop.2": {
      "duration": 1.54,
      "peakDb": -13.1,
      "loudness": -36.3,
      "sha": "f8eeca8f9244"
    },
    "音效/block.sculk_sensor.clicking_stop.3": {
      "duration": 1.424104,
      "peakDb": -16.6,
      "loudness": -35.6,
      "sha": "5f91031b56a7"
    },
    "音效/block.sculk_sensor.clicking_stop.4": {
      "duration": 1.768896,
      "peakDb": -19.3,
      "loudness": -35.1,
      "sha": "ee565be33545"
    },
    "音效/block.sculk_sensor.clicking_stop.5": {
      "duration": 1.295875,
      "peakDb": -16.4,
      "loudness": -35.2,
      "sha": "0c9fd5463340"
    },
    "音效/block.sculk_shrieker.shriek.4": {
      "duration": 6.493375,
      "peakDb": -2.3,
      "loudness": -16.8,
      "sha": "38828b02caa7"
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
    "音效/block.tuff.break.2": {
      "duration": 0.345479,
      "peakDb": -3.5,
      "loudness": -70,
      "sha": "f204d88fc164"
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
    "音效/block.wool.place.3": {
      "duration": 0.203469,
      "peakDb": -12.8,
      "loudness": -70,
      "sha": "ac49293ab32a"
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
    "音效/cataclysm.remnant_stomp": {
      "duration": 2.225918,
      "peakDb": 0.1,
      "loudness": -12.9,
      "sha": "91b39392f53b"
    },
    "音效/efn.whoosh_light_2": {
      "duration": 0.97,
      "peakDb": -9,
      "loudness": -24.9,
      "sha": "04d7931e3efd"
    },
    "音效/entity.creeper.hurt.2": {
      "duration": 0.485442,
      "peakDb": -4.9,
      "loudness": -21.9,
      "sha": "1154ea9daaff"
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
    "音效/entity.minecart.inside": {
      "duration": 5.770181,
      "peakDb": -0.2,
      "loudness": -12.5,
      "sha": "fac373e9fc2d"
    },
    "音效/entity.warden.nearby_close.3": {
      "duration": 5.271417,
      "peakDb": -7.5,
      "loudness": -31.3,
      "sha": "a6641aa3076c"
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
