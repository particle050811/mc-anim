// 第一幕（1-污染漫行，0.000 – 15.195s）：100% 照 30fps 逐帧实测复刻 BV1TkhX6VEvz 手书节拍与机位公式！
// - 前奏 4 小节（0.275 / 2.875 / 5.470 / 8.070s 严丝合缝卡 BAIXO XEQUE 乐句）：
//   小雪傀儡画面水平站位逐景递增（26% → 37% → 44% → 61%），切景前 5f@30fps 指数甩镜横糊 + 2.5f 暗角下白闪硬切 + 零糊落地；
// - 9.46–10.01s Drop 1 入场：背景刹停压暗 → 3f 反向右甩出画 → 精确 2f@30fps(4f@60fps) 纯黑真空 → 10.010s 1f 白爆 + 1.58×→1.00× 猛拉远！
// - Drop 1 前 2 小节（10.010–12.600s、12.600–15.195s）：
//   地平线死稳（roll=0，零乱抖）、主角死锁正中 50%、严格遵循 BV1TkhX6VEvz「奇数段 60%:40% 零帧回跳硬切 + 偶数段 40%:60% 零帧 1.30× 突进特写硬切」+ 5f@30fps 径向白闪！
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp, lerp } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import { bv1Drop1Entry, bv1IntroWhipCut, MUSIC } from '../../画面/手书节奏.ts';
import seg from './段.ts';

export type Act1ShotId =
  | 'cut1Pure'
  | 'cut2Vein'
  | 'cut3Heavy'
  | 'cut4Wasteland'
  | 'drop1Zombies'
  | 'drop1Horde';

export type Act1ShotState = {
  id: Act1ShotId;
  isStandOff: boolean;
  corruptionStage: 0 | 1 | 2 | 3;
  golemPos: V3;
  cam: Cam;
  /** Drop 1 子镜起始时间与初始相位（供 bv1DropGait 在镜内硬切时瞬间切到 ±8.8° 极值） */
  subStart: number;
  subDur: number;
  dropPhase0: number;
  /** 供画面层叠加甩镜横糊、白闪/黑屏与压暗参数 */
  whipBlur: number;
  flash: number;
  darken: number;
  warmIgnite: boolean;
};

export const ACT1_INTRO_CUTS = [MUSIC.intro1, MUSIC.intro2, MUSIC.intro3] as const;
export const ACT1_DROP_CUTS = [MUSIC.drop1Bar2] as const;

export const act1ShotAt = (sec: number): Act1ShotState => {
  const introWhip = bv1IntroWhipCut(sec, ACT1_INTRO_CUTS);
  const dropEntry = bv1Drop1Entry(sec, MUSIC.drop1Start);

  // 0.000 – 2.875s：景 1 纯净积雪高山（主角居画左 ~26%，开场 0.00–0.13s 4f白闪 + 急刹滑入）
  if (sec < MUSIC.intro1) {
    const u = clamp(sec / MUSIC.intro1, 0, 1);
    const introSlide = sec < 0.3 ? Math.exp(-sec / 0.085) * 1.15 : 0;
    const gx = lerp(ANCHORS.act1Pure[0] - 0.55, ANCHORS.act1Pure[0] + 0.55, u) - introSlide;
    const gy = ANCHORS.act1Pure[1];
    const golemPos = onGround(gx, gy, 0);
    // 切前 5f@30fps 相机猛向右甩（令背景与角色向左高速掠出）
    const whipX = introWhip.whipOffset * 2.1;
    // 开场 0–0.133s 4f@30fps 白闪 + 0.20s 指数退散
    const openFlash = sec < 0.133 ? 1.0 : sec < 0.35 ? Math.exp(-(sec - 0.133) / 0.075) : 0;
    return {
      id: 'cut1Pure',
      isStandOff: false,
      corruptionStage: 0,
      golemPos,
      cam: {
        pos: [gx + 0.62 + whipX, gy - 2.38, golemPos[2] + 1.28],
        tgt: [gx + 0.88 + whipX * 1.15, gy + 0.45, golemPos[2] + 1.22],
        lens: 27,
        roll: 0,
      },
      subStart: 0,
      subDur: MUSIC.intro1,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: Math.max(openFlash, introWhip.whiteFlash),
      darken: 0,
      warmIgnite: false,
    };
  }

  // 2.875 – 5.470s：景 2 草雪恶脉 + 血肉鸡猪（主角推进至画左 ~37%）
  if (sec < MUSIC.intro2) {
    const u = clamp((sec - MUSIC.intro1) / (MUSIC.intro2 - MUSIC.intro1), 0, 1);
    const gx = lerp(ANCHORS.act1Vein[0] - 0.5, ANCHORS.act1Vein[0] + 0.5, u);
    const gy = ANCHORS.act1Vein[1];
    const golemPos = onGround(gx, gy, 0);
    const whipX = introWhip.whipOffset * 2.1;
    return {
      id: 'cut2Vein',
      isStandOff: false,
      corruptionStage: 1,
      golemPos,
      cam: {
        pos: [gx + 0.34 + whipX, gy - 2.35, golemPos[2] + 1.22],
        tgt: [gx + 0.44 + whipX * 1.15, gy + 0.5, golemPos[2] + 1.5],
        lens: 27.5,
        roll: 0,
      },
      subStart: MUSIC.intro1,
      subDur: MUSIC.intro2 - MUSIC.intro1,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: introWhip.whiteFlash,
      darken: 0,
      warmIgnite: false,
    };
  }

  // 5.470 – 8.070s：景 3 重度血肉坡 + 血肉牛羊（主角推进至画中 ~44%）
  if (sec < MUSIC.intro3) {
    const u = clamp((sec - MUSIC.intro2) / (MUSIC.intro3 - MUSIC.intro2), 0, 1);
    const gx = lerp(ANCHORS.act1Heavy[0] - 0.55, ANCHORS.act1Heavy[0] + 0.55, u);
    const gy = ANCHORS.act1Heavy[1];
    const golemPos = onGround(gx, gy, 0);
    const whipX = introWhip.whipOffset * 2.1;
    return {
      id: 'cut3Heavy',
      isStandOff: false,
      corruptionStage: 2,
      golemPos,
      cam: {
        pos: [gx + 0.14 + whipX, gy - 2.32, golemPos[2] + 1.18],
        tgt: [gx + 0.12 + whipX * 1.15, gy + 0.5, golemPos[2] + 1.56],
        lens: 28,
        roll: 0,
      },
      subStart: MUSIC.intro2,
      subDur: MUSIC.intro3 - MUSIC.intro2,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: introWhip.whiteFlash,
      darken: 0,
      warmIgnite: false,
    };
  }

  // 8.070 – 10.010s：景 4 血肉荒原 + 远方血肉巨山（主角推进至画右 ~61%，9.46s 刹停压暗 → 3f 反向右甩 → 2f 纯黑真空！）
  if (sec < MUSIC.drop1Start) {
    // 9.46s 起主角与背景彻底刹停（10f 屏息蓄力）
    const moveT = Math.min(sec, 9.46);
    const u = clamp((moveT - MUSIC.intro3) / (9.46 - MUSIC.intro3), 0, 1);
    const gx = lerp(ANCHORS.act1Wasteland[0] - 0.55, ANCHORS.act1Wasteland[0] + 0.45, u);
    const gy = ANCHORS.act1Wasteland[1];
    const golemPos = onGround(gx, gy, 1.0);
    // 反向甩镜：相机猛向左甩，令主角与前景向画面右侧甩出！
    const revWhipX = -dropEntry.reverseWhip * 2.6;
    const slowZoom = 1 + u * 0.08;
    return {
      id: 'cut4Wasteland',
      isStandOff: false,
      corruptionStage: 3,
      golemPos,
      cam: {
        pos: [gx - 0.42 + revWhipX, gy - 2.12, golemPos[2] + 1.02],
        tgt: [gx - 0.55 + revWhipX * 1.2, gy + 0.45, golemPos[2] + 1.68],
        lens: 25.5 * slowZoom,
        roll: 0,
      },
      subStart: MUSIC.intro3,
      subDur: MUSIC.drop1Start - MUSIC.intro3,
      dropPhase0: 0,
      whipBlur: Math.max(introWhip.whipBlur, dropEntry.whipBlur),
      flash: dropEntry.flash < 0 ? dropEntry.flash : Math.max(introWhip.whiteFlash, dropEntry.flash),
      darken: dropEntry.darken,
      warmIgnite: dropEntry.warmIgnite,
    };
  }

  // ====== DROP 1（10.010 – 15.195s）：100% 复刻 BV1TkhX6VEvz 居中背影 + 零抖水平线 + 镜像 60:40 / 40:60 镜内硬切！ ======
  const gx = ANCHORS.act1StandOff[0];
  const gy = ANCHORS.act1StandOff[1];
  const golemPos = onGround(gx, gy, 1.0);

  // Drop 1 Bar 1（10.010 – 12.600s，奇数段 60% + 40% 零帧回跳硬切！红眼血肉僵尸群）
  if (sec < MUSIC.drop1Bar2) {
    const barDur = MUSIC.drop1Bar2 - MUSIC.drop1Start; // 2.590s
    const midCut = MUSIC.drop1Start + barDur * 0.6; // 11.564s 零帧硬切回跳重置！
    const isSubB = sec >= midCut;
    const subStart = isSubB ? midCut : MUSIC.drop1Start;
    const subDur = isSubB ? MUSIC.drop1Bar2 - midCut : midCut - MUSIC.drop1Start;
    const subU = clamp((sec - subStart) / subDur, 0, 1);

    // 首段带 10.010s 1.58× → 1.00× 爆炸猛拉远，随后匀速慢推 +16%；硬切 B 段瞬回 1.00× 重推
    const zoomMul = (1 + 0.16 * subU) * (isSubB ? 1 : dropEntry.zoomMul);

    return {
      id: 'drop1Zombies',
      isStandOff: true,
      corruptionStage: 2,
      golemPos,
      cam: {
        // 略抬高机位 z (+1.06) 避开地面共面擦边，地平线死稳 roll = 0！
        pos: [gx - 2.15, gy, golemPos[2] + 1.06],
        tgt: [gx + 6.0, gy, golemPos[2] + 3.65],
        lens: 21.5 * zoomMul,
        roll: 0,
      },
      subStart,
      subDur,
      // 白闪后先右倾(0)，奇数段零帧硬切瞬间跳到右倾极值(π/2)！
      dropPhase0: isSubB ? Math.PI * 0.5 : 0,
      whipBlur: 0,
      flash: dropEntry.flash,
      darken: 0,
      warmIgnite: false,
    };
  }

  // Drop 1 Bar 2（12.600 – 15.195s，偶数段 40% + 60% 零帧 1.30× 突进特写硬切！血肉牛羊与原生肉块大军）
  const bar2Dur = MUSIC.act2Start - MUSIC.drop1Bar2; // 2.595s
  const midCut2 = MUSIC.drop1Bar2 + bar2Dur * 0.4; // 13.638s 零帧突进 1.30× 近景仰拍硬切！
  const isSub2B = sec >= midCut2;
  const subStart2 = isSub2B ? midCut2 : MUSIC.drop1Bar2;
  const subDur2 = isSub2B ? MUSIC.act2Start - midCut2 : midCut2 - MUSIC.drop1Bar2;
  const subU2 = clamp((sec - subStart2) / subDur2, 0, 1);

  const baseScale2 = isSub2B ? 1.3 : 1.0;
  const zoomMul2 = baseScale2 * (1 + 0.15 * subU2);
  // 5f@30fps 径向白闪（12.600s 切换强敌）
  const bar2Flash = sec - MUSIC.drop1Bar2 < 0.155
    ? 1.0
    : sec - MUSIC.drop1Bar2 < 0.34
      ? 0.72 * Math.pow(0.52, (sec - MUSIC.drop1Bar2 - 0.155) * 30)
      : 0;

  return {
    id: 'drop1Horde',
    isStandOff: true,
    corruptionStage: 2,
    golemPos,
    cam: {
      pos: [gx - (isSub2B ? 1.98 : 2.12), gy, golemPos[2] + (isSub2B ? 0.94 : 1.06)],
      tgt: [gx + 6.0, gy, golemPos[2] + (isSub2B ? 3.85 : 3.65)],
      lens: 21.0 * zoomMul2,
      roll: 0,
    },
    subStart: subStart2,
    subDur: subDur2,
    // 白闪后先右倾(0)，偶数段突进硬切瞬间跳到左倾极值(3π/2)！
    dropPhase0: isSub2B ? Math.PI * 1.5 : 0,
    whipBlur: 0,
    flash: bar2Flash,
    darken: 0,
    warmIgnite: false,
  };
};

export const act1CamAt = (sec: number): Cam => act1ShotAt(sec).cam;

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act1CamAt(sec))],
});
