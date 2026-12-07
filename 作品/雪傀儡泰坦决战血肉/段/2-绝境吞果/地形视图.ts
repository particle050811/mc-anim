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

/** 第二幕小雪傀儡精确轨迹（漫画式硬切留白：跳过 2 秒拖沓空中翻滚，7.85s 血肉巨浪撞击后直接硬切入净土残血吞果！） */
export const act2GolemPosAt = (sec: number): V3 => {
  if (sec < 5.9) return ACT2_STARE_POS;

  if (sec < 7.85) {
    // 5.9–7.65s 血肉巨浪压顶：小雪傀儡受惊后撤半步护前，随后黑切留白直接跳至净土！
    const backU = smoothstep(5.9, 6.5, sec);
    const gx = lerp(ACT2_STARE_POS[0], ACT2_STARE_POS[0] - 0.9, backU);
    return onGround(gx, ACT2_STARE_POS[1], 0);
  }

  // 7.85–15.5s 漫画留白硬切至山脚残雪净土：残血靠向怡人花 → 阴郁果 → 12.5s 直接硬切霜焰觉醒正面特写！
  if (sec < 12.5) {
    const toPleasant = smoothstep(8.4, 10.6, sec);
    const toMalgrum = smoothstep(11.0, 12.3, sec);
    const midX = ANCHORS.act2Pit[0] - 0.65;
    const midY = ANCHORS.act2Pit[1] - 0.05;
    const gx = sec < 10.9 ? lerp(ACT2_PIT_START[0], midX, toPleasant) : lerp(midX, ACT2_PIT_AWAKEN[0], toMalgrum);
    const gy = sec < 10.9 ? lerp(ACT2_PIT_START[1], midY, toPleasant) : lerp(midY, ACT2_PIT_AWAKEN[1], toMalgrum);
    return [gx, gy, ACT2_PIT_SNOW_Z];
  }
  return ACT2_PIT_AWAKEN;
};

const act2BaseCamAt = (sec: number): Cam => {
  if (sec < 3.2) {
    // 画格 2A（0.0–3.2s）：宏伟广角自真实雪谷仰扫整座三峰 1×1×1 Biomancy 血肉巨山与山腹紫核
    const u = smoothstep(0, 3.2, sec);
    const p0 = onGround(764, -594, 12);
    const p1 = onGround(774, -586, 20);
    return {
      pos: [lerp(p0[0], p1[0], u), lerp(p0[1], p1[1], u), lerp(p0[2], p1[2], u)],
      tgt: [lerp(848, 856, u), lerp(-570, -568, u), lerp(86, 99, u)],
      lens: lerp(22, 19, u),
      roll: 0,
    };
  }

  if (sec < 5.9) {
    // 画格 2B（3.2–5.9s）：100% 复刻 BV1rZgw6qEBn_1fps.jpg 构图（右下角 2 心小雪傀儡 + 完整三峰血肉巨山不切顶！）
    const u = clamp((sec - 3.2) / 2.7, 0, 1);
    return {
      pos: [
        ACT2_STARE_POS[0] - lerp(2.08, 1.98, u),
        ACT2_STARE_POS[1] + lerp(1.18, 1.12, u),
        ACT2_STARE_POS[2] + 0.86,
      ],
      tgt: [858, -579, lerp(95.5, 97.0, u)],
      lens: 18.2,
      roll: -1.4,
    };
  }

  if (sec < 7.85) {
    // 画格 2C（5.9–7.85s）：漫画硬切——南侧高广角直接捕捉 26 格活体血肉巨浪吞天扑压的压迫定格，省略拖沓击飞过程！
    const u = smoothstep(5.9, 7.65, sec);
    const cx = lerp(804, 796, u);
    const cy = lerp(-624, -618, u);
    const cz = groundSceneZ(cx, cy) + lerp(16, 13, u);
    return {
      pos: [cx, cy, cz],
      tgt: [lerp(810, 801, u), -578, groundSceneZ(806, -578) + 9],
      lens: lerp(19.5, 21, u),
      roll: lerp(2.2, -1.2, u),
    };
  }

  if (sec < 12.5) {
    // 画格 2D（7.85–12.5s）：漫画硬切留白——直接切到净土残雪，残血半心小雪傀儡在怡人花与阴郁果旁吃下双神物！
    const u = smoothstep(7.85, 12.5, sec);
    return {
      pos: [lerp(786.8, 785.9, u), lerp(-600.0, -599.2, u), ACT2_PIT_SNOW_Z + lerp(2.95, 2.55, u)],
      tgt: [lerp(783.8, 784.2, u), -594.0, ACT2_PIT_SNOW_Z + 0.95],
      lens: lerp(28, 30, u),
      roll: 0,
    };
  }

  // 画格 2E（12.5–15.5s）：漫画硬切正面微仰特写——忽略缓慢转身变大，直接切正面特写冰蓝霜焰双眸燃亮！
  const u = smoothstep(12.5, 15.3, sec);
  return {
    pos: [ACT2_PIT_AWAKEN[0] + lerp(0.25, 0.05, u), ACT2_PIT_AWAKEN[1] - lerp(3.55, 3.05, u), ACT2_PIT_SNOW_Z + lerp(1.18, 1.05, u)],
    tgt: [ACT2_PIT_AWAKEN[0], ACT2_PIT_AWAKEN[1], ACT2_PIT_SNOW_Z + 1.55],
    lens: lerp(30, 34, u),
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
