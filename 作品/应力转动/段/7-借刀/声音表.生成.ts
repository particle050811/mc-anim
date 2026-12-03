// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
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
    "音效/entity.player.attack.knockback.4": {
      "duration": 0.608,
      "peakDb": 0.1,
      "loudness": -19.5,
      "sha": "8b4e500dd9a5"
    },
    "音效/entity.player.attack.strong.3": {
      "duration": 0.204,
      "peakDb": 0.4,
      "loudness": -70,
      "sha": "829d8d2db757"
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
    "音效/entity.warden.hurt.4": {
      "duration": 2.441104,
      "peakDb": -1.7,
      "loudness": -18.7,
      "sha": "3bd28143b3ad"
    },
    "音效/entity.warden.roar.1": {
      "duration": 3.312646,
      "peakDb": -0.3,
      "loudness": -15.5,
      "sha": "91c99a664d85"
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
    "音效/epicfight.entity.hit.blunt.1": {
      "duration": 0.583855,
      "peakDb": -2.9,
      "loudness": -18.5,
      "sha": "fc5deda1b3fe"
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
    "音效/epicfight.entity.weapon.whoosh_sharp": {
      "duration": 1.295011,
      "peakDb": 2.7,
      "loudness": -11.3,
      "sha": "9e60e547474f"
    },
    "音效/item.trident.hit.2": {
      "duration": 0.437,
      "peakDb": 0,
      "loudness": -21.8,
      "sha": "49819c09493e"
    }
  },
  "lines": {}
};
export default soundTable;
