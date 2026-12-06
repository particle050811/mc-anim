// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/ambient.soul_sand_valley.additions.22": {
      "duration": 11.255438,
      "peakDb": -25,
      "loudness": -41.3,
      "sha": "0493602c3dd0"
    },
    "音效/block.amethyst_block.hit.8": {
      "duration": 2.982375,
      "peakDb": -13.8,
      "loudness": -40.4,
      "sha": "c4c3840b8272"
    },
    "音效/block.basalt.break.2": {
      "duration": 0.500521,
      "peakDb": -0.1,
      "loudness": -27.7,
      "sha": "f02c91f1ce51"
    },
    "音效/block.deepslate.fall.1": {
      "duration": 1.002,
      "peakDb": -10.4,
      "loudness": -35.9,
      "sha": "7972b2948e80"
    },
    "音效/block.deepslate.fall.4": {
      "duration": 0.628938,
      "peakDb": -6.7,
      "loudness": -30,
      "sha": "e0423562e399"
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
    "音效/block.deepslate_bricks.break.4": {
      "duration": 0.833354,
      "peakDb": -3.7,
      "loudness": -28.2,
      "sha": "5a99e2647b58"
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
    "音效/block.pointed_dripstone.land.2": {
      "duration": 0.640521,
      "peakDb": -1.7,
      "loudness": -26.3,
      "sha": "a02358aac946"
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
    "音效/block.portal.trigger": {
      "duration": 4,
      "peakDb": -1.5,
      "loudness": -17.7,
      "sha": "58ec8b9d6c81"
    },
    "音效/block.sculk_sensor.clicking.1": {
      "duration": 1.295333,
      "peakDb": -3.2,
      "loudness": -23,
      "sha": "0cf5bf9d988f"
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
    "音效/block.sculk_sensor.clicking_stop.1": {
      "duration": 1.451896,
      "peakDb": -16.3,
      "loudness": -37.4,
      "sha": "ec119c7a8526"
    },
    "音效/block.sculk_sensor.clicking_stop.4": {
      "duration": 1.768896,
      "peakDb": -19.3,
      "loudness": -35.1,
      "sha": "ee565be33545"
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
    "音效/block.wool.break.2": {
      "duration": 0.203469,
      "peakDb": -13.8,
      "loudness": -70,
      "sha": "139fc234e51f"
    },
    "音效/block.wool.break.4": {
      "duration": 0.203469,
      "peakDb": -11,
      "loudness": -70,
      "sha": "09d5879722c5"
    },
    "音效/cataclysm.remnant_stomp": {
      "duration": 2.225918,
      "peakDb": 0.1,
      "loudness": -12.9,
      "sha": "91b39392f53b"
    },
    "音效/create.fwoomp": {
      "duration": 1.23932,
      "peakDb": -3.5,
      "loudness": -24.8,
      "sha": "4b6b3599d0c1"
    },
    "音效/efn.parry.1": {
      "duration": 0.874667,
      "peakDb": 0.2,
      "loudness": -5.4,
      "sha": "f05c2516737f"
    },
    "音效/efn.whoosh_heavy_2": {
      "duration": 1.3,
      "peakDb": -7.8,
      "loudness": -23.8,
      "sha": "1207a2cc64fa"
    },
    "音效/efn.yamato_in": {
      "duration": 0.424521,
      "peakDb": -2.3,
      "loudness": -18.8,
      "sha": "c6f980009b6c"
    },
    "音效/entity.arrow.hit.2": {
      "duration": 0.75,
      "peakDb": -0.1,
      "loudness": -26.2,
      "sha": "fa7acce9893c"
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
    "音效/entity.ender_dragon.flap.6": {
      "duration": 1,
      "peakDb": -1.7,
      "loudness": -21.3,
      "sha": "3152395288f2"
    },
    "音效/entity.generic.big_fall": {
      "duration": 0.25,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "abd98f860210"
    },
    "音效/entity.illusioner.mirror_move.1": {
      "duration": 2.201333,
      "peakDb": -0.1,
      "loudness": -22.8,
      "sha": "a5aed63ca4e0"
    },
    "音效/entity.minecart.inside": {
      "duration": 5.770181,
      "peakDb": -0.2,
      "loudness": -12.5,
      "sha": "fac373e9fc2d"
    },
    "音效/entity.warden.emerge": {
      "duration": 8.526063,
      "peakDb": -0.1,
      "loudness": -12.7,
      "sha": "db6fdfe8d155"
    },
    "音效/entity.warden.heartbeat.1": {
      "duration": 1.26225,
      "peakDb": -1.2,
      "loudness": -20.9,
      "sha": "f920fe98e871"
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
    "音效/entity.warden.hurt.3": {
      "duration": 2.763063,
      "peakDb": -1.8,
      "loudness": -16.6,
      "sha": "8da114446a8c"
    },
    "音效/entity.warden.roar.3": {
      "duration": 3.357375,
      "peakDb": -0.3,
      "loudness": -15.9,
      "sha": "413d47b1d639"
    },
    "音效/entity.warden.sniff.1": {
      "duration": 2.891979,
      "peakDb": -6.6,
      "loudness": -21.5,
      "sha": "5e3b76231804"
    },
    "音效/entity.warden.tendril_clicks.1": {
      "duration": 1.295333,
      "peakDb": -3.2,
      "loudness": -23,
      "sha": "0cf5bf9d988f"
    },
    "音效/entity.warden.tendril_clicks.2": {
      "duration": 1.448896,
      "peakDb": -3.5,
      "loudness": -19.4,
      "sha": "cd05b445dea7"
    },
    "音效/entity.warden.tendril_clicks.6": {
      "duration": 1.024104,
      "peakDb": -2,
      "loudness": -24.9,
      "sha": "f568609506ab"
    },
    "音效/epicfight.entity.hit.blunt.2": {
      "duration": 0.430454,
      "peakDb": -1.8,
      "loudness": -16.8,
      "sha": "d57d23d186cb"
    },
    "音效/epicfight.entity.hit.clash": {
      "duration": 0.7978,
      "peakDb": 5.3,
      "loudness": -10,
      "sha": "1dd02876a9a1"
    },
    "音效/epicfight.entity.weapon.whoosh_sharp": {
      "duration": 1.295011,
      "peakDb": 2.7,
      "loudness": -11.3,
      "sha": "9e60e547474f"
    },
    "音效/irons_spellbooks.spell.gust.cast.3": {
      "duration": 1.886032,
      "peakDb": -0.5,
      "loudness": -15.8,
      "sha": "4e936eee11fc"
    },
    "音效/irons_spellbooks.spell.gust.charge": {
      "duration": 1.105782,
      "peakDb": -3.9,
      "loudness": -21.2,
      "sha": "6cd3d2184b1a"
    },
    "音效/item.armor.equip_generic.2": {
      "duration": 0.215333,
      "peakDb": -7.8,
      "loudness": -70,
      "sha": "3f1fda9cf4a1"
    },
    "音效/item.elytra.flying": {
      "duration": 10.220333,
      "peakDb": -12.3,
      "loudness": -24.9,
      "sha": "0f51f0fd6647"
    },
    "音效/item.trident.hit.2": {
      "duration": 0.437,
      "peakDb": 0,
      "loudness": -21.8,
      "sha": "49819c09493e"
    },
    "音效/item.trident.throw.1": {
      "duration": 0.910667,
      "peakDb": -2,
      "loudness": -22.6,
      "sha": "40e19a6a8906"
    }
  },
  "lines": {}
};
export default soundTable;
