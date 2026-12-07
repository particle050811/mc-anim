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
  /** 主角朝向（度）：前奏自动求解纯侧脸角度避免露出雕刻正面，Drop 1 锁死 -90° 背影迎敌 */
  golemYaw: number;
  /** 主角水平前进单位向量（供步态 dxLunge 与画面右向对齐） */
  walkDir: readonly [number, number];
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

// Drop 1 对峙平坦高台锚点：落在完全覆盖 valleyFlesh（corrupt ≥ 0.88）的平滑高台 [811.6, -573.2]，
// 彻底避开西侧陡坡雪阶、单格空洞与前景肉刺干扰，前方 x=815..821 呈天然阶梯看台承托对称红眼尸墙与血肉大军。
const DROP1_PLATEAU: readonly [number, number] = [811.6, -573.2];

type ProfileShotParams = {
  anchor: readonly [number, number];
  walkDist: number;
  dzGolem: number;
  /** 主角目标水平构图位置（0=左缘，1=右缘，复刻 BV1TkhX6VEvz 26%→37%→44%→61%） */
  sxTarget: number;
  /** 相机水平朝向方位角（度，0=+Y 正北，90=+X 正东） */
  azDeg: number;
  dist: number;
  camDz: number;
  pitchDeg: number;
  lens: number;
  whipShift: number;
};

/**
 * 严格求解 BV1TkhX6VEvz 招牌纯侧脸跟拍机位：
 * 相机沿 azDeg 取景，主角沿画面右向走动；自动补偿透视偏角（+14° 偏离镜头侧），
 * 确保即使在 26% 偏左构图与 ±10° 跨步扭肩下也绝不意外露出雕刻正面脸或胸前纽扣。
 */
const solveProfileShot = (p: ProfileShotParams): {
  golemPos: V3;
  golemYaw: number;
  walkDir: readonly [number, number];
  cam: Cam;
} => {
  const az = (p.azDeg * Math.PI) / 180;
  const fx = Math.sin(az);
  const fy = Math.cos(az);
  // 画面右向 = 视线水平前向 × 上(+Z)
  const rx = fy;
  const ry = -fx;

  const gx = p.anchor[0] + rx * p.walkDist;
  const gy = p.anchor[1] + ry * p.walkDist;
  const golemPos = onGround(gx, gy, p.dzGolem);

  const halfTanX = 18 / p.lens;
  const xOff = (p.sxTarget - 0.5) * 2 * p.dist * halfTanX;
  const toCamX = -p.dist * fx - xOff * rx;
  const toCamY = -p.dist * fy - xOff * ry;

  const pos: V3 = [
    gx + toCamX + rx * p.whipShift,
    gy + toCamY + ry * p.whipShift,
    golemPos[2] + p.camDz,
  ];
  const pRad = (p.pitchDeg * Math.PI) / 180;
  const lookD = 20;
  const tgt: V3 = [
    pos[0] + fx * Math.cos(pRad) * lookD + rx * p.whipShift * 0.15,
    pos[1] + fy * Math.cos(pRad) * lookD + ry * p.whipShift * 0.15,
    pos[2] + Math.sin(pRad) * lookD,
  ];

  // 透视补偿角：主角越靠画面左侧，镜头越偏向其前侧，把主角略微转向背景侧保持纯正焦橙竖纹侧脸
  const frontAngleDeg = (Math.atan2(-xOff, p.dist) * 180) / Math.PI;
  const baseYawDeg = (Math.atan2(-rx, ry) * 180) / Math.PI;
  const golemYaw = baseYawDeg + frontAngleDeg + 14;

  return {
    golemPos,
    golemYaw,
    walkDir: [rx, ry],
    cam: { pos, tgt, lens: p.lens, roll: 0 },
  };
};

export const act1ShotAt = (sec: number): Act1ShotState => {
  const introWhip = bv1IntroWhipCut(sec, ACT1_INTRO_CUTS);
  const dropEntry = bv1Drop1Entry(sec, MUSIC.drop1Start);

  // 0.000 – 2.875s：景 1 纯净积雪高山（主角稳居画左 26%，干净侧脸 + 纯白雪坡与柔焦云杉林背景）
  if (sec < MUSIC.intro1) {
    const u = clamp(sec / MUSIC.intro1, 0, 1);
    const introSlide = sec < 0.3 ? Math.exp(-sec / 0.085) * 1.15 : 0;
    const openFlash = sec < 0.133 ? 1.0 : sec < 0.35 ? Math.exp(-(sec - 0.133) / 0.075) : 0;
    const solved = solveProfileShot({
      anchor: ANCHORS.act1Pure,
      walkDist: lerp(-0.55, 0.55, u) - introSlide,
      dzGolem: 0,
      sxTarget: 0.26,
      azDeg: -20,
      dist: 2.95,
      camDz: 1.38,
      pitchDeg: -4.0,
      lens: 25.5,
      whipShift: introWhip.whipOffset * 2.1,
    });
    return {
      id: 'cut1Pure',
      isStandOff: false,
      corruptionStage: 0,
      ...solved,
      subStart: 0,
      subDur: MUSIC.intro1,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: Math.max(openFlash, introWhip.whiteFlash),
      darken: 0,
      warmIgnite: false,
    };
  }

  // 2.875 – 5.470s：景 2 草雪恶脉 + 血肉鸡猪（主角稳居画左 37%，面朝满覆 Biomancy 恶性脉络的草雪缓升山坡）
  if (sec < MUSIC.intro2) {
    const u = clamp((sec - MUSIC.intro1) / (MUSIC.intro2 - MUSIC.intro1), 0, 1);
    const solved = solveProfileShot({
      // 选在开阔平缓、彻底避开高草丛与树顶悬空贴片的满脉草雪台地 [798.2, -542.8] 朝 -68° 微俯拍，满视野贴地暗红恶脉 + 血肉鸡猪柔焦层次
      anchor: [798.2, -542.8],
      walkDist: lerp(-0.45, 0.45, u),
      dzGolem: 0,
      sxTarget: 0.37,
      azDeg: -68,
      dist: 2.88,
      camDz: 1.54,
      pitchDeg: -5.8,
      lens: 25.5,
      whipShift: introWhip.whipOffset * 2.1,
    });
    return {
      id: 'cut2Vein',
      isStandOff: false,
      corruptionStage: 1,
      ...solved,
      subStart: MUSIC.intro1,
      subDur: MUSIC.intro2 - MUSIC.intro1,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: introWhip.whiteFlash,
      darken: 0,
      warmIgnite: false,
    };
  }

  // 5.470 – 8.070s：景 3 重度血肉坡 + 血肉牛羊（主角稳居画中偏左 44%，镜头位于下坡侧彻底杜绝右侧切地形穿帮）
  if (sec < MUSIC.intro3) {
    const u = clamp((sec - MUSIC.intro2) / (MUSIC.intro3 - MUSIC.intro2), 0, 1);
    const solved = solveProfileShot({
      // 沿 20+ 格连片 100% 实心 valleyFlesh 的缓升猩红山脊 [818.8, -560.5] 朝 166° 铺开，单格露雪隐藏于主角身后，四只牛羊左右清晰错开
      anchor: [818.8, -560.5],
      walkDist: lerp(-0.48, 0.48, u),
      dzGolem: 1.0,
      sxTarget: 0.44,
      azDeg: 166,
      dist: 2.98,
      camDz: 1.02,
      pitchDeg: 5.2,
      lens: 25.2,
      whipShift: introWhip.whipOffset * 2.1,
    });
    return {
      id: 'cut3Heavy',
      isStandOff: false,
      corruptionStage: 2,
      ...solved,
      subStart: MUSIC.intro2,
      subDur: MUSIC.intro3 - MUSIC.intro2,
      dropPhase0: 0,
      whipBlur: introWhip.whipBlur,
      flash: introWhip.whiteFlash,
      darken: 0,
      warmIgnite: false,
    };
  }

  // 8.070 – 10.010s：景 4 血肉荒原 + 远方三峰血肉巨山（主角推进至画右 61%，左侧与地平线完整压出暗红发光三峰巨岳）
  if (sec < MUSIC.drop1Start) {
    // 9.46s 起主角与背景彻底刹停（10f 屏息蓄力）
    const moveT = Math.min(sec, 9.46);
    const u = clamp((moveT - MUSIC.intro3) / (9.46 - MUSIC.intro3), 0, 1);
    const slowZoom = 1 + u * 0.05;
    const solved = solveProfileShot({
      // 立足 100% 实心血肉荒原高台 [809.5, -574.2] 朝 105° 大仰角取景：底景全血肉无白雪露边，三峰与骨齿巨口顶端留出天际呼吸感，主角稳居画右 61%！
      anchor: [809.5, -574.2],
      walkDist: lerp(-0.42, 0.42, u),
      dzGolem: 1.0,
      sxTarget: 0.61,
      azDeg: 105,
      dist: 2.98,
      camDz: 0.45,
      pitchDeg: 33.0,
      lens: 12.9 * slowZoom,
      // 反向甩镜：相机猛向左甩，令主角向画面右侧甩出！
      whipShift: -dropEntry.reverseWhip * 2.6,
    });
    return {
      id: 'cut4Wasteland',
      isStandOff: false,
      corruptionStage: 3,
      ...solved,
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
  const gx = DROP1_PLATEAU[0];
  const gy = DROP1_PLATEAU[1];
  const golemPos = onGround(gx, gy, 1.0);

  // Drop 1 Bar 1（10.010 – 12.600s，奇数段 60% + 40% 零帧回跳硬切！红眼血肉僵尸墙）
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
      golemYaw: -90,
      walkDir: [1, 0],
      cam: {
        // 退至 -2.92 完整收入主角八字双臂与纯白胸腹圣辉，平缓仰角精准容纳五排对称红眼僵尸头眼与天际留白！
        pos: [gx - 2.92, gy, golemPos[2] + 0.98],
        tgt: [gx + 6.0, gy, golemPos[2] + 2.48],
        lens: 20.2 * zoomMul,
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
    golemYaw: -90,
    walkDir: [1, 0],
    cam: {
      pos: [gx - (isSub2B ? 2.75 : 2.92), gy, golemPos[2] + (isSub2B ? 0.96 : 0.98)],
      tgt: [gx + 6.0, gy, golemPos[2] + (isSub2B ? 2.62 : 2.48)],
      lens: 19.2 * zoomMul2,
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
