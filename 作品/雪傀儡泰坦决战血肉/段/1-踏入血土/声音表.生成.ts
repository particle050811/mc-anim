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
    "音效/entity.cow.ambient.1": {
      "duration": 0.88644,
      "peakDb": -0.2,
      "loudness": -12.9,
      "sha": "24acaae2e89c"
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
    "音效/雪傀儡泰坦/biomancy.flesh_block.break.2": {
      "duration": 0.346145,
      "peakDb": -7.2,
      "loudness": -70,
      "sha": "28884a7910ce"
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
    }
  },
  "lines": {}
};
export default soundTable;
