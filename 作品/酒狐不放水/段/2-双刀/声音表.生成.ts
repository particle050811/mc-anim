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
    "音效/block.beacon.deactivate": {
      "duration": 3.500958,
      "peakDb": -8.2,
      "loudness": -23.3,
      "sha": "27acd3575b79"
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
    "音效/block.deepslate_bricks.break.6": {
      "duration": 0.552125,
      "peakDb": -3.2,
      "loudness": -30.3,
      "sha": "54fbeabc94cf"
    },
    "音效/block.gravel.break.3": {
      "duration": 0.5,
      "peakDb": -0.8,
      "loudness": -22.6,
      "sha": "ab5e4b408d1e"
    },
    "音效/block.stone.break.4": {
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
    "音效/create.funnel_flap.2": {
      "duration": 0.05025,
      "peakDb": -10.1,
      "loudness": -70,
      "sha": "8d1db5ecccd1"
    },
    "音效/efn.dmc5_jc2": {
      "duration": 1.793265,
      "peakDb": -8.2,
      "loudness": -20.4,
      "sha": "a810049c31bc"
    },
    "音效/efn.whoosh_heavy_1": {
      "duration": 1.22,
      "peakDb": -8.8,
      "loudness": -23.3,
      "sha": "95a84facdccc"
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
    "音效/efn.whoosh_light_3": {
      "duration": 0.8,
      "peakDb": -8.6,
      "loudness": -23.5,
      "sha": "76d4d7e2b404"
    },
    "音效/efn.yamato_in": {
      "duration": 0.424521,
      "peakDb": -2.3,
      "loudness": -18.8,
      "sha": "c6f980009b6c"
    },
    "音效/entity.ender_dragon.flap.3": {
      "duration": 0.875011,
      "peakDb": -1.7,
      "loudness": -19.8,
      "sha": "caa228114ea1"
    },
    "音效/entity.generic.big_fall": {
      "duration": 0.25,
      "peakDb": -0.2,
      "loudness": -70,
      "sha": "abd98f860210"
    },
    "音效/epicfight.entity.weapon.whoosh_sharp": {
      "duration": 1.295011,
      "peakDb": 2.7,
      "loudness": -11.3,
      "sha": "9e60e547474f"
    },
    "音效/epicfight.sfx.entity_move": {
      "duration": 0.791565,
      "peakDb": -0.3,
      "loudness": -18.7,
      "sha": "d8935fdbb170"
    },
    "音效/irons_spellbooks.spell.gust.cast.3": {
      "duration": 1.886032,
      "peakDb": -0.5,
      "loudness": -15.8,
      "sha": "4e936eee11fc"
    },
    "音效/item.armor.equip_generic.2": {
      "duration": 0.215333,
      "peakDb": -7.8,
      "loudness": -70,
      "sha": "3f1fda9cf4a1"
    },
    "音效/item.armor.equip_generic.5": {
      "duration": 0.217333,
      "peakDb": -7.9,
      "loudness": -70,
      "sha": "ba61b799d385"
    },
    "音效/item.elytra.flying": {
      "duration": 10.220333,
      "peakDb": -12.3,
      "loudness": -24.9,
      "sha": "0f51f0fd6647"
    },
    "音效/item.trident.hit_ground.2": {
      "duration": 0.952917,
      "peakDb": -0.4,
      "loudness": -26.2,
      "sha": "2a45cd8f5199"
    },
    "音效/诡厄巫法/goety.apostle_cast_spell.1": {
      "duration": 1.691995,
      "peakDb": 0.1,
      "loudness": -11.9,
      "sha": "497795f7a0ac"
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
    "音效/诡厄巫法/goety.heavy_woosh.1": {
      "duration": 1.48542,
      "peakDb": -0.6,
      "loudness": -15.9,
      "sha": "08042e1e7a4c"
    },
    "音效/诡厄巫法/goety.rumble.1": {
      "duration": 4.101338,
      "peakDb": -1.7,
      "loudness": -17.9,
      "sha": "f04d3af3b59d"
    },
    "音效/诡厄巫法/goety.shock_cast.1": {
      "duration": 1.214354,
      "peakDb": -3.5,
      "loudness": -18.5,
      "sha": "4709dd3fb74b"
    },
    "音效/诡厄巫法/goety.soul_eat.2": {
      "duration": 2.375011,
      "peakDb": -2.3,
      "loudness": -18.9,
      "sha": "e35c036512f2"
    },
    "音效/诡厄巫法/goety.void_prepare_spell.1": {
      "duration": 1.813583,
      "peakDb": -13.1,
      "loudness": -26.6,
      "sha": "c7e2c6012e6d"
    },
    "音效/诡厄巫法/goety.void_rift_open": {
      "duration": 8.174063,
      "peakDb": 0.6,
      "loudness": -14.7,
      "sha": "23bfebc83bf8"
    },
    "音效/诡厄巫法/goety.wall_disappear": {
      "duration": 1.318617,
      "peakDb": -0.4,
      "loudness": -18.1,
      "sha": "f5f415cdc1d1"
    },
    "音效/诡厄巫法/goety.wall_erupt.1": {
      "duration": 1.239592,
      "peakDb": -3.6,
      "loudness": -19.8,
      "sha": "7cad16462e1d"
    },
    "音效/酒狐不放水/ambient.nether_wastes.loop": {
      "duration": 28.505417,
      "peakDb": -25.5,
      "loudness": -38.6,
      "sha": "0df2bf4f978d"
    }
  },
  "lines": {}
};
export default soundTable;
