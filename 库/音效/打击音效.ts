// 打斗的分层打击音效（纯模块，场时间线、段.ts 都能引）：给打中时刻，返回 defineSceneTimeline 的 sound 能直接收的几层音效。
// 为什么分层：用户 12-02 要打中了不光有空间扭曲、还有声音反馈。拿 B 站《设身处地10》比过，我们打中那一下已经比全片平均响 3～7 LU，差在声音本身：原片的撞击声厚、拖得长，
// 单个游戏原声又短又薄。所以一下按几层叠：瞬态（咔、啪，0.1～0.3 秒的高频）、本体（金属、肉、石头本身）、低频（120 Hz 以下的轰，给分量）、
// 尾（碎石、回声、地震，拖 1～4 秒）。素材只用游戏和模组原声。各预设每层为什么这么配写在预设上面。
// 对齐：offsetMs 是这层的对齐点落在打中前后几毫秒，对齐点默认是起音（alignMs 表），破风对最响处。起音同时的几层最响处本来就差几十毫秒（低频涌得慢）；
// 最响处会撞上的，起音错开 10～40 毫秒：峰叠在同一个采样上是相加的，响度只按能量加，错开后峰不叠、400 毫秒的瞬时响度照样都算进去，听着还是一下。
// 响度：每层写目标采样峰值（peakDb，同 放() 的峰值）。各预设整体电平照 64～448 个种子里最坏的真峰值压在 −1.3 dBTP 以下（段母版是 16 位，过 0 就削；
// 变体、碎石时刻不同，叠出来的峰差 3～4 dB），实测的瞬时、短时响度和峰值写在试听夹的 00-说明.md（数据根 run/草稿/1202-0959-工作-打击音效/）。
// 变体、碎石的时刻和音高按 seed 用 mulberry32 挑，同输入同输出。用法：defineSceneTimeline({ ..., sound: [...parryHit(12.35), ...wallSmash('hitWall')] })。
import { clamp01, lerp, mulberry32, pick, type Rng } from '../../engine/core/数学.ts';
import type { SceneSoundDef } from '../../engine/段/窗口段.ts';

/**
 * 打中时刻：场时间线上的秒，或这条时间线的事件名、事件再往后几秒（{ after, addSec }）。写事件的各层也写成 { after: 事件, addSec }，事件挪了跟着走；
 * 事件太靠前、提前起的层算出负秒，defineSceneTimeline 会报（写秒的会从文件里跳过 0 秒前那截）。
 */
export type HitAt = number | string | { after: string; addSec?: number };
/** 离镜头远近 */
export type Distance = 'near' | 'mid' | 'far';
export type HitOptions = {
  /** 打得多重，0～1，默认 1：轻的整体小、低频和尾收得更多、音高略高、尾短，小到听不见的层不出 */
  strength?: number;
  /** 默认 near。mid：瞬态、碎石小得多，低频和尾留得多；far：只剩本体、低频和尾 */
  distance?: Distance;
  /** 片段名前缀（一条时间线里不能重名），默认「预设名 + 时刻」，如「挡箭12.35」「撞墙@hitWall」 */
  prefix?: string;
  /** 挑变体、排碎石的种子，默认按打中时刻：同一刻同一种预设出的一样，换一刻换一组变体 */
  seed?: number;
  /** 整体再加减几 dB（混音里嫌大嫌小时调，不改各层比例） */
  gainDb?: number;
};
/** 一层：defineSceneTimeline 的 sound 条目 */
export type HitSound = SceneSoundDef<never, never>;

/** 层的作用：决定远近、轻重各减多少，和 档 */
type Role = 'transient' | 'body' | 'low' | 'tail' | 'debris' | 'whoosh';
type Layer = {
  /** 片段名的后半截，同一预设里不重 */
  label: string;
  role: Role;
  /** 候选变体，按种子挑一个 */
  assets: readonly string[];
  /** 对齐点落在打中前后几毫秒，负数在打中前 */
  offsetMs: number;
  /** 对齐点：onset 起音（默认）、peak 最响处（whoosh 默认）、start 文件头（有入点秒就是入点那一处） */
  align?: 'onset' | 'peak' | 'start';
  /** 速率（变速变调），默认 1 */
  rate?: number;
  /** 按种子再乱 ±几成速率（连着几下不一样） */
  rateJitter?: number;
  /** 目标采样峰值 dBFS（增益按文件自己的峰值算）。解码就过 0 dBFS 的文件（alignMs 表上注了）渲的时候先削到 0，实际峰值比这里低那么多 */
  peakDb: number;
  inSec?: number;
  /** 只放几秒（尾巴截掉），轻的按强度再短 */
  lenSec?: number;
  fadeOutSec?: number;
};

/**
 * 各文件的对齐点（毫秒，48 kHz 下量）：[起音, 最响 10 ms 的中点]。起音 = 第一个 1 ms 窗 RMS 高过全文件最大 1 ms 窗 −20 dB 处。
 * 解码就过 0 dBFS 的（打包时 ogg 解成 16 位、@remotion/media 也先转 16 位再乘音量，过 0 的先削掉）：clash 最高 +5.3、attack_iron_door +3.1～+3.5、
 * anvil.land +2.0，这几层实际峰值比 peakDb 低这么多；别的在 +1 dB 以内。游戏里放（16 位解码）也一样削。
 */
const alignMs: Readonly<Record<string, readonly [number, number]>> = {
  '音效/efn.parry.1': [40, 55],
  '音效/efn.parry.2': [48, 61],
  '音效/efn.parry.3': [21, 67],
  '音效/efn.parry.4': [21, 37],
  '音效/item.trident.hit.1': [1, 19],
  '音效/item.trident.hit.2': [0, 5],
  '音效/item.trident.hit.3': [0, 5],
  '音效/epicfight.entity.hit.clash': [61, 85],
  '音效/epicfight.entity.hit.blunt.1': [29, 85],
  '音效/epicfight.entity.hit.blunt.2': [33, 73],
  '音效/epicfight.entity.hit.blunt.3': [29, 77],
  '音效/epicfight.entity.hit.blade.1': [27, 123],
  '音效/epicfight.entity.hit.blade.2': [6, 105],
  '音效/epicfight.entity.hit.blade.3': [21, 105],
  '音效/epicfight.entity.weapon.whoosh_sharp': [17, 119],
  '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1': [30, 101],
  '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2': [26, 59],
  '音效/irons_spellbooks.entity.citadel_keeper.sword_impact.3': [27, 71],
  '音效/entity.player.attack.strong.1': [27, 51],
  '音效/entity.player.attack.strong.2': [55, 91],
  '音效/entity.player.attack.strong.3': [34, 73],
  '音效/entity.player.attack.strong.4': [55, 81],
  '音效/entity.player.attack.strong.5': [53, 79],
  '音效/entity.player.attack.strong.6': [24, 51],
  '音效/entity.player.attack.crit.1': [34, 77],
  '音效/entity.player.attack.crit.2': [32, 45],
  '音效/entity.player.attack.crit.3': [24, 51],
  '音效/entity.player.attack.knockback.1': [30, 63],
  '音效/entity.player.attack.knockback.2': [36, 75],
  '音效/entity.player.attack.knockback.3': [30, 95],
  '音效/entity.player.attack.knockback.4': [52, 91],
  '音效/entity.player.attack.sweep.1': [43, 75],
  '音效/entity.player.attack.sweep.2': [25, 67],
  '音效/entity.player.attack.sweep.3': [35, 69],
  '音效/entity.player.attack.sweep.4': [41, 79],
  '音效/entity.player.attack.sweep.5': [29, 59],
  '音效/entity.player.attack.sweep.6': [26, 53],
  '音效/entity.player.attack.sweep.7': [25, 57],
  '音效/cataclysm.remnant_shockwave': [30, 117],
  '音效/cataclysm.remnant_tail_slam_3': [14, 95],
  '音效/cataclysm.remnant_stomp': [0, 517],
  '音效/cataclysm.sword_stomp': [47, 265],
  '音效/cataclysm.monstrosityland': [205, 237],
  '音效/cataclysm.heavy_smash': [58, 351],
  '音效/cataclysm.ignis_impact.1': [1, 35],
  '音效/cataclysm.ignis_impact.2': [2, 23],
  '音效/cataclysm.ignis_impact.3': [2, 23],
  '音效/cataclysm.ignis_shield_break.1': [4, 25],
  '音效/cataclysm.ignis_shield_break.2': [1, 45],
  '音效/cataclysm.ignis_shield_break.3': [1, 59],
  '音效/cataclysm.strongswingattack.1': [13, 97],
  '音效/cataclysm.strongswingattack.2': [15, 77],
  '音效/irons_spellbooks.force_impact': [12, 103],
  '音效/irons_spellbooks.entity.dead_king.attack_slam': [38, 113],
  '音效/irons_spellbooks.spell.sonic_boom.cast': [20, 463],
  '音效/irons_spellbooks.spell.shockwave.cast': [38, 501],
  '音效/entity.warden.attack_impact.1': [59, 303],
  '音效/entity.warden.attack_impact.2': [17, 331],
  '音效/entity.warden.sonic_charge.1': [670, 1549],
  '音效/entity.warden.sonic_charge.2': [750, 1369],
  '音效/entity.warden.sonic_charge.3': [691, 1361],
  '音效/entity.warden.sonic_charge.4': [747, 1407],
  '音效/entity.warden.sonic_boom.1': [8, 519],
  '音效/entity.warden.sonic_boom.2': [8, 189],
  '音效/entity.warden.sonic_boom.3': [8, 731],
  '音效/entity.warden.sonic_boom.4': [8, 369],
  '音效/entity.generic.explode.1': [23, 845],
  '音效/entity.generic.explode.2': [23, 395],
  '音效/entity.generic.explode.3': [24, 231],
  '音效/entity.generic.explode.4': [22, 173],
  '音效/entity.generic.big_fall': [5, 13],
  '音效/entity.firework_rocket.large_blast': [0, 105],
  '音效/entity.firework_rocket.large_blast_far': [11, 119],
  '音效/entity.lightning_bolt.thunder.1': [132, 983],
  '音效/entity.lightning_bolt.thunder.2': [297, 491],
  '音效/entity.lightning_bolt.thunder.3': [67, 83],
  '音效/entity.zombie.attack_iron_door.1': [0, 47],
  '音效/entity.zombie.attack_iron_door.2': [0, 47],
  '音效/entity.zombie.attack_iron_door.3': [0, 47],
  '音效/block.anvil.land': [0, 39],
  '音效/block.beacon.deactivate': [0, 9],
  '音效/block.glass.break.1': [1, 7],
  '音效/block.glass.break.2': [1, 7],
  '音效/block.glass.break.3': [0, 17],
  '音效/item.shield.break': [5, 13],
  '音效/block.amethyst_block.break.1': [0, 7],
  '音效/block.amethyst_block.break.2': [1, 7],
  '音效/block.amethyst_block.break.3': [1, 7],
  '音效/block.amethyst_block.break.4': [2, 7],
  '音效/block.deepslate_bricks.break.1': [0, 5],
  '音效/block.deepslate_bricks.break.2': [0, 7],
  '音效/block.deepslate_bricks.break.3': [0, 7],
  '音效/block.deepslate_bricks.break.4': [1, 5],
  '音效/block.deepslate_bricks.break.5': [1, 5],
  '音效/block.deepslate_bricks.break.6': [1, 7],
  '音效/block.basalt.break.1': [3, 9],
  '音效/block.basalt.break.2': [2, 7],
  '音效/block.basalt.break.3': [1, 7],
  '音效/block.basalt.break.4': [2, 7],
  '音效/block.basalt.break.5': [2, 9],
  '音效/block.stone.break.1': [1, 5],
  '音效/block.stone.break.2': [2, 7],
  '音效/block.stone.break.3': [1, 7],
  '音效/block.stone.break.4': [1, 5],
  '音效/block.gravel.break.1': [4, 25],
  '音效/block.gravel.break.2': [5, 83],
  '音效/block.gravel.break.3': [3, 23],
  '音效/block.gravel.break.4': [2, 19],
  '音效/block.tuff.break.1': [2, 7],
  '音效/block.tuff.break.2': [1, 5],
  '音效/block.tuff.break.3': [1, 7],
  '音效/block.tuff.break.4': [1, 7],
  '音效/block.deepslate.fall.1': [0, 5],
  '音效/block.deepslate.fall.2': [0, 5],
  '音效/block.deepslate.fall.3': [0, 9],
  '音效/block.deepslate.fall.4': [1, 5],
  '音效/block.deepslate.fall.5': [0, 15],
  '音效/block.deepslate.fall.6': [6, 11],
  '音效/block.pointed_dripstone.land.1': [3, 15],
  '音效/block.pointed_dripstone.land.2': [0, 7],
  '音效/block.pointed_dripstone.land.3': [1, 7],
  '音效/block.pointed_dripstone.land.4': [9, 15],
  '音效/block.pointed_dripstone.land.5': [2, 7],
  '音效/efn.whoosh_light_1': [15, 41],
  '音效/efn.whoosh_light_2': [38, 139],
  '音效/efn.whoosh_light_3': [33, 153],
  '音效/efn.whoosh_light_4': [20, 75],
  '音效/efn.whoosh_heavy_1': [70, 203],
  '音效/efn.whoosh_heavy_2': [37, 119],
  '音效/efn.whoosh_heavy_3': [20, 55],
  '音效/efn.whoosh_heavy_4': [70, 203],
  '音效/epicfight.sfx.slam_light': [1, 101],
  '音效/epicfight.sfx.entity_move': [3, 111],
  '音效/epicfight.skill.rocket_jump': [3, 519],
  '音效/item.elytra.flying': [1, 635],
};

/** 变体组：音效/<前缀><分隔><1～n>（模组把序号写进事件名的用 _ 分隔，如 efn.whoosh_light_1） */
const variants = (prefix: string, n: number, sep = '.') => Array.from({ length: n }, (_, i) => `音效/${prefix}${sep}${i + 1}`);
const parryRing = variants('efn.parry', 4);
const tick = variants('item.trident.hit', 3);
const bluntHit = variants('epicfight.entity.hit.blunt', 3);
const bladeFlesh = variants('epicfight.entity.hit.blade', 3);
const swordCut = variants('irons_spellbooks.entity.citadel_keeper.sword_impact', 3);
const strongHit = variants('entity.player.attack.strong', 6);
const critHit = variants('entity.player.attack.crit', 3);
const knockback = variants('entity.player.attack.knockback', 4);
const sweep = variants('entity.player.attack.sweep', 7);
const ignisImpact = variants('cataclysm.ignis_impact', 3);
const shieldBreak = variants('cataclysm.ignis_shield_break', 3);
const wardenPunch = variants('entity.warden.attack_impact', 2);
const sonicChargeFiles = variants('entity.warden.sonic_charge', 4);
const sonicBoomFiles = variants('entity.warden.sonic_boom', 4);
const explode = variants('entity.generic.explode', 4);
const thunder = variants('entity.lightning_bolt.thunder', 3);
const ironDoor = variants('entity.zombie.attack_iron_door', 3);
const glass = variants('block.glass.break', 3);
const amethyst = variants('block.amethyst_block.break', 4);
const deepslateBricks = variants('block.deepslate_bricks.break', 6);
const basalt = variants('block.basalt.break', 5);
const stoneBreak = variants('block.stone.break', 4);
const lightWhoosh = variants('efn.whoosh_light', 4, '_');
const heavyWhoosh = variants('efn.whoosh_heavy', 4, '_');
const heavySwing = variants('cataclysm.strongswingattack', 2);
/** 碎石：碎砾、滴水石锥落地（石头碰石头带点响）、凝灰岩、深板岩落 */
const rubble = [...variants('block.gravel.break', 4), ...variants('block.pointed_dripstone.land', 5), ...variants('block.tuff.break', 4), ...variants('block.deepslate.fall', 6)];

/** 远近：各层再小几 dB，null = 这一档不出。远处先听不见瞬态和碎石，低频和尾衰得最少（远处的爆炸主要剩轰） */
const distanceDb: Readonly<Record<Distance, Readonly<Record<Role, number | null>>>> = {
  near: { transient: 0, body: 0, low: 0, tail: 0, debris: 0, whoosh: 0 },
  mid: { transient: -9, body: -6, low: -3, tail: -3, debris: -10, whoosh: -8 },
  far: { transient: null, body: -13, low: -7, tail: -6, debris: null, whoosh: null },
};
/** 强度 0 时各层小几 dB（强度 1 不减，中间按 1 − 强度 线性）：轻的一下低频和尾收得最多 */
const lightDb: Readonly<Record<Role, number>> = { transient: -4, body: -6, low: -10, tail: -12, debris: -12, whoosh: -6 };
/** 强度 0 时速率高几成（轻的东西小、声音高）、尾巴短几成 */
const lightRate = 0.06;
const lightLen = 0.4;
/** 峰值小于这个的层不出 */
const inaudibleDb = -45;

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;
/** 打中时刻再往后几秒（负数往前） */
const shiftAt = (at: HitAt, sec: number): HitAt =>
  typeof at === 'number' ? at + sec : typeof at === 'string' ? { after: at, addSec: sec } : { after: at.after, addSec: (at.addSec ?? 0) + sec };
/** 默认片段名前缀里的时刻：12.35、@hitWall、@hitWall+0.25 */
const atLabel = (at: HitAt) => {
  if (typeof at === 'number') return `${round(at, 3)}`;
  if (typeof at === 'string') return `@${at}`;
  const add = round(at.addSec ?? 0, 3);
  return `@${at.after}${add === 0 ? '' : add > 0 ? `+${add}` : `${add}`}`;
};
/** 默认种子：时刻按毫秒，事件按 FNV-1a */
const seedOf = (at: HitAt) => {
  if (typeof at === 'number') return Math.round(at * 1000);
  let h = 0x811c9dc5;
  for (const ch of atLabel(at)) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193);
  return h >>> 0;
};

/** 碎石洒落：count 块从 fromMs 到 toMs 先密后疏地落（第 i 块落在 ((i + 抖) / count)^1.4 处），一块比一块小，音高随机 */
const scatter = (rng: Rng, o: { label: string; count: number; fromMs: number; toMs: number; peakDb: readonly [number, number]; rate: readonly [number, number]; assets?: readonly string[] }): Layer[] =>
  Array.from({ length: o.count }, (_, i) => ({
    label: `${o.label}${i + 1}`,
    role: 'debris' as const,
    assets: o.assets ?? rubble,
    offsetMs: Math.round(lerp(o.fromMs, o.toMs, ((i + 0.2 + 0.6 * rng()) / o.count) ** 1.4)),
    rate: round(lerp(o.rate[0], o.rate[1], rng()), 3),
    peakDb: lerp(o.peakDb[0], o.peakDb[1], i / Math.max(1, o.count - 1)),
  }));

/** 把一组层按打中时刻、强度、远近排成场声音 */
const render = (presetLabel: string, at: HitAt, opts: HitOptions, build: (rng: Rng) => readonly Layer[]): HitSound[] => {
  const k = 1 - clamp01(opts.strength ?? 1);
  const distance = distanceDb[opts.distance ?? 'near'];
  const rng = mulberry32(opts.seed ?? seedOf(at));
  const prefix = opts.prefix ?? `${presetLabel}${atLabel(at)}`;
  const out: HitSound[] = [];
  for (const layer of build(rng)) {
    // 每层固定取两个随机数（挑变体、乱速率），强度、远近不同时变体也不变
    const asset = pick(rng, layer.assets);
    const jitter = 1 + (rng() * 2 - 1) * (layer.rateJitter ?? 0);
    const marks = alignMs[asset];
    if (!marks) throw new Error(`打击音效：${asset} 没有对齐点（alignMs 表）`);
    const distDb = distance[layer.role];
    const peakDb = layer.peakDb + lightDb[layer.role] * k + (distDb ?? 0) + (opts.gainDb ?? 0);
    if (distDb === null || peakDb < inaudibleDb) continue;
    const rate = (layer.rate ?? 1) * jitter * (1 + lightRate * k);
    const align = layer.align ?? (layer.role === 'whoosh' ? 'peak' : 'onset');
    const markSec = align === 'start' ? 0 : (marks[align === 'peak' ? 1 : 0] / 1000 - (layer.inSec ?? 0)) / rate;
    const offsetSec = layer.offsetMs / 1000 - markSec;
    let inSec = layer.inSec ?? 0;
    let lenSec = layer.lenSec === undefined ? undefined : layer.lenSec * (1 - lightLen * k);
    let moment: HitSound['在'];
    if (typeof at === 'number') {
      let startSec = at + offsetSec;
      // 打中太靠前、提前起的层起在 0 秒前：从文件里跳过那一截
      if (startSec < 0) {
        inSec += -startSec * rate;
        if (lenSec !== undefined) lenSec += startSec;
        startSec = 0;
      }
      moment = { sec: round(startSec, 6) };
    } else if (typeof at === 'string') moment = { after: at, addSec: round(offsetSec, 6) };
    else moment = { after: at.after, addSec: round((at.addSec ?? 0) + offsetSec, 6) };
    if (lenSec !== undefined && lenSec <= 0.01) continue;
    const fadeOutSec = layer.fadeOutSec === undefined ? undefined : lenSec === undefined ? layer.fadeOutSec : Math.min(layer.fadeOutSec, lenSec);
    out.push({
      asset,
      name: `${prefix}-${layer.label}`,
      在: moment,
      peakDb: round(peakDb, 1),
      档: layer.role === 'transient' || layer.role === 'body' || layer.role === 'low' ? '重 -10' : '中 -20',
      ...(Math.abs(rate - 1) > 1e-4 ? { 速率: round(rate, 4) } : {}),
      ...(inSec > 1e-4 ? { 入点秒: round(inSec, 4) } : {}),
      ...(lenSec !== undefined ? { end: { 长秒: round(lenSec, 3) } } : {}),
      ...(fadeOutSec !== undefined ? { fadeOutSec: round(fadeOutSec, 3) } : {}),
    });
  }
  return out;
};

/**
 * 刀挡箭：极快的箭被刀弹开（at = 刀碰上箭）。
 * 咔：三叉戟击中的脆响垫最前面一下（早 8 毫秒），高频；金属：夜幕的招架（6-挡箭 用过的那组，2～6 kHz 的金属尖响）略提速更尖，最响；
 * 撞：史诗战斗的兵器相撞（clash，金属的「锵」）晚 12 毫秒，补上招架缺的撞击感；冲击：钝击晚 8 毫秒给一点实感（箭轻，压得低）。
 * 咔和冲击几乎不添响度、只添峰值，压低、和金属的最响处错开，省下的余量给金属（最坏真峰值一样时，瞬时响度高 1 dB 多）；
 * 呼啸：箭被弹飞，史诗战斗的 whoosh_sharp（亮、衰得慢）提速当「啾」的尾，最响处在打中后 150 毫秒。
 */
export const parryHit = (at: HitAt, opts: HitOptions = {}) =>
  render('挡箭', at, opts, () => [
    { label: '咔', role: 'transient', assets: tick, offsetMs: -8, rate: 1.1, rateJitter: 0.03, peakDb: -17.3 },
    { label: '金属', role: 'body', assets: parryRing, offsetMs: 0, rate: 1.06, rateJitter: 0.03, peakDb: -6.8 },
    { label: '撞', role: 'body', assets: ['音效/epicfight.entity.hit.clash'], offsetMs: 12, rate: 1.12, rateJitter: 0.04, peakDb: -6.8 },
    { label: '冲击', role: 'low', assets: bluntHit, offsetMs: 8, rate: 1.05, peakDb: -18.3 },
    { label: '呼啸', role: 'whoosh', assets: ['音效/epicfight.entity.weapon.whoosh_sharp'], offsetMs: 150, rate: 1.2, rateJitter: 0.05, peakDb: -17.1, lenSec: 1.0, fadeOutSec: 0.6 },
  ]);

/**
 * 刀砍中：砍恼鬼这种小怪（at = 刀刃切进去）。
 * 刃切：铁魔法城堡守卫的剑击（citadel_keeper.sword_impact，宽频的「嚓」）早 10 毫秒打头；入肉：史诗战斗的刃击中（hit.blade，6-斩娜迦 用过）晚 15 毫秒、最响；
 * 冲击：原版重击（strong）稍降调，晚 40 毫秒补一下实的；低：小怪身子轻，钝击只垫一点。整下 0.5 秒左右，不拖尾（连砍几刀不糊）。
 * 刃切压低、提前，和入肉的最响处错开，余量给入肉（同样的最坏真峰值，瞬时响度高 1 dB）。
 */
export const bladeHit = (at: HitAt, opts: HitOptions = {}) =>
  render('刀砍', at, opts, () => [
    { label: '刃切', role: 'transient', assets: swordCut, offsetMs: -10, rateJitter: 0.04, peakDb: -12.8 },
    { label: '入肉', role: 'body', assets: bladeFlesh, offsetMs: 15, rateJitter: 0.04, peakDb: -5.8 },
    { label: '冲击', role: 'body', assets: strongHit, offsetMs: 40, rate: 0.92, rateJitter: 0.03, peakDb: -15.8 },
    { label: '低', role: 'low', assets: bluntHit, offsetMs: 10, rate: 1.1, peakDb: -16.8 },
  ]);

/**
 * 踢、拳打中（at = 碰上）。
 * 啪：原版重击（strong）当瞬态，早 12 毫秒；肉击：史诗战斗的钝击（hit.blunt，六七成能量在 120 Hz 以下，又闷又实）晚 6 毫秒、最响；
 * 冲击：原版击退（knockback）晚 40 毫秒补中低频的「咚」；低频：灾变遗骸的冲击波（remnant_shockwave）稍降调，起音晚 25 毫秒、
 * 最响处在打中后 120 毫秒左右涌上来，给人被打飞的分量。
 */
export const kickHit = (at: HitAt, opts: HitOptions = {}) =>
  render('踢', at, opts, () => [
    { label: '啪', role: 'transient', assets: strongHit, offsetMs: -12, rate: 0.95, rateJitter: 0.03, peakDb: -10.7 },
    { label: '肉击', role: 'body', assets: bluntHit, offsetMs: 6, rate: 0.95, rateJitter: 0.03, peakDb: -6.7 },
    { label: '冲击', role: 'body', assets: knockback, offsetMs: 40, rate: 0.9, peakDb: -12.7 },
    { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_shockwave'], offsetMs: 25, rate: 0.9, peakDb: -9.7 },
  ]);

/**
 * 兵器对磕：刀对弓、刀对爪拳这种两样重东西撞上（at = 碰上）。parryHit 是刀挡箭（箭轻：咔、提速的尖金属、冲击压得低），配重的对磕太亮太薄
 * （古城借刀三轮听音两遍都说像薄铁片高频连敲、缺中低频，量出来 5 kHz 以上比中位高 12～13 dB）。
 * 撞：史诗战斗的兵器相撞降调，当「锵」的身子、最响；金属：夜幕的招架降调、压 3 dB，只留一点亮；冲击：钝击降调、比挡箭响 7 dB，给对磕的分量；
 * 低：原版击退降调，晚 30 毫秒补一下「咚」。没有被弹飞的箭，不要咔和呼啸。
 */
export const clashHit = (at: HitAt, opts: HitOptions = {}) =>
  render('对磕', at, opts, () => [
    { label: '撞', role: 'body', assets: ['音效/epicfight.entity.hit.clash'], offsetMs: 0, rate: 0.9, rateJitter: 0.04, peakDb: -6.8 },
    { label: '金属', role: 'body', assets: parryRing, offsetMs: 6, rate: 0.88, rateJitter: 0.03, peakDb: -9.8 },
    { label: '冲击', role: 'low', assets: bluntHit, offsetMs: 4, rate: 0.95, peakDb: -11.3 },
    { label: '低', role: 'low', assets: knockback, offsetMs: 30, rate: 0.85, peakDb: -13.3 },
  ]);

/**
 * 刀砍中大怪：砍在监守者这种几米高的身上（at = 刀刃切进去）。bladeHit 是砍恼鬼这种小怪的（低频只垫一点），连斩监守者太薄
 * （古城借刀三轮听音两遍都说连斩只剩刷刷声、缺切进巨兽身子的钝重）。
 * 刃切、入肉同 bladeHit，降一点调；冲击：原版重击降调、比小怪响 4 dB；低：钝击降调、响 6 dB。
 */
export const bladeHitHeavy = (at: HitAt, opts: HitOptions = {}) =>
  render('砍大怪', at, opts, () => [
    { label: '刃切', role: 'transient', assets: swordCut, offsetMs: -10, rate: 0.92, rateJitter: 0.04, peakDb: -12.8 },
    { label: '入肉', role: 'body', assets: bladeFlesh, offsetMs: 15, rate: 0.88, rateJitter: 0.04, peakDb: -5.8 },
    { label: '冲击', role: 'body', assets: strongHit, offsetMs: 40, rate: 0.82, rateJitter: 0.03, peakDb: -11.8 },
    { label: '低', role: 'low', assets: bluntHit, offsetMs: 10, rate: 0.85, peakDb: -10.8 },
  ]);

/**
 * 重拳砸在护盾上，护盾没碎（at = 拳碰上盾）。
 * 拳：监守者自己的攻击（attack_impact，九成能量在低频，涌 0.3 秒）；受力：铁魔法的力场冲击（force_impact，7-骏马 拍护盾用过）晚 12 毫秒、最响；
 * 震：灾变伊格尼斯的撞击（ignis_impact，宽频、起音利）早 8 毫秒，当护盾被砸的「嗙」；嗡：信标关闭提速到 1.5，晚 30 毫秒，护盾晃一下的能量声。
 * 震压低、提前，余量给受力（同样的最坏真峰值，瞬时响度高 1.6 dB）。
 */
export const shieldPunch = (at: HitAt, opts: HitOptions = {}) =>
  render('砸盾', at, opts, () => [
    { label: '拳', role: 'low', assets: wardenPunch, offsetMs: 0, rate: 0.95, peakDb: -10.2 },
    { label: '受力', role: 'body', assets: ['音效/irons_spellbooks.force_impact'], offsetMs: 12, rate: 0.9, peakDb: -5.2 },
    { label: '震', role: 'transient', assets: ignisImpact, offsetMs: -8, rate: 1.1, rateJitter: 0.03, peakDb: -13.2 },
    { label: '嗡', role: 'tail', assets: ['音效/block.beacon.deactivate'], offsetMs: 30, rate: 1.5, peakDb: -19.7, lenSec: 0.9, fadeOutSec: 0.6 },
  ]);

/**
 * 重拳打碎护盾：监守者一拳打碎法师护盾（at = 拳碰上盾）。
 * 拳、受力同 shieldPunch，压小、同时起，让碎的那下最响；碎：伊格尼斯的护盾碎（ignis_shield_break，宽频的碎裂、0.8 秒）晚 25 毫秒；
 * 玻璃：原版玻璃碎降调（大块的）晚 30 毫秒；裂：原版盾牌碎（item.shield.break，文件就是物品用坏那声）的「咔」；碎片：紫水晶块碎当魔法护盾的碎片叮当，晚 120、280 毫秒；
 * 散：信标关闭，护盾的能量泄掉，拖 1.6 秒。
 */
export const shieldShatter = (at: HitAt, opts: HitOptions = {}) =>
  render('碎盾', at, opts, () => [
    { label: '拳', role: 'low', assets: wardenPunch, offsetMs: 0, rate: 0.9, peakDb: -12.3 },
    { label: '受力', role: 'body', assets: ['音效/irons_spellbooks.force_impact'], offsetMs: 0, rate: 0.9, peakDb: -10.3 },
    { label: '碎', role: 'body', assets: shieldBreak, offsetMs: 25, rateJitter: 0.03, peakDb: -8.8 },
    { label: '玻璃', role: 'transient', assets: glass, offsetMs: 30, rate: 0.8, rateJitter: 0.04, peakDb: -12.8 },
    { label: '裂', role: 'transient', assets: ['音效/item.shield.break'], offsetMs: 0, rate: 0.9, peakDb: -14.3 },
    { label: '碎片1', role: 'debris', assets: amethyst, offsetMs: 120, rate: 0.95, rateJitter: 0.06, peakDb: -15.3 },
    { label: '碎片2', role: 'debris', assets: amethyst, offsetMs: 280, rate: 1.15, rateJitter: 0.06, peakDb: -18.3 },
    { label: '散', role: 'tail', assets: ['音效/block.beacon.deactivate'], offsetMs: 40, rate: 1.25, peakDb: -17.3, lenSec: 1.6, fadeOutSec: 1.0 },
  ]);

/**
 * 撞穿石墙：人以每秒几十米撞穿石墙（at = 身子撞上墙），1.5～2 秒。
 * 轰：灾变遗骸甩尾砸地（remnant_tail_slam_3，起音就到顶、八成能量在低频、带 1 秒的震）；撞：伊格尼斯撞击降调；人撞上：原版重摔（big_fall）；
 * 石裂：深板岩砖（古城的墙）、玄武岩、石头的破坏声各降调一层，起音错开 0、35、70 毫秒，听成一面墙一连串地裂开而不是一块；
 * 塌：原版爆炸放慢到 0.6、晚 60 毫秒，当墙塌下来的闷轰，1.8 秒淡掉；碎石：6 块碎石在 0.18～1.5 秒里先密后疏地落、一块比一块小。
 */
export const wallSmash = (at: HitAt, opts: HitOptions = {}) =>
  render('撞墙', at, opts, (rng) => [
    { label: '轰', role: 'low', assets: ['音效/cataclysm.remnant_tail_slam_3'], offsetMs: 0, rate: 0.95, peakDb: -10.3 },
    { label: '撞', role: 'body', assets: ignisImpact, offsetMs: 0, rate: 0.85, rateJitter: 0.03, peakDb: -9.3 },
    { label: '人撞上', role: 'transient', assets: ['音效/entity.generic.big_fall'], offsetMs: 0, rate: 0.85, peakDb: -12.3 },
    { label: '石裂1', role: 'body', assets: deepslateBricks, offsetMs: 0, rate: 0.8, rateJitter: 0.03, peakDb: -11.3 },
    { label: '石裂2', role: 'body', assets: basalt, offsetMs: 35, rate: 0.75, rateJitter: 0.03, peakDb: -13.3 },
    { label: '石裂3', role: 'transient', assets: stoneBreak, offsetMs: 70, rate: 0.7, rateJitter: 0.03, peakDb: -14.3 },
    { label: '塌', role: 'tail', assets: explode, offsetMs: 60, rate: 0.6, rateJitter: 0.03, peakDb: -11.3, lenSec: 1.8, fadeOutSec: 1.0 },
    ...scatter(rng, { label: '碎石', count: 6, fromMs: 180, toMs: 1500, peakDb: [-10.3, -20.3], rate: [0.85, 1.2] }),
  ]);

/**
 * 迫击炮爆炸（at = 炸开），distance 分近、中、远三档（默认近）。
 * 近：原版爆炸当本体；大型烟花爆炸降调补「嘭」的那下裂响；遗骸践踏（remnant_stomp，九成在低频）降调当低频轰；另一个爆炸放慢到 0.55 拖 2.2 秒的震尾；
 * 深板岩砖碎一层（炸起来的地面）；碎石 6 块在 0.45～2.1 秒里落（早了压在爆炸最响处上）。中：爆炸稍小，裂响换成远处的大型烟花（large_blast_far），
 * 碎石只 3 块、很小。
 * 远：只剩远处的大型烟花、放慢的爆炸和低频轰（远处的爆炸是一声闷响加滚过来的轰，没有碎石）。这三档各自配层，不走通用的远近衰减。
 */
export const mortarBlast = (at: HitAt, opts: HitOptions = {}) => {
  const distance = opts.distance ?? 'near';
  const near = { ...opts, distance: 'near' as const };
  if (distance === 'far')
    return render('炮', at, near, () => [
      { label: '远爆', role: 'body', assets: ['音效/entity.firework_rocket.large_blast_far'], offsetMs: 0, rate: 0.85, rateJitter: 0.03, peakDb: -12.4 },
      { label: '闷轰', role: 'low', assets: explode, offsetMs: 10, rate: 0.55, rateJitter: 0.03, peakDb: -16.4, lenSec: 2.5, fadeOutSec: 1.4 },
      { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_stomp'], offsetMs: 0, rate: 0.7, peakDb: -17.4 },
    ]);
  if (distance === 'mid')
    return render('炮', at, near, (rng) => [
      { label: '爆', role: 'body', assets: explode, offsetMs: 0, rate: 0.95, rateJitter: 0.03, peakDb: -12.2 },
      { label: '裂响', role: 'transient', assets: ['音效/entity.firework_rocket.large_blast_far'], offsetMs: 0, rate: 0.9, peakDb: -13.7 },
      { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_stomp'], offsetMs: 0, rate: 0.8, peakDb: -12.7 },
      { label: '震尾', role: 'tail', assets: explode, offsetMs: 30, rate: 0.55, rateJitter: 0.03, peakDb: -17.7, lenSec: 2.2, fadeOutSec: 1.2 },
      ...scatter(rng, { label: '碎石', count: 3, fromMs: 350, toMs: 1800, peakDb: [-18.7, -24.7], rate: [0.9, 1.15] }),
    ]);
  return render('炮', at, near, (rng) => [
    { label: '爆', role: 'body', assets: explode, offsetMs: 0, rateJitter: 0.03, peakDb: -7.2 },
    { label: '裂响', role: 'transient', assets: ['音效/entity.firework_rocket.large_blast'], offsetMs: 0, rate: 0.75, peakDb: -10.7 },
    { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_stomp'], offsetMs: 0, rate: 0.85, peakDb: -10.7 },
    { label: '震尾', role: 'tail', assets: explode, offsetMs: 30, rate: 0.55, rateJitter: 0.03, peakDb: -13.7, lenSec: 2.2, fadeOutSec: 1.2 },
    { label: '地裂', role: 'body', assets: deepslateBricks, offsetMs: 10, rate: 0.85, rateJitter: 0.03, peakDb: -13.7 },
    ...scatter(rng, { label: '碎石', count: 6, fromMs: 450, toMs: 2100, peakDb: [-12.5, -21.7], rate: [0.85, 1.2] }),
  ]);
};

/**
 * 重锤砸：李樱用重锤砸监守者的头，全场最重的一下（at = 锤头碰上）。3～4 秒。
 * 金属：铁砧落地降调（2～6 kHz 的「当」）加僵尸砸铁门降调（金属的「嗙」带低频）；啪：原版暴击（crit）当最前面的瞬态；
 * 冲击：灾变的重砸（heavy_smash，6-举锤砸穿 用过，八成在低频）加亡灵之王的砸地（attack_slam，中低频厚）晚 15 毫秒；
 * 地震：灾变巨剑践踏（sword_stomp，砸下去后有 4 秒的震）放慢，晚 80 毫秒；回声：原版雷放慢到 0.7、跳过开头 0.35 秒从雷身进，打中后 250 毫秒起，
 * 当砸完在古城里滚的回声，3.5 秒淡掉。
 */
export const hammerSmash = (at: HitAt, opts: HitOptions = {}) =>
  render('重锤', at, opts, () => [
    { label: '啪', role: 'transient', assets: critHit, offsetMs: 0, rate: 0.9, rateJitter: 0.03, peakDb: -15.7 },
    { label: '金属', role: 'body', assets: ['音效/block.anvil.land'], offsetMs: 0, rate: 0.8, rateJitter: 0.03, peakDb: -11.7 },
    { label: '铁', role: 'body', assets: ironDoor, offsetMs: 2, rate: 0.75, rateJitter: 0.03, peakDb: -13.7 },
    { label: '冲击', role: 'low', assets: ['音效/cataclysm.heavy_smash'], offsetMs: 0, rate: 0.95, peakDb: -11.2 },
    { label: '砸', role: 'low', assets: ['音效/irons_spellbooks.entity.dead_king.attack_slam'], offsetMs: 15, rate: 0.85, peakDb: -13.7 },
    { label: '地震', role: 'tail', assets: ['音效/cataclysm.sword_stomp'], offsetMs: 80, rate: 0.8, peakDb: -12.7, lenSec: 3.6, fadeOutSec: 2.0 },
    { label: '回声', role: 'tail', assets: thunder, offsetMs: 250, align: 'start', inSec: 0.35, rate: 0.7, rateJitter: 0.03, peakDb: -16.7, lenSec: 3.5, fadeOutSec: 2.0 },
  ]);

/** 原版监守者从蓄力起到音爆出手的秒数（SonicBoom：蓄力声在开头放，第 34 刻放音爆、出伤害） */
export const sonicChargeSec = 34 / 20;

/** 蓄力降八度那层最响处在出手前几秒，之后这么久淡完：出手那一刻正好收住，不和音爆的起音叠峰（叠上真峰值过 0 dB） */
export const sonicChargeLeadSec = 0.15;

/**
 * 监守者音爆蓄力（at = 开始蓄力，sonicChargeSec 秒后出手，出手用 sonicBoom）。
 * 原版：sonic_charge 从 at 起原样放（游戏里就是开头放，文件 1.6 秒，前 0.7 秒是静的，后面一路涨，出手前放完）；
 * 往上收的低频：同一个蓄力声降八度（速率 0.5），从文件里截一段使它最响处落在出手前 sonicChargeLeadSec，跟着原版一起涨上去，出手那一刻淡完。
 */
export const sonicCharge = (at: HitAt, opts: HitOptions = {}) =>
  render('蓄力', at, opts, (rng) => {
    const charge = pick(rng, sonicChargeFiles);
    const lowRate = 0.5;
    // 降八度那层从 at 起放：文件的最响处（alignMs 第二个数）落在出手前 sonicChargeLeadSec
    const lowIn = alignMs[charge]![1] / 1000 - (sonicChargeSec - sonicChargeLeadSec) * lowRate;
    return [
      { label: '原版', role: 'body', assets: [charge], offsetMs: 0, align: 'start', peakDb: -9 },
      { label: '低频', role: 'low', assets: [charge], offsetMs: 0, align: 'start', inSec: lowIn, rate: lowRate, peakDb: -8, lenSec: sonicChargeSec, fadeOutSec: sonicChargeLeadSec },
    ];
  });

/**
 * 监守者音爆出手（at = 音爆出手，原版放 sonic_boom 的那一刻）。打到在出手后 0.7 秒内的，蓄力、出手、打到一起用 sonicAttack（叠着放各自要压，见那里）。
 * 原版：sonic_boom（起音就满、拖 3 秒）；冲击：遗骸冲击波（remnant_shockwave）降调，0.1 秒涌上来；低频轰：铁魔法的音爆法术（sonic_boom.cast，七成在低频，撑 1 秒）。
 */
export const sonicBoom = (at: HitAt, opts: HitOptions = {}) =>
  render('音爆', at, opts, () => [
    { label: '原版', role: 'body', assets: sonicBoomFiles, offsetMs: 0, peakDb: -5 },
    { label: '冲击', role: 'low', assets: ['音效/cataclysm.remnant_shockwave'], offsetMs: 10, rate: 0.8, peakDb: -8 },
    { label: '低频轰', role: 'low', assets: ['音效/irons_spellbooks.spell.sonic_boom.cast'], offsetMs: 0, rate: 0.9, peakDb: -11 },
  ]);

/**
 * 音爆打到（at = 音波打到人或墙）。wall: false 只打到人，不出碎墙那几层。紧跟着出手的用 sonicAttack。
 * 大冲击：原版爆炸降调加遗骸甩尾砸地（低频）；冲击波：铁魔法的冲击波法术（shockwave.cast，七成在低频、长）2.5 秒淡掉；
 * 碎墙：深板岩砖、玄武岩破坏声降调，起音错开 0、35、70 毫秒，碎石 5 块在 0.38～1.7 秒里落（同 wallSmash 的做法）。
 */
export const sonicImpact = (at: HitAt, opts: HitOptions & { wall?: boolean } = {}) =>
  render('音爆打到', at, opts, (rng) => {
    const debris = scatter(rng, { label: '碎石', count: 5, fromMs: 380, toMs: 1700, peakDb: [-12.2, -20.4], rate: [0.85, 1.2] });
    return [
      { label: '冲击', role: 'body', assets: explode, offsetMs: 0, rate: 0.8, rateJitter: 0.03, peakDb: -8.9 },
      { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_tail_slam_3'], offsetMs: 10, rate: 0.85, peakDb: -10.4 },
      { label: '冲击波', role: 'tail', assets: ['音效/irons_spellbooks.spell.shockwave.cast'], offsetMs: 0, peakDb: -12.4, lenSec: 2.5, fadeOutSec: 1.5 },
      ...(opts.wall === false
        ? []
        : [
            { label: '墙裂1', role: 'body' as const, assets: deepslateBricks, offsetMs: 0, rate: 0.75, rateJitter: 0.03, peakDb: -11.4 },
            { label: '墙裂2', role: 'body' as const, assets: deepslateBricks, offsetMs: 35, rate: 0.85, rateJitter: 0.03, peakDb: -13.4 },
            { label: '墙裂3', role: 'transient' as const, assets: basalt, offsetMs: 70, rate: 0.8, rateJitter: 0.03, peakDb: -14.4 },
            ...debris,
          ]),
    ];
  });

/** sonicAttack 里三件各压几 dB：出手最响处常在起音后 0.2～0.7 秒，打到落在上面峰值相加。打到晚 0～0.7 秒、48 个种子里最坏的真峰值 −1.5 dBTP（不压最坏 +2.5） */
const sonicAttackDb = { charge: -2, boom: -4, impact: -4 } as const;

/**
 * 音爆一整套（at = 出手）：蓄力从 at − sonicChargeSec 起，打到在 at + hitDelaySec（默认 0.25 秒）。
 * 三件就是 sonicCharge、sonicBoom、sonicImpact，各自整体压 sonicAttackDb；片段名「<前缀>-蓄力-…」「<前缀>-出手-…」「<前缀>-打到-…」，前缀默认「音爆 + 时刻」。
 */
export const sonicAttack = (at: HitAt, opts: HitOptions & { hitDelaySec?: number; wall?: boolean } = {}) => {
  const prefix = opts.prefix ?? `音爆${atLabel(at)}`;
  const gainDb = opts.gainDb ?? 0;
  return [
    ...sonicCharge(shiftAt(at, -sonicChargeSec), { ...opts, prefix: `${prefix}-蓄力`, gainDb: gainDb + sonicAttackDb.charge }),
    ...sonicBoom(at, { ...opts, prefix: `${prefix}-出手`, gainDb: gainDb + sonicAttackDb.boom }),
    ...sonicImpact(shiftAt(at, opts.hitDelaySec ?? 0.25), { ...opts, prefix: `${prefix}-打到`, gainDb: gainDb + sonicAttackDb.impact }),
  ];
};

/**
 * 大跳起跳：强者一跳二三十米（at = 脚离地）。
 * 蹬地：原版重摔降调当脚下那一下；地裂：深板岩砖碎（地面被蹬裂）；爆发：史诗战斗的火箭跳（rocket_jump，起音满、低频拖 2 秒）当「嘭」地弹出去；
 * 风：夜幕的重挥风声降调，峰在离地后 120 毫秒；风声：鞘翅飞行的风跳过渐起的开头、从 0.45 秒进，提速、1.2 秒淡掉，人往上冲时耳边的风。
 */
export const jumpTakeoff = (at: HitAt, opts: HitOptions = {}) =>
  render('起跳', at, opts, () => [
    { label: '蹬地', role: 'transient', assets: ['音效/entity.generic.big_fall'], offsetMs: 0, rate: 0.8, peakDb: -9 },
    { label: '地裂', role: 'body', assets: deepslateBricks, offsetMs: 0, rate: 0.9, rateJitter: 0.03, peakDb: -11 },
    { label: '爆发', role: 'low', assets: ['音效/epicfight.skill.rocket_jump'], offsetMs: 0, peakDb: -9.5, lenSec: 1.5, fadeOutSec: 0.8 },
    { label: '风', role: 'whoosh', assets: heavyWhoosh, offsetMs: 120, rate: 0.85, rateJitter: 0.04, peakDb: -10 },
    { label: '风声', role: 'tail', assets: ['音效/item.elytra.flying'], offsetMs: 40, align: 'start', inSec: 0.45, rate: 1.1, peakDb: -16, lenSec: 1.2, fadeOutSec: 0.8 },
  ]);

/**
 * 大跳落地：二三十米落下来的重踏（at = 脚着地）。
 * 重踏：灾变巨像落地（monstrosityland，起音前 0.2 秒是静的，这里按起音对齐；低频撑 1.4 秒）截 1.6 秒；踏：原版重摔降调；
 * 冲击：史诗战斗的轻砸地（slam_light，九成在低频、起音满）；石裂：深板岩砖、石头破坏声降调；碎石 3 块在 0.15～0.9 秒里落。
 */
export const jumpLanding = (at: HitAt, opts: HitOptions = {}) =>
  render('落地', at, opts, (rng) => [
    { label: '重踏', role: 'low', assets: ['音效/cataclysm.monstrosityland'], offsetMs: 0, peakDb: -7, lenSec: 1.6, fadeOutSec: 0.9 },
    { label: '踏', role: 'transient', assets: ['音效/entity.generic.big_fall'], offsetMs: 0, rate: 0.75, peakDb: -8 },
    { label: '冲击', role: 'low', assets: ['音效/epicfight.sfx.slam_light'], offsetMs: 0, peakDb: -9, lenSec: 1.2, fadeOutSec: 0.7 },
    { label: '石裂1', role: 'body', assets: deepslateBricks, offsetMs: 0, rate: 0.8, rateJitter: 0.03, peakDb: -10 },
    { label: '石裂2', role: 'transient', assets: stoneBreak, offsetMs: 30, rate: 0.75, rateJitter: 0.03, peakDb: -12 },
    ...scatter(rng, { label: '碎石', count: 3, fromMs: 150, toMs: 900, peakDb: [-10, -18], rate: [0.9, 1.2] }),
  ]);

/**
 * 地底震：底下有东西拱上来，地面一震、一圈裂开（不是砸出来的，没有人落地那一下的重摔）。
 * 震：灾变剑踏地（sword_stomp）降调拖 2.4 秒当地动；低频：遗骸践踏降调；裂：深板岩砖、玄武岩、石头破坏声一声接一声往外裂；碎石 4 块在 0.2～1.2 秒里落。
 */
export const groundQuake = (at: HitAt, opts: HitOptions = {}) =>
  render('地底震', at, opts, (rng) => [
    { label: '震', role: 'low', assets: ['音效/cataclysm.sword_stomp'], offsetMs: 0, rate: 0.8, peakDb: -9, lenSec: 2.4, fadeOutSec: 1.4 },
    { label: '低频', role: 'low', assets: ['音效/cataclysm.remnant_stomp'], offsetMs: 10, rate: 0.8, peakDb: -12 },
    { label: '裂1', role: 'body', assets: deepslateBricks, offsetMs: 15, rate: 0.75, rateJitter: 0.03, peakDb: -10 },
    { label: '裂2', role: 'body', assets: basalt, offsetMs: 70, rate: 0.7, rateJitter: 0.03, peakDb: -12 },
    { label: '裂3', role: 'transient', assets: stoneBreak, offsetMs: 140, rate: 0.7, rateJitter: 0.03, peakDb: -14 },
    ...scatter(rng, { label: '碎石', count: 4, fromMs: 200, toMs: 1200, peakDb: [-11, -19], rate: [0.85, 1.15] }),
  ]);

/** 破风的音高三档（速率）：low 大刀、重的，high 小刀、快的 */
const pitchRate = { low: 0.86, mid: 1, high: 1.16 } as const;
export type WhooshPitch = keyof typeof pitchRate;

/**
 * 快速挥刀的破风（at = 刀挥过最快那一下，破风最响处落在这）。pitch 分 low、mid（默认）、high；heavy 换重的。
 * 轻：夜幕的轻挥（whoosh_light，500 Hz～2 kHz 的「嗖」）加原版横扫（sweep）提一点亮；重：夜幕的重挥加灾变的重挥（strongswingattack）。
 * 同一刻不同变体按种子挑，连挥几下音高再乱 ±4%。
 */
export const swingWhoosh = (at: HitAt, opts: HitOptions & { pitch?: WhooshPitch; heavy?: boolean } = {}) => {
  const rate = pitchRate[opts.pitch ?? 'mid'];
  return render('挥', at, opts, () =>
    opts.heavy
      ? [
          { label: '重挥', role: 'whoosh', assets: heavyWhoosh, offsetMs: 0, rate: rate * 0.95, rateJitter: 0.04, peakDb: -7 },
          { label: '风', role: 'whoosh', assets: heavySwing, offsetMs: -10, rate, rateJitter: 0.04, peakDb: -11 },
        ]
      : [
          { label: '嗖', role: 'whoosh', assets: lightWhoosh, offsetMs: 0, rate, rateJitter: 0.04, peakDb: -7.5 },
          { label: '扫', role: 'whoosh', assets: sweep, offsetMs: -10, rate: rate * 1.05, rateJitter: 0.04, peakDb: -13 },
        ],
  );
};

/**
 * 冲刺的破风（at = 起冲）：夜幕的重挥放慢，峰在起冲后 120 毫秒；史诗战斗的位移声（entity_move，低频的「呼」）峰在 80 毫秒；
 * 鞘翅的风跳过渐起的开头、从 0.5 秒进，0.8 秒淡掉。
 */
export const dashWhoosh = (at: HitAt, opts: HitOptions = {}) =>
  render('冲刺', at, opts, () => [
    { label: '破风', role: 'whoosh', assets: heavyWhoosh, offsetMs: 120, rate: 0.8, rateJitter: 0.04, peakDb: -8 },
    { label: '呼', role: 'whoosh', assets: ['音效/epicfight.sfx.entity_move'], offsetMs: 80, rate: 1.0, peakDb: -10 },
    { label: '风', role: 'tail', assets: ['音效/item.elytra.flying'], offsetMs: 30, align: 'start', inSec: 0.5, rate: 1.25, peakDb: -14, lenSec: 0.8, fadeOutSec: 0.5 },
  ]);
