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
export const ACT2_STARE_POS: V3 = onGround(ANCHORS.act2Stare[0], ANCHORS.act2Stare[1], 0);
export const ACT2_PIT_SNOW_Z = Math.floor(groundGameY(ANCHORS.act2Pit[0], -ANCHORS.act2Pit[1])) - 64 + 2;
export const ACT2_PIT_GOLEM: V3 = [ANCHORS.act2Pit[0] - 0.55, ANCHORS.act2Pit[1] - 0.15, ACT2_PIT_SNOW_Z];
export const ACT2_PLEASANT_POS: V3 = [ANCHORS.act2Pit[0] + 0.15, ANCHORS.act2Pit[1] + 0.45, ACT2_PIT_SNOW_Z];
export const ACT2_MALGRUM_POS: V3 = [ANCHORS.act2Pit[0] + 1.05, ANCHORS.act2Pit[1] + 0.55, ACT2_PIT_SNOW_Z];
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
  // Bar 3（0.000–2.600s）：BV1TkhX6VEvz 奇数段 60:40 零帧硬切回跳，居中背影仰拍三峰血肉巨山！
  if (sec < A2.bar3End) {
    const midCut = A2.bar3End * 0.6; // 1.560s 零帧硬切回跳！
    const isB = sec >= midCut;
    const s0 = isB ? midCut : 0;
    const s1 = isB ? A2.bar3End : midCut;
    const u = clamp((sec - s0) / (s1 - s0), 0, 1);
    const gx = ACT2_STANDOFF_POS[0];
    const gy = ACT2_STANDOFF_POS[1];
    return {
      pos: [gx - 1.92, gy, ACT2_STANDOFF_POS[2] + 0.88],
      tgt: [gx + 6.5, gy, ACT2_STANDOFF_POS[2] + 4.95],
      lens: 17.6 * (1 + 0.15 * u),
      roll: 0,
    };
  }

  // Bar 4（2.600–5.195s）：BV1rZgw6qEBn 2 心小雪傀儡仰视巨山！
  // 基准机位纹丝不动；中段 3.85–4.55s 复刻 bv2「疾推紫核 → 6f 对角甩镜 2 心雪傀儡 → 7f 拉回全景」
  if (sec < A2.bar4End) {
    const basePos: V3 = [ACT2_STARE_POS[0] - 2.02, ACT2_STARE_POS[1] + 1.15, ACT2_STARE_POS[2] + 0.88];
    const baseTgt: V3 = [858, -579, 96.2];
    const baseLens = 18.2;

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

  // Bar 5（5.195–7.790s）：血肉巨浪压顶定格漫画画格（100% 锁姿，仅慢推 12% + 首帧 1.28× 拉远）
  if (sec < A2.bar5End) {
    const cx = 801;
    const cy = -620;
    const cz = groundSceneZ(cx, cy) + 14.5;
    return steadyPosterCam(
      sec,
      { pos: [cx, cy, cz], tgt: [808, -577, groundSceneZ(806, -578) + 9.5], lens: 19.8, roll: 0 },
      { start: A2.bar4End, end: A2.bar5End, pushZoom: 0.12, entryZoomOut: 0.28 },
    );
  }

  // Bar 6（7.790–10.390s）：净土残雪半心发现双神物定格画格（零 3D 走位！）
  if (sec < A2.bar6End) {
    return steadyPosterCam(
      sec,
      { pos: [786.3, -599.5, ACT2_PIT_SNOW_Z + 2.65], tgt: [784.1, -593.9, ACT2_PIT_SNOW_Z + 0.95], lens: 28.5, roll: 0 },
      { start: A2.bar5End, end: A2.bar6End, pushZoom: 0.1, entryZoomOut: 0.18 },
    );
  }

  // Bar 7A（10.390–11.685s）：吞果爆发紧景定格（2 拍）
  if (sec < A2.blackStart) {
    return steadyPosterCam(
      sec,
      {
        pos: [ACT2_PIT_GOLEM[0] + 0.45, ACT2_PIT_GOLEM[1] - 3.05, ACT2_PIT_SNOW_Z + 1.35],
        tgt: [ACT2_PIT_GOLEM[0] + 0.45, ACT2_PIT_GOLEM[1] + 0.3, ACT2_PIT_SNOW_Z + 1.15],
        lens: 32,
        roll: 0,
      },
      { start: A2.bar6End, end: A2.blackStart, pushZoom: 0.14, entryZoomOut: 0.22 },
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

  // Bar 8A（12.985–14.283s）：白闪满彩——正面霜焰双眸骤燃特写定格！
  if (sec < A2.titanFull) {
    // 14.08–14.283s 末尾 6f@30fps bv2 鱼眼猛推蓄力
    const preWarp = clamp01((sec - (A2.titanFull - 0.2)) / 0.2);
    return steadyPosterCam(
      sec,
      {
        pos: [ACT2_PIT_GOLEM[0] + 0.08, ACT2_PIT_GOLEM[1] - 2.95, ACT2_PIT_SNOW_Z + 1.25],
        tgt: [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_SNOW_Z + 1.56],
        lens: 33 * (1 + preWarp * 0.42),
        roll: 0,
      },
      { start: A2.bar7End, end: A2.titanFull, pushZoom: 0.1, entryZoomOut: 0.32 },
    );
  }

  // Bar 8B（14.283–16.225s）：bv2 鱼眼吸镜弹回 → 30 格纯白雪傀儡泰坦低仰英雄满身定格（零蓝冰甲、零血条！）
  return steadyPosterCam(
    sec,
    {
      pos: onGround(764, -606, 17),
      tgt: [ANCHORS.titanBase[0] + 4, ANCHORS.titanBase[1], groundSceneZ(ANCHORS.titanBase[0], ANCHORS.titanBase[1]) + 18],
      lens: 18.8,
      roll: 0,
    },
    { start: A2.titanFull, end: A2.end, pushZoom: 0.14, entryZoomOut: 0.48 },
  );
};

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act2CamAt(sec))],
});
