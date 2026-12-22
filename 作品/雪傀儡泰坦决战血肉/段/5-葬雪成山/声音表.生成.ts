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
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.1": {
      "duration": 0.411905,
      "peakDb": -8.4,
      "loudness": -26.6,
      "sha": "b28254916701"
    },
    "音效/雪傀儡泰坦/biomancy.entity.flesh_blob.ambient.2": {
      "duration": 0.411905,
      "peakDb": -8.1,
      "loudness": -25.8,
      "sha": "92e9dcc1f578"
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
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.3": {
      "duration": 0.346145,
      "peakDb": -7.4,
      "loudness": -70,
      "sha": "1de90f9d085e"
    },
    "音效/雪傀儡泰坦/biomancy.flesh_block.hit.2": {
      "duration": 0.346145,
      "peakDb": -4.4,
      "loudness": -70,
      "sha": "64409eedf931"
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
    "音效/雪傀儡泰坦/entity.generic.explode.1": {
      "duration": 2.5,
      "peakDb": -0.3,
      "loudness": -12.6,
      "sha": "ec6fe52205a8"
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
    "音效/雪傀儡泰坦/entity.warden.sonic_boom.1": {
      "duration": 4,
      "peakDb": -1,
      "loudness": -15.3,
      "sha": "4bba573e07f6"
    },
    "音效/雪傀儡泰坦/entity.warden.sonic_boom.2": {
      "duration": 4,
      "peakDb": -0.9,
      "loudness": -15,
      "sha": "4c0b7cdee5cf"
    },
    "音效/雪傀儡泰坦/entity.wither.spawn": {
      "duration": 12,
      "peakDb": 0.3,
      "loudness": -10.4,
      "sha": "c18e5e35b6c6"
    },
    "音效/雪傀儡泰坦/item.totem.use": {
      "duration": 3.422667,
      "peakDb": 1.7,
      "loudness": -10.7,
      "sha": "9d3a53dd9c60"
    },
    "音效/雪傀儡泰坦/weather.rain.1": {
      "duration": 2.010667,
      "peakDb": -9.1,
      "loudness": -25.2,
      "sha": "44d72c5a4419"
    }
  },
  "lines": {}
};
export default soundTable;
