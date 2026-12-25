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
    "音效/block.amethyst_block.hit.3": {
      "duration": 2.849729,
      "peakDb": -11.5,
      "loudness": -36.9,
      "sha": "bb10dc0b6e5a"
    },
    "音效/block.beacon.deactivate": {
      "duration": 3.500958,
      "peakDb": -8.2,
      "loudness": -23.3,
      "sha": "27acd3575b79"
    },
    "音效/block.wood.step.3": {
      "duration": 0.562521,
      "peakDb": -5.6,
      "loudness": -30.6,
      "sha": "dc6f1450bd37"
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
    "音效/block.wool.step.3": {
      "duration": 0.203469,
      "peakDb": -12.8,
      "loudness": -70,
      "sha": "ac49293ab32a"
    },
    "音效/create.funnel_flap.2": {
      "duration": 0.05025,
      "peakDb": -10.1,
      "loudness": -70,
      "sha": "8d1db5ecccd1"
    },
    "音效/entity.ender_dragon.flap.3": {
      "duration": 0.875011,
      "peakDb": -1.7,
      "loudness": -19.8,
      "sha": "caa228114ea1"
    },
    "音效/entity.player.small_fall": {
      "duration": 0.25,
      "peakDb": 0.3,
      "loudness": -70,
      "sha": "f6c607669ba7"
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
    "音效/item.trident.hit_ground.2": {
      "duration": 0.952917,
      "peakDb": -0.4,
      "loudness": -26.2,
      "sha": "2a45cd8f5199"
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
    }
  },
  "lines": {}
};
export default soundTable;
