// 第二幕（2-绝境吞果）真实地形视图与纯机位规划模块（不含 React/Remotion）：
// 供加载计划与 画面.tsx 共用同一套精确机位、震屏与主角轨迹，确保 100% 复刻 BV1rZgw6qEBn 站位且绝不穿地/贴脸挡镜。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { cameraShake, shakePresets, type Impact } from '@库/特效/震屏.ts';
import { ANCHORS, groundGameY, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { snowFleshTerrainView } from '../../场景/雪原血肉视图.ts';
import seg from './段.ts';

/** 仰望血肉巨山锚点（实测无 valleyFlesh 覆层，原生雪地 Z = 48.0） */
export const ACT2_STARE_POS: V3 = onGround(ANCHORS.act2Stare[0], ANCHORS.act2Stare[1], 0);

/** 山脚净土 (784, -594) 中央 7×7 纯白雪块顶面精确场景 Z（showPitRim 在 baseY+1 铺雪块，顶面 Z = 46.0） */
export const ACT2_PIT_SNOW_Z = Math.floor(groundGameY(ANCHORS.act2Pit[0], -ANCHORS.act2Pit[1])) - 64 + 2;

export const ACT2_PIT_START: V3 = [ANCHORS.act2Pit[0] - 1.2, ANCHORS.act2Pit[1] - 1.3, ACT2_PIT_SNOW_Z];
export const ACT2_PLEASANT_POS: V3 = [ANCHORS.act2Pit[0] - 0.4, ANCHORS.act2Pit[1] + 0.4, ACT2_PIT_SNOW_Z];
export const ACT2_MALGRUM_POS: V3 = [ANCHORS.act2Pit[0] + 1.0, ANCHORS.act2Pit[1] + 0.6, ACT2_PIT_SNOW_Z];
export const ACT2_PIT_AWAKEN: V3 = [ANCHORS.act2Pit[0] + 0.2, ANCHORS.act2Pit[1], ACT2_PIT_SNOW_Z];

export const act2Impacts: readonly Impact[] = [
  { sec: 0.1, strength: 0.012, durationSec: 0.65, dir: [0, 0, -1] },
  { sec: 6.38, ...shakePresets.explosion, dir: [-1, -0.35, 0.25] },
  { sec: 7.85, ...shakePresets.heavy, dir: [0, 0, -1] },
  { sec: 12.6, strength: 0.012, durationSec: 0.65, dir: [0, 0, 1] },
  { sec: 13.25, strength: 0.018, durationSec: 0.75, dir: [0, 0, 1] },
];

/** 第二幕小雪傀儡精确轨迹（全程贴合真实地表与净土白雪面，抛物线飞行保证高于地表不穿地） */
export const act2GolemPosAt = (sec: number): V3 => {
  if (sec < 6.0) return ACT2_STARE_POS;

  if (sec < 6.38) {
    // 察觉血肉巨浪扑来，惊退半步
    const backU = smoothstep(6.0, 6.38, sec);
    const gx = lerp(ACT2_STARE_POS[0], ACT2_STARE_POS[0] - 0.8, backU);
    return onGround(gx, ACT2_STARE_POS[1], 0);
  }

  if (sec < 7.85) {
    // 6.38s 被血肉巨浪轰飞，划过高空抛物线砸向山脚净土 (784, -594)
    const flyU = clamp((sec - 6.38) / (7.85 - 6.38), 0, 1);
    const landX = ANCHORS.act2Pit[0] - 0.7;
    const landY = ANCHORS.act2Pit[1] - 0.8;
    const gx = lerp(ACT2_STARE_POS[0] - 0.8, landX, flyU);
    const gy = lerp(ACT2_STARE_POS[1], landY, flyU);
    const arcZ = lerp(ACT2_STARE_POS[2], ACT2_PIT_SNOW_Z, flyU) + Math.sin(flyU * Math.PI) * 11.5;
    const minZ = Math.max(groundSceneZ(gx, gy) + 0.15, ACT2_PIT_SNOW_Z);
    return [gx, gy, Math.max(minZ, arcZ)];
  }

  if (sec < 9.0) {
    // 砸落纯白雪地后翻滚滑行半格停下
    const slideU = smoothstep(7.85, 8.65, sec);
    return [
      lerp(ANCHORS.act2Pit[0] - 0.7, ACT2_PIT_START[0], slideU),
      lerp(ANCHORS.act2Pit[1] - 0.8, ACT2_PIT_START[1], slideU),
      ACT2_PIT_SNOW_Z,
    ];
  }

  // 9.0–15.5s 在净土白雪上爬向怡人花 → 阴郁果 → 站直觉醒
  const toPleasant = smoothstep(9.2, 10.8, sec);
  const toMalgrum = smoothstep(11.3, 12.55, sec);
  const midX = ANCHORS.act2Pit[0] - 0.65;
  const midY = ANCHORS.act2Pit[1] - 0.05;
  const gx = sec < 11.1 ? lerp(ACT2_PIT_START[0], midX, toPleasant) : lerp(midX, ACT2_PIT_AWAKEN[0], toMalgrum);
  const gy = sec < 11.1 ? lerp(ACT2_PIT_START[1], midY, toPleasant) : lerp(midY, ACT2_PIT_AWAKEN[1], toMalgrum);
  return [gx, gy, ACT2_PIT_SNOW_Z];
};

const act2BaseCamAt = (sec: number): Cam => {
  if (sec < 3.2) {
    // 0.0–3.2s：宏伟广角自真实雪谷仰扫整座三峰 1×1×1 Biomancy 血肉巨山与山腹紫核
    const u = smoothstep(0, 3.2, sec);
    const p0 = onGround(764, -594, 12);
    const p1 = onGround(776, -584, 22);
    return {
      pos: [lerp(p0[0], p1[0], u), lerp(p0[1], p1[1], u), lerp(p0[2], p1[2], u)],
      tgt: [lerp(848, 856, u), lerp(-570, -568, u), lerp(86, 99, u)],
      lens: lerp(22, 19, u),
      roll: 0,
    };
  }

  if (sec < 6.0) {
    // 3.2–6.0s：100% 复刻 BV1rZgw6qEBn_1fps.jpg 构图！
    // 小雪傀儡稳居画面右下角（占右下 ~32% 宽、~53% 高，头顶悬浮 2 颗像素红心），整个画左至顶部天穹被百格暗红三峰血肉巨山与紫核填满
    const u = clamp((sec - 3.2) / 2.8, 0, 1);
    return {
      pos: [
        ACT2_STARE_POS[0] - lerp(1.5, 1.44, u),
        ACT2_STARE_POS[1] + lerp(0.9, 0.86, u),
        ACT2_STARE_POS[2] + 0.96,
      ],
      tgt: [856, -583, lerp(87.5, 88.5, u)],
      lens: 21,
      roll: -1.6,
    };
  }

  if (sec < 9.0) {
    // 6.0–9.0s：南侧开阔斜侧高机位（Y ∈ [-626, -620]，完全避开肉墙 Y ∈ [-599, -553]，绝不贴脸挡镜！）
    const u = smoothstep(6.0, 8.8, sec);
    const cx = lerp(802, 785, u);
    const cy = lerp(-626, -620, u);
    const cz = groundSceneZ(cx, cy) + lerp(18, 11, u);
    const g = act2GolemPosAt(sec);
    const baseTgtZ = groundSceneZ(806, -580) + 7;
    return {
      pos: [cx, cy, cz],
      tgt: [lerp(806, g[0] + 1.5, u), lerp(-580, g[1] + 2.0, u), lerp(baseTgtZ, Math.max(ACT2_PIT_SNOW_Z + 2.5, g[2] + 1.2), u)],
      lens: lerp(20, 23, u),
      roll: lerp(2.5, -2.0, u),
    };
  }

  // 9.0–15.5s：山脚净土（南面 Y < -597 完全敞开无遮挡！先斜俯中近景看吞服双神物，13.0s 后从右前方弧线绕正面微仰特写）
  const pushU = smoothstep(13.0, 14.9, sec);
  return {
    pos: [
      lerp(786.6, 784.4, pushU) + Math.sin(pushU * Math.PI) * 1.4,
      lerp(-599.8, -597.5, pushU) - Math.sin(pushU * Math.PI) * 0.6,
      lerp(ACT2_PIT_SNOW_Z + 2.85, ACT2_PIT_SNOW_Z + 1.12, pushU),
    ],
    tgt: [
      lerp(783.9, ACT2_PIT_AWAKEN[0], pushU),
      lerp(-594.1, ACT2_PIT_AWAKEN[1], pushU),
      lerp(ACT2_PIT_SNOW_Z + 1.0, ACT2_PIT_SNOW_Z + 1.9, pushU),
    ],
    lens: lerp(29, 32, pushU),
    roll: 0,
  };
};

export const act2CamAt = (sec: number): Cam => {
  const base = act2BaseCamAt(sec);
  const sh = cameraShake(base, sec, act2Impacts);
  return {
    pos: [base.pos[0] + sh.pos[0], base.pos[1] + sh.pos[1], base.pos[2] + sh.pos[2]],
    tgt: [base.tgt[0] + sh.tgt[0], base.tgt[1] + sh.tgt[1], base.tgt[2] + sh.tgt[2]],
    lens: base.lens,
    roll: (base.roll ?? 0) + sh.roll,
  };
};

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec) => [snowFleshTerrainView(act2CamAt(sec))],
});
