// 古城借刀两场的音效（场声音）：从各段戏的事件表（全场.ts）和逐刻抽样的状态换成场时间线上的声音。纯模块，场/*/时间线.ts 引。
// - 事件表：打中走 库/音效/打击音效.ts 的分层预设（远近按那一刻机位离打中点多远）；音爆走 sonicAttack（被打断的只放蓄力，截在打断那一刻）；
//   尖啸、监守者的地底回应（叫完 4.5 秒，一声比一声近）、感测体咔嗒、放羊毛、羊毛炸开、开关箱子、传送石照原版的声；
//   剑技照拔刀剑、夜幕 jar 里各招放的声；环境交互的落地、砸地、撞墙走打中那套分层预设，踩地每步一声脚步；追踪炮一轮一声施法、每发一声出膛。
// - 逐刻抽样（每刻 1/20 秒，跟着段的打击停顿换成动作秒）：监守者各动作开头（钻出、嗅、吼、攻击）、心跳（照原版按 heartbeatTicks 一下）、
//   走路的脚步、受伤、触须咔嗒、隔一阵的低吼；恼鬼召唤、冲锋、受伤、死；射箭（箭多一支）、出炮（炮多一发）、护盾出来；人起跳、落地（打中表里没记的）。
// 响度按积分响度（LUFS）手定：重 −11～−14（尖啸、吼、钻出）、中 −18～−22、轻 −24～−27（羊毛、心跳、脚步）；远近最多压 6 dB（48 格外不放，照原版听不见）。
// 环境只垫几声原版洞穴氛围（深暗之域没有别的环境声）。台词不在这里（各段 段.ts 的 说）。
import type { V3 } from '@engine/core/坐标.ts';
import type { BlockPos } from '../../../地点/古城4x/布局/换算.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import type { SceneSoundDef } from '@engine/段/窗口段.ts';
import { bladeHit, bladeHitHeavy, clashHit, groundQuake, jumpLanding, jumpTakeoff, kickHit, mortarBlast, parryHit, sonicAttack, sonicCharge, wallSmash, hammerSmash, shieldPunch, shieldShatter, type HitOptions } from '@库/音效/打击音效.ts';
import { cellMid, spots } from './地点.ts';
import { allBooms, allChests, allHits, allLines, allPulses, allShrieks, allWarps, allWool, allWoolGone, beats, storyOf, type Placed } from './戏/全场.ts';
import { actionTime, type Beat, type BowFanSpec, type HitEvent, type HitKind } from './戏/类型.ts';
import { sceneSpans, segmentAt, segmentPlan, segmentSpans, storyAt, type SceneKey, type SegKey } from './时钟.ts';
import { getAllSwordArtEvents, getAllSwordArts } from './剑技.ts';
import { fanShots, times as windArrowTimes } from './戏/03-风矢借道.ts';
import { times as chaseTimes } from './戏/04-破墙追击.ts';
import { chaseSounds, times as vexTimes } from './戏/05-拆恼鬼.ts';
import { times as mortarTimes } from './戏/06-迫击炮.ts';
import { times as emergeTimes } from './戏/08-监守者钻出.ts';
import { passPoint as borrowPass, times as borrowTimes } from './戏/09-借刀.ts';
import { times as shieldTimes } from './戏/10-碎盾.ts';
import { times as woolTimes } from './戏/11-趁乱取卷.ts';
import { LOOK_SHOT, times as strikeTimes } from './戏/12-交手.ts';
import { times as warpTimes } from './戏/13-传送脱身.ts';
import { times as retreatTimes } from './戏/14-撤.ts';
import { getAllBoomFx } from './音爆.ts';
import { halfStateAt } from '@库/特效/追踪弹道.ts';
import { shaftPebbles, times as fallTimes } from './戏/02-追兵落城.ts';

type Sfx = SceneSoundDef<never, never>;
/** 一个声：故事秒、资产、响度（LUFS，远近另算）、声源（场景坐标，给远近）、速率 */
type Cue = { story: number; asset: string; /** 积分响度目标（LUFS） */ lufs?: number; /** 给了就按采样峰值（dBFS）放：不到 0.4 秒、量不出积分响度的（羊毛放下、炸开那几声） */ peak?: number; at?: V3; rate?: number; label: string; tier: '重' | '中' | '脚步'; /** 人起跳：力度 0～1，走 jumpTakeoff 预设 */ takeoff?: number; /** 文件至少这么长（秒）：跨过场界的在下一场接着放 */ durSec?: number; /** 只放这么久（秒）、最后 fade 秒淡出：长文件只要开头那一下的 */ len?: number; fade?: number; /** 文件自有入点偏移（秒）：段内半截切入的动作跳过开头静默或蓄气 */ inSec?: number };

const TICK = 1 / 20;
const round3 = (x: number) => Math.round(x * 1000) / 1000;
const round1 = (x: number) => Math.round(x * 10) / 10;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---------- 那一刻的机位（同 画面.tsx 的 shotAt） ----------
const shotOf = (beat: Beat, a: number) => beat.shots.find((s) => a >= s.t0 && a < s.t1) ?? beat.shots[beat.shots.length - 1];
const camPosAt = (story: number): V3 => {
  const { key, local } = segmentAt(story);
  const beat = beats[key];
  const a = actionTime(local, beat.stops);
  return shotOf(beat, a).cam(a).pos as V3;
};
/** 离镜头多远：0～4 格不压，到 50 格压 6 dB */
const distanceDb = (d: number) => -6 * Math.min(1, Math.max(0, (d - 4) / 46));
// 按响度拉的单条声音，放出来的采样峰值按档封顶：段母版是 16 位 PCM，混音过 0 dBFS 就削波；箭中、吼、尖啸这类峰值高的短促声按响度拉会冲到 +4～+11 dBFS，
// 心跳这种低频闷响（峰值因数近 20 dB）拉到 −26 LUFS 峰值也有 −6 dBFS。重的封 −4，中的 −8，轻的 −15，叠在一起（加上台词）的整段峰值用离线预混量过，压在 −1 dBFS 以下
const PEAK_CEILING_DB: Record<Cue['tier'], number> = { 重: -4, 中: -8, 脚步: -15 };
// 两场的音效整体再小 3 dB（响度、峰值、封顶、打击预设一起）：打斗声叠得密，照 cue 表离线预混（单声道按浏览器的放法原样进左右声道）量出几段整段峰值过 0 dBFS；
// 台词还是 −18 LUFS，成片最后统一拉到 −16 LUFS，等于台词比打斗声相对响 3 dB
const SFX_TRIM_DB = -3;
const AUDIBLE = 48;
/** 原版关箱声开头 0.12 秒没声、0.4 秒才「咔哒」合上（chest.close 三个变体量过） */
const CHEST_CLUNK = 0.4;

// ---------- 变体：同一刻同一种声挑同一个 ----------
/** n 个变体里按时刻挑一个（1 起） */
const pickVariant = (n: number, story: number) => 1 + Math.floor(mulberry32(Math.round(story * 1000) + n * 7919)() * n);
const variant = (base: string, n: number, story: number) => `${base}.${pickVariant(n, story)}`;

// ---------- 事件表 ----------
const hitOpts = (h: Placed<HitEvent>, i: number): HitOptions => {
  const d = dist(camPosAt(h.story), h.at);
  return { strength: Math.min(1, Math.max(0.35, h.strength / 2.2)), distance: d < 10 ? 'near' : d < 28 ? 'mid' : 'far', prefix: `${h.kind}${i}@${round3(h.story)}`, seed: 1000 + i, gainDb: SFX_TRIM_DB };
};
/** 刀砍在监守者身上：打中点离它那根身子（脚底往上 2.9 格）不到 2.2 格 */
const onWarden = (h: Placed<HitEvent>) => {
  const w = beats[h.seg].warden?.(h.t);
  if (!w) return false;
  const z = Math.min(Math.max(h.at[2], w.p[2]), w.p[2] + 2.9);
  return dist(h.at, [w.p[0], w.p[1], z]) < 2.2;
};
/** 打中：预设在场秒 at 上；impale 是箭扎进监守者，放箭中声（监守者受伤声由抽样补）；parry 刀挡箭、clash 刀对弓对爪的兵器对磕；
 *  slash、cleave 刀砍（砍在监守者身上换砍大怪那套，三轮听音两遍都说连斩太薄） */
const hitSounds = (at: number, h: Placed<HitEvent>, i: number): Sfx[] => {
  const o = hitOpts(h, i);
  if (h.sound === 'quake') return groundQuake(at, o);
  switch (h.kind) {
    case 'parry':
      return parryHit(at, o);
    case 'clash':
      return clashHit(at, o);
    case 'slash':
    case 'cleave':
      // 砍监守者那几刀画面上是快刀（强度 1.2，按打中换成 0.55，低频压掉 5 dB）；切进巨兽身子的声按重一档，力度不低于 0.8
      return onWarden(h) ? bladeHitHeavy(at, { ...o, strength: Math.max(o.strength ?? 1, 0.8) }) : bladeHit(at, o);
    case 'kick':
    case 'punch':
      return kickHit(at, o);
    case 'shield':
      return shieldShatter(at, o);
    case 'wall':
      return wallSmash(at, o);
    case 'explosion':
      return mortarBlast(at, o);
    case 'hammer':
      return hammerSmash(at, o);
    case 'land':
      return jumpLanding(at, o);
    case 'impale':
    case 'boom':
      return [];
  }
};
const punchCues = (): Cue[] => allHits.filter((h) => h.kind === 'impale').map((h) => ({ story: h.story, asset: variant('音效/entity.arrow.hit', 4, h.story), lufs: -15, at: h.at, label: '箭中', tier: '重' }));

const chestCell: Record<number, BlockPos> = { [spots.barracks.chestId]: spots.barracks.chest, [spots.tomeChest.chestId]: spots.tomeChest.chest };
// 监守者的回应：能召唤的尖啸体叫完 90 刻（SculkShriekerBlockEntity.tryRespond，同黑暗压下来那一刻），还没满 4 声就在尖啸体附近放一声地底低吼
// （playWardenReplySound：第 1、2、3 声警告各配 nearby_close、closer、closest，音量 5、离尖啸体 ±10 格；这里放在尖啸体正下方 8 格，从地底传上来）
const REPLY_DELAY_SEC = 90 / 20;
const REPLY = [
  { base: '音效/entity.warden.nearby_close', n: 4 },
  { base: '音效/entity.warden.nearby_closer', n: 3 },
  { base: '音效/entity.warden.nearby_closest', n: 3 },
];
const replyCues = (): Cue[] =>
  allShrieks.flatMap((s): Cue[] => {
    const r = REPLY[s.warning - 1];
    if (!r) return [];
    const story = s.story + REPLY_DELAY_SEC;
    const at = cellMid(s.shrieker);
    return [{ story, asset: variant(r.base, r.n, story), lufs: -15, at: [at[0], at[1], at[2] - 8], label: '地底回应', tier: '重' }];
  });

// 拔刀剑剑技（照 jar 里各招放的声，剑技那一路读字节码核过）：斩击弧扫完 item.trident.throw（音高 0.625～0.725）；迅冲斩起步 item.armor.equip_iron，
// 到位补一声夜幕重挥空，斩痕炸开配原版暴击与重击声；幻影剑扎上 item.trident.hit、炸开 block.glass.break（音高 1.09～1.33）；
// 次元斩·甲按用户拍板走原版锁链金属撞击（block.chain.hit）主音配清脆合锷泛音，蓄势与 4 道「绝」斩击环及 3791 震退由 judgementCutACues 分层配齐
const pitchIn = (lo: number, hi: number, story: number) => round3(lo + (hi - lo) * mulberry32(Math.round(story * 1000) + 17)());
const numbered = (base: string, n: number, story: number) => `${base}_${pickVariant(n, story)}`;
const swordArtCues = (): Cue[] =>
  getAllSwordArtEvents().flatMap((e): Cue[] => {
    const s = e.sec;
    switch (e.what) {
      case '斩击弧扫完':
        return [{ story: s, asset: variant('音效/item.trident.throw', 2, s), lufs: -20, rate: pitchIn(0.625, 0.725, s), at: e.at, label: '刀光', tier: '中' }];
      case '迅冲斩起步':
        return [{ story: s, asset: variant('音效/item.armor.equip_iron', 6, s), lufs: -19, at: e.at, label: '迅冲斩起步', tier: '中' }];
      case '迅冲斩到位':
        return [{ story: s, asset: numbered('音效/efn.whoosh_heavy', 4, s), lufs: -16, at: e.at, label: '迅冲斩到位', tier: '重' }];
      case '斩痕炸开':
        return [{ story: s, asset: variant('音效/entity.player.attack.crit', 3, s), lufs: -21, rate: pitchIn(0.95, 1.15, s), at: e.at, label: '斩痕炸开', tier: '中' }];
      case '斩痕最后一处炸开':
        return [{ story: s, asset: variant('音效/entity.player.attack.strong', 6, s), lufs: -14, at: e.at, label: '斩痕炸完', tier: '重' }];
      case '幻影剑扎上':
        return [{ story: s, asset: variant('音效/item.trident.hit', 3, s), lufs: -20, rate: pitchIn(1.09, 1.33, s), at: e.at, label: '幻影剑扎上', tier: '中' }];
      case '幻影剑炸开':
        return [{ story: s, asset: variant('音效/block.glass.break', 3, s), lufs: -20, rate: pitchIn(1.09, 1.33, s), at: e.at, label: '幻影剑炸开', tier: '中' }];
      case '收刀咔·全部斩开':
        return [
          { story: s, asset: variant('音效/block.chain.hit', 6, s), lufs: -14, rate: 1.08, at: e.at, label: '收刀', tier: '重' },
          { story: s, asset: '音效/efn.yamato_in', lufs: -18, at: e.at, label: '次元斩合锷', tier: '中' },
        ];
      default:
        return [];
    }
  });

// 次元斩·甲分层音效（7-交手）：亮边暗蓝空间球蓄势（气流低旋 + 5 声先疏后密空间斩线 + 四段收刀血振/入鞘轻磨，合锷前留 60 ms 顿点），
// 10 帧停顿结束首帧即连斩 4 道「绝」斩击环（四声错峰 50 ms 且换不同资产避开梳状滤波）叠加 3791 震退重低频与碎石，按传送石前收净
const judgementCutACues = (): Cue[] =>
  getAllSwordArts().flatMap((a): Cue[] => {
    if (a.kind !== 'jc' || a.jc.variant !== 'A') return [];
    const center = a.jc.center;
    const click = a.jc.sec;
    const jcStart = storyOf('7-交手', strikeTimes.jcStart);
    const sheathe0 = storyOf('7-交手', strikeTimes.sheathe0);
    const blast = storyOf('7-交手', strikeTimes.click + 0.001);
    const buildDur = Math.max(0.3, click - jcStart);
    const slashes = [0.04, 0.2, 0.34, 0.46, 0.56].map((dt, k): Cue => ({
      story: round3(jcStart + dt),
      asset: `音效/entity.player.attack.sweep.${1 + (k % 7)}`,
      peak: -19 + k,
      rate: round3(1.38 + 0.06 * k),
      at: center,
      label: '次元斩蓄线',
      tier: '中',
    }));
    const crystals = [0.12, 0.42].map((dt, k): Cue => ({
      story: round3(jcStart + dt),
      asset: variant('音效/block.amethyst_block.hit', 12, jcStart + dt + k),
      lufs: -25,
      rate: round3(1.52 + 0.1 * k),
      at: center,
      label: '次元斩空间',
      tier: '中',
      len: 0.45,
      fade: 0.2,
    }));
    const rings: Cue[] = [
      { story: round3(blast), asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1', peak: -11, rate: 1.12, at: center, label: '次元斩绝环', tier: '重' },
      { story: round3(blast + 0.05), asset: '音效/epicfight.entity.hit.blade.1', peak: -12, rate: 1.18, at: center, label: '次元斩绝环', tier: '重' },
      { story: round3(blast + 0.1), asset: '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', peak: -12, rate: 1.24, at: center, label: '次元斩绝环', tier: '重' },
      { story: round3(blast + 0.15), asset: '音效/epicfight.entity.hit.blade.2', peak: -13, rate: 1.05, at: center, label: '次元斩绝环', tier: '重' },
      { story: round3(blast + 0.065), asset: '音效/entity.player.attack.strong.4', peak: -14, rate: 0.85, at: center, label: '次元斩裂空', tier: '中' },
    ];
    // 炸开那一下的重低音（Gemini 看片两遍都说撑不住大招，第六轮加厚）：踏地低频提 2 dB，再叠一层塌陷重击、一层压低八度的爆炸，同爆楼塌陷的叠法错峰几十毫秒
    const shock: Cue[] = [
      { story: round3(blast + 0.015), asset: '音效/cataclysm.remnant_stomp', lufs: -15, rate: 0.85, at: center, label: '次元斩震退低', tier: '中', len: 0.95, fade: 0.45 },
      { story: round3(blast + 0.03), asset: '音效/entity.generic.explode.3', lufs: -20, rate: 0.72, at: center, label: '次元斩震退轰', tier: '中', len: 0.85, fade: 0.45 },
      { story: round3(blast + 0.04), asset: '音效/cataclysm.heavy_smash', peak: -12, rate: 0.7, at: center, label: '次元斩重低冲击', tier: '中', len: 1.2, fade: 0.6 },
      { story: round3(blast + 0.07), asset: '音效/entity.generic.explode.1', lufs: -19, rate: 0.55, at: center, label: '次元斩低轰', tier: '中', len: 1.3, fade: 0.7 },
      { story: round3(blast + 0.045), asset: '音效/block.deepslate_bricks.break.3', peak: -14, rate: 0.82, at: center, label: '次元斩碎石', tier: '中' },
      { story: round3(blast + 0.28), asset: '音效/block.deepslate.fall.2', peak: -18, rate: 1.05, at: center, label: '次元斩碎石', tier: '中' },
    ];
    return [
      { story: round3(jcStart), asset: '音效/item.elytra.flying', lufs: -23, rate: 1.28, at: center, label: '次元斩风旋', tier: '中', len: round3(buildDur - 0.04), fade: 0.1 },
      ...slashes,
      ...crystals,
      { story: round3(sheathe0), asset: '音效/efn.whoosh_light_2', lufs: -22, rate: 1.35, at: center, label: '次元斩血振', tier: '中', len: 0.24, fade: 0.08 },
      { story: round3(click - 0.22), asset: '音效/block.grindstone.use.2', lufs: -24, rate: 1.85, at: center, label: '次元斩推鞘', tier: '中', len: 0.16, fade: 0.06 },
      ...rings,
      ...shock,
    ];
  });

// 7-趁乱取卷 开箱到抓卷（第五轮段内 0.8～2.0 秒 −65～−94 LUFS 全静，看片丙 12-05）：外面监守者还在拆城，垫一串远处的低吼、碎墙、碎石、闷爆，
// 压低、放慢（远、闷），不给位置（不跟镜头远近、48 格外也要听得见），都在抓卷翻纸声以下
const LOOT_CHAOS: readonly { dt: number; base: string; n: number; lufs?: number; peak?: number; rate: number; len?: number; fade?: number; label: string }[] = [
  { dt: 0.02, base: '音效/block.deepslate_bricks.break', n: 6, peak: -25, rate: 0.72, label: '远处碎墙' },
  { dt: 0.1, base: '音效/entity.generic.explode', n: 4, lufs: -30, rate: 0.6, len: 1.3, fade: 0.7, label: '远处闷爆' },
  { dt: 0.3, base: '音效/entity.warden.angry', n: 6, lufs: -29, rate: 0.85, len: 1.1, fade: 0.5, label: '远处低吼' },
  { dt: 0.48, base: '音效/block.deepslate.fall', n: 5, peak: -27, rate: 0.8, label: '远处碎石' },
  { dt: 0.66, base: '音效/block.deepslate_bricks.break', n: 6, peak: -26, rate: 0.66, label: '远处碎墙' },
  { dt: 0.86, base: '音效/entity.warden.roar', n: 5, lufs: -29, rate: 0.92, len: 0.9, fade: 0.45, label: '远处吼' },
  { dt: 1.0, base: '音效/block.deepslate.fall', n: 5, peak: -28, rate: 0.75, label: '远处碎石' },
];
const lootChaosCues = (): Cue[] => {
  const s0 = storyOf('7-趁乱取卷', woolTimes.open);
  return LOOT_CHAOS.map((c): Cue => {
    const story = round3(s0 + c.dt);
    return { story, asset: variant(c.base, c.n, story), ...(c.lufs !== undefined ? { lufs: c.lufs } : { peak: c.peak }), rate: c.rate, label: c.label, tier: '中', ...(c.len !== undefined ? { len: c.len, fade: c.fade } : {}) };
  });
};

// 环境交互给声音用的冲击与脚步事件（直接从 戏/全场.ts 按需提取，不连带 环境.ts 的 3D 烟尘/崩碎规划）
type EnvImpact = { kind: 'landing' | 'smash' | 'wall'; story: number; at: V3; strength: number };
let cachedEnvImpacts: readonly EnvImpact[] | undefined;
const getEnvImpacts = (): readonly EnvImpact[] =>
  (cachedEnvImpacts ??= segmentPlan
    .flatMap((s) =>
      (beats[s.key].env ?? []).flatMap((e): EnvImpact[] =>
        e.kind === 'steps' || e.kind === 'gust' ? [] : [{ kind: e.kind, story: storyOf(s.key, e.t), at: e.at, strength: e.kind === 'wall' ? Math.hypot(...e.velocity) / 12 : (e.strength ?? 1) }],
      ),
    )
    .sort((x, y) => x.story - y.story));
let cachedEnvFootsteps: readonly { story: number; at: V3; strong: boolean; warden: boolean }[] | undefined;
const getEnvFootsteps = () =>
  (cachedEnvFootsteps ??= segmentPlan
    .flatMap((s) => (beats[s.key].env ?? []).flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ story: storyOf(s.key, st.t), at: st.at, strong: e.strong ?? false, warden: e.by === '监守者' })) : [])))
    .sort((x, y) => x.story - y.story));

// 踩地：人每一步一声原版深板岩砖脚步（古城地面），强者重踩响一些；监守者的配原版 warden.step（同逐刻抽样里 walkCycle 出的那一声）
const footstepCues = (): Cue[] =>
  getEnvFootsteps().map((f): Cue =>
    f.warden
      ? { story: f.story, asset: variant('音效/entity.warden.step', 4, f.story), lufs: -20, at: f.at, label: '监守者脚步', tier: '中' }
      : { story: f.story, asset: variant('音效/block.deepslate_bricks.step', 5, f.story), lufs: f.strong ? -21 : -28, at: f.at, label: f.strong ? '重踩' : '脚步', tier: '脚步' },
  );

// 追踪迫击炮：铁魔法苦力怕迫击炮施法完成放 entity.creeper.hurt（LobCreeperSpell），一轮只放一声；每发出膛再带一声轻挥空
const mortarCues = (): Cue[] =>
  segmentPlan.flatMap((seg) =>
    (beats[seg.key].homingMortars ?? []).flatMap((v): Cue[] => {
      if (!v.paths.length) return [];
      const first = storyOf(seg.key, Math.min(...v.paths.map((p) => p.launchSec)));
      // 劈开的炮哑火的那半个砸在地上一声闷响（承组四轮：6-迫击炮 三连、对峙里各劈开一发，一半炸、一半灭了往下掉）
      const duds = (v.cuts ?? []).flatMap((cut) =>
        (cut?.halves ?? [])
          .filter((h) => h.fate.kind === 'fizzle' && h.landSec !== undefined)
          .map((h): Cue => {
            const story = storyOf(seg.key, h.landSec!);
            return { story, asset: '音效/entity.generic.small_fall', peak: -20, at: halfStateAt(cut!, h, h.landSec!)?.p, label: '哑火落地', tier: '中' };
          }),
      );
      return [
        { story: first, asset: variant('音效/entity.creeper.hurt', 4, first), lufs: -19, at: v.paths[0]!.samples[0]?.p, label: '出炮', tier: '中' },
        ...v.paths.map((p): Cue => {
          const story = storyOf(seg.key, p.launchSec);
          return { story, asset: numbered('音效/efn.whoosh_light', 4, story), lufs: -25, at: p.samples[0]?.p, label: '炮出膛', tier: '中' };
        }),
        ...duds,
      ];
    }),
  );

const eventCues = (): Cue[] => [
  ...allShrieks.map((s): Cue => ({ story: s.story, asset: variant('音效/block.sculk_shrieker.shriek', 5, s.story), lufs: -12, at: cellMid(s.shrieker), label: '尖啸', tier: '重', durSec: 6.48 })),
  ...replyCues(),
  ...allPulses.flatMap((p): Cue[] => [
    { story: p.story, asset: variant('音效/block.sculk_sensor.clicking', 6, p.story), lufs: -21, at: cellMid(p.sensor), label: '感测体', tier: '中' },
    { story: p.story + 1.5, asset: variant('音效/block.sculk_sensor.clicking_stop', 5, p.story), lufs: -27, at: cellMid(p.sensor), label: '感测体停', tier: '中' },
  ]),
  // 码墙那种一秒十几块的，隔一块放一声（一块一声糊成一片）
  ...allWool
    .filter((w, i, all) => i === 0 || w.story - all[i - 1].story > 0.09 || i % 2 === 0)
    .map((w): Cue => ({ story: w.story, asset: variant('音效/block.wool.place', 4, w.story), peak: -15, at: cellMid(w.cell), label: '放羊毛', tier: '中' })),
  ...woolBursts(),
  ...allChests.flatMap((c): Cue[] => {
    const at = cellMid(chestCell[c.chestId]);
    // 合上那一下已经切到听不见的机位就不放（7-趁乱取卷 合盖挪到段尾前 3 帧，咔哒落在 7-交手 墙头那一镜，离箱子 88 格）
    const heard = c.close !== undefined && dist(camPosAt(c.close + CHEST_CLUNK), at) <= AUDIBLE;
    return [
      { story: c.open, asset: '音效/block.chest.open', lufs: -19, at, label: '开箱', tier: '中' },
      ...(heard ? [{ story: c.close!, asset: variant('音效/block.chest.close', 3, c.close!), lufs: -20, at, label: '关箱', tier: '中' as const }] : []),
    ];
  }),
  // 传送石：开始按住放 portal.trigger（原版音高 2，32 刻传走即收不拖进空巷）、传走那一刻 portal.travel（1.15 秒淡完，不与贯街音爆互压）
  ...allWarps.flatMap((w): Cue[] => [
    { story: w.story, asset: '音效/block.portal.trigger', lufs: -24, rate: 2, at: w.feet, label: '按住传送石', tier: '中', len: 1.65, fade: 0.1 },
    { story: round3(w.story + 1.6), asset: '音效/block.portal.travel', lufs: -15, at: w.feet, label: '传走', tier: '重', len: 1.15, fade: 0.55 },
  ]),
  ...punchCues(),
  ...swordArtCues(),
  ...judgementCutACues(),
  ...footstepCues(),
  ...mortarCues(),
];

// ---------- 逐刻抽样 ----------
type Prev = {
  anims: Record<string, number | undefined>;
  hurt: number;
  tendril: number;
  stepIdx: number;
  vexN: number;
  vex: { charging: boolean; dead: boolean; hurt: number }[];
  arrows: number;
  mortars: number;
  shield: boolean;
  figures: Record<string, { z: number; ground: number; hidden: boolean } | undefined>;
  drawn: boolean;
};
const WARDEN_ANIM_SOUND: Record<string, { base: string; n: number; lufs: number; label: string } | undefined> = {
  钻出: { base: '音效/entity.warden.emerge', n: 0, lufs: -13, label: '钻出' },
  嗅: { base: '音效/entity.warden.sniff', n: 4, lufs: -19, label: '嗅' },
  吼叫: { base: '音效/entity.warden.roar', n: 5, lufs: -11, label: '吼' },
  攻击: { base: '音效/entity.warden.attack_impact', n: 2, lufs: -13, label: '攻击' },
};
const FIG_NAME = { liYing: '李樱', huangPan: '黄叛', liu: '刘心忠' } as const;
const sampledCues = (): Cue[] => {
  const out: Cue[] = [];
  const landHits = allHits.filter((h) => h.kind === 'land' || h.kind === 'explosion').map((h) => h.story);
  // 碎盾轰飞也视为受击离地，避免刘心忠 109 m/s 被打飞误出主动起跳的火箭跳与地裂声
  const shatterHits = shieldStrikes().filter((h) => h.shatter).map((h) => h.story);
  const nearHit = (t: number) => landHits.some((s) => Math.abs(s - t) < 0.2) || shatterHits.some((s) => Math.abs(s - t) < 0.2);
  // 既有白羊毛上无声起跳（7-监守者钻出 3.32s、7-碎盾 4.22s 李樱）与贴地翻滚躲跳砸（7-碎盾 0.74s 黄叛）不走石地 jumpTakeoff，改由 detailCues 配轻盈布料与掠风声
  const woolJumpA0 = storyOf('7-监守者钻出', emergeTimes.liJump0) - 0.1;
  const woolJumpA1 = storyOf('7-监守者钻出', emergeTimes.liJump1) + 0.05;
  const woolJumpB0 = storyOf('7-碎盾', shieldTimes.liLeave) - 0.1;
  const woolJumpB1 = storyOf('7-碎盾', shieldTimes.liLeave) + 0.9;
  const hpRoll0 = storyOf('7-碎盾', shieldTimes.hpRoll0) - 0.1;
  const hpRoll1 = storyOf('7-碎盾', shieldTimes.hpRoll1) + 0.08;
  const suppressTakeoff = (who: string, t: number) =>
    (who === 'liYing' && ((t >= woolJumpA0 && t <= woolJumpA1) || (t >= woolJumpB0 && t <= woolJumpB1))) || (who === 'huangPan' && t >= hpRoll0 && t <= hpRoll1);
  // 7-传送脱身 镜 6「远望烟海」是百米外东豁口视角，屏蔽西巷监守者贴脸嗅探与心跳
  const farSmokeStart = storyOf('7-传送脱身', warpTimes.farSmoke) - 0.02;
  const farSmokeEnd = segmentSpans['7-传送脱身'].end;
  const muteRemoteWarden = (t: number) => t >= farSmokeStart && t < farSmokeEnd;
  let prev: Prev | undefined;
  let lastGrowl = -1e9;
  let lastBeat = -1;
  for (const s of segmentPlan) {
    const beat = beats[s.key];
    const span = segmentSpans[s.key];
    for (let r = 0; r < span.end - span.start - 1e-9; r += TICK) {
      const story = span.start + r;
      const a = actionTime(r, beat.stops);
      const w = beat.warden?.(a);
      const vexes = beat.vexes?.(a) ?? [];
      const arrows = beat.arrows?.(a) ?? [];
      const mortars = beat.mortars?.(a) ?? [];
      const shield = beat.shield?.(a);
      const figs = { liYing: beat.liYing(a), huangPan: beat.huangPan(a), liu: beat.liuXinzhong(a) };
      const cur: Prev = {
        anims: w ? { ...w.anims } : {},
        hurt: w?.hurt ?? 0,
        tendril: w?.tendril ?? 0,
        // 原版 WardenModel 摆腿相位 = limbSwing × 0.8662，腿摆到头（相位过 π 的整数倍）落一步
        stepIdx: w?.walkCycle ? Math.floor((w.walkCycle.legPhase * 0.8662) / Math.PI) : (prev?.stepIdx ?? 0),
        vexN: vexes.length,
        vex: vexes.map((v) => ({ charging: v.charging, dead: v.secSinceDeath !== undefined && v.secSinceDeath >= 0, hurt: v.hurt ?? 0 })),
        arrows: arrows.length,
        mortars: mortars.length,
        shield: shield !== undefined && shield.fade > 0.05,
        figures: Object.fromEntries(Object.entries(figs).map(([k, f]) => [k, { z: f.pose.loc[2], ground: f.pose.ground ?? 1, hidden: f.hidden === true }])),
        drawn: figs.liYing.blade.drawn,
      };
      if (prev && w) {
        const head: V3 = [w.p[0], w.p[1], w.p[2] + 2.6];
        const remoteMute = muteRemoteWarden(story);
        // 动作开头（接着上一段放的不算）
        for (const [name, t] of Object.entries(cur.anims)) {
          const snd = WARDEN_ANIM_SOUND[name];
          if (!snd || t === undefined) continue;
          const was = prev.anims[name];
          if (was !== undefined && t >= was) continue;
          if (remoteMute) continue;
          // 跨段首衔接的钻出往前推出段前起点；段内半截切入的动作（如 7-撤 0.98s 从 ROAR_FROM=0.48s 接吼）按当前故事秒起播，不倒推回嗅探画面
          const backdate = name === '钻出' || r === 0;
          const start = backdate ? story - Math.max(0, t) : story;
          const skip = !backdate && t > 0.1 ? round3(Math.min(0.3, t)) : undefined;
          out.push({ story: start, asset: snd.n ? variant(snd.base, snd.n, start) : snd.base, lufs: snd.lufs, at: head, label: snd.label, tier: snd.lufs <= -14 ? '重' : '中', ...(skip ? { inSec: skip } : {}) });
        }
        // 心跳：原版每 heartbeatTicks 刻一下（Warden.tick：tickCount % 间隔 == 0）
        const ticks = w.heartbeatTicks ?? 40;
        const beatTick = Math.round(w.sec * 20);
        if (beatTick % ticks === 0 && beatTick !== lastBeat) {
          lastBeat = beatTick;
          if (!remoteMute) out.push({ story, asset: variant('音效/entity.warden.heartbeat', 4, story), lufs: -26, at: head, label: '心跳', tier: '脚步' }); // 发怒时半秒一下、每下 1.1～1.4 秒，总有三下叠着：实际是轻档的峰值上限在管它
        }
        if (cur.stepIdx !== prev.stepIdx && w.walkCycle && !remoteMute) out.push({ story, asset: variant('音效/entity.warden.step', 4, story), lufs: -20, at: w.p, label: '监守者脚步', tier: '中' });
        if (cur.hurt > 0.8 && prev.hurt < 0.5 && !remoteMute) out.push({ story, asset: variant('音效/entity.warden.hurt', 4, story), lufs: -15, at: head, label: '监守者受伤', tier: '中' }); // 中档：受伤和打中同一刻，打中那套预设扛分量，受伤的哼声峰值让开（封 −8）
        if (cur.tendril > 0.3 && prev.tendril <= 0.3 && !remoteMute) out.push({ story, asset: variant('音效/entity.warden.tendril_clicks', 6, story), lufs: -23, at: head, label: '触须', tier: '中' });
        // 隔一阵低吼：没在放别的动作、离上一声 5 秒以上、前后 1 秒没人说话
        const busy = remoteMute || Object.values(cur.anims).some((x) => x !== undefined) || allLines.some((l) => Math.abs(l.story - story) < 1.2);
        if (!busy && story - lastGrowl > 5 + mulberry32(Math.round(story * 20))() * 2) {
          lastGrowl = story;
          out.push({ story, asset: variant(story < segmentSpans['7-借刀'].start ? '音效/entity.warden.agitated' : '音效/entity.warden.angry', 6, story), lufs: -21, at: head, label: '低吼', tier: '中' });
        }
      }
      if (prev) {
        // 恼鬼：一齐冒出来算一次召唤；冲锋、受伤、死照各只
        if (cur.vexN > prev.vexN) out.push({ story, asset: '音效/entity.evoker.prepare_summon', lufs: -18, at: vexes[vexes.length - 1].p, label: '召唤恼鬼', tier: '中' });
        cur.vex.forEach((v, i) => {
          const pv = prev!.vex[i];
          if (!pv) return;
          const p = vexes[i].p;
          if (v.charging && !pv.charging) out.push({ story, asset: variant('音效/entity.vex.charge', 3, story + i), lufs: -21, at: p, label: '恼鬼冲', tier: '中' });
          if (v.hurt > 0.5 && pv.hurt <= 0.5 && !v.dead) out.push({ story, asset: variant('音效/entity.vex.hurt', 2, story + i), lufs: -20, at: p, label: '恼鬼伤', tier: '中' });
          if (v.dead && !pv.dead) out.push({ story, asset: variant('音效/entity.vex.death', 2, story + i), lufs: -18, at: p, label: '恼鬼死', tier: '中' });
        });
        // 7-交手 首帧承接上一段扎在监守者胸口的白羽箭，不是新射出的箭
        if (cur.arrows > prev.arrows && !(s.key === '7-交手' && r === 0)) out.push({ story, asset: '音效/entity.arrow.shoot', lufs: -17, at: arrows[arrows.length - 1].p, label: '放箭', tier: '中' });
        if (cur.mortars > prev.mortars) out.push({ story, asset: variant('音效/entity.evoker.cast_spell', 2, story), lufs: -19, at: mortars[mortars.length - 1].at, label: '出炮', tier: '中' });
        if (cur.shield && !prev.shield && shield) out.push({ story, asset: '音效/entity.illusioner.prepare_mirror', lufs: -19, at: shield.at, label: '护盾', tier: '中' });
        // 收刀：刀归鞘那一刻一声「咔」（夜幕阎魔刀入鞘 yamato_in）；次元斩自带收刀声的那几下由 declutter 让开
        if (prev.drawn && !cur.drawn && !figs.liYing.hidden) {
          const loc = figs.liYing.pose.loc as V3;
          out.push({ story, asset: '音效/efn.yamato_in', lufs: -16, at: [loc[0], loc[1], loc[2] + 0.95], label: '收刀咔', tier: '重' });
        }
        // 人起跳、落地：打中表里没记、不是被炸飞/打飞或踩白羊毛无声起跳的
        for (const [who, f] of Object.entries(cur.figures)) {
          const pf = prev.figures[who];
          if (!f || !pf || f.hidden || pf.hidden) continue;
          const vz = (f.z - pf.z) / TICK;
          const loc = figs[who as keyof typeof figs].pose.loc as V3;
          // 只认站着起跳（ground 从站姿落到 0.5 以下）；跑着起跳跑姿 ground 本来就是 0，认不出来，由戏的 takeoffs 记（takeoffCues）
          if (pf.ground >= 0.5 && f.ground < 0.5 && vz > 4 && !nearHit(story) && !suppressTakeoff(who, story)) out.push({ story, asset: '', at: loc, label: `${FIG_NAME[who as keyof typeof figs]}起跳`, tier: '重', takeoff: Math.min(1, vz / 18) });
        }
      }
      prev = cur;
    }
  }
  return out;
};

// ---------- 换成场声音 ----------
const cueToSfx = (c: Cue, at: number, inSec: number, i: number, nameTail = ''): Sfx[] => {
  const d = c.at ? dist(camPosAt(c.story), c.at) : 0;
  // 距离判定统一前置，避免 48 格外画外角色（如 7-交手 85m 外东逃的追兵）漏出 jumpTakeoff 幽灵起跳声
  if (d > AUDIBLE) return [];
  if (c.takeoff !== undefined) return jumpTakeoff(at, { strength: c.takeoff, distance: d < 10 ? 'near' : d < 28 ? 'mid' : 'far', prefix: `起跳${i}@${round3(c.story)}`, seed: 3000 + i, gainDb: SFX_TRIM_DB });
  const near = distanceDb(d) + SFX_TRIM_DB;
  const level = c.peak !== undefined ? { peakDb: round1(c.peak + near) } : c.lufs !== undefined ? { loudness: round1(c.lufs + near), peakCeilingDb: PEAK_CEILING_DB[c.tier] + SFX_TRIM_DB } : undefined;
  if (!level) throw new Error(`古城借刀的「${c.label}」没给响度也没给峰值`);
  const totalIn = inSec + (c.inSec ?? 0);
  // 跨场移交进下场 0 秒的新起音效（非接上场延续）上一场并未播放，若跳过前段从波形中段硬起会在段缝产生单样本阶跃；改从文件头自然起音以平滑过渡
  const effectiveIn = at === 0 && totalIn > 0 && !nameTail ? 0 : totalIn;
  return [{ 在: { sec: at }, asset: c.asset, name: `${c.label}${i}@${round3(c.story)}${nameTail}`, ...level, 档: c.tier === '脚步' ? '脚步 -30' : c.tier === '重' ? '重 -10' : '中 -20', ...(c.rate ? { 速率: c.rate } : {}), ...(effectiveIn > 0 ? { 入点秒: round3(effectiveIn * (c.rate ?? 1)) } : {}), ...(c.len !== undefined ? { end: { 长秒: round3(c.len - inSec) }, fadeOutSec: c.fade ?? 0.5 } : {}) }];
};
/** 这个声算在哪一场、场里第几秒放、文件从第几秒放起：开头落在下一场前半秒内的挪进下一场、跳过那一点（监守者钻出在第四声后 4.5 秒，比 7-监守者钻出 段首早 0.14 秒） */
const lastScene = segmentPlan[segmentPlan.length - 1].scene;
const place = (scene: SceneKey, story: number): { at: number; inSec: number } | undefined => {
  const { start, end } = sceneSpans[scene];
  const handOff = scene !== lastScene && story >= end - 0.5;
  if (story >= start && story < end && !handOff) return { at: round3(story - start), inSec: 0 };
  if (story < start && story >= start - 0.5) return { at: 0, inSec: start - story };
  return undefined;
};
/** 上一场里起、文件比剩下的长的（第四声尖啸在 6-第四声 末尾还响着），在这一场开头从文件的对应位置接着放 */
const sceneOrder = [...new Set(segmentPlan.map((s) => s.scene))];
const carryInSec = (scene: SceneKey, c: Cue): number | undefined => {
  const prev = sceneOrder[sceneOrder.indexOf(scene) - 1];
  if (!prev || c.durSec === undefined) return undefined;
  const p = place(prev, c.story);
  const cut = sceneSpans[prev].end - c.story;
  return p && p.inSec === 0 && c.durSec > cut + 0.05 ? cut : undefined;
};
/** 保守估算各资产文件长度（秒），只在估算尾音确实触及切点或场尾时才挂淡出，避免把早早放完的短音效误加尾淡 */
const estimateAssetDur = (asset?: string): number => {
  if (!asset) return 2.2;
  if (asset.includes('ambient.cave') || asset.includes('portal.travel') || asset.includes('warden.emerge') || asset.includes('sculk_shrieker')) return 10.5;
  if (
    asset.includes('warden.roar') ||
    // 低吼最长的变体 angry.5 有 4.1 秒：按短音效估会漏掉场尾淡出，7-撤 段尾那声被硬截（12-05 六轮段长变了才挑到它）
    asset.includes('warden.angry') ||
    asset.includes('warden.agitated') ||
    asset.includes('warden.sonic') ||
    asset.includes('warden.sniff') ||
    asset.includes('warden.nearby') ||
    asset.includes('warden.hurt') ||
    asset.includes('generic.explode') ||
    asset.includes('thunder') ||
    asset.includes('sword_stomp') ||
    asset.includes('remnant_stomp') ||
    asset.includes('heavy_smash') ||
    asset.includes('firework_rocket') ||
    asset.includes('elytra')
  )
    return 4.5;
  if (asset.includes('block.wool') || asset.includes('generic.big_fall') || asset.includes('armor.equip') || asset.includes('block.tuff') || asset.includes('block.gravel') || asset.includes('creeper.hurt') || asset.includes('remnant_shockwave')) return 0.9;
  if (asset.includes('block.deepslate') || asset.includes('block.stone') || asset.includes('block.basalt') || asset.includes('dripstone') || asset.includes('warden.step') || asset.includes('warden.heartbeat') || asset.includes('tendril_clicks') || asset.includes('sculk_sensor') || asset.includes('whoosh')) return 1.8;
  return 2.4;
};
/** 整段戏的最后一场：段尾还没放完的收 0.25 秒淡出（下一段 7-回城报告 已经回到边城），段尾前 0.6 秒才起的不放 */
const END_FADE = 0.25;
const endCut = (scene: SceneKey, list: Sfx[]): Sfx[] => {
  if (scene !== lastScene) return list;
  const dur = round3(sceneSpans[scene].end - sceneSpans[scene].start);
  return list.flatMap((x) => {
    const at = (x.在 as { sec: number }).sec;
    if (at >= dur - 0.6) return [];
    const rate = (x as { 速率?: number }).速率 ?? 1;
    const inSec = (x as { 入点秒?: number }).入点秒 ?? 0;
    const ownEnd =
      x.end && '长秒' in x.end
        ? at + x.end.长秒
        : x.end && 'sec' in x.end
          ? x.end.sec
          : at + Math.max(0.2, (estimateAssetDur((x as { asset?: string }).asset) - inSec) / rate);
    if (ownEnd < dur - END_FADE) return [x];
    return [{ ...x, end: { sec: dur }, fadeOutSec: Math.min(END_FADE, x.fadeOutSec ?? END_FADE), cutReason: '古城这场戏到此为止，下一段 7-回城报告 切回边城，古城的声收在段尾' }];
  });
};

// ---------- 环境：深暗之域原版只有洞穴氛围声（LEGACY_CAVE_SETTINGS），挑几段安静的地方垫一声，不跟镜头远近 ----------
// 6-古城无声 那一声从切进来那一刻起；7-传送脱身 那一声放在镜 6「远望烟海」起、0.9 秒淡净
const ambientCues = (): Cue[] => {
  const specs: readonly { story: number; asset?: string; len?: number; fade?: number }[] = [
    { story: storyAt('6-古城无声', 0), asset: '音效/ambient.cave.2' },
    { story: storyAt('6-追兵落城', 4.85) },
    { story: storyAt('6-迫击炮', 7.2) },
    { story: storyOf('7-传送脱身', warpTimes.farSmoke), len: 0.9, fade: 0.45 },
  ];
  return specs.map((sp): Cue => ({
    story: sp.story,
    asset: sp.asset ?? variant('音效/ambient.cave', 19, sp.story),
    lufs: -30,
    label: '洞穴',
    tier: '脚步',
    ...(sp.len !== undefined ? { len: sp.len, fade: sp.fade } : {}),
  }));
};

// ---------- 地底心跳（剧本「第三声以后地底开始有心跳」「第四声地面一震，地底一声心跳」） ----------
// 原版监守者钻出来以后才有心跳，这一路是剧本加的：第三声那声最近的低吼（叫完 90 刻）起、到它钻出来（它自己的心跳接上）为止，
// 在第四声那只尖啸体正下方 8 格（同地底回应）一下一下，越来越快（2 秒 → 0.9 秒一下）、越来越响（−32 → −25 LUFS）；第四声地面一震那下一声重的
const undergroundBeatCues = (emerge: number | undefined): Cue[] => {
  const third = allShrieks.find((s) => s.warning === 3);
  const fourth = allShrieks.find((s) => s.warning === 4);
  if (!third || !fourth || emerge === undefined) return [];
  const c = cellMid(fourth.shrieker);
  const under: V3 = [c[0], c[1], c[2] - 8];
  const thump = allHits.find((h) => h.kind === 'land' && h.story > fourth.story && h.story - fourth.story < 0.8)?.story ?? fourth.story + 0.35;
  const t0 = third.story + REPLY_DELAY_SEC;
  const out: Cue[] = [{ story: thump, asset: variant('音效/entity.warden.heartbeat', 4, thump + 1), lufs: -19, at: under, label: '地底心跳', tier: '重' }];
  for (let t = t0; t < emerge - 0.3; ) {
    const k = Math.min(1, (t - t0) / Math.max(1, emerge - t0));
    if (Math.abs(t - thump) > 0.4) out.push({ story: round3(t), asset: variant('音效/entity.warden.heartbeat', 4, t), lufs: round1(-32 + 7 * k), at: under, label: '地底心跳', tier: '脚步' });
    t += 2 - 1.1 * k;
  }
  return out;
};

// 头顶破空（剧本 7-趁乱取卷 末尾「头顶传来一声尖啸的破空声，他抬头」）：三轮挪进 7-交手，刘心忠甩炮、炮从监守者头顶擦过以后切「抬头」那一镜才响，
// 收在炸罩（原来在 7-趁乱取卷 段尾，比出炮早 1.1 秒，先听后看源头、因果反了）；从他头顶东边上空来，重挥空调高一点当尖啸
const overheadWhooshCues = (): Cue[] => {
  const story = storyOf('7-交手', LOOK_SHOT);
  const loc = beats['7-交手'].liYing(LOOK_SHOT).pose.loc as V3;
  return [{ story, asset: numbered('音效/efn.whoosh_heavy', 4, story), lufs: -17, rate: 1.25, at: [loc[0] + 3, loc[1], loc[2] + 6], label: '头顶破空', tier: '重', len: round3(storyOf('7-交手', strikeTimes.mortarHit) - story + 0.05), fade: 0.08 }];
};

// 跑着起跳（7-撤 两人沿墙顶跑跳）：戏的 takeoffs 记的，抽姿势认不出来（见 sampledCues）。7-交手 那几跳不记：黄叛的跑跳姿势起跳那一刻有一刻 ground 1，
// 抽样认得出、已经有声；刘心忠和他差 0.06 秒，并成一声；前两跳在「抬头」那一镜里（镜头在罩里、他们在 40 多米外），再加会把头顶破空盖住
const takeoffCues = (): Cue[] =>
  segmentPlan.flatMap((seg) => (beats[seg.key as SegKey].takeoffs ?? []).map((k): Cue => ({ story: storyOf(seg.key as SegKey, k.t), asset: '', at: k.at, label: '起跳', tier: '重', takeoff: k.strength })));

const shieldStrikes = () =>
  segmentPlan.flatMap((seg) => (beats[seg.key as SegKey].shieldHits ?? []).map((h) => ({ story: storyOf(seg.key as SegKey, h.t), at: h.at, strength: h.strength, shatter: h.shatter === true })));

// 受击滑行（受击位移的 slide 事件：6-拆恼鬼 黄叛挨一记横抽，贴地仰面铲出去三十米，43 → 15 米/秒）：画面一路火星、擦痕、犁出一道沟，原来一声没有
//   （听音两轮都说「滑行没摩擦声」）。磨石降调当身子贴着石地刮，滑多久放多久、越慢越淡；每隔一截一声深板岩砖碎当沟被犁开，速度掉下来就轻下去
//   （头一截不放：落地那一下的打中自带石裂）
const slideCues = (): Cue[] =>
  segmentPlan.flatMap((seg) =>
    (beats[seg.key as SegKey].knockbacks ?? []).flatMap((k): Cue[] => {
      const key = seg.key as SegKey;
      const parts = k.path.events.filter((e) => e.kind === 'slide');
      if (!parts.length) return [];
      const story = storyOf(key, parts[0].sec);
      const len = storyOf(key, parts[parts.length - 1].endSec ?? k.path.endSec) - story;
      const vMax = Math.max(...parts.map((e) => e.speed));
      const scrape: Cue = { story, asset: variant('音效/block.grindstone.use', 3, story), lufs: -17, rate: 0.7, at: parts[0].at, label: '铲地刮擦', tier: '中', len: round3(len + 0.15), fade: 0.35 };
      const furrow = parts
        .filter((_, i) => i > 0 && i % 2 === 0)
        .map((e): Cue => {
          const s = storyOf(key, e.sec);
          return { story: s, asset: variant('音效/block.deepslate_bricks.break', 6, s), lufs: round1(-19 - 8 * (1 - e.speed / vMax)), rate: 0.85, at: e.at, label: '铲地犁沟', tier: '中' };
        });
      return [scrape, ...furrow];
    }),
  );

// 6-古城无声 他贴着西边兵营那道大瀑布（游戏 x −1087～−1080、z 216～219，27 格高）跑过去，远处还有两道岩浆瀑：画面上看得见，原来一声没有（三轮听音两遍都说）。
//   原版下落的水不出声，只有底下铺开的流水（非水源、非下落）偶尔一声 water.ambient；上面是空气的岩浆偶尔冒 lava.pop、lava.ambient，都只在 16 格里听得见。
//   离岩浆面 11～18 格（段内 0～0.84 秒「城」「落羊毛」，(−1008, −55, 218)）照原版疏密放两声；瀑布底那滩流水 (−1084, −50, 216) 原来在疾行镜里贴着跑过，
//   疾行剪掉以后（用户 12-05 片头压到 2.95 秒）只在入屋那一镜背景里（机位朝南 27 格），放一声远水接上。
//   瀑布流水原来 −24 LUFS，听音两遍都听成贴耳的涉水声：压 9 dB，听得出是远处的水（用户 12-05 看片口径）
//   坐标是拿打斗区方块格量出来的（声音.ts 不引方块格资产：anim cues 打包声音时解析不了）
const WATERFALL_POOL: BlockPos = [-1084, -50, 216];
const LAVA_POOL: BlockPos = [-1008, -55, 218];
const fluidCues = (): Cue[] => {
  const at = (sec: number) => round3(storyAt('6-古城无声', sec));
  return [
    { story: at(0.86), asset: '音效/block.water.ambient', lufs: -33, at: cellMid(WATERFALL_POOL), label: '瀑布流水', tier: '中', len: 1.2, fade: 0.5 },
    { story: at(0.05), asset: '音效/block.lava.pop', peak: -24, rate: 0.9, at: cellMid(LAVA_POOL), label: '岩浆冒泡', tier: '中' },
    { story: at(0.45), asset: '音效/block.lava.pop', peak: -25, rate: 1.1, at: cellMid(LAVA_POOL), label: '岩浆冒泡', tier: '中' },
    { story: at(0.2), asset: '音效/block.lava.ambient', lufs: -29, at: cellMid(LAVA_POOL), label: '岩浆', tier: '中', len: 0.75, fade: 0.3 },
  ];
};

// ---------- 黄叛弓前的鼓风机（风矢） ----------
// 风扇起转到放箭、箭飞那一截原来一声都没有，只有放箭那一声弓响（听音 12-03：片 19～22.5 秒）。机械动力的风扇没有专属运转声，照它的声景转着的方块放
// KINETIC（entity.minecart.inside），音高照它的 clamp(rpm/256 + 0.45, 0.85, 1) 从 0.85 升到 1；剧情上这是蓄力，响度按档手定：起转分三截，一截比一截高一点、响一点
// （一条声不能边放边变调）；放箭前 0.6 秒吸一口风（elytra.flying），放箭一声重破风带一口风；擦柱那一下石头刮擦（磨石、石头被打）；箭迎着打中点来的最后 0.2 秒一声破风。
// 放箭 = windStop 前 0.25 秒（类型.ts 的 BowFanSpec）；抽样认出箭多了一支的那一声「放箭」挪回这一刻（6-第四声 那下抽样晚 0.09 秒，落在磕之后）
const FAN_STEPS = [
  { rate: 0.85, lufs: -28 },
  { rate: 0.92, lufs: -25 },
  { rate: 1, lufs: -22 },
] as const;
let fanCache: readonly BowFanSpec[] | undefined;
const bowFanSpecs = (): readonly BowFanSpec[] => {
  if (!fanCache) {
    const fans = new Map<string, BowFanSpec>();
    for (const seg of segmentPlan) {
      const beat = beats[seg.key as SegKey];
      if (!beat.bowFans) continue;
      const { start, end } = segmentSpans[seg.key as SegKey];
      for (let t = start; t < end; t += 0.1) for (const f of beat.bowFans(actionTime(t - start, beat.stops))) fans.set(`${f.spinStart}/${f.windStop}`, f);
    }
    fanCache = [...fans.values()];
  }
  return fanCache;
};
const fanRelease = (f: BowFanSpec) => round3(f.windStop - 0.25);
// 箭多了一支要等它离了弓、过了一刻的抽样才认得出：6-第四声 那一下晚 0.09 秒
const SHOT_LAG = 0.12;
/** 抽样出的「放箭」落在某把风扇放箭后一刻以内的，挪回放箭那一刻 */
const alignWindArrowShots = (cues: Cue[]): Cue[] =>
  cues.map((c) => {
    if (c.label !== '放箭') return c;
    const f = bowFanSpecs().find((g) => c.story >= fanRelease(g) - 1e-6 && c.story - fanRelease(g) < SHOT_LAG);
    return f ? { ...c, story: fanRelease(f) } : c;
  });
const fanCues = (): Cue[] =>
  bowFanSpecs().flatMap((f): Cue[] => {
    // 化出来的那把（6-风矢借道 蓄力射箭）照分镜另配，见 chargedShotCues
    if (f.materialize) return [];
    const release = fanRelease(f);
    const spin = release - f.spinStart;
    if (spin <= 0.3) return [];
    const third = spin / FAN_STEPS.length;
    const d = Math.hypot(f.dir[0], f.dir[1], f.dir[2]) || 1;
    const along = (m: number): V3 => [f.tip[0] + (f.dir[0] / d) * m, f.tip[1] + (f.dir[1] / d) * m, f.tip[2] + (f.dir[2] / d) * m];
    const out: Cue[] = FAN_STEPS.map((st, i): Cue => ({ story: round3(f.spinStart + i * third), asset: '音效/entity.minecart.inside', lufs: st.lufs, rate: st.rate, at: f.tip, label: '风扇转', tier: '中', len: round3(third + 0.2), fade: 0.2 }));
    out.push(
      { story: round3(release - 0.6), asset: '音效/item.elytra.flying', lufs: -23, rate: 0.9, at: f.tip, label: '风扇吸气', tier: '中', len: 0.65, fade: 0.1 },
      { story: release, asset: numbered('音效/efn.whoosh_heavy', 4, release), lufs: -15, rate: 0.8, at: f.tip, label: '风矢出', tier: '重' },
      { story: release, asset: '音效/item.elytra.flying', lufs: -19, rate: 1.4, at: f.tip, label: '风矢风', tier: '中', len: 0.5, fade: 0.35 },
    );
    if (f.sparkSpan && f.arrowSpeed) {
      const skim = round3(release + f.sparkSpan[0] / f.arrowSpeed);
      const at = along(f.sparkSpan[0]);
      out.push(
        { story: skim, asset: variant('音效/block.grindstone.use', 3, skim), lufs: -19, rate: 1.6, at, label: '擦柱', tier: '中', len: 0.3, fade: 0.15 },
        { story: skim, asset: variant('音效/block.stone.hit', 6, skim), lufs: -20, at, label: '擦柱石', tier: '中' },
      );
    }
    // 迎面那一声只给飞得够久的（0.35 秒以上）；6-第四声 放出去 0.08 秒就磕上，没有「来」这一下
    const hit = allHits.find((h) => h.kind === 'parry' && h.story > release && h.story - release < 1.6);
    if (hit && hit.story - release > 0.35) out.push({ story: round3(hit.story - 0.2), asset: numbered('音效/efn.whoosh_heavy', 4, hit.story), lufs: -17, rate: 1.2, at: hit.at, label: '风矢来', tier: '重' });
    return out;
  });

// 狂风呼啸：化出风扇的那两箭（6-风矢借道 蓄力射箭、7-借刀 急射）放箭起一股持续、低沉、带呼号的狂风。用户 12-05：「这两层风声都不是我期望的风声，
//   [蓄力]射箭应该有狂风呼啸的声音 这样才能匹配射出这一箭的威势」——挥刀似的重破风、鞘翅的气流声都不算。三层不同的文件，各自按档封顶（峰值高，单条拉不响）叠起来：
//   - 爆：末影龙扇翅那一拍（低频一大口气），降调 0.8 更沉
//   - 身子：铁魔法疾风术（spell.gust.cast）：宽带风噪、低频厚，1.8 kHz 一条一直响的呼号；降调 0.85 后呼号落到 1.5 kHz 上下，正响的身子 1.2 秒、自己收尾
//   - 底：原版灵魂沙峡谷的风（soulsand_valley/wind，环境音里那几声）从正响处切进来垫在底下，1.5 秒淡完
//   不用幻翼俯冲（后半截是它自己的尖叫）、激流（带水声）、鞘翅（气流声）
// 响度（cue 的，实放见下）：蓄满那一箭给到各自封顶那一档（扇翅 −25、疾风 −21.5、峡谷风 −22.5 LUFS 实放，叠起来 −18 上下）；
//   急射那一箭小一号（疾风、峡谷风实放 −25）：放箭后 0.21 秒刀上就磕箭，招架声正叠在狂风最响的那截上，照蓄满那一档给，照 cue 表离线预混整段峰值 −0.3 dBFS，过了 −1 的线
const GALE = {
  charged: { flap: 3, gust: 1, wind: 18, lufs: { burst: -22, body: -18.5, bed: -19.5 } },
  hurried: { flap: 6, gust: 3, wind: 22, lufs: { burst: -23.5, body: -22, bed: -22 } },
} as const;
const galeCues = (story: number, at: V3, v: (typeof GALE)[keyof typeof GALE]): Cue[] => [
  { story, asset: `音效/entity.ender_dragon.flap.${v.flap}`, lufs: v.lufs.burst, rate: 0.8, at, label: '狂风爆', tier: '重' },
  { story, asset: `音效/irons_spellbooks.spell.gust.cast.${v.gust}`, lufs: v.lufs.body, rate: 0.85, at, label: '狂风', tier: '重' },
  // 峡谷风开头一秒多是慢慢起来的：从文件 2.5 秒（正响处）切进来（入点按放的秒给：2.5 ÷ 速率）
  { story: round3(story + 0.03), asset: `音效/ambient.soul_sand_valley.additions.${v.wind}`, lufs: v.lufs.bed, rate: 0.9, at, label: '狂风底', tier: '重', inSec: round3(2.5 / 0.9), len: 1.5, fade: 1.0 },
];
/** 蓄力那一口吸气：疾风术的蓄力声（宽带的风往里收、越来越响，文件 0.7 秒最响）：切进来的入点让最响那一下落在放箭前 0.05 秒，到放箭收掉 */
const intakeGustCues = (from: number, release: number, at: V3): Cue[] => {
  const skip = Math.max(0, 0.75 - (release - from));
  return [{ story: from, asset: '音效/irons_spellbooks.spell.gust.charge', lufs: -21, at, label: '风扇吸气', tier: '重', inSec: round3(skip), len: round3(release - from + 0.02), fade: 0.05 }];
};

// 6-追兵落城 末、6-风矢借道 头那一截蓄力射箭（用户 12-05：照分镜编排，不快进慢放），声照分镜配，不走上面平均分三截的那套：
// - 望：主观镜头 0.2 秒从 35 推到 600 mm，一声望远镜拉近（不给声源：他眼里的）
// - 化扇：冷光一闪一声镜像术的「嗡」加一声紫水晶脆响；第一截转速声截在切走那一刻——切到 370 米外的李樱时机位远在 48 格外，原版听不见，
//   李樱那两镜（远光、按刀）只垫一层极轻的远处嗡鸣（不给声源：他那头听见的），按刀那下左手扣鞘、拇指推锷两声轻响
// - 蓄满：转速声满档、一声往上拔的蓄力（传送门触发声提速，压在风底下）、一口吸气（铁魔法疾风术的蓄力：宽带的风往里收，不是鞘翅那种气流声）；
//   放箭起一股狂风呼啸（galeCues）再加机械动力的「噗」；箭迎面来那一下同上
const chargedShotCues = (): Cue[] => {
  const zoom = round3(storyOf('6-追兵落城', fallTimes.povIn));
  const out: Cue[] = [{ story: zoom, asset: variant('音效/item.spyglass.use', 4, zoom), lufs: -27, label: '望远', tier: '中' }];
  const f = bowFanSpecs().find((g) => g.materialize && segmentAt(g.spinStart).key === '6-风矢借道');
  if (!f) return out;
  const at = (t: number) => round3(storyOf('6-风矢借道', t));
  const release = fanRelease(f);
  const s0 = round3(f.spinStart);
  // 蓄满的切点按段内秒算回来是 0.8499…，落在上一镜「按刀」里（镜头在 370 米外的李樱那头），蓄满起的三条会按听不见丢掉：往后挪 1 毫秒进蓄满
  const [notice, grip, charge] = [at(fanShots.notice), at(fanShots.grip), round3(at(fanShots.charge) + 0.001)];
  const li = beats['6-风矢借道'].liYing(fanShots.iai).pose.loc as V3;
  const hilt: V3 = [li[0], li[1], li[2] + 1.0];
  out.push(
    { story: s0, asset: variant('音效/entity.illusioner.mirror_move', 2, s0), lufs: -23, rate: 1.2, at: f.tip, label: '风扇化出', tier: '中' },
    { story: s0, asset: variant('音效/block.amethyst_block.hit', 12, s0), peak: -22, rate: 1.3, at: f.tip, label: '风扇化出', tier: '中' },
    { story: round3(s0 + 0.06), asset: '音效/entity.minecart.inside', lufs: -26, rate: 0.85, at: f.tip, label: '风扇转', tier: '中', len: round3(notice - s0 - 0.06), fade: 0.06 },
    { story: notice, asset: '音效/entity.minecart.inside', lufs: -38, rate: 0.95, label: '远处风扇', tier: '中', len: round3(charge - notice + 0.03), fade: 0.1 },
    { story: round3(grip + 0.04), asset: variant('音效/item.armor.equip_generic', 6, grip), peak: -24, at: hilt, label: '扣鞘', tier: '中' },
    { story: round3(grip + 0.13), asset: variant('音效/block.chain.hit', 6, grip + 0.13), peak: -26, rate: 1.6, at: hilt, label: '推锷', tier: '中' },
    { story: charge, asset: '音效/entity.minecart.inside', lufs: -21, rate: 1, at: f.tip, label: '风扇转', tier: '中', len: round3(release - charge + 0.15), fade: 0.12 },
    { story: charge, asset: '音效/block.portal.trigger', lufs: -27, rate: 1.6, at: f.tip, label: '蓄力', tier: '中', len: round3(release - charge + 0.02), fade: 0.04 },
    ...intakeGustCues(charge, release, f.tip),
    { story: release, asset: '音效/create.fwoomp', lufs: -18, at: f.tip, label: '风矢出', tier: '重' },
    ...galeCues(release, f.tip, GALE.charged),
  );
  const hit = allHits.find((h) => h.kind === 'parry' && h.story > release && h.story - release < 1.6);
  if (hit) out.push({ story: round3(hit.story - 0.2), asset: numbered('音效/efn.whoosh_heavy', 4, hit.story), lufs: -17, rate: 1.2, at: hit.at, label: '风矢来', tier: '重' });
  return out;
};

// 7-借刀 黄叛急射那一箭加了弓前风扇（用户 12-05：「这边射出的箭怎么没有鼓风机加速？」），照 6-风矢借道 那一箭的配法、按急射排短：
// - 化扇：镜像术的「嗡」、紫水晶脆响；转速声一条接到放箭后
// - 急蓄：传送门触发声压在风底下、疾风术蓄力那口吸气；放箭：机械动力的「噗」+ 狂风（galeCues 另一套文件，不和 6-风矢借道 那一箭同一组）
// - 擦身：风矢贴着监守者身侧过去那一下一声重破风（提速、声源在擦过的那一点），触须炸亮一串咔哒
// - 弹回：停顿完刀上炸开的风压一拍（末影龙扇翅），箭带着风飞回去
const borrowShotCues = (): Cue[] => {
  const f = bowFanSpecs().find((g) => g.materialize && segmentAt(g.spinStart).key === '7-借刀');
  if (!f) return [];
  const at = (a: number) => round3(storyOf('7-借刀', a));
  const release = fanRelease(f);
  const s0 = round3(f.spinStart);
  const charge = round3(release - 0.42);
  const pass = at(borrowTimes.pass);
  const head = beats['7-借刀'].warden?.(borrowTimes.pass)?.p;
  const parry = allHits.find((h) => h.seg === '7-借刀' && h.kind === 'parry');
  const out: Cue[] = [
    { story: s0, asset: variant('音效/entity.illusioner.mirror_move', 2, s0), lufs: -23, rate: 1.25, at: f.tip, label: '风扇化出', tier: '中' },
    { story: s0, asset: variant('音效/block.amethyst_block.hit', 12, s0), peak: -22, rate: 1.35, at: f.tip, label: '风扇化出', tier: '中' },
    { story: round3(s0 + 0.06), asset: '音效/entity.minecart.inside', lufs: -23, rate: 0.95, at: f.tip, label: '风扇转', tier: '中', len: round3(release - s0 + 0.06), fade: 0.1 },
    { story: charge, asset: '音效/block.portal.trigger', lufs: -27, rate: 1.7, at: f.tip, label: '蓄力', tier: '中', len: round3(release - charge + 0.02), fade: 0.04 },
    ...intakeGustCues(charge, release, f.tip),
    { story: release, asset: '音效/create.fwoomp', lufs: -18, at: f.tip, label: '风矢出', tier: '重' },
    ...galeCues(release, f.tip, GALE.hurried),
    { story: round3(pass - 0.04), asset: numbered('音效/efn.whoosh_heavy', 4, pass), lufs: -17, rate: 1.35, at: borrowPass, label: '风矢擦身', tier: '重' },
  ];
  if (head) out.push({ story: round3(pass + 0.02), asset: variant('音效/entity.warden.tendril_clicks', 6, pass), lufs: -24, at: [head[0], head[1], head[2] + 2.6], label: '触须', tier: '中' });
  if (parry) out.push({ story: at(borrowTimes.hitA + 0.001), asset: '音效/entity.ender_dragon.flap.3', lufs: -25, rate: 0.95, at: parry.at, label: '风压', tier: '重' });
  return out;
};

// ---------- 戏里新加的小动作配的声（起组、转组第三轮交卷列的） ----------
// - 井口：两人砸下来以前蹭下来的碎石先砸到井底（02-追兵落城 的 shaftPebbles，照每颗落到井底的时刻挑五颗配声）；也填上段头那 0.9 秒全静（听音 12-03）
// - 7-趁乱取卷：拿出古卷一声翻纸、收进怀里一声衣料响（原版拿东西没声，这两下画面上看得见，转组把古卷画出来了）
// - 7-碎盾：护盾碎了以后实心碎片悬在半空那一秒多，三声紫水晶脆响当余响（碎玻璃那一声原版 block.glass.break 已在碎的那一刻）
// - 7-撤：刘心忠一把揪住黄叛左肩那一下一声衣料响（合组第四轮插了「拽」近景，看得见手揪上去；比「走！」早 0.1 秒，压低免得盖住台词头）
const PEBBLE_PICK = [0, 0.2, 0.45, 0.7, 0.92];
const detailCues = (): Cue[] => {
  const hits = shaftPebbles.motes
    .map((m) => ({ t: m.sec + (m.p[2] - shaftPebbles.floor) / m.speed, at: [m.p[0], m.p[1], shaftPebbles.floor] as V3, life: m.sec + m.life }))
    .filter((h) => h.t <= h.life)
    .sort((a, b) => a.t - b.t);
  const pebbles = hits.length
    ? PEBBLE_PICK.map((q, i): Cue => {
        const h = hits[Math.min(hits.length - 1, Math.round(q * (hits.length - 1)))]!;
        const story = round3(h.t);
        return i % 2 ? { story, asset: variant('音效/block.pointed_dripstone.land', 5, story), lufs: -26, at: h.at, label: '井底碎石', tier: '中' } : { story, asset: variant('音效/block.gravel.hit', 4, story), lufs: -24, at: h.at, label: '井底碎石', tier: '中' };
      })
    : [];
  const tomeAt = beats['7-趁乱取卷'].liYing(woolTimes.take).pose.loc as V3;
  const tome: Cue[] = [
    { story: storyOf('7-趁乱取卷', woolTimes.take), asset: variant('音效/item.book.page_turn', 3, storyOf('7-趁乱取卷', woolTimes.take)), lufs: -26, at: tomeAt, label: '拿古卷', tier: '中' },
    // 收进怀里在 tuck=2.80→2.98s 完成，校准到 tuck+0.08s（2.88s），避免落到 3.08s 起跳上墙之后
    { story: round3(storyOf('7-趁乱取卷', woolTimes.tuck) + 0.08), asset: variant('音效/item.armor.equip_generic', 6, storyOf('7-趁乱取卷', woolTimes.tuck)), peak: -22, at: tomeAt, label: '收进怀里', tier: '中' },
  ];
  // 碎的那一下认戏里 shieldHits 记了 shatter 的那一下（不引 护盾.ts：它经 打击.ts 引了方块格资产，anim cues 打包声音时解析不了）
  const shimmer = segmentPlan.flatMap((seg) =>
    (beats[seg.key as SegKey].shieldHits ?? [])
      .filter((h) => h.shatter)
      .flatMap((h): Cue[] => {
        const shatter = storyOf(seg.key as SegKey, h.t);
        return [0.55, 1.0, 1.5].map((dt, i): Cue => ({ story: round3(shatter + dt), asset: variant('音效/block.amethyst_block.hit', 12, shatter + dt), lufs: -27 - 2 * i, rate: 1.3, at: h.at, label: '碎片余响', tier: '中' }));
      }),
  );
  const grab = storyOf('7-撤', retreatTimes.grabA);
  const shoulder = beats['7-撤'].huangPan(retreatTimes.grabA).pose.loc as V3;
  const yank: Cue = { story: grab, asset: variant('音效/item.armor.equip_generic', 6, grab), peak: -24, at: [shoulder[0], shoulder[1], shoulder[2] + 1.4], label: '揪肩', tier: '中' };
  // 6-风矢借道 四段收刀（f=219 合鞘 efn.yamato_in 原样保留，在血振与推刀入鞘补极轻破风和磨鞘，绝不扰动 19.650s 咔）
  const windSheathe = storyOf('6-风矢借道', windArrowTimes.sheathe);
  const windClick = storyOf('6-风矢借道', windArrowTimes.click);
  const windLi = beats['6-风矢借道'].liYing(windArrowTimes.click).pose.loc as V3;
  const sheatheDetail: Cue[] = [
    { story: round3(windSheathe), asset: '音效/efn.whoosh_light_1', lufs: -23, rate: 1.35, at: windLi, label: '血振破风', tier: '中', len: 0.25, fade: 0.1 },
    { story: round3(windClick - 0.18), asset: '音效/block.grindstone.use.1', lufs: -26, rate: 1.9, at: windLi, label: '推刀入鞘', tier: '中', len: 0.13, fade: 0.05 },
  ];
  // 7-监守者钻出（既有白羊毛无声西跃）与 7-碎盾（黄叛贴地翻滚、李樱白羊毛轻功西撤）：替换被过滤掉的石地 jumpTakeoff 为轻盈布料与掠风
  const emergeJump = storyOf('7-监守者钻出', emergeTimes.liJump0);
  const emergeAt = beats['7-监守者钻出'].liYing(emergeTimes.liJump0).pose.loc as V3;
  const hpRoll = storyOf('7-碎盾', shieldTimes.hpRoll0);
  const hpRollAt = beats['7-碎盾'].huangPan(shieldTimes.hpRoll0).pose.loc as V3;
  const liLeave = storyOf('7-碎盾', shieldTimes.liLeave);
  const liLeaveAt = beats['7-碎盾'].liYing(shieldTimes.liLeave).pose.loc as V3;
  const agileMoves: Cue[] = [
    { story: round3(emergeJump + 0.01), asset: '音效/item.armor.equip_generic.2', peak: -27, at: emergeAt, label: '轻跃衣料', tier: '中' },
    { story: round3(emergeJump + 0.03), asset: '音效/efn.whoosh_light_3', lufs: -27, rate: 1.35, at: emergeAt, label: '轻跃掠风', tier: '中', len: 0.28, fade: 0.12 },
    { story: round3(hpRoll), asset: '音效/item.armor.equip_generic.3', peak: -21, at: hpRollAt, label: '翻滚衣料', tier: '中' },
    { story: round3(hpRoll + 0.01), asset: '音效/efn.whoosh_light_2', lufs: -20, rate: 1.25, at: hpRollAt, label: '翻滚掠风', tier: '中', len: 0.3, fade: 0.12 },
    { story: round3(liLeave + 0.04), asset: '音效/efn.whoosh_light_1', lufs: -21, rate: 1.35, at: liLeaveAt, label: '轻功掠风', tier: '中', len: 0.34, fade: 0.14 },
    { story: round3(liLeave + 0.42), asset: '音效/efn.whoosh_light_4', lufs: -22, rate: 1.4, at: beats['7-碎盾'].liYing(shieldTimes.liLeave + 0.4).pose.loc as V3, label: '轻功掠风', tier: '中', len: 0.34, fade: 0.14 },
  ];
  // 7-借刀 暴吼掀飞白羊毛与狂风尘浪：补一声低频气浪狂风
  const roarPush = storyOf('7-借刀', borrowTimes.roarPushA);
  const roarAt = beats['7-借刀'].warden?.(borrowTimes.roarPushA)?.p;
  const roarGust: Cue[] = roarAt ? [{ story: round3(roarPush), asset: '音效/item.elytra.flying', lufs: -18, rate: 0.72, at: roarAt, label: '暴吼气浪', tier: '重', len: 0.85, fade: 0.45 }] : [];
  // 7-趁乱取卷 72/84.5 m/s 破风入屋 + 零羊毛硬落鞋底磨石急刹
  const lootIn = storyOf('7-趁乱取卷', woolTimes.run0);
  const lootHop = storyOf('7-趁乱取卷', woolTimes.hop);
  const lootLand = storyOf('7-趁乱取卷', woolTimes.land);
  const lootLandAt = beats['7-趁乱取卷'].liYing(woolTimes.land).pose.loc as V3;
  const lootMotion: Cue[] = [
    { story: round3(lootIn + 0.02), asset: '音效/efn.whoosh_light_2', lufs: -21, rate: 1.3, at: beats['7-趁乱取卷'].liYing(woolTimes.run0).pose.loc as V3, label: '入屋破风', tier: '中', len: 0.28, fade: 0.12 },
    { story: round3(lootHop + 0.02), asset: '音效/efn.whoosh_light_3', lufs: -20, rate: 1.35, at: beats['7-趁乱取卷'].liYing(woolTimes.hop).pose.loc as V3, label: '翻墙破风', tier: '中', len: 0.32, fade: 0.12 },
    { story: round3(lootLand + 0.01), asset: '音效/block.grindstone.use.1', lufs: -21, rate: 0.88, at: lootLandAt, label: '硬落滑刹', tier: '中', len: 0.3, fade: 0.12 },
  ];
  // 7-交手 被迫硬架滑退 5.2m 火星磨石与犁沟碎石 + 103 m/s 爆发西北侧闪瞬身破空
  const clashStory = storyOf('7-交手', strikeTimes.clash);
  const slideEndStory = storyOf('7-交手', strikeTimes.slideEnd);
  const clashLiAt = beats['7-交手'].liYing(strikeTimes.clash).pose.loc as V3;
  const dodgeStory = storyOf('7-交手', strikeTimes.dodge0);
  const dodgeAt = beats['7-交手'].liYing(strikeTimes.dodge0).pose.loc as V3;
  const strikeMotion: Cue[] = [
    { story: round3(clashStory + 0.06), asset: '音效/block.grindstone.use.3', lufs: -18, rate: 0.74, at: clashLiAt, label: '硬架滑退', tier: '中', len: round3(Math.max(0.35, slideEndStory - clashStory)), fade: 0.22 },
    { story: round3(clashStory + 0.2), asset: '音效/block.deepslate_bricks.break.2', lufs: -22, rate: 0.9, at: clashLiAt, label: '滑退犁沟', tier: '中' },
    { story: round3(clashStory + 0.38), asset: '音效/block.deepslate_bricks.break.5', lufs: -24, rate: 0.96, at: clashLiAt, label: '滑退犁沟', tier: '中' },
    { story: round3(dodgeStory), asset: '音效/epicfight.sfx.entity_move', peak: -11, rate: 1.15, at: dodgeAt, label: '爆发侧闪', tier: '重' },
    { story: round3(dodgeStory + 0.01), asset: '音效/efn.whoosh_heavy_1', lufs: -17, rate: 1.38, at: dodgeAt, label: '侧闪破空', tier: '重', len: 0.3, fade: 0.14 },
  ];
  // 7-传送脱身 镜 5「东逃惊回」（动作秒 3.05s = 画面秒 3.267s）：百米外冷青音爆气浪扑背 + 双人急刹鞋底刮擦
  const shockWave = storyOf('7-传送脱身', warpTimes.shockWave);
  const brakeAt = beats['7-传送脱身'].huangPan(warpTimes.shockWave).pose.loc as V3;
  const farWave: Cue[] = [
    { story: round3(shockWave), asset: '音效/cataclysm.remnant_shockwave', lufs: -20, rate: 0.72, at: brakeAt, label: '远距气浪', tier: '重', len: 0.75, fade: 0.35 },
    { story: round3(shockWave + 0.02), asset: '音效/item.elytra.flying', lufs: -22, rate: 0.85, at: brakeAt, label: '气浪掠风', tier: '中', len: 0.65, fade: 0.35 },
    { story: round3(shockWave + 0.08), asset: '音效/block.grindstone.use.2', lufs: -22, rate: 0.92, at: brakeAt, label: '急刹刮擦', tier: '中', len: 0.36, fade: 0.16 },
  ];
  return [...pebbles, ...tome, ...shimmer, yank, ...sheatheDetail, ...agileMoves, ...roarGust, ...lootMotion, ...strikeMotion, ...farWave];
};

// ---------- 第 7 条 100–120 m/s 极速火箭跳、爆墙/贯墙/爆楼厚度分层（按采样峰值控电并错峰 40–65 ms 避开主爆采样峰防削波） ----------
// 6-拆恼鬼 甩炮：炮擦身而过一声破空（擦头顶、擦背、擦着过墙根那三下近的放重破空），炮撕 L1 那一下一舔火（羊毛炸开另有），旋子带一口风，刘心忠拿杖一指
const dodgeCues = (): Cue[] => {
  const story = (a: number) => storyOf('6-拆恼鬼', a);
  return [
    ...chaseSounds.passes.map((p): Cue => {
      const at = story(p.t);
      return p.near
        ? { story: round3(at - 0.07), asset: numbered('音效/efn.whoosh_heavy', 4, at), lufs: -17, rate: 1.15, at: p.at, label: '炮擦身', tier: '重', len: 0.42, fade: 0.18 }
        : { story: round3(at - 0.05), asset: numbered('音效/efn.whoosh_light', 4, at), lufs: -23, rate: 1.1, at: p.at, label: '炮掠过', tier: '中', len: 0.32, fade: 0.12 };
    }),
    { story: round3(story(chaseSounds.tear.t)), asset: '音效/entity.blaze.shoot', lufs: -21, rate: 1.25, at: chaseSounds.tear.at, label: '炮舔地', tier: '中', len: 0.45, fade: 0.2 },
    { story: round3(story(chaseSounds.xuanzi.t) + 0.02), asset: '音效/efn.whoosh_light_3', lufs: -21, rate: 1.3, at: chaseSounds.xuanzi.at, label: '旋子带风', tier: '中', len: 0.3, fade: 0.12 },
    { story: round3(story(chaseSounds.guide.t)), asset: variant('音效/entity.evoker.cast_spell', 2, story(chaseSounds.guide.t)), lufs: -21, at: chaseSounds.guide.at, label: '杖一指', tier: '中', len: 0.6, fade: 0.25 },
  ];
};

const highSpeedCues = (): Cue[] => {
  const out: Cue[] = [];
  const pushRocket = (story: number, at: V3, peakBoost = -12, rate = 1.05) => {
    out.push(
      { story: round3(story + 0.045), asset: '音效/epicfight.skill.rocket_jump', peak: peakBoost, rate, at, label: '极速推冲', tier: '中', len: 0.65, fade: 0.35 },
      { story: round3(story + 0.075), asset: numbered('音效/efn.whoosh_heavy', 4, story + 0.075), peak: peakBoost - 1, rate: round3(rate + 0.16), at, label: '极速破空', tier: '中', len: 0.42, fade: 0.2 },
    );
  };
  // 6-风矢借道 22.10s 105 m/s 火箭跳
  const arrowRocket = allHits.find((h) => h.seg === '6-风矢借道' && h.kind === 'explosion' && h.story > segmentSpans['6-风矢借道'].start + 5.8 && h.story < segmentSpans['6-风矢借道'].start + 6.4);
  if (arrowRocket) pushRocket(arrowRocket.story, arrowRocket.at, -12, 1.04);
  // 6-破墙追击 弹射：炮在黄叛脚后跟炸开把他崩出去（出膛 190 米/秒，从「弹射」的机位旁 2 米擦过），推冲、破空比火箭跳重 2 dB；
  //   刘心忠两帧后炸自己脚下平射上墙顶，在那一镜 50 米外，轻一档
  pushRocket(storyOf('6-破墙追击', chaseTimes.launch), beats['6-破墙追击'].huangPan(chaseTimes.launch).pose.loc as V3, -10, 1.0);
  pushRocket(storyOf('6-破墙追击', chaseTimes.liuBoost), beats['6-破墙追击'].liuXinzhong(chaseTimes.liuBoost).pose.loc as V3, -14, 1.08);
  // 6-破墙追击 撞碎深色橡木+玄武岩拱门（补木梁断裂脆响）+ 段尾高速飞扑破空
  const archStory = storyOf('6-破墙追击', chaseTimes.arch);
  const archAt = beats['6-破墙追击'].huangPan(chaseTimes.arch).pose.loc as V3;
  const diveStory = storyOf('6-破墙追击', chaseTimes.takeoff);
  const diveAt = beats['6-破墙追击'].huangPan(chaseTimes.takeoff).pose.loc as V3;
  out.push(
    { story: round3(archStory + 0.02), asset: variant('音效/block.wood.break', 4, archStory), peak: -12, rate: 0.82, at: archAt, label: '拱门木裂', tier: '中' },
    { story: round3(diveStory + 0.03), asset: '音效/efn.whoosh_heavy_2', peak: -12, rate: 1.2, at: diveAt, label: '飞扑破空', tier: '中', len: 0.4, fade: 0.18 },
  );
  // 6-拆恼鬼 西矮墙爆墙级贯通大洞（错峰补塌墙厚低频）
  const crashStory = storyOf('6-拆恼鬼', vexTimes.CRASH);
  const crashHit = allHits.find((h) => h.seg === '6-拆恼鬼' && h.kind === 'wall');
  if (crashHit) out.push({ story: round3(crashStory + 0.055), asset: '音效/cataclysm.heavy_smash', peak: -12, rate: 0.8, at: crashHit.at, label: '爆墙塌陷', tier: '中', len: 0.9, fade: 0.45 });
  // 6-迫击炮 118 m/s ROCKET2 火箭跳（该处连环大炮叠层已密，推冲与破空再轻 2 dB 留足余量）
  const rocket2Story = storyOf('6-迫击炮', mortarTimes.ROCKET2);
  const rocket2At = beats['6-迫击炮'].liuXinzhong(mortarTimes.ROCKET2).pose.loc as V3;
  pushRocket(rocket2Story, rocket2At, -14, 1.08);
  // 7-碎盾 刘心忠 109.2 m/s 碎盾轰飞破风 + 两发 113.6 / 108 m/s 超高速火箭跳
  const shatterStory = storyOf('7-碎盾', shieldTimes.shatter);
  const shatterAt = beats['7-碎盾'].liuXinzhong(shieldTimes.shatter).pose.loc as V3;
  out.push({ story: round3(shatterStory + 0.04), asset: '音效/efn.whoosh_heavy_2', peak: -11, rate: 1.15, at: shatterAt, label: '轰飞破风', tier: '中', len: 0.5, fade: 0.22 });
  const r10a = storyOf('7-碎盾', shieldTimes.rocket);
  pushRocket(r10a, beats['7-碎盾'].liuXinzhong(shieldTimes.rocket).pose.loc as V3, -13, 1.06);
  const r10b = storyOf('7-碎盾', shieldTimes.blast);
  pushRocket(r10b, beats['7-碎盾'].liuXinzhong(shieldTimes.blast).pose.loc as V3, -13, 1.08);
  // 7-交手 112 m/s 追踪炮爆楼级 R=6.0 轰塌高墙与 #240 半壁（错峰补塌楼厚低频）
  const houseBlast = storyOf('7-交手', strikeTimes.mortarHit);
  const houseHit = allHits.find((h) => h.seg === '7-交手' && h.kind === 'explosion');
  if (houseHit) out.push({ story: round3(houseBlast + 0.055), asset: '音效/cataclysm.heavy_smash', peak: -11, rate: 0.78, at: houseHit.at, label: '爆楼塌陷', tier: '中', len: 1.1, fade: 0.55 });
  // 7-传送脱身 120 m/s 贯街音爆轰塌西巷尾整栋废墟（错峰补爆楼塌陷冲击）
  const trenchHit = storyOf('7-传送脱身', warpTimes.hitA);
  const boomEnd = allBooms.find((b) => b.seg === '7-传送脱身')?.target;
  if (boomEnd) out.push({ story: round3(trenchHit + 0.065), asset: '音效/cataclysm.heavy_smash', peak: -11, rate: 0.75, at: boomEnd, label: '贯街塌楼', tier: '中', len: 1.2, fade: 0.6 });
  // 7-撤 两发 112 / 115 m/s 极速火箭跳
  for (const h of allHits.filter((x) => x.seg === '7-撤' && x.kind === 'explosion')) pushRocket(h.story, h.at, -13, 1.06);
  return out;
};

// 同一刻炸开好几格羊毛（7-交手 炸罩整罩 21 块一齐崩飞）：一格一声的话同一刻同一个变体，去重只剩一声，听不出整罩炸开。
// 按块数叠 1～3 声不同变体、错开几十毫秒、后两声轻一点（一两格的照旧一声）；落地不另配：落在爆炸尾音、监守者落地那几声里
const WOOL_LAYERS = [{ dt: 0, peak: -12, rate: 1 }, { dt: 0.022, peak: -15, rate: 0.92 }, { dt: 0.05, peak: -17, rate: 1.07 }] as const;
const woolBursts = (): Cue[] =>
  [...new Set(allWoolGone.map((g) => g.story))].flatMap((story) => {
    const group = allWoolGone.filter((g) => g.story === story);
    const layers = group.length >= 6 ? 3 : group.length >= 3 ? 2 : 1;
    const first = pickVariant(4, story);
    return WOOL_LAYERS.slice(0, layers).map((l, k): Cue => ({
      story: round3(story + l.dt),
      asset: `音效/block.wool.break.${1 + ((first - 1 + k) % 4)}`,
      peak: l.peak,
      rate: l.rate,
      at: cellMid(group[Math.floor((k * group.length) / layers)]!.cell),
      label: '羊毛炸开',
      tier: '中',
    }));
  });

/** 去挤：一齐冒出来的恼鬼只放一声召唤；冲锋 0.12 秒内只放一声、一秒最多三声；低吼前后 1.5 秒有它别的叫声就不放；脚步 0.07 秒内只放一声 */
const VOCAL = new Set(['钻出', '嗅', '吼', '攻击', '监守者受伤', '触须']);
const declutter = (cues: Cue[]): Cue[] => {
  const kept: Cue[] = [];
  for (const c of cues) {
    const same = kept.filter((k) => k.label === c.label);
    if (c.label === '召唤恼鬼' && same.some((k) => c.story - k.story < 1.5)) continue;
    if (c.label === '恼鬼冲' && (same.some((k) => c.story - k.story < 0.12) || same.filter((k) => c.story - k.story < 1).length >= 3)) continue;
    if (c.label === '低吼' && cues.some((k) => VOCAL.has(k.label) && Math.abs(k.story - c.story) < 1.5)) continue;
    // 疾跑一秒七八步，挨得比 0.07 秒还近的（两人同时跑）只放一声
    if (c.label === '脚步' && same.some((k) => c.story - k.story < 0.07)) continue;
    // 次元斩这几下自带收刀声（收刀、次元斩咔），刀归鞘那一声不重放
    if (c.label === '收刀咔' && cues.some((k) => (k.label === '收刀' || k.label === '次元斩咔') && Math.abs(k.story - c.story) < 0.35)) continue;
    kept.push(c);
  }
  return kept;
};

let cached: { cues: Cue[] } | undefined;
const allCues = () => {
  if (!cached) {
    const sampled = alignWindArrowShots(sampledCues());
    const emerge = sampled.find((c) => c.label === '钻出')?.story;
    cached = { cues: declutter([...eventCues(), ...sampled, ...ambientCues(), ...undergroundBeatCues(emerge), ...overheadWhooshCues(), ...takeoffCues(), ...slideCues(), ...fluidCues(), ...fanCues(), ...chargedShotCues(), ...borrowShotCues(), ...detailCues(), ...dodgeCues(), ...highSpeedCues(), ...lootChaosCues()].sort((p, q) => p.story - q.story)) };
  }
  return cached.cues;
};

// ---------- 死静：第四声之后头一声收刀（剧本「收刀入鞘，「咔」，在一片死静里特别响」） ----------
// 它前 0.6 秒把还在响的都淡掉（第四声的尖啸、地面一震、洞穴声、感测体），到它后 0.45 秒不起别的声（再往后地裂接上）；跨进下一场接着放的也不接了
const SILENCE_BEFORE = 0.6;
const SILENCE_AFTER = 0.45;
let silenceCache: { at: number | undefined } | undefined;
const silenceClick = () => {
  if (!silenceCache) {
    const fourth = allShrieks.find((s) => s.warning === 4);
    silenceCache = { at: fourth ? allCues().find((c) => c.label === '收刀咔' && c.story > fourth.story)?.story : undefined };
  }
  return silenceCache.at;
};
const applySilence = (scene: SceneKey, list: Sfx[]): Sfx[] => {
  const click = silenceClick();
  if (click === undefined) return list;
  const start = sceneSpans[scene].start;
  if (click < start || click >= sceneSpans[scene].end) return list;
  const ws = round3(click - SILENCE_BEFORE - start), we = click + SILENCE_AFTER - start, clickAt = round3(click - start);
  return list.flatMap((x) => {
    const at = (x.在 as { sec: number }).sec;
    if (Math.abs(at - clickAt) < 1e-3 && x.name?.startsWith('收刀咔')) return [x];
    if (at >= ws && at < we) return [];
    if (at >= ws) return [x];
    // 文件长短这里拿不到：最长的是尖啸（6.5 秒），早 7 秒以前起的早放完了，不动
    const ownEnd = x.end && '长秒' in x.end ? at + x.end.长秒 : x.end && 'sec' in x.end ? x.end.sec : Infinity;
    if (ownEnd <= ws || at < ws - 7) return [x];
    // 刚起就要收的（不到 0.15 秒）只剩一声「噗」，不放
    if (ws - at < 0.15) return [];
    return [{ ...x, end: { sec: ws }, fadeOutSec: round3(Math.min(SILENCE_BEFORE, ws - at)), cutReason: '收刀那一声前后死静（剧本）' }];
  });
};

// 同一个文件、同一个速率 45 毫秒内又放一遍的只留第一声：一刀斩三只恼鬼（三声死）、两只感测体同时停、一刀三箭三下招架隔 25 毫秒，
// 变体少（恼鬼死只有 2 个）或分层预设里那层只有一个文件（clash、trident 咔），同一个波形错开几十毫秒叠起来是梳状滤波，听着发尖、发虚（听音 12-03：片 38–40 秒、44.5–46.8 秒高频比全片中位高 14 dB）
const ECHO_SEC = 0.045;
// 只管刀、招架、拳脚这几种（爆炸、落地、撞墙两下挨着的，同文件那条已经去掉重的）
const ECHO_KINDS = new Set(['parry', 'clash', 'slash', 'cleave', 'kick', 'punch']);
const ECHO_KEEP = ['金属', '刃切', '入肉', '肉击'];
const dropEchoes = (list: Sfx[]): Sfx[] => {
  const kept = new Map<string, { sec: number; rate: number }[]>();
  const order = list.map((x, i) => ({ x, i, sec: (x.在 as { sec: number }).sec })).sort((a, b) => a.sec - b.sec || a.i - b.i);
  const drop = new Set<number>();
  for (const { x, i, sec } of order) {
    const asset = (x as { asset?: string }).asset;
    if (!asset) continue;
    const rate = (x as { 速率?: number }).速率 ?? 1;
    const prev = kept.get(asset) ?? [];
    if (prev.some((k) => sec - k.sec < ECHO_SEC && Math.abs(rate / k.rate - 1) < 0.02)) drop.add(i);
    else kept.set(asset, [...prev, { sec, rate }]);
  }
  return list.filter((_, i) => !drop.has(i));
};

// 戏里同一下常两头都记：打中（停顿、闪光、伤害）加环境交互（碎格、尘、裂纹），两头配的是同一套分层预设，同一刻放两遍叠出 +6 dB（全场 18 处，6-破墙追击 占 9 处）；
// 声音只跟打中那份，环境交互那份不放。种类对上、同一刻、离得不到阈值算同一下（爆坑 smash 坑心常在双拳前方 3～4 格，阈值放宽到 5 格避免 7-碎盾 1.05s 跳砸重放两遍）
const HIT_KIND_OF_ENV: Record<EnvImpact['kind'], HitKind> = { landing: 'land', wall: 'wall', smash: 'hammer' };
const echoesHit = (e: EnvImpact) =>
  allHits.some((h) => h.kind === HIT_KIND_OF_ENV[e.kind] && Math.abs(h.story - e.story) < 0.01 && dist(h.at, e.at) < (e.kind === 'smash' ? 5.0 : 1.5));

// 地底震（6-第四声 段尾那三震）拖到场尾的余音收 5 帧（规矩「余音淡出」）：下一场一开头监守者就从这片裂开的地里钻出来，钻出的轰隆声（entity.warden.emerge）从段缝起接上
const SEAM_FADE = 5 / 60;
const fadeAtSceneEnd = (scene: SceneKey, list: Sfx[]): Sfx[] => {
  const dur = round3(sceneSpans[scene].end - sceneSpans[scene].start);
  return list.map((x) => {
    const at = (x.在 as { sec: number }).sec;
    const ownEnd = x.end && '长秒' in x.end ? at + x.end.长秒 : Infinity;
    if (ownEnd <= dur) return x;
    return { ...x, end: { sec: dur }, fadeOutSec: Math.min(SEAM_FADE, x.fadeOutSec ?? SEAM_FADE), cutReason: '地底震的尾巴收在场尾：下一场一开头监守者从这片地里钻出来，钻出的轰隆声接上' };
  });
};

/** 把某条未放完的音效在指定场秒 cutAt 前平滑淡出；若在切点前 40 ms 内才起音（或已过切点）则直接裁掉避免残响 */
const trimSfxAt = (x: Sfx, cutAt: number, fadeSec: number, cutReason: string): Sfx[] => {
  const at = (x.在 as { sec: number }).sec;
  if (at >= cutAt - 0.04) return [];
  const rate = (x as { 速率?: number }).速率 ?? 1;
  const inSec = (x as { 入点秒?: number }).入点秒 ?? 0;
  const ownEnd =
    x.end && '长秒' in x.end
      ? at + x.end.长秒
      : x.end && 'sec' in x.end
        ? x.end.sec
        : at + Math.max(0.2, (estimateAssetDur((x as { asset?: string }).asset) - inSec) / rate);
  if (ownEnd <= cutAt) return [x];
  // 向下取整到毫秒，保证 endSec - fadeOutSec >= startSec，防止四舍五入超出剩余时长导致场声音退回非零尾增益
  const fade = Math.floor(Math.min(fadeSec, cutAt - at) * 1000) / 1000;
  if (fade <= 0) return [];
  return [{ ...x, end: { sec: cutAt }, fadeOutSec: fade, cutReason }];
};

/** 场尾还没放完的脚步声收 5 帧：段长一变，按故事秒挑的变体跟着换，换到长一点的那条就拖过场缝被截（12-05 六轮 6-第四声 段尾那一步）；脚步没有要带进下一场的余音 */
const fadeStepsAtSceneEnd = (scene: SceneKey, list: Sfx[]): Sfx[] => {
  if (scene === lastScene) return list;
  const dur = round3(sceneSpans[scene].end - sceneSpans[scene].start);
  return list.flatMap((x) => (x.name?.startsWith('脚步') || x.name?.startsWith('重踩') ? trimSfxAt(x, dur, SEAM_FADE, '脚步声收在场尾：下一场换了地方，脚步没有余音要带过去') : [x]));
};

/** 场 2（7-监守者之怒）三处百米空间跳切：
 *  1) 7-趁乱取卷 尾 → 7-交手 镜 1：#240 西侧跃墙声在段缝收 5 帧淡出，不串入 85m 外北墙东段；
 *  2) 7-传送脱身 段尾（远望烟海）：西巷音爆长尾在段缝前淡净，不压 7-撤 开头的嗅；
 *  3) 7-撤 镜 2「震天怒吼」→ 镜 3「揪肩」：西巷沟头近距声退净；吼声带过切点 0.45 秒再淡（远处一吼、两人拔腿就跑，第六轮删了「走！」） */
const applyCutMargins = (scene: SceneKey, list: Sfx[]): Sfx[] => {
  if (scene !== lastScene) return list;
  const s0 = sceneSpans[scene].start;
  const lootEnd = round3(segmentSpans['7-趁乱取卷'].end - s0);
  const lootTailStart = round3(storyAt('7-趁乱取卷', woolTimes.wallCut - 0.15) - s0);
  const deadShot = round3(segmentSpans['7-传送脱身'].end - s0);
  const retreatStart = round3(segmentSpans['7-撤'].start - s0);
  const eastCut = round3(storyAt('7-撤', retreatTimes.shotGo) - s0);
  const eastVoiceFade = round3(eastCut + 0.04);
  const eastRoarFade = round3(eastCut + 0.45);
  const boom1Idx = allBooms.findIndex((b) => b.seg === '7-传送脱身');
  const boom1Prefix = boom1Idx >= 0 ? `音爆${boom1Idx}-` : undefined;
  return list.flatMap((x) => {
    const at = (x.在 as { sec: number }).sec;
    const name = x.name ?? '';
    // 1) 7-趁乱取卷 末尾跃墙/落地（以及落在 7-交手 段首的延迟碎石）收在段缝 23.80s
    const fromLootWall = name.startsWith('起跳') && at >= lootTailStart && at < lootEnd;
    if (fromLootWall) return trimSfxAt(x, lootEnd, SEAM_FADE, '7-趁乱取卷 段尾硬切至 85m 外北墙东段，#240 跃墙尾音收在段缝');
    // 2) 7-传送脱身 音爆 1 长尾在段尾前淡净
    if (boom1Prefix && name.startsWith(boom1Prefix)) return trimSfxAt(x, deadShot, 0.35, '7-传送脱身 段尾切 7-撤 西巷沟头，音爆长尾淡净');
    // 3) 7-撤 镜 2→镜 3 瞬切百米外东豁口：西巷沟头近距声退净，吼声带过切点再淡
    if (at >= retreatStart - 0.05 && at < eastCut) {
      if (name.startsWith('吼')) return trimSfxAt(x, eastRoarFade, 0.4, '7-撤 切回百米外东豁口，西巷吼声带过切点渐远收净');
      if (name.startsWith('嗅') || name.startsWith('心跳') || name.startsWith('触须') || name.startsWith('监守者脚步') || name.startsWith('landing环境')) {
        return trimSfxAt(x, eastVoiceFade, 0.18, '7-撤 切回百米外东豁口，西巷近距声退净');
      }
    }
    return [x];
  });
};

export const sceneSounds = (scene: SceneKey): Sfx[] => {
  const out: Sfx[] = [];
  allHits.forEach((h, i) => {
    const p = place(scene, h.story);
    if (!p || p.inSec > 0) return;
    const layers = h.sound === 'quake' ? fadeAtSceneEnd(scene, hitSounds(p.at, h, i)) : hitSounds(p.at, h, i);
    // 同一种打中 60 毫秒内接连几下（一刀三箭、一刀斩三只恼鬼）：后面几下只留本体那层（金属、刃切、入肉、肉击），撞、咔、冲击、低频、呼啸让第一下出，挤在一起只会发尖发糊
    const echo = ECHO_KINDS.has(h.kind) && allHits.some((g, j) => j !== i && g.kind === h.kind && h.story - g.story > 0 && h.story - g.story < 0.06);
    out.push(...(echo ? layers.filter((x) => ECHO_KEEP.some((k) => x.name?.endsWith(`-${k}`))) : layers));
  });
  // 护盾挨打记在戏的 shieldHits（裂纹、碎片在 护盾.ts 画），不进 hits，打中那一路配不到声：没碎的砸盾、碎的碎盾，力度同打中
  shieldStrikes().forEach((s, i) => {
    const p = place(scene, s.story);
    if (!p || p.inSec > 0) return;
    const d = dist(camPosAt(s.story), s.at);
    const o: HitOptions = { strength: Math.min(1, Math.max(0.35, s.strength / 2.2)), distance: d < 10 ? 'near' : d < 28 ? 'mid' : 'far', prefix: `${s.shatter ? '碎盾' : '砸盾'}${i}@${round3(s.story)}`, seed: 6000 + i, gainDb: SFX_TRIM_DB };
    out.push(...(s.shatter ? shieldShatter(p.at, o) : shieldPunch(p.at, o)));
  });
  const lootEndStory = segmentSpans['7-趁乱取卷'].end;
  const lootTailStory = storyAt('7-趁乱取卷', woolTimes.wallCut - 0.15);
  getEnvImpacts().forEach((e, i) => {
    const p = place(scene, e.story);
    if (!p || p.inSec > 0 || echoesHit(e)) return;
    const d = dist(camPosAt(e.story), e.at);
    const o: HitOptions = { strength: Math.min(1, Math.max(0.35, e.strength / 2.2)), distance: d < 10 ? 'near' : d < 28 ? 'mid' : 'far', prefix: `${e.kind}环境${i}@${round3(e.story)}`, seed: 5000 + i, gainDb: SFX_TRIM_DB };
    const layers = e.kind === 'landing' ? jumpLanding(p.at, o) : e.kind === 'smash' ? hammerSmash(p.at, o) : wallSmash(p.at, o);
    // 7-趁乱取卷 末尾 #240 跃墙落地（含延后碎石）在段缝收 5 帧淡出，避免延迟碎石掉进 85m 外 7-交手 镜 1 北墙东段
    if (scene === lastScene && e.story >= lootTailStory && e.story < lootEndStory) {
      const cutAt = round3(lootEndStory - sceneSpans[scene].start);
      for (const l of layers) out.push(...trimSfxAt(l, cutAt, SEAM_FADE, '7-趁乱取卷 段尾硬切至 85m 外北墙东段，#240 落地尾音收在段缝'));
    } else out.push(...layers);
  });
  allBooms.forEach((b, i) => {
    const p = place(scene, b.fireStory);
    const c = place(scene, b.story);
    if (b.cutStory !== undefined) {
      // 被打断：只放蓄力，截在打断那一刻、淡 0.06 秒；打断以后才起的层不放
      if (!c || c.inSec > 0) return;
      const cutAt = round3(b.cutStory - sceneSpans[scene].start);
      for (const layer of sonicCharge(c.at, { prefix: `音爆${i}`, seed: 2000 + i, gainDb: SFX_TRIM_DB })) {
        const at = (layer.在 as { sec: number }).sec;
        if (at >= cutAt - 0.05) continue;
        const ownEnd = layer.end && '长秒' in layer.end ? at + layer.end.长秒 : Infinity;
        out.push(ownEnd <= cutAt ? layer : { ...layer, end: { sec: cutAt }, fadeOutSec: 0.06 });
      }
      return;
    }
    // 打到那一声对着画面上打到的那一刻（音爆计划的 hitSec）：原来写死出手后 0.14 秒，7-碎盾 实际 0.157（早 18 毫秒）、7-传送脱身 0.064（晚 76 毫秒，差 4 帧多）
    const hitDelaySec = round3(getAllBoomFx()[i]!.plan.hitSec - b.fireStory);
    if (p && p.inSec === 0) out.push(...sonicAttack(p.at, { prefix: `音爆${i}`, seed: 2000 + i, hitDelaySec, wall: true, gainDb: SFX_TRIM_DB }));
  });
  // 脚步、心跳这类轻档没有 durSec、不往下一场接：踩在场尾的那一步余音收在场尾（场 1 → 场 2 换地方硬切）。
  //   脚步变体按故事秒挑，前面段长一变就可能挑到 1 秒长的那条、拖过场缝被硬截（6-破墙追击 改短时 6-第四声 末那一步就是）
  const sceneDur = round3(sceneSpans[scene].end - sceneSpans[scene].start);
  allCues().forEach((c, i) => {
    const p = place(scene, c.story);
    if (p) {
      const sfx = cueToSfx(c, p.at, p.inSec, i);
      out.push(...(c.tier === '脚步' && scene !== lastScene ? sfx.flatMap((x) => trimSfxAt(x, sceneDur, SEAM_FADE, '场尾那一步的余音收在场缝：下一场换了地方')) : sfx));
    }
    const carry = carryInSec(scene, c);
    const click = silenceClick();
    const silenced = click !== undefined && c.story < click - SILENCE_BEFORE && click < sceneSpans[scene].start;
    if (carry !== undefined && !silenced) out.push(...cueToSfx(c, 0, carry, i, '（接上场）'));
  });
  return endCut(scene, fadeStepsAtSceneEnd(scene, applyCutMargins(scene, applySilence(scene, dropEchoes(out)))));
};
