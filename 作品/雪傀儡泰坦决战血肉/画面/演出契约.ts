// 四路并发重构共用的纯类型契约（零运行时依赖）：锁死实体、血肉技能、冰雪魔法与精简心形界面的接口，
// 确保 4 个隔离 worktree 并发开发、合回整合分支时零类型错位与零冲突。
import type { V3 } from '@engine/core/坐标.ts';

/** 活体血肉巨山 Boss 动态器官层（严密嵌合在真实 1×1×1 Biomancy 血肉山体上，绝不变形成低质方块人形！） */
export type LivingFleshMountainProps = {
  sec: number;
  /** 山体活化张开度（0=第二幕阴沉蛰伏呼吸，1=第三、四幕巨口裂开、崖壁巨触臂与巨舌狂舞！） */
  awakeProgress: number;
  /** 山腹本源温床紫核过载强度（0~3） */
  coreOverload: number;
  /** 护核骨齿瓣受创碎裂进度（0=完整护核，1=第四幕被凝雪巨拳砸碎露出紫核！） */
  mawDamage?: number;
  /** 8 条崖壁血肉筋腱巨触臂挥击/压迫强度（0~1） */
  tentacleSweep?: number;
  /** 无限再生紫光脉冲强度（0~1） */
  regenPulse?: number;
  /** 第四幕终战雪山活埋进度（0~1，随雪埋收束冻结） */
  burialProgress?: number;
  /** 受击震颤红闪（0~1） */
  hurt?: number;
};

/** 精简界面演出：严禁任何擅自添加的字幕或 Boss 血条！仅保留还原原片名场面的原版像素红/黄心。 */
export type MinimalHeartsHudProps = {
  sec: number;
  /** 悬浮在雪傀儡头顶的像素红心（2 颗满心 / 濒死抖动半颗心） */
  floatingHearts?: {
    xPct: number;
    yPct: number;
    mode: 'twoFull' | 'halfCritical';
  } | null;
  /** 吃下怡人花与阴郁果后的满屏红心与金黄吸收心暴涨/碎裂 */
  malgrumHearts?: {
    redCount: number;
    goldCount: number;
    opacity: number;
    shattering?: boolean;
  } | null;
};

/** 血肉巨墙 / 活体血肉巨浪推进（沿 +X/-X 轴贴合真实地形起伏推进！） */
export type LivingFleshWallProps = {
  startX: number;
  endX: number;
  centerY: number;
  progress: number;
  sec: number;
  width?: number;
  height?: number;
};

/** 山崖裂隙喷出的多节 Biomancy 血肉巨舌与骨刺阵 */
export type MountainTongueAndSpikesProps = {
  origin: V3;
  target: V3;
  progress: number;
  sec: number;
};

/** Biomancy 暗橄榄绿强酸胃液洪流（可被雪龙卷实时冻结为冰青结晶碎块） */
export type GastricAcidDelugeProps = {
  from: V3;
  to: V3;
  sec: number;
  strength: number;
  frozenRatio: number;
};

/** 吞星超载·深紫等离子螺旋吐息 */
export type NetherStarBeamProps = {
  from: V3;
  to: V3;
  sec: number;
  intensity: number;
  chargeU?: number;
};

/** 血肉过载吞噬反扑（18 条筋腱巨触手 + 紫核星爆冲击波） */
export type MalignantCounterProps = {
  center: V3;
  target: V3;
  progress: number;
  sec: number;
};

/** 永冬暴风雪领域 */
export type BlizzardDomainProps = {
  simSec: number;
  intensity: number;
  center: V3;
  stormSky?: boolean;
  skyCollapse?: number;
  avoidCam?: V3;
  lightningTimes?: readonly number[];
};

/** 暴雪塑军：强化雪傀儡团 */
export type BlizzardGolemLegionProps = {
  originX: number;
  centerY: number;
  localSec: number;
  facingYaw?: number;
};

/** 巨型体素雪球连珠炮 */
export type TitanSnowballBarrageProps = {
  from: V3;
  to: V3;
  localSec: number;
  count?: number;
};

/** 覆世雪崩巨浪（沿 +X 轴贴地翻卷撞碎血肉墙） */
export type AvalancheTideProps = {
  startX: number;
  endX: number;
  centerY: number;
  progress: number;
  sec: number;
  width?: number;
  height?: number;
};

/** 百格体素雪龙卷 */
export type BlizzardVortexProps = {
  center: V3;
  sec: number;
  strength: number;
  radius?: number;
  height?: number;
  avoidCam?: V3;
};

/** 凝雪巨拳·霜脊钉岳 360° 放射锯齿冰脊 */
export type PermafrostSlamSpikesProps = {
  center: V3;
  progress: number;
  sec: number;
  scale?: number;
};

/** 漫画分镜留白 · 镜 A：雪傀儡泰坦周身环绕悬浮的巨型体素冰锥阵列 */
export type GlacialIceSpearHaloProps = {
  /** 泰坦胸腹中心（场景坐标） */
  center: V3;
  /** 瞄准方向目标点（例如血肉巨山核心） */
  aimAt: V3;
  /** 段内时间（秒，用于驱动冰锥悬浮微颤与霜环流光） */
  sec: number;
  /** 显影强度 0~1 */
  strength?: number;
};

/** 漫画分镜留白 · 镜 B：血肉巨山 Boss 浑身扎满的巨型冰锥（硬切直接呈现贯岳结果，零拖沓飞行过程） */
export type ImpaledBossIceSpearsProps = {
  /** 段内时间（秒） */
  sec: number;
  /** 本镜刚切入瞬间的本地时间（秒，用于驱动初刺冰爆火花与震颤；0~0.5s 爆裂最猛，之后保留扎穿冻霜） */
  impactAgeSec: number;
  /** 冰锥显现强度 0~1 */
  strength?: number;
};
