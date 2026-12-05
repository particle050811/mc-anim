// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/ambient.cave.5": {
      "duration": 9.2,
      "peakDb": -5.1,
      "loudness": -17.6,
      "sha": "f210f15abce8"
    },
    "音效/block.amethyst_block.break.3": {
      "duration": 1.478125,
      "peakDb": -5.1,
      "loudness": -30.5,
      "sha": "164102bd9f98"
    },
    "音效/block.amethyst_block.break.4": {
      "duration": 1.170521,
      "peakDb": -2.2,
      "loudness": -29.4,
      "sha": "b528f625d518"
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
    "音效/block.amethyst_block.hit.8": {
      "duration": 2.982375,
      "peakDb": -13.8,
      "loudness": -40.4,
      "sha": "c4c3840b8272"
    },
    "音效/block.anvil.land": {
      "duration": 0.750023,
      "peakDb": 2,
      "loudness": -12,
      "sha": "51b7b453134f"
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
    "音效/block.chain.hit.3": {
      "duration": 0.421875,
      "peakDb": -10.6,
      "loudness": -28.8,
      "sha": "8baf2b8a594a"
    },
    "音效/block.chest.close.1": {
      "duration": 0.622375,
      "peakDb": 0,
      "loudness": -17.3,
      "sha": "40f0b3212c9a"
    },
    "音效/block.chest.open": {
      "duration": 0.515208,
      "peakDb": -0.7,
      "loudness": -14.1,
      "sha": "6b9b0c3672b4"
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
    "音效/block.deepslate_bricks.step.5": {
      "duration": 0.7,
      "peakDb": -8.7,
      "loudness": -30.5,
      "sha": "8cf84def4798"
    },
    "音效/block.glass.break.1": {
      "duration": 0.691497,
      "peakDb": 2.5,
      "loudness": -17.7,
      "sha": "ac96668c1b15"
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
    "音效/block.sculk_sensor.clicking.4": {
      "duration": 1.791625,
      "peakDb": -0.5,
      "loudness": -17.9,
      "sha": "1cc999aeaa9f"
    },
    "音效/block.sculk_sensor.clicking.5": {
      "duration": 1.223583,
      "peakDb": -3.1,
      "loudness": -24,
      "sha": "59efe9756a0d"
    },
    "音效/block.sculk_sensor.clicking_stop.2": {
      "duration": 1.54,
      "peakDb": -13.1,
      "loudness": -36.3,
      "sha": "f8eeca8f9244"
    },
    "音效/block.sculk_sensor.clicking_stop.5": {
      "duration": 1.295875,
      "peakDb": -16.4,
      "loudness": -35.2,
      "sha": "0c9fd5463340"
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
    "音效/block.wool.break.1": {
      "duration": 0.203469,
      "peakDb": -6.9,
      "loudness": -70,
      "sha": "8a716f2a3cbf"
    },
    "音效/block.wool.break.2": {
      "duration": 0.203469,
      "peakDb": -13.8,
      "loudness": -70,
      "sha": "139fc234e51f"
    },
    "音效/block.wool.break.3": {
      "duration": 0.203469,
      "peakDb": -12.8,
      "loudness": -70,
      "sha": "ac49293ab32a"
    },
    "音效/cataclysm.heavy_smash": {
      "duration": 2.142857,
      "peakDb": 0.2,
      "loudness": -10.5,
      "sha": "1c5319f2ace4"
    },
    "音效/cataclysm.ignis_impact.1": {
      "duration": 0.776009,
      "peakDb": -0.7,
      "loudness": -23.4,
      "sha": "2907456b0752"
    },
    "音效/cataclysm.ignis_impact.2": {
      "duration": 0.996689,
      "peakDb": -0.8,
      "loudness": -20.6,
      "sha": "c67a0f0472d1"
    },
    "音效/cataclysm.ignis_impact.3": {
      "duration": 1.236621,
      "peakDb": -1.3,
      "loudness": -20.6,
      "sha": "3cbada2fb676"
    },
    "音效/cataclysm.ignis_shield_break.3": {
      "duration": 1.479875,
      "peakDb": -0.6,
      "loudness": -20,
      "sha": "6d2749eabffd"
    },
    "音效/cataclysm.monstrosityland": {
      "duration": 3.3161,
      "peakDb": 0.5,
      "loudness": -12.6,
      "sha": "ebd5a257ed23"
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
    "音效/create.fwoomp": {
      "duration": 1.23932,
      "peakDb": -3.5,
      "loudness": -24.8,
      "sha": "4b6b3599d0c1"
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
    "音效/entity.creeper.hurt.3": {
      "duration": 0.461179,
      "peakDb": -8.2,
      "loudness": -28.3,
      "sha": "ffcc84fa087b"
    },
    "音效/entity.creeper.hurt.4": {
      "duration": 0.515782,
      "peakDb": -0.5,
      "loudness": -20.5,
      "sha": "72dbbc987301"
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
    "音效/entity.illusioner.mirror_move.2": {
      "duration": 3.314667,
      "peakDb": -0.4,
      "loudness": -20.7,
      "sha": "6fdf13659e6f"
    },
    "音效/entity.illusioner.prepare_mirror": {
      "duration": 2.794667,
      "peakDb": -11.5,
      "loudness": -25.5,
      "sha": "0c5191a18513"
    },
    "音效/entity.player.attack.crit.1": {
      "duration": 0.496,
      "peakDb": 0.7,
      "loudness": -14.8,
      "sha": "835aa60c8353"
    },
    "音效/entity.player.attack.crit.2": {
      "duration": 0.681333,
      "peakDb": 0.8,
      "loudness": -18,
      "sha": "917fc4d35a36"
    },
    "音效/entity.player.attack.knockback.2": {
      "duration": 0.502667,
      "peakDb": 0.8,
      "loudness": -19.9,
      "sha": "75e3c3729b37"
    },
    "音效/entity.player.attack.knockback.4": {
      "duration": 0.608,
      "peakDb": 0.1,
      "loudness": -19.5,
      "sha": "8b4e500dd9a5"
    },
    "音效/entity.player.attack.strong.4": {
      "duration": 0.193333,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "d422289de1b1"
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
    "音效/entity.warden.attack_impact.1": {
      "duration": 0.906604,
      "peakDb": -5.5,
      "loudness": -22.5,
      "sha": "e67f8b6cacb4"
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
    "音效/entity.warden.hurt.2": {
      "duration": 2.534958,
      "peakDb": -1.3,
      "loudness": -17.4,
      "sha": "3626ff733503"
    },
    "音效/entity.warden.hurt.3": {
      "duration": 2.763063,
      "peakDb": -1.8,
      "loudness": -16.6,
      "sha": "8da114446a8c"
    },
    "音效/entity.warden.roar.2": {
      "duration": 3.274729,
      "peakDb": -0.3,
      "loudness": -16.9,
      "sha": "93cdf2bb795d"
    },
    "音效/entity.warden.roar.3": {
      "duration": 3.357375,
      "peakDb": -0.3,
      "loudness": -15.9,
      "sha": "413d47b1d639"
    },
    "音效/entity.warden.roar.5": {
      "duration": 4.049771,
      "peakDb": -1.6,
      "loudness": -15.7,
      "sha": "75e6bc26dbc5"
    },
    "音效/entity.warden.sniff.2": {
      "duration": 2.412604,
      "peakDb": -6.3,
      "loudness": -22.8,
      "sha": "d3b564095fef"
    },
    "音效/entity.warden.sniff.3": {
      "duration": 2.464583,
      "peakDb": -4.8,
      "loudness": -21.3,
      "sha": "d308a1456cbe"
    },
    "音效/entity.warden.sonic_boom.1": {
      "duration": 4,
      "peakDb": -1,
      "loudness": -15.3,
      "sha": "4bba573e07f6"
    },
    "音效/entity.warden.sonic_boom.4": {
      "duration": 4,
      "peakDb": -1,
      "loudness": -14.8,
      "sha": "0e0a886e1e78"
    },
    "音效/entity.warden.sonic_charge.1": {
      "duration": 1.625011,
      "peakDb": -0.8,
      "loudness": -14.3,
      "sha": "c0bef8632826"
    },
    "音效/entity.warden.sonic_charge.4": {
      "duration": 1.625011,
      "peakDb": -0.9,
      "loudness": -13.7,
      "sha": "8d235cd7ac4c"
    },
    "音效/entity.warden.step.1": {
      "duration": 1.414875,
      "peakDb": -7.3,
      "loudness": -29.8,
      "sha": "08ce7a4aca9b"
    },
    "音效/entity.warden.step.2": {
      "duration": 1.069875,
      "peakDb": -11.9,
      "loudness": -33.7,
      "sha": "506a76d8cf0d"
    },
    "音效/entity.warden.step.3": {
      "duration": 1.353188,
      "peakDb": -13.1,
      "loudness": -33.6,
      "sha": "ed9ebedf5b85"
    },
    "音效/entity.warden.step.4": {
      "duration": 1.042021,
      "peakDb": -12.7,
      "loudness": -32.4,
      "sha": "0eb725480f14"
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
    "音效/entity.warden.tendril_clicks.3": {
      "duration": 0.943896,
      "peakDb": -1.6,
      "loudness": -17.8,
      "sha": "3003e277b377"
    },
    "音效/entity.warden.tendril_clicks.4": {
      "duration": 1.791625,
      "peakDb": -0.5,
      "loudness": -17.9,
      "sha": "1cc999aeaa9f"
    },
    "音效/entity.warden.tendril_clicks.5": {
      "duration": 1.223583,
      "peakDb": -3.1,
      "loudness": -24,
      "sha": "59efe9756a0d"
    },
    "音效/entity.warden.tendril_clicks.6": {
      "duration": 1.024104,
      "peakDb": -2,
      "loudness": -24.9,
      "sha": "f568609506ab"
    },
    "音效/entity.zombie.attack_iron_door.3": {
      "duration": 0.75,
      "peakDb": 3.5,
      "loudness": -12.1,
      "sha": "1d05c0fdc85d"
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
    "音效/epicfight.skill.rocket_jump": {
      "duration": 2.706644,
      "peakDb": -3.7,
      "loudness": -18.8,
      "sha": "37714094bed5"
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
    "音效/irons_spellbooks.entity.dead_king.attack_slam": {
      "duration": 1.531451,
      "peakDb": 2.9,
      "loudness": -11,
      "sha": "292e236d39e9"
    },
    "音效/irons_spellbooks.force_impact": {
      "duration": 0.894694,
      "peakDb": -8.4,
      "loudness": -22.9,
      "sha": "13d2bda18ea9"
    },
    "音效/irons_spellbooks.spell.gust.cast.3": {
      "duration": 1.886032,
      "peakDb": -0.5,
      "loudness": -15.8,
      "sha": "4e936eee11fc"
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
    "音效/item.armor.equip_generic.3": {
      "duration": 0.198667,
      "peakDb": -10.2,
      "loudness": -70,
      "sha": "90485f3c3a5d"
    },
    "音效/item.armor.equip_generic.4": {
      "duration": 0.206667,
      "peakDb": -7.6,
      "loudness": -70,
      "sha": "49f339045c4f"
    },
    "音效/item.armor.equip_generic.5": {
      "duration": 0.217333,
      "peakDb": -7.9,
      "loudness": -70,
      "sha": "ba61b799d385"
    },
    "音效/item.book.page_turn.2": {
      "duration": 0.699773,
      "peakDb": -20.9,
      "loudness": -36.7,
      "sha": "d16bd1c1a420"
    },
    "音效/item.elytra.flying": {
      "duration": 10.220333,
      "peakDb": -12.3,
      "loudness": -24.9,
      "sha": "0f51f0fd6647"
    },
    "音效/item.shield.break": {
      "duration": 0.388209,
      "peakDb": -0.9,
      "loudness": -70,
      "sha": "5f6a07395aff"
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
    },
    "音效/item.trident.throw.2": {
      "duration": 1.464,
      "peakDb": -3.1,
      "loudness": -22.1,
      "sha": "8fd32459f6ef"
    }
  },
  "lines": {}
};
export default soundTable;
