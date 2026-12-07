// 第一幕（1-污染漫行）真实地形视图与纯机位规划模块（不含 React/Remotion）：
// 供加载计划与 画面.tsx 共用同一套精确机位和主角站位，严格复刻 BV1TkhX6VEvz（f_01/f_03/f_05 近中景侧拍与 f_11/f_14 居中背影）。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp, lerp } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import seg from './段.ts';

export type Act1ShotId =
  | 'cut1Pure'
  | 'cut2Vein'
  | 'cut3Heavy'
  | 'cut4Wasteland'
  | 'drop1Zombies'
  | 'drop1Horde'
  | 'drop1Mountain';

export type Act1ShotState = {
  id: Act1ShotId;
  isStandOff: boolean;
  corruptionStage: 0 | 1 | 2 | 3;
  golemPos: V3;
  cam: Cam;
};

/** 第一幕分镜站位与机位（纯函数）：0–9.72s 4 拍污染递增近中景肖像切景，10–16s 3 拍居中背影压迫递增 */
export const act1ShotAt = (sec: number): Act1ShotState => {
  if (sec < 2.5) {
    // Cut 1（0.0–2.5s，复刻 f_01/f_03）：纯净真实高山雪坡，微仰转为平视略俯拍向东侧雪坡与针叶林背景，避免大片空蓝天
    const u = clamp(sec / 2.5, 0, 1);
    const gx = lerp(ANCHORS.act1Pure[0] - 0.7, ANCHORS.act1Pure[0] + 0.7, u);
    const gy = ANCHORS.act1Pure[1];
    const golemPos = onGround(gx, gy, 0);
    return {
      id: 'cut1Pure',
      isStandOff: false,
      corruptionStage: 0,
      golemPos,
      cam: {
        pos: [gx - 1.15, gy - 2.02, golemPos[2] + 1.38],
        tgt: [gx + 0.55, gy + 0.45, golemPos[2] + 1.16],
        lens: 28,
        roll: 0,
      },
    };
  }

  if (sec < 5.0) {
    // Cut 2（2.5–5.0s，复刻 f_03）：草雪交界爬满暗红恶性脉络，主角居画左 ~38%、虚化背景游荡血肉鸡/猪
    const u = clamp((sec - 2.5) / 2.5, 0, 1);
    const gx = lerp(ANCHORS.act1Vein[0] - 0.7, ANCHORS.act1Vein[0] + 0.7, u);
    const gy = ANCHORS.act1Vein[1];
    const golemPos = onGround(gx, gy, 0);
    return {
      id: 'cut2Vein',
      isStandOff: false,
      corruptionStage: 1,
      golemPos,
      cam: {
        pos: [gx + 0.48, gy - 2.25, golemPos[2] + 1.15],
        tgt: [gx + 0.3, gy + 0.5, golemPos[2] + 1.65],
        lens: 29,
        roll: 0,
      },
    };
  }

  if (sec < 7.5) {
    // Cut 3（5.0–7.5s，复刻 f_05）：主角微移至画中偏右 ~56%，左侧展开重度血肉侵蚀山坡与血肉牛羊
    const u = clamp((sec - 5.0) / 2.5, 0, 1);
    const gx = lerp(ANCHORS.act1Heavy[0] - 0.75, ANCHORS.act1Heavy[0] + 0.65, u);
    const gy = ANCHORS.act1Heavy[1];
    const golemPos = onGround(gx, gy, 0);
    return {
      id: 'cut3Heavy',
      isStandOff: false,
      corruptionStage: 2,
      golemPos,
      cam: {
        pos: [gx + 0.46, gy - 2.25, golemPos[2] + 1.12],
        tgt: [gx - 0.3, gy + 0.5, golemPos[2] + 1.66],
        lens: 29,
        roll: 0,
      },
    };
  }

  if (sec < 10.0) {
    // Cut 4（7.5–9.72s，9.72–10.0s 黑切）：踏上 1 格厚血肉荒原壳，主角居画左 ~36%，画右中景敌对生物 + 远处血肉巨山现形
    const u = clamp((sec - 7.5) / 2.25, 0, 1);
    const gx = lerp(ANCHORS.act1Wasteland[0] - 0.65, ANCHORS.act1Wasteland[0] + 0.65, u);
    const gy = ANCHORS.act1Wasteland[1];
    // 实测 act1Wasteland 沿线铺有 1 格厚 valleyFlesh，抬高 +1 格严密踏实不埋脚
    const golemPos = onGround(gx, gy, 1.0);
    return {
      id: 'cut4Wasteland',
      isStandOff: false,
      corruptionStage: 3,
      golemPos,
      cam: {
        pos: [gx - 1.18, gy - 1.8, golemPos[2] + 0.78],
        tgt: [gx + 1.15, gy + 0.4, golemPos[2] + 1.98],
        lens: 23,
        roll: 0,
      },
    };
  }

  // Drop 1（10.0–16.0s，复刻 f_11 / f_14）：主角背对镜头稳居画正中（占下 ~66%），正前方 3 拍压迫递增
  const gx = ANCHORS.act1StandOff[0];
  const gy = ANCHORS.act1StandOff[1];
  // 实测 act1StandOff 铺有 1 格厚 valleyFlesh，抬高 +1 格严密踏实
  const golemPos = onGround(gx, gy, 1.0);

  if (sec < 12.0) {
    // 10.0–12.0s（呼应 f_11）：红眼血肉寄生僵尸群 + 监视者/敌对 FleshBlob 潮左右夹击逼近
    const u = clamp((sec - 10.0) / 2.0, 0, 1);
    return {
      id: 'drop1Zombies',
      isStandOff: true,
      corruptionStage: 2,
      golemPos,
      cam: {
        pos: [gx - lerp(2.08, 1.96, u), gy, golemPos[2] + 0.84],
        tgt: [gx + 6.0, gy, golemPos[2] + 3.85],
        lens: 21.5,
        roll: Math.sin((sec - 10.0) * 1.4) * 0.8,
      },
    };
  }

  if (sec < 14.0) {
    // 12.0–14.0s：畸变血肉牛羊 + 原生肉块大军蜂拥围堵，暗红逆光拉满剪影张力
    const u = clamp((sec - 12.0) / 2.0, 0, 1);
    return {
      id: 'drop1Horde',
      isStandOff: true,
      corruptionStage: 2,
      golemPos,
      cam: {
        pos: [gx - lerp(1.98, 1.88, u), gy + lerp(-0.08, 0.08, u), golemPos[2] + 0.78],
        tgt: [gx + 6.0, gy, golemPos[2] + 3.95],
        lens: 20.5,
        roll: lerp(-0.9, 0.7, u),
      },
    };
  }

  // 14.0–16.0s（呼应 f_14）：略压低仰拍，居中雪傀儡孤勇背影正前方拔地而起整座 1×1×1 Biomancy 三峰血肉巨山
  const u = clamp((sec - 14.0) / 2.0, 0, 1);
  return {
    id: 'drop1Mountain',
    isStandOff: true,
    corruptionStage: 3,
    golemPos,
    cam: {
      pos: [gx - lerp(1.76, 1.66, u), gy, golemPos[2] + lerp(0.64, 0.56, u)],
      tgt: [gx + 6.5, gy, golemPos[2] + lerp(4.85, 5.1, u)],
      lens: lerp(17.5, 16.8, u),
      roll: 0,
    },
  };
};

export const act1CamAt = (sec: number): Cam => act1ShotAt(sec).cam;

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act1CamAt(sec))],
});
