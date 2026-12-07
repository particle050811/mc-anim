// 第二幕（2-绝境吞果，全局 15.195 – 31.420s，段内 0.000 – 16.225s）：
// 彻底摒弃笨重 60fps 3D 走位与抛物线击飞，改为 100% 纯正 Live2D 少量关键帧燃剪（对齐 Drop 1 第 3–8 小节）：
// - 0.000–2.600s（Bar 3）：BV1TkhX6VEvz 居中背影直面三峰血肉巨山 + 60:40 零帧回跳硬切；
// - 2.600–5.195s（Bar 4）：3 帧血红警告闪 → 锁死机位 BV1rZgw6qEBn 2 心仰视巨山 Live2D 踩拍挤压 + 中段 bv2 式疾推甩镜；
// - 5.195–7.790s（Bar 5）：血肉巨浪压顶单帧漫画定格（零击飞过场）；
// - 7.790–10.390s（Bar 6）：净土残雪半心发现怡人花与阴郁果定格（零走位）；
// - 10.390–12.985s（Bar 7）：2 拍吞果特写 → 2 拍 bv2 纯黑屏真空 + 冰晶八芒星急缩憋气炸开；
// - 12.985–16.225s（Bar 8）：白爆满彩霜焰燃瞳特写 → bv2 鱼眼吸镜弹回 → 30 格纯白雪傀儡泰坦满身英雄定格！
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp, clamp01, lerp } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { ANCHORS, groundGameY, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import { MUSIC, steadyPosterCam } from '../../画面/手书节奏.ts';
import seg from './段.ts';

export const ACT2_T0 = MUSIC.act2Start; // 15.195s

// 段内精确小节切点（与时间线和 BAIXO XEQUE 808 鼓点严丝合缝）
export const A2 = {
  bar3End: 2.6, // 17.795s -> Bar 4 (2心仰视)
  bar4End: 5.195, // 20.390s -> Bar 5 (血肉巨浪定格)
  bar5End: 7.79, // 22.985s -> Bar 6 (净土双神物定格)
  bar6End: 10.39, // 25.585s -> Bar 7A (吞果特写)
  blackStart: 11.685, // 26.880s -> Bar 7B (黑屏真空 + 冰星蓄力)
  bar7End: 12.985, // 28.180s -> Bar 8A (满彩燃瞳特写)
  titanFull: 14.283, // 29.478s -> Bar 8B (鱼眼弹回 -> 30格纯白泰坦全景定格)
  end: 16.225, // 31.420s -> Act 3
} as const;

export const ACT2_STANDOFF_POS: V3 = onGround(ANCHORS.act1StandOff[0], ANCHORS.act1StandOff[1], 1.0);
// Bar 4 仰视巨山落点略上移至纯净雪坡（避开山脚右下杂草遮挡，并进一步拉近血肉巨山压迫感）
export const ACT2_STARE_POS: V3 = onGround(799.0, -574.5, 0.15);
// Bar 5 血肉巨浪压顶专用雪坡落点（避开山脚杂草花丛，让翻卷浪头直接压在小雪傀儡头顶数格处）
export const ACT2_WAVE_GOLEM_POS: V3 = onGround(794.0, -576.0, 0.25);
export const ACT2_PIT_SNOW_Z = Math.floor(groundGameY(ANCHORS.act2Pit[0], -ANCHORS.act2Pit[1])) - 64 + 2;
export const ACT2_PIT_GOLEM: V3 = [ANCHORS.act2Pit[0] - 0.86, ANCHORS.act2Pit[1] - 0.18, ACT2_PIT_SNOW_Z];
export const ACT2_PLEASANT_POS: V3 = [ANCHORS.act2Pit[0] + 0.25, ANCHORS.act2Pit[1] + 0.35, ACT2_PIT_SNOW_Z];
export const ACT2_MALGRUM_POS: V3 = [ANCHORS.act2Pit[0] + 1.15, ANCHORS.act2Pit[1] + 0.25, ACT2_PIT_SNOW_Z];
// Bar 7A 吞果特写专用捧物坐标：小雪傀儡正面微仰居中，双木臂清晰伸向左右两旁完整入画的翡翠怡人花与深紫阴郁果
export const ACT2_EAT_GOLEM_POS: V3 = [ANCHORS.act2Pit[0], ANCHORS.act2Pit[1] + 0.5, ACT2_PIT_SNOW_Z];
export const ACT2_EAT_PLEASANT_POS: V3 = [ANCHORS.act2Pit[0] - 0.58, ANCHORS.act2Pit[1] - 0.06, ACT2_PIT_SNOW_Z + 0.1];
export const ACT2_EAT_MALGRUM_POS: V3 = [ANCHORS.act2Pit[0] + 0.58, ANCHORS.act2Pit[1] - 0.04, ACT2_PIT_SNOW_Z + 0.1];
export const ACT2_TITAN_POS: V3 = onGround(ANCHORS.titanBase[0], ANCHORS.titanBase[1], 0);

export type Act2PanelId =
  | 'bar3Mountain'
  | 'bar4TwoHearts'
  | 'bar5FleshWave'
  | 'bar6PitPlants'
  | 'bar7EatClose'
  | 'bar7BlackStar'
  | 'bar8EyesIgnite'
  | 'bar8TitanFull';

export const act2PanelAt = (sec: number): Act2PanelId => {
  if (sec < A2.bar3End) return 'bar3Mountain';
  if (sec < A2.bar4End) return 'bar4TwoHearts';
  if (sec < A2.bar5End) return 'bar5FleshWave';
  if (sec < A2.bar6End) return 'bar6PitPlants';
  if (sec < A2.blackStart) return 'bar7EatClose';
  if (sec < A2.bar7End) return 'bar7BlackStar';
  if (sec < A2.titanFull) return 'bar8EyesIgnite';
  return 'bar8TitanFull';
};

/** 第二幕纯机位（完全锁死地平线 roll=0，每张关键帧如海报定格 + 精准 2D 疾推甩镜与鱼眼弹回） */
export const act2CamAt = (sec: number): Cam => {
  // Bar 3（0.000–2.600s）：BV1TkhX6VEvz 奇数段 60:40 零帧硬切回跳，居中背影仰拍完整三峰血肉巨山与紫核！
  if (sec < A2.bar3End) {
    const midCut = A2.bar3End * 0.6; // 1.560s 零帧硬切回跳！
    const isB = sec >= midCut;
    const s0 = isB ? midCut : 0;
    const s1 = isB ? A2.bar3End : midCut;
    const u = clamp((sec - s0) / (s1 - s0), 0, 1);
    const gx = ACT2_STANDOFF_POS[0];
    const gy = ACT2_STANDOFF_POS[1];
    return {
      // 广角低仰并抬高目标 Z，完整框进三峰血肉冠顶、触须弧拱、脉动紫核与居中发光小雪傀儡背影
      pos: [gx - 2.95, gy, ACT2_STANDOFF_POS[2] + 0.42],
      tgt: [gx + 6.5, gy, ACT2_STANDOFF_POS[2] + 7.6],
      lens: 14.5 * (1 + 0.1 * u),
      roll: 0,
    };
  }

  // Bar 4（2.600–5.195s）：BV1rZgw6qEBn 2 心小雪傀儡仰视巨山！
  // 基准机位纹丝不动；中段 3.85–4.55s 复刻 bv2「疾推紫核 → 6f 对角甩镜 2 心雪傀儡 → 7f 拉回全景」
  if (sec < A2.bar4End) {
    // 坡下低仰 + 中长焦压缩：右下完整呈现南瓜头+纯白胸球+木棍臂+2红心（零杂草遮挡），左上占满完整三峰巨山冠顶与紫核（留天际余韵）！
    const basePos: V3 = [ACT2_STARE_POS[0] - 3.3, ACT2_STARE_POS[1] + 1.65, ACT2_STARE_POS[2] - 0.5];
    const baseTgt: V3 = [856, -576.8, 101.2];
    const baseLens = 19.4;

    // 2.60–2.95s 3f 红闪后 1.35× 砸入急拉回 1.0×（复刻 bv3 f036–f046！）
    const entryMul = 1 + 0.35 * Math.exp(-Math.max(0, sec - A2.bar3End) / 0.11);

    // 3.85–4.55s bv2 式快推甩镜三连
    if (sec >= 3.85 && sec < 4.55) {
      if (sec < 4.05) {
        // 6f@30fps 疾推至山腹紫核
        const k = clamp01((sec - 3.85) / 0.2);
        const e = 1 - Math.pow(1 - k, 3);
        return {
          pos: basePos,
          tgt: [lerp(baseTgt[0], ANCHORS.fleshCore[0], e), lerp(baseTgt[1], ANCHORS.fleshCore[1], e), lerp(baseTgt[2], ANCHORS.fleshCore[2], e)],
          lens: lerp(baseLens, 38, e),
          roll: 0,
        };
      }
      if (sec < 4.28) {
        // 7f@30fps 对角甩镜直切右下角 2 心小雪傀儡特写
        const k = clamp01((sec - 4.05) / 0.16);
        const e = 1 - Math.pow(1 - k, 3);
        return {
          pos: basePos,
          tgt: [
            lerp(ANCHORS.fleshCore[0], ACT2_STARE_POS[0] + 0.15, e),
            lerp(ANCHORS.fleshCore[1], ACT2_STARE_POS[1], e),
            lerp(ANCHORS.fleshCore[2], ACT2_STARE_POS[2] + 1.35, e),
          ],
          lens: lerp(38, 34, e),
          roll: 0,
        };
      }
      // 8f@30fps 疾速拉回 1.0× 双人全景并锁死
      const k = clamp01((sec - 4.28) / 0.27);
      const e = 1 - Math.pow(1 - k, 3);
      return {
        pos: basePos,
        tgt: [
          lerp(ACT2_STARE_POS[0] + 0.15, baseTgt[0], e),
          lerp(ACT2_STARE_POS[1], baseTgt[1], e),
          lerp(ACT2_STARE_POS[2] + 1.35, baseTgt[2], e),
        ],
        lens: lerp(34, baseLens, e),
        roll: 0,
      };
    }

    return {
      pos: basePos,
      tgt: baseTgt,
      lens: baseLens * entryMul,
      roll: 0,
    };
  }

  // Bar 5（5.195–7.790s）：戏剧性低角度对角线机位——左下前景举臂抵抗的大清晰纯白小雪傀儡（零杂草！）直面头顶完整翻卷血肉海啸！
  if (sec < A2.bar5End) {
    return steadyPosterCam(
      sec,
      {
        pos: [791.0, -579.2, 48.5],
        tgt: [803.5, -573.8, ACT2_WAVE_GOLEM_POS[2] + 11.8],
        lens: 13.8,
        roll: 0,
      },
      { start: A2.bar4End, end: A2.bar5End, pushZoom: 0.1, entryZoomOut: 0.28 },
    );
  }

  // Bar 6（7.790–10.390s）：低贴雪面近中景——暗红血肉裂崖严密环抱满框（零角落树梢/远坡露角），凸显最后一片净雪与翡翠/深紫双神物！
  if (sec < A2.bar6End) {
    return steadyPosterCam(
      sec,
      {
        pos: [784.42, -597.8, ACT2_PIT_SNOW_Z + 1.0],
        tgt: [784.38, -593.55, ACT2_PIT_SNOW_Z + 1.03],
        lens: 29.8,
        roll: 0,
      },
      { start: A2.bar5End, end: A2.bar6End, pushZoom: 0.08, entryZoomOut: 0.18 },
    );
  }

  // Bar 7A（10.390–11.685s）：低仰英雄近景——正面双臂张开捧近翡翠怡人花与紫光阴郁果，暗红血肉裂崖完整铺满背景！
  if (sec < A2.blackStart) {
    return steadyPosterCam(
      sec,
      {
        pos: [784.08, -597.15, ACT2_PIT_SNOW_Z + 0.78],
        tgt: [784.0, -593.55, ACT2_PIT_SNOW_Z + 1.02],
        lens: 31.6,
        roll: 0,
      },
      { start: A2.bar6End, end: A2.blackStart, pushZoom: 0.09, entryZoomOut: 0.22 },
    );
  }

  // Bar 7B（11.685–12.985s）：黑屏真空 + 冰星蓄力（保持净土机位零负载）
  if (sec < A2.bar7End) {
    return {
      pos: [ACT2_PIT_GOLEM[0] + 0.15, ACT2_PIT_GOLEM[1] - 3.1, ACT2_PIT_SNOW_Z + 1.25],
      tgt: [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_SNOW_Z + 1.5],
      lens: 34,
      roll: 0,
    };
  }

  // Bar 8A（12.985–14.283s）：白闪满彩——低仰正面焦橙雕刻南瓜 + 刺目冰蓝霜焰双眸骤燃特写定格（暗红肉崖与夜雪满框零杂角）！
  if (sec < A2.titanFull) {
    // 14.08–14.283s 末尾 6f@30fps bv2 鱼眼猛推蓄力
    const preWarp = clamp01((sec - (A2.titanFull - 0.2)) / 0.2);
    return steadyPosterCam(
      sec,
      {
        pos: [ACT2_PIT_GOLEM[0] - 0.08, ACT2_PIT_GOLEM[1] - 2.85, ACT2_PIT_SNOW_Z + 1.14],
        tgt: [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_SNOW_Z + 1.54],
        lens: 38.5 * (1 + preWarp * 0.42),
        roll: 0,
      },
      { start: A2.bar7End, end: A2.titanFull, pushZoom: 0.08, entryZoomOut: 0.32 },
    );
  }

  // Bar 8B（14.283–16.225s）：bv2 鱼眼吸镜弹回 → 西北开阔平雪原低仰大广角（彻底甩开右缘云杉树与左缘土坡，0% 遮挡！），
  // 完整拍出顶天立地的 30 格纯白雪傀儡泰坦全身 + 3 颗炭黑纽扣 + 焦橙冰蓝南瓜头 + 经典双木棍臂 + 远方血肉巨山！
  return steadyPosterCam(
    sec,
    {
      pos: [768, -536, 51.0],
      tgt: [808, -560, groundSceneZ(ANCHORS.titanBase[0], ANCHORS.titanBase[1]) + 19.0],
      lens: 18.0,
      roll: 0,
    },
    { start: A2.titanFull, end: A2.end, pushZoom: 0.08, entryZoomOut: 0.48 },
  );
};

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act2CamAt(sec))],
});
