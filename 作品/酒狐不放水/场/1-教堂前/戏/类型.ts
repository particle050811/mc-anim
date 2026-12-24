// 教堂前这一场按戏拆成几个文件（打戏一两镜一个，再是看穿、下单、接刀、蓄势、世界斩），一个文件管自己那几小节：谁在哪、什么姿势和表情、机位、法术、打中、特效、声音。
// 这里是它们共同的形状；拼起来在 ../全场.ts，段与段之间谁站在哪写死在 交接.ts。纯类型。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { SceneSoundDef } from '@engine/段/窗口段.ts';
import type { PerformanceBar } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { SpellOptions } from '@库/法术/演出/接口.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { HitBurstPlan } from '@库/特效/打中计划.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { Puff } from '@库/特效/烟尘计划.ts';
import type { Impact } from '@库/特效/震屏.ts';
import type { FoxHold, FoxWeapon, SheathSeat } from '../../../角色/酒狐.tsx';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import type { HerKey } from '../../../角色/亚波伦招式.ts';
import type { WingKey } from '../../../角色/亚波伦翅膀.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import type { FoxKey } from '../../../角色/酒狐姿势.ts';
import type { EarFlick } from '../../../角色/酒狐耳朵.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import type { CageBurn } from '../../../特效/炼狱火项.ts';
import type { CutPlane } from '../../../特效/切齐.tsx';
import type { CageMove } from '../../../特效/结界轨.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { Starburst } from '../../../特效/星芒项.ts';
import type { Whirl } from '../../../特效/旋风项.ts';
import type { PosAt } from '../轨.ts';

/** 一个镜头：从 from 起一直到下一镜 */
export type Shot = { name: string; from: number; cam: (t: number) => Cam };
/** 一发法术。sec 出手的时刻；track 目标跟着酒狐走；end 画到这一刻为止；loud 出不出声（一片连着放的隔几发响一声） */
export type Cast = { id: string; sec: number; target: V3; seed: number; options?: SpellOptions; end?: number; track?: boolean; loud?: boolean };
/** 一下打中：谁挨打；clash 兵器相碰、hurt 真砍中（闪红、掉血）、smoke 砍上去没伤着（灰白的烟顺着刀喷出去，一点金色都没有，特效/没伤.tsx）。at 是打在场景里哪一点，不给就按两个人站的地方估；dir 刀往哪边去，没伤的烟顺着它喷，不给就是从出手的人指向挨打的人 */
export type Blow = { t: number; who: 'her' | 'fox' | 'both'; kind: 'clash' | 'hurt' | 'smoke'; strength: number; at?: V3; dir?: V3; /** 火星、烟、震屏这一段自己另画，这里只要声音 */ plain?: boolean };
/** 打击停顿：到 sec 那一刻动作定住 hold 秒，再慢慢追回来（最多 5 倍停的那么久，或者到下一次停顿以前）。两次停顿离得太近、非得追过 1.4 倍速才赶得上的，载入时就报错 */
export type Stop = readonly [sec: number, hold: number];
/** 刀迹：哪只手、动作的钟几秒到几秒、什么颜色 */
export type Trail = { hand: 'R' | 'L'; from: number; to: number; color: string; weapon?: FoxWeapon };
/** 手里、腰上、头上带着什么。loneSheath 第二把刀还没抽出来，腰上只有右手那把的鞘；mask 头侧戴着狐狸面具；cut 整个人齐着这个面切掉过去的那半截、cutL 只切左手那把刀（进出裂缝用）；glow 刀刃多亮，不写是 1；slip 拇指把鞘里的刀顶出来几像素；sling 只有一把鞘时换个挂法 */
export type FoxGear = { hold: FoxHold; weapon: FoxWeapon; sheaths: boolean; loneSheath?: boolean; slip?: number; sling?: SheathSeat; mask?: boolean; cut?: CutPlane; cutL?: CutPlane; glow?: number };
export type Span = readonly [from: number, to: number];

// ── 幻影剑、瞬步 ──
/** 幻影剑这一刻的样子：at 护手那一点、dir 剑尖朝哪（场景坐标）、roll 绕剑身转几度 */
export type BladePose = { at: V3; dir: V3; roll?: number };
/** 从 from 起是什么样，管到下一条为止。free 自己给（悬着跟人跑、被拍飞打着转）；fly 直直飞出去，下一条的 from 就是扎上的时刻，不给 to 就飞到下一条开头的地方；stuck 扎在地上、柱子上（at 是剑尖扎进去的那一点）；wing 扎穿她一扇翅膀，跟着翅膀动；hand 攥在她左手里 */
export type BladeStage = { from: number } & ({ how: 'free'; pose: (t: number) => BladePose } | { how: 'fly'; to?: V3 | ((t: number) => V3) } | { how: 'stuck'; at: V3; dir: V3 } | { how: 'wing'; side: 'L' | 'R' } | { how: 'hand' });
/** 一把幻影剑，从 born 亮出来到 end 没了。跨几段的只在出手那一段写一条，后面的段不用再写；中途换别的段接着写的，前一条用 handover 收 */
export type Phantom = {
  id: string; born: number; stages: readonly BladeStage[];
  /** 人要顺着它闪过去了，先亮给观众看：每一下从这一刻亮起，人到的时候最亮 */
  glints?: readonly number[];
  end: number;
  /** 怎么没的：shatter 碎成光点（默认）、fade 淡掉、handover 交给下一段，这一刻直接不画也不出声 */
  gone?: 'shatter' | 'fade' | 'handover';
  /** 默认 1：整把约 1.9 格 */
  scale?: number;
  /** 不出声（一群里只让几把响） */
  quiet?: boolean;
};
/** 一次瞬步：out 那一刻人没了，in 那一刻人到，中间不画人；到的那一帧就摆在下一刀的预备里。走之前身上起的光、原地的残影、路上那道线、落点先亮、两头的星点和声音都照这一条自动画。人跳到哪由 fox.at 说（moveTrack 里那一点写 cut: true、t 等于 in），fox.cuts 不用另写 */
export type Blink = { out: number; in: number; /** 不画、不出声（例如第一次之外另有画法的） */ quiet?: boolean };
export type SceneSound = SceneSoundDef<never, never>;

export type FoxPart = {
  /** 脚底在哪（场景坐标） */
  at: PosAt;
  /** 关键姿态，时刻是动作的钟 */
  poses: readonly FoxKey[];
  faces?: readonly FaceKey[];
  gear: (t: number) => FoxGear;
  /** 直接出现在新位置的时刻（换场、瞬步） */
  cuts?: readonly number[];
  /** 这几段里不管跑多快脸都冲着看的那个人 */
  eyesOn?: readonly Span[];
  /** 看着谁，不给就看亚波伦 */
  lookAt?: PosAt;
  /** 自己定朝向（度，0 朝北、正 = 往左转），给了就不用上面两项 */
  yaw?: (t: number) => number;
  /** 在朝向、位置上再加的：原地转圈（度）、离地（格） */
  spin?: (a: number) => number;
  lift?: (a: number) => number;
  /** 惯性、提前量用几成（酒狐惯性.ts，照走位和姿势自动加的）：0 = 照编排原样，不写 = 1 */
  inertia?: (a: number) => number;
  /** 单只耳朵抽一下 */
  earFlicks?: readonly EarFlick[];
  trails?: readonly Trail[];
  /** 拖残影的几段和残影的颜色 */
  ghosts?: readonly { span: Span; tint: string }[];
};
export type HerPart = {
  at: PosAt;
  /** 悬停、施法、躲：共用演出系统的动作 */
  bars: readonly PerformanceBar[];
  /** 近身的招式，盖在上面；用完写一个 'free' 交还 */
  moves?: readonly HerKey[];
  /** 翅膀另外怎么动（猛扇、裹住自己、耷拉……），盖在招式自带的那副上面；用完写一个 'body' 交还 */
  wings?: readonly WingKey[];
  faces?: readonly HerFaceKey[];
  cuts?: readonly number[];
  /** 看着哪，不给就看酒狐（被翻到背后、没反应过来的时候用） */
  lookAt?: PosAt;
  /** 自己定朝向（度，0 朝北、正 = 往左转）：原地转身要一帧一帧排的时候用。这一刻给 undefined 就照 lookAt */
  yaw?: (t: number) => number | undefined;
  /** 0 = 一直盯着酒狐，1 = 懒得看她，朝 idleYaw 那边 */
  lazy?: (t: number) => number;
  /** 懒得看她时脸朝哪（度，0 朝北、正 = 往左转）；不给就朝西南慢慢晃 */
  idle?: (t: number) => number;
  /** 不画她的几段（瞬移走了） */
  gone?: readonly Span[];
};
export type Act = {
  name: string;
  /** 归这一段管的场内秒：[from, to) */
  from: number;
  to: number;
  fox: FoxPart;
  her: HerPart;
  shots: readonly Shot[];
  casts?: readonly Cast[];
  blows?: readonly Blow[];
  stops?: readonly Stop[];
  /** 她的血条：几时掉到几成 */
  health?: readonly (readonly [sec: number, to: number])[];
  /** 她的血条这一刻亮几成，不写就不画：真掉血前后才亮出来 */
  healthBar?: (t: number) => number;
  /** 全场再压暗几成（抽刀时冷光一亮，背景沉下去） */
  dim?: (t: number) => number;
  /** 刀上缠的电多强，不写就没有 */
  spark?: (t: number) => number;
  /** 幻影剑、瞬步：见上面两个类型 */
  phantoms?: readonly Phantom[];
  blinks?: readonly Blink[];
  bursts?: readonly HitBurstPlan[];
  shocks?: readonly Shock[];
  impacts?: readonly Impact[];
  arts?: readonly SwordArt[];
  puffs?: readonly Puff[];
  gusts?: readonly Gust[];
  /** 刮的风（格/秒，场景坐标）：头发、尾巴、花瓣都跟着；不给就是平常的微风 */
  wind?: (t: number) => V3;
  /** 全场定住的一小段：花瓣、烟、灰、法术、结界、流光、她的身子和翅膀全停，酒狐、镜头、剑技、她的脸照走。到 to 放开，半秒里赶回真的时刻，后面排的都不受影响。画法见 全场.ts 的 stillSec */
  freeze?: Span;
  /** 只吹酒狐头发、尾巴、袖子、裙子的风，不给就同 wind：贴着她身子卷的，或者停拍以后还把头发撑在半空的 */
  hairWind?: (t: number) => V3;
  starbursts?: readonly Starburst[];
  whirls?: readonly Whirl[];
  rocks?: readonly FireRock[];
  marks?: readonly GroundMark[];
  /** 柱子连着她的紫线这一刻亮几成，默认 1；近身镜头里压暗，免得横在两个人脸前 */
  links?: (t: number) => number;
  /** 立在地面上的黑曜石柱 */
  pillars?: readonly Pillar[];
  ribbons?: (t: number) => readonly Ribbon[];
  glows?: (t: number) => readonly GlowItem[];
  lights?: (t: number) => readonly FxLight[];
  /** 谁、几时、从哪闯进她那圈结界：从碰到的地方起火，火舌往他身上卷，弹出去以后还追着烧一小段 */
  burns?: readonly CageBurn[];
  /** 她的结界做什么：套在身上、收到杖尖、甩出去罩住人、灭、收紧、被切开，按时刻一条条写（见 特效/结界轨.ts 的 CageMove）。结界在哪、多大、多亮、转到哪全从这一串算。
   * 各段的接成一整串：上一段末尾什么样，下一段不写就一直那样，灭了以后要再写一条 wear 才有。线、火、红光、冲击、震屏、灰、花瓣、声音都自动跟着，不用另排；近景里线横在脸前就写一条 { act: 'dim' } 压暗 */
  cageMoves?: readonly CageMove[];
  sounds?: readonly SceneSound[];
};
