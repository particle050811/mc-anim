// anim cues 生成，不要手改（段.ts 的声音改了就重跑 anim cues）。
// 本段 cue 用到的声音的数：资产 = 时长秒、采样峰值 dBFS、积分响度 LUFS、量的是哪份字节（sha256 前 12 位）；台词 = 配音资产、开口秒、时长秒。段.ts 交给 窗口段 的 声音表。
import type { SoundTable } from '@engine/段/声音助手.ts';

const soundTable: SoundTable = {
  "asset": {
    "配音/7-刘心忠-你射它干什么": {
      "duration": 1.068,
      "peakDb": -2.9,
      "loudness": -18,
      "sha": "86627ce311e0"
    },
    "配音/7-黄叛-先拿下他": {
      "duration": 1.068,
      "peakDb": -4.8,
      "loudness": -18,
      "sha": "8dd5ce68685f"
    },
    "配音/7-黄叛-我射的是他": {
      "duration": 1.056521,
      "peakDb": -4.4,
      "loudness": -18,
      "sha": "dbca2c309a6e"
    },
    "音效/block.sculk_shrieker.shriek.1": {
      "duration": 6.484146,
      "peakDb": -1.7,
      "loudness": -17.9,
      "sha": "c37d06dbd69b"
    },
    "音效/efn.parry.1": {
      "duration": 0.874667,
      "peakDb": 0.2,
      "loudness": -5.4,
      "sha": "f05c2516737f"
    },
    "音效/entity.arrow.hit.3": {
      "duration": 0.890635,
      "peakDb": 0.2,
      "loudness": -25.1,
      "sha": "5904f027d0db"
    },
    "音效/entity.arrow.shoot": {
      "duration": 0.455102,
      "peakDb": -0.1,
      "loudness": -21.4,
      "sha": "9492b5233938"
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
    "音效/entity.warden.hurt.4": {
      "duration": 2.441104,
      "peakDb": -1.7,
      "loudness": -18.7,
      "sha": "3bd28143b3ad"
    },
    "音效/entity.warden.roar.2": {
      "duration": 3.274729,
      "peakDb": -0.3,
      "loudness": -16.9,
      "sha": "93cdf2bb795d"
    },
    "音效/entity.warden.sniff.1": {
      "duration": 2.891979,
      "peakDb": -6.6,
      "loudness": -21.5,
      "sha": "5e3b76231804"
    },
    "音效/epicfight.entity.hit.blunt.1": {
      "duration": 0.583855,
      "peakDb": -2.9,
      "loudness": -18.5,
      "sha": "fc5deda1b3fe"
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
  "lines": {
    "7-刘心忠-你射它干什么": {
      "voice": "配音/7-刘心忠-你射它干什么",
      "mouthOpen": 0,
      "duration": 1.068
    },
    "7-黄叛-先拿下他": {
      "voice": "配音/7-黄叛-先拿下他",
      "mouthOpen": 0,
      "duration": 1.068
    },
    "7-黄叛-我射的是他": {
      "voice": "配音/7-黄叛-我射的是他",
      "mouthOpen": 0,
      "duration": 1.056521
    }
  }
};
export default soundTable;
