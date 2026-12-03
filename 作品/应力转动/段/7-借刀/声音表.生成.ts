// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "音效/block.sculk_sensor.clicking_stop.3": {
      "duration": 1.424104,
      "peakDb": -16.6,
      "loudness": -35.6,
      "sha": "5f91031b56a7"
    },
    "音效/block.sculk_shrieker.shriek.5": {
      "duration": 6.496146,
      "peakDb": -2.5,
      "loudness": -15.1,
      "sha": "c4025e01c0cd"
    },
    "音效/cataclysm.remnant_shockwave": {
      "duration": 0.576916,
      "peakDb": -4,
      "loudness": -20.4,
      "sha": "57cfaa929963"
    },
    "音效/efn.parry.1": {
      "duration": 0.874667,
      "peakDb": 0.2,
      "loudness": -5.4,
      "sha": "f05c2516737f"
    },
    "音效/entity.arrow.shoot": {
      "duration": 0.455102,
      "peakDb": -0.1,
      "loudness": -21.4,
      "sha": "9492b5233938"
    },
    "音效/entity.illusioner.prepare_mirror": {
      "duration": 2.794667,
      "peakDb": -11.5,
      "loudness": -25.5,
      "sha": "0c5191a18513"
    },
    "音效/entity.player.attack.knockback.1": {
      "duration": 0.538667,
      "peakDb": -0.8,
      "loudness": -20.8,
      "sha": "f8969fdbda1b"
    },
    "音效/entity.player.attack.strong.5": {
      "duration": 0.226667,
      "peakDb": 0.7,
      "loudness": -70,
      "sha": "9734330f6a2c"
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
    "音效/entity.warden.sniff.4": {
      "duration": 2.286896,
      "peakDb": -5,
      "loudness": -20.1,
      "sha": "aa35d2dec21d"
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
    "音效/item.trident.hit.1": {
      "duration": 0.489833,
      "peakDb": -1,
      "loudness": -21.3,
      "sha": "588390abee8e"
    }
  },
  "lines": {}
};
export default soundTable;
