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
    "音效/block.chain.hit.2": {
      "duration": 0.484375,
      "peakDb": -2.4,
      "loudness": -24.8,
      "sha": "307e0de8e074"
    },
    "音效/block.chain.hit.5": {
      "duration": 0.562521,
      "peakDb": -6.3,
      "loudness": -26.4,
      "sha": "474991543aa8"
    },
    "音效/block.lava.ambient": {
      "duration": 8.181837,
      "peakDb": -3.7,
      "loudness": -28.1,
      "sha": "bd2024d6210d"
    },
    "音效/block.portal.trigger": {
      "duration": 4,
      "peakDb": -1.5,
      "loudness": -17.7,
      "sha": "58ec8b9d6c81"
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
    "音效/entity.experience_orb.pickup": {
      "duration": 0.75,
      "peakDb": -0.6,
      "loudness": -20.3,
      "sha": "5998bf8ee2ee"
    },
    "音效/entity.ghast.shoot": {
      "duration": 0.718753,
      "peakDb": 0.4,
      "loudness": -16.6,
      "sha": "d88d1eea0f64"
    },
    "音效/entity.player.attack.nodamage.2": {
      "duration": 0.081333,
      "peakDb": -9.9,
      "loudness": -70,
      "sha": "0eff3fcf7c17"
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
    "音效/item.armor.equip_generic.5": {
      "duration": 0.217333,
      "peakDb": -7.9,
      "loudness": -70,
      "sha": "ba61b799d385"
    },
    "音效/诡厄巫法/goety.apostle_prepare_spell.1": {
      "duration": 3.871746,
      "peakDb": 0.5,
      "loudness": -10.1,
      "sha": "29c8a8dd5c2c"
    },
    "音效/诡厄巫法/goety.shock_cast.1": {
      "duration": 1.214354,
      "peakDb": -3.5,
      "loudness": -18.5,
      "sha": "4709dd3fb74b"
    },
    "音效/诡厄巫法/goety.wall_disappear": {
      "duration": 1.318617,
      "peakDb": -0.4,
      "loudness": -18.1,
      "sha": "f5f415cdc1d1"
    },
    "音效/酒狐不放水/ambient.nether_wastes.loop": {
      "duration": 28.505417,
      "peakDb": -25.5,
      "loudness": -38.6,
      "sha": "0df2bf4f978d"
    },
    "音效/酒狐不放水/ambient.soul_sand_valley.loop": {
      "duration": 37.514479,
      "peakDb": -30.7,
      "loudness": -45.1,
      "sha": "b28bc7dc6f8e"
    }
  },
  "lines": {}
};
export default soundTable;
