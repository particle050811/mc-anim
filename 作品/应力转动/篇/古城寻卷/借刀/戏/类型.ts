// 古城借刀各段戏的形状：每段一个 Beat，按段内秒给人、怪、投射物的状态，镜头，打中、碎方块、尖啸、羊毛、开箱这些事件。纯类型 + 两个小工具。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { Mouth } from '@库/角色/口型.ts';
import type { BlockPos } from '../../../../地点/古城4x/布局/换算.ts';
import type { SegKey } from '../时钟.ts';
import type { BladeAim } from '../动作/姿势库.ts';
import { actionToWallSec, hitStop } from '@库/特效/震屏.ts';
import type { KnockbackPath } from '@库/特效/受击位移.ts';
import type { EnvTier, WallCrack } from '@库/特效/环境交互计划.ts';
import type { PressedImpact } from '@库/特效/受压方块计划.ts';
import type { BreakScaleMode, BreakTrailOptions, MountainBreakPreset, RimTiltOptions } from '@库/特效/方块崩碎预设.ts';
import type { BoostShockRingSpec, SpeedDashSpec, SpeedStyle } from '@库/特效/高速观感计划.ts';
import type { CutShell, HomingPath } from '@库/特效/追踪弹道.ts';
import type { WardenLayer } from '@库/生物/监守者骨架.ts';
import type { WardenVanillaGain } from '@库/生物/监守者动作.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Puff } from '@库/特效/烟尘计划.ts';
import type { ShieldHit } from '@库/特效/护盾裂纹.ts';
import type { SheathTiming } from '@库/物品/拔刀剑收刀时刻.ts';
import type { WindArrowOptions } from '@库/特效/风矢计划.ts';

export type { BlockPos };
export type HandItem = 'mace' | 'tome' | 'warp' | 'wool';

export type LiYingState = {
  pose: FigurePose;
  blade: BladeAim;
  /** 刀连鞘整把握在右手（连鞘横抽）：方向照 blade 的 angle、side，腰上不挂鞘 */
  saya?: boolean;
  /** 精确收刀约束（纯数据时刻表，画面层交给 库/物品/拔刀剑收刀.ts 的 sheathConstraint 求值，避免戏引 three） */
  sheathing?: SheathTiming;
  /** 刀没出鞘时右手拿的 */
  handR?: HandItem;
  handL?: HandItem;
  /** 左手拿的东西缩放（默认 1）：古卷收进怀里那几帧缩没（现在只有古卷认） */
  handLScale?: number;
  /** 重锤在手里的方向（骨架.tsx bladeInHand 的身体坐标角：0 上、90 后、180 下、270 前）；不给 = 顺着前臂往外伸（姿势库 maceAngleOf） */
  maceAngle?: number;
  hidden?: boolean;
  /** 画冲刺残影：true 照旧 3 槽；'highSpeed' 启用 5 槽爆发高速残影档 */
  afterimage?: boolean | 'highSpeed';
  /** 刀光拖尾的窗口（段内秒，给了就在这段时间里画） */
  trail?: readonly { start: number; end: number }[];
  /** 没说台词时的嘴（呼气这类）；说台词时口型优先 */
  mouth?: Mouth;
};
export type HuangPanState = { pose: FigurePose; /** 拉弓到几成（0～1，没给或 0 = 没拉；画面按 库/物品/弓.tsx 的 bowTextureFor 换贴图） */ bowPull?: number; hidden?: boolean; hurt?: boolean; afterimage?: boolean | 'highSpeed' };
export type LiuState = { pose: FigurePose; hidden?: boolean; hurt?: boolean; afterimage?: boolean | 'highSpeed'; staffSide?: number };
export type WardenAnims = { 钻出?: number; 吼叫?: number; 嗅?: number; 攻击?: number; 音爆?: number; 挖地?: number };
export type WardenState = {
  p: V3;
  yaw: number; // 实体朝向（度，同 监守者.tsx 的 entityYaw）
  sec: number; // 游戏秒（待机晃动、心跳）
  anims: WardenAnims;
  walkCycle?: { legPhase: number; amplitude: number };
  headYaw?: number;
  headPitch?: number;
  tendril?: number;
  hurt?: number;
  /** 往前栽（扑、冲撞），度 */
  lean?: number;
  heartbeatTicks?: number;
  hidden?: boolean;
  /** 叠在原版动画上的姿势层（库/生物/监守者招式.ts 那些新动作给的）、原版动画放大几倍；动作帧用 监守者帧.ts 的 wardenStateOf 换过来 */
  layer?: WardenLayer;
  animGain?: WardenVanillaGain;
};
/** yaw 是实体朝向（同 监守者.tsx 的 entityYaw，= 面朝的 yaw + 180：恼鬼模型面朝 −Y） */
export type VexState = { p: V3; yaw: number; charging: boolean; secSinceDeath?: number; hurt?: number; headPitch?: number };
export type ArrowState = { p: V3; dir: V3; spin?: number };
export type MortarState = { at: V3; vel: V3 };
export type ShieldState = { at: V3; dir: V3; sec: number; fade: number };

/** 一个镜头：段内 [t0, t1) 秒，机位是段内秒的函数；debrisCap：这一镜里碎块在画面上超过画高几成就缩没（库/特效/方块崩碎.tsx 的 DebrisScreenCap），不给不管 */
export type ShotDef = { name: string; t0: number; t1: number; cam: (t: number) => Cam; debrisCap?: number };

/** 打中：接触点、强度（轻 0.3～0.7、中 0.8～1.4、重 1.5～2.4、终结 ≥ 2.5，档见 打击.ts）、冲击方向（震屏往哪边推）；种类给声音和打中的样子挑（库/特效/打中计划.ts、交锋.ts）。
 *  slash 刀砍、kick/punch 拳脚（打在监守者身上自动换幽匿青）、parry 刀磕箭、clash 刀对爪/拳（两边硬碰）、cleave 刀劈炮弹、impale 箭扎进监守者、
 *  shield 打护盾一下（要裂要碎记 shieldHits，别再记成这个）、wall/land/hammer 砸地撞墙、explosion 爆炸、boom 音爆打到 */
export type HitKind = 'parry' | 'slash' | 'kick' | 'punch' | 'clash' | 'cleave' | 'impale' | 'shield' | 'wall' | 'explosion' | 'hammer' | 'boom' | 'land';
export type HitEvent = {
  t: number;
  at: V3;
  kind: HitKind;
  strength: number;
  dir?: V3;
  /** parry：刀根、刀尖（场景坐标）和箭飞来的速度（格/秒）都给了，火花沿刀刃一溜、箭打着转弹飞（弹飞的箭画面画，戏里的 arrows 画到接触那一刻为止）；deflect 弹飞的方向，不给按刀面反射 */
  blade?: { root: V3; tip: V3 };
  arrowVel?: V3;
  deflect?: V3;
  /** clash：两边推开的方向（A 往 push，B 往反方向；推开的位移戏里自己做，可用 交锋.ts 的 clashPushAt），不给用 dir */
  push?: V3;
  /** cleave：刀扫过去的方向（不给用 dir）、切面法线（不给取扫向和竖直的叉乘） */
  sweep?: V3;
  cutNormal?: V3;
  /** parry：这一下招架闪光的大小倍数（默认 1 = 夜幕原版半边长 1.85） */
  parryScale?: number;
  /** 配声不照种类走（画法照种类）：quake 地底震（库/音效/打击音效.ts 的 groundQuake；画是落地那份，声音没有人落地的重摔） */
  sound?: 'quake';
  /** 只管这一下的打中画法（打击.ts 走 planHitBurst 的那几种认，不给照档、照种类）：反色帧序列（一帧一个）、屏幕裂纹留几秒、暗红碎块 */
  look?: {
    invertFrames?: readonly ('invert' | 'threshold')[];
    cracksSec?: number;
    debris?: boolean;
    /** 这一下的灯：亮度倍数、照多远、褪多快（同 打中计划.ts）；parry 也认，explosion 只认亮度倍数（爆炸计划.ts 的 light） */
    light?: { scale?: number; distance?: number; decaySec?: number };
    /** 闪光整组大小倍数（同 打中计划.ts）；不给照种类：落地、撞墙、砸地 0.4（打击.ts 的 IMPACT_FLASH，灯也压一半），别的 1 */
    flash?: number;
    /** 火星数量倍数（同 打中计划.ts 的 sparkScale，0 = 不出火星），默认 1 */
    sparkScale?: number;
    /** explosion：false 不出尘柱、黑烟、尘浪（半空里炸在身上的，爆炸计划.ts 的 smoke） */
    smoke?: boolean;
    /** explosion：爆炸威力（爆炸计划.ts 的 size，原版 TNT 4、苦力怕 3；不给按强度 × 1.4、夹在 2～6）。只改火、烟、火星、扭曲、震屏的大小，炸坑照强度算的不变 */
    size?: number;
    /** explosion：拖金色亮线的碎渣有几成（爆炸计划.ts 的 trails，默认 1） */
    trails?: number;
    /** explosion：余烬和发光小点留几成（0～1，爆炸计划.ts 的 embers），默认 1 */
    embers?: number;
    /** explosion：爆山级档位（'mountain' 放大炸坑到 4.5～6.8 格、成片飞石、坑沿压斜方块与大碎块金色亮线；默认 'normal' 兼容旧段） */
    tier?: 'normal' | 'mountain';
    /** explosion：显式覆写炸坑半径（格），覆盖默认按 size 算的半径 */
    crater?: number;
    /** explosion：爆山级炸坑竖直压扁系数（默认 0.65，防止挖穿底板） */
    verticalScale?: number;
    /** explosion：坑沿压斜翘起方块配置（传 false 关闭） */
    rimTilt?: RimTiltOptions | boolean;
    /** explosion：火箭跳起爆定向气爆推冲环（自动叠加定向气环、推进火流、动态光与双层冲击扭曲） */
    rocketBoost?: { dir: V3; radius?: number; rings?: number; intensity?: number; style?: SpeedStyle };
    /** boom：冲击环跑多大（格）、亮边多亮（0～1，冲击扭曲状态.ts 的 rim；不给照原样只有扭曲、看不见环） */
    /** sphereSec、sphereFrac、ringSec 同 冲击扭曲状态.ts 的 Shock（折射球停几秒、球占环多大、环跑开用几秒），不给照默认；sphereSec 0 = 不停球、一出来就是往外推的环 */
    ring?: { radius?: number; rim?: number; sphereSec?: number; sphereFrac?: number; ringSec?: number };
    /** 走 planHitBurst 的那几种：扭曲整组（折射、色散、径向模糊、亮边）的强度倍数，默认 1。主体正从打中点冲出来的那一下给小一点，别整个罩在透镜里 */
    shock?: number;
  };
};
/** 打击停顿：动作秒 t（打中那一刻）起，人和镜头定住 hold 秒（画面秒），震屏、粒子、扭曲照走。
 *  rate 是这 hold 秒里动作走多快：不给 = 0 定住；大于 1 = 快放（6-拆恼鬼「咬上去」，用户 12-05 嫌那一秒纯跑步乏味） */
export type HitStop = { t: number; hold: number; rate?: number };
/** 碎方块事件（交给方块崩碎的计划）：t 段内动作秒，坐标同别处一样是场景坐标（G4 换算） */
/** maxDebris 照传给方块崩碎（最多几块整块飞）。不给原版烟（方块崩碎的 smoke）：原版只有爆炸冒 explosion、poof，人、怪撞碎踩碎方块只掉碎屑；
 *  爆炸另记成 kind: 'explosion' 的打中，烟走打中那条线。放大的原版烟一颗大半格，机位一近就是白底透黑窟窿的像素团压在人身上（7-撤 撞拱墙、6-破墙追击 飞扑） */
type BreakLook = {
  /** 一键套用爆山级预设档位（mortarBig / wallBreach / wardenSlam / sonicTrench），其余显式字段可覆盖预设 */
  preset?: MountainBreakPreset;
  /** 碎块多尺度模式（'mountain' 产出连体巨石与大块飞石） */
  scaleMode?: BreakScaleMode;
  /** 球形炸坑竖直压扁系数（默认 1） */
  verticalScale?: number;
  /** 边缘锯齿缺口增强（格） */
  ragged?: number;
  /** 球形炸坑碎块速度封顶（格/秒） */
  maxSpeed?: number;
  /** 坑沿/洞口受压倾斜翘起方块（永久跨段留存） */
  rimTilt?: RimTiltOptions | boolean;
  /** 碎渣/大碎块亮线（includeDebris: true 时重击大碎块留亮线） */
  trails?: BreakTrailOptions;
  maxDebris?: number;
  /** 小碎渣几块、碎块初速度（格/秒）、大碎块落地多快再碎成渣、原版破坏粒子最多几颗，同 库/特效/方块崩碎计划.ts 的 chips、push、spread、lift、shatter、maxParticles；
   *  不给照各形状默认。碎渣、破坏粒子糊住主体的那一下给小一点（7-碎盾 肩撞断墙、撞断亭子柱子） */
  chips?: number;
  fling?: { push?: number; spread?: number; lift?: number };
  shatter?: number;
  particles?: number;
  /** 边缘按格抖几格（同 库/特效/方块崩碎计划.ts 的 jitter；不给照形状默认，胶囊 0.5）：窄沟抖大了中间也会漏格，一截一截的 */
  jitter?: number;
  /** 烟尘团多少（倍数，同 库/特效/方块崩碎计划.ts 的 dust；不给 = 1）：球的尘是坑里往上冒的一股，尘另配的给 0 */
  dust?: number;
};
/** 羊毛碎法：from 从哪一点往外崩（场景坐标，撞上来、拱上来的那一边；不给取这一刻的爆炸、再没有取这几格的中心），
 *  碎块初速度（格/秒，沿冲击方向推、往外散、往上抬）、尘多少（倍数），同 库/特效/方块崩碎计划.ts 的同名项；
 *  particles 原版破坏粒子最多几颗（同 maxParticles，不给照球的默认，一格 64 颗）：朝镜头的平方片，往四面随机飞、不随 from 走，也不按离镜头近淡掉，机位离得近就给小 */
export type WoolBreakLook = { from?: V3; push?: number; spread?: number; lift?: number; dust?: number; particles?: number };
export type BreakDef = BreakLook &
  (
    | { t: number; kind: 'sphere'; center: V3; radius: number; push?: V3; seed: number }
    | { t: number; kind: 'capsule'; from: V3; to: V3; t1: number; radius: number; height?: number; push?: V3; seed: number }
    | { t: number; kind: 'cone'; apex: V3; to: V3; r0: number; r1: number; t1: number; seed: number }
  );
/** 感测体收到振动亮起（叫不叫尖啸看 8 格内有没有尖啸体，另记 ShriekDef）：t = 感测体亮的那一刻，振动从 source（场景坐标）按 floor(距离) 刻飞过来 */
export type PulseDef = { t: number; sensor: BlockPos; source: V3 };
/** 音爆：t 蓄力开始（动作秒，监守者的 音爆 动作从这一刻播）、fire 出手（默认 +1.7 = 原版第 34 刻）、origin 出手时胸口（场景坐标，定线的方向）、target 打到的点；
 *  cut：被打断的那一刻（动作秒），蓄力的光、往里收的环到这一刻全收掉，不出手。overshoot、trench、chargeRadius、tier 照传给 库/特效/监守者音爆过程计划.ts */
export type BoomDef = { t: number; fire?: number; origin: V3; target: V3; cut?: number; seed: number; overshoot?: number; trench?: false | { r0?: number; r1?: number; from?: number }; chargeRadius?: number; tier?: 'normal' | 'mountain' };
/** 用传送石（Waystones）：t 开始按住（动作秒），按满 32 刻传走（人从那一刻起画 hidden）；feet 脚底、look 视线方向（场景坐标）。
 *  按住时手边、身边的粒子，传走那一刻脚下那一格的 128 个 portal，照 库/物品/传送石.tsx；useParticles 按住时的粒子出哪些（'all' 默认、'hand' 只留手边那几颗、'none' 都不出） */
export type WarpDef = { t: number; feet: V3; look: V3; seed: number; useParticles?: 'all' | 'hand' | 'none' };
/** 戏自己配的光和尘（特效计划里没有的那几样：传送石的紫光、滑退两脚的火光、给脸补的光、慢慢散的烟）。时刻都是故事秒（打击停顿里照走）；
 *  glows 加色光片（光片.tsx）、bloom 只进泛光那层（泛光光片.tsx）、lights 照亮周围（并进画布的 FxLightPool）、puffs 受光的烟尘团（烟尘团.tsx） */
export type ScreenFx = { glows?: readonly GlowItem[]; bloom?: readonly GlowItem[]; lights?: readonly FxLight[]; puffs?: readonly Puff[] };
/** 尖啸：尖啸体方块；warning = 这是第几声警告（满 4 声叫出监守者） */
/** ringScale、ringRise：声波环放大、升高放大几倍（只这一声，默认 1 = 原版）；ringGlow：环发光（加色、不进色调映射，亮度倍数；不给 = 原版半透明） */
export type ShriekDef = { t: number; shrieker: BlockPos; warning: number; ringScale?: number; ringRise?: number; ringGlow?: number };
/** 黄叛弓前的鼓风机（弓前风扇.tsx 画成风矢）：箭尖、风向；开始转、不再出风的时刻是故事秒（跨段接着转，种子同一个；放箭 = windStop 前 0.25 秒）。
 *  hitAt 给了才画箭飞那一截（螺旋风痕、尾迹、风套；箭半路被刀弹开，按直线画会穿过去）；arrowSpeed 格/秒，默认 300；groundZ 给了时贴地飞一路溅火花扬尘。
 *  visibility 只管鼓风机本体，箭飞那一截不乘（放箭后风扇收掉，尾迹照画到打中）；sparkSpan、dustSpan 见 弓前风扇.tsx 的 BowWindFan */
export type BowFanSpec = { tip: V3; dir: V3; spinStart: number; windStop: number; seed: number; visibility: number; hitAt?: V3; arrowSpeed?: number; groundZ?: number; sparkSpan?: readonly [number, number]; dustSpan?: readonly [number, number];
  /** 沿路掀灰的面（往下、往上各找几格）、贴地火花的量、随镜头取的光片近淡、尾迹远看层亮度、螺旋风痕亮度：见 弓前风扇.tsx 的 BowWindFan（都可不给） */
  scanSurfaces?: { below: number; above: number }; sparkScale?: number; nearFade?: readonly [number, number]; farTrail?: number; spiral?: number;
  /** 远看光晕、起转快慢、化出来散掉、大吸气、蓄力：同 BowWindFan（都可不给，不给照旧） */
  beacon?: number; spinUpSec?: number; materialize?: boolean; gather?: WindArrowOptions['gather']; charge?: WindArrowOptions['charge'] };
/** 打在护盾上的一下（库/特效/护盾裂纹.ts）：裂纹从打中点往外爬，第二刀或拳 ≥ 2.2 整面碎成发光碎片（shatter 硬定这一下碎；look、shards 只管这一下的画法、碎片，见那边）。
 *  护盾的位置朝向取这段 shield(第一下的 t)；碎了以后护盾不再画。这几下不再记成 HitEvent（打中的闪光、火星、灯由护盾计划给） */
export type ShieldHitDef = { t: number; at: V3; kind: 'blade' | 'fist'; dir: V3; strength: number; shatter?: boolean } & Pick<ShieldHit, 'look' | 'shards'>;
/** 一轮追踪迫击炮（库/特效/追踪弹道.ts 的 homingVolley / flyHoming 算好的弹道，劈开的给 cutShell）：时刻是段内动作秒，炮弹按动作秒飞。
 *  炸开那一下戏里另记成 kind: 'explosion' 的打中（homingMortarBlasts 给位置、时刻），爆炸的火光、烟、碎块走打中那条线（按故事秒，打击停顿里照炸） */
export type HomingVolleyDef = { paths: readonly HomingPath[]; cuts?: readonly (CutShell | undefined)[] };
/** 挨打飞出去的一路（库/特效/受击位移.ts 的 knockbackPath，时刻是段内动作秒）：画面按它画落地滑行的火星、扬尘、地上的擦痕；人在哪由戏自己按 path.at 摆 */
/** sparksPerMeter、sparkWidth、sparkIntensity：只这一路的火星每米几颗（默认 26）、亮线半宽（默认 0.011 格）、亮度倍数（默认 1） */
export type KnockbackDef = { path: KnockbackPath; seed: number; sparksPerMeter?: number; sparkWidth?: number; sparkIntensity?: number };
/** 环境交互（库/特效/环境交互计划.ts）：碎格的坑、洞、飞溅并进全场那份崩碎计划，烟尘、裂纹贴花、扭曲、震屏画面接（环境.ts）。时刻是段内动作秒（steps 每一步各给），坐标场景坐标。
 *  landing 重落地（strength 1 ≈ 几格高跳下来、2 ≈ 十几格砸下来；crater 再炸掉脚下一两格）；steps 疾跑踩地（每一步脚底、跑的方向；strong 强者每步压个带细裂纹的浅坑）；
 *  wall 撞墙（身体碰到墙那一点、墙面朝外的法线、身体速度；penetrate 撞穿，depth 墙厚）；smash 拳、锤砸地。爆炸、音爆自带坑和沟（打击.ts、音爆.ts），别再记 */
export type EnvDef =
  | { kind: 'landing'; t: number; at: V3; strength?: number; crater?: boolean; tier?: EnvTier; /** false 时不出 2D 黑条纹裂纹贴花（改由 pressedBlocks 用 MC 风格受压方块与原版裂纹表现） */ cracks?: boolean; seed: number }
  | { kind: 'steps'; t: number; steps: readonly { t: number; at: V3; dir: V3 }[]; strong?: boolean; /** 谁踩的：监守者配原版 warden.step（它的 walkCycle 已经自动出脚步声的就别再记），人配深板岩砖脚步 */ by?: '监守者' | '人'; seed: number }
  | { kind: 'wall'; t: number; at: V3; normal: V3; velocity: V3; width?: number; height?: number; penetrate?: boolean; depth?: number; crater?: boolean; tier?: EnvTier; cracks?: boolean; seed: number; /** 裂纹只画在 clip 给 true 的地方（墙到头、整截撞碎了就停，同 库/特效/环境交互计划.ts） */ clip?: (p: V3) => boolean;
      /** 洞口裂纹的缝宽、热光几秒褪完、最远到哪、几条、浅边多不透明（同 库/特效/环境交互计划.ts 的 wallImpact crack，不给照库默认） */ crack?: WallCrack }
  | { kind: 'smash'; t: number; at: V3; radius?: number; strength?: number; tier?: EnvTier; cracks?: boolean; seed: number }
  /** 气浪贴地往外推（吼声、音爆擦地）：at 地面上那一点、dir 往哪推（水平）；只扬尘、吹起碎渣，不碎方块、不留裂纹，不配声音（声音跟着吼、音爆走） */
  | { kind: 'gust'; t: number; at: V3; dir: V3; strength?: number; seed: number };
/** 受压倾斜方块与原版挖掘裂纹事件（段内动作秒 t，画面转成故事秒交给 库/特效/受压方块.tsx） */
export type PressedBlockDef = Omit<PressedImpact, 'sec'> & { t: number };
/** 段内动作秒的起爆定向推冲气环（画面自动换故事秒并挂入动态光与扭曲） */
export type BoostRingDef = Omit<BoostShockRingSpec, 'sec'> & { t: number };
/** 台词开口（段内秒） */
export type LineCue = { id: string; t: number; who: '李樱' | '黄叛' | '刘心忠' };
/** 画面上的字：古卷提示、Jade 血条、伤害数字 */
export type HudState = {
  tomeTip?: { text: string; visibility: number };
  /** Jade 看监守者的信息框（屏幕顶边正中）：引线从 anchor（场景坐标，一般是胸口）连上去，line 是引线长出来的进度 0～1 */
  jade?: { hp: number; maxHp: number; visibility: number; anchor: V3; line: number };
};

export type Beat = {
  key: SegKey;
  liYing: (t: number) => LiYingState;
  huangPan: (t: number) => HuangPanState;
  liuXinzhong: (t: number) => LiuState;
  warden?: (t: number) => WardenState;
  vexes?: (t: number) => VexState[];
  arrows?: (t: number) => ArrowState[];
  mortars?: (t: number) => MortarState[];
  shield?: (t: number) => ShieldState | undefined;
  shieldHits?: readonly ShieldHitDef[];
  homingMortars?: readonly HomingVolleyDef[];
  knockbacks?: readonly KnockbackDef[];
  /** 跑着起跳（跑跳轨的 leap）：跑姿 ground 本来就是 0，声音.ts 抽姿势认不出起跳，戏自己记。t 动作秒、at 脚底、strength 0～1 走起跳声预设 */
  takeoffs?: readonly { t: number; at: V3; strength: number }[];
  env?: readonly EnvDef[];
  /** 受压倾斜方块与原版 destroy_stage 挖掘裂纹（MC 风格砸地裂开 + 压斜翘起） */
  pressedBlocks?: readonly PressedBlockDef[];
  /** 拔刀剑剑技（库/特效/拔刀剑剑技/剑技.ts）：斩击弧（arcFromPoints，刀尖三点用 刀位.ts 的 bladePoints 取）、迅冲斩、幻影剑、次元斩（李樱用乙）。
   *  各招的 sec 写段内动作秒，剑技.ts（借刀）换成故事秒画；碎方块、扭曲、灯画面都接了。刀气切墙要另一份崩碎计划，还没接 */
  swordArts?: readonly SwordArt[];
  shots: readonly ShotDef[];
  stops?: readonly HitStop[];
  hits?: readonly HitEvent[];
  breaks?: readonly BreakDef[];
  pulses?: readonly PulseDef[];
  shrieks?: readonly ShriekDef[];
  bowFans?: (t: number) => readonly BowFanSpec[];
  /** 这段里放下的羊毛（羊毛条目：[x, 站立面 y, z]） */
  wool?: readonly { t: number; cell: BlockPos }[];
  /** 这段里拆掉的羊毛（羊毛罩炸开、强者撞碎）。look 只管这一刻这几格的碎法（方块崩碎的 push、spread、lift、dust；不给照爆炸球的默认）：
   *  身子撞碎、地里拱飞的给小一点，碎块不朝镜头崩、尘不冒一大团（7-监守者钻出 拱飞那块） */
  woolGone?: readonly { t: number; cell: BlockPos; look?: WoolBreakLook }[];
  chests?: readonly { chestId: number; open: number; close?: number }[];
  lines?: readonly LineCue[];
  hud?: (t: number) => HudState;
  /** 生物死了：原版死后 1 秒（20 刻）在碰撞箱里冒 20 个 poof（at 脚底，宽高是碰撞箱） */
  deaths?: readonly { t: number; at: V3; width: number; height: number }[];
  booms?: readonly BoomDef[];
  warps?: readonly WarpDef[];
  /** 方块碎屑（监守者钻出、钻回地里时脚下冒的，库/特效/方块碎屑.tsx）：t 开始那一刻（动作秒）、at 脚底、冒多久；shade 颜色倍数（默认原版 0.6） */
  /** perTick：每刻放几颗（默认 15，原版钻出是 30） */
  crumbs?: readonly { t: number; at: V3; durationSec: number; shade?: number; perTick?: number }[];
  /** 伤害数字：t 段内秒、数、出现处（场景）、暴击 */
  damage?: readonly { t: number; amount: number; at: V3; crit?: boolean }[];
  /** 戏自己配的光和尘：故事秒 → 这一刻的光片、灯、烟尘（只在这一段里画） */
  fx?: (t: number) => ScreenFx;
  /** 超高速冲刺 / 火箭跳 / 击飞的 3D 破风锥、空间速度流线与动能缎带（段内动作秒，同角色轨） */
  speedDashes?: readonly SpeedDashSpec[];
  /** 起爆定向气爆推冲环（段内动作秒，画面换故事秒并自动接入动态光与冲击扭曲） */
  boostRings?: readonly BoostRingDef[];
};

// 停顿的换算用 库/特效/震屏.ts 那一份（它按墙上时间给停顿，这里按动作秒给，先换过去）
const wallStops = (stops: readonly HitStop[]) => {
  let lost = 0;
  return stops.map((s) => {
    const sec = s.t + lost;
    lost += (1 - (s.rate ?? 0)) * s.hold;
    return { sec, holdSec: s.hold, rate: s.rate };
  });
};
/** 画面秒 → 动作秒：停顿那几帧动作秒不走，之后接上。Beat 里的时刻（人、镜头、事件）都写动作秒，停顿也按动作秒给（打中那一刻） */
export const actionTime = (r: number, stops: readonly HitStop[] = []) => (stops.length ? hitStop(r, wallStops(stops)) : r);
/** 动作秒 → 画面秒（打中那一刻 = 停顿开始那一帧） */
export const screenTime = (a: number, stops: readonly HitStop[] = []) => (stops.length ? actionToWallSec(a, wallStops(stops)) : a);
/**
 * 镜头用的动作秒：停顿里人、特效照停，镜头不跟着死停——动作秒在前后 0.1 秒里取平均，停顿那几帧镜头放慢接着走，停完平滑接回。
 * 看片乙 12-05：镜头按停顿冻住的动作秒求值，快摇里「摇 → 死停 2～6 帧 → 再摇」，借刀四段量到 14 处一顿一抖。用哪一镜仍按动作秒（切点不动）
 */
export const cameraTime = (r: number, stops: readonly HitStop[] = []) => {
  if (!stops.length) return r;
  const N = 6, W = 0.1;
  let s = 0;
  for (let i = -N; i <= N; i++) s += actionTime(r + (W * i) / N, stops);
  return s / (2 * N + 1);
};
