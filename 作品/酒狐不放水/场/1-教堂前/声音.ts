// 教堂前这一场的声音：《雨爱》从头放，打中声、法术声照编排的时刻叠上去。纯数据。
// 用户在上一部嫌音乐比音效小、听不出来，这部配乐放 −16 LUFS，音效都压在它下面；具体响度是 Agent 取的，用户没听过。
import type { SceneSoundDef } from '@engine/段/窗口段.ts';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { spellSoundAt } from '@库/法术/演出/接口.ts';
import { castSounds } from '@库/法术/施放声.ts';
import { bladeHit, bladeHitHeavy, clashHit, dashWhoosh, groundQuake, jumpLanding, parryHit, swingWhoosh, wallSmash, type HitSound } from '@库/音效/打击音效.ts';
import { casts, wandNear } from './出手表.ts';
import { bornAt, catalysts, forging, mergeAt, stepAt, terminal } from './时刻.ts';
import { b, closeCuts, crossings, finalCross, meteorSteps, returnSec, vanishSec } from './走位.ts';

type Sound = SceneSoundDef<never, never>;
/** 一个资产一下：名字带时刻，不会重 */
const one = (asset: string, sec: number, peakDb: number, name: string, rate = 1): Sound & { 在: { sec: number } } => ({ asset, 在: { sec }, peakDb, name: `${name}${sec.toFixed(2)}`, ...(rate === 1 ? {} : { 速率: rate }) });

/** 有烟无伤那一段：刀砍在她身上只有原版「没造成伤害」那一声，和前面真砍中的声音拉开 */
const noDamage = (sec: number, i: number) => one(`音效/entity.player.attack.nodamage.${(i % 4) + 1}`, sec, -13, '无伤');

const spells = casts
  .filter((c) => c.loud)
  .flatMap((c, i) => {
    const cast = castSounds[c.id], start = cast ? [one(cast[i % cast.length]!, Math.max(0, c.sec - 0.05), -21, `起手${i}-`)] : [];
    const own = spellSoundAt(getSpellMeta(c.id), wandNear(c.sec), c.target, c.options).slice(0, 2).filter((x) => c.end === undefined || c.sec + x.sec < c.end);
    return [...start, ...own.map((x, j) => one(x.asset, c.sec + x.sec, -20, `法术${i}-${j}-`, x.音高))];
  })
  // 抽空那一小节全场停住，不起新的声音
  .filter((x) => x.在.sec < b(32) || x.在.sec > b(33));

const hits: HitSound[] = [
  ...[b(1, 1), b(1, 3), b(2, 1), b(10, 1), b(10, 2), b(10, 3), b(11, 0)].flatMap((t) => parryHit(t, { strength: 0.6, gainDb: -7 })),
  ...clashHit(b(3, 0), { gainDb: -4 }), ...bladeHitHeavy(b(3, 3), { gainDb: -4 }), ...bladeHit(b(4, 0), { gainDb: -4 }), ...swingWhoosh(b(4, 3.3), { heavy: true, gainDb: -6 }), ...bladeHit(b(5, 0), { gainDb: -5 }),
  ...meteorSteps.flatMap((m, i) => jumpLanding(m.t, { strength: 0.55, gainDb: -7, prefix: `踩流星${i}` })),
  ...bladeHitHeavy(b(7, 1), { gainDb: -3 }), ...groundQuake(b(7, 2), { gainDb: -4 }), ...swingWhoosh(b(7, 3), { heavy: true, gainDb: -6 }),
  ...dashWhoosh(b(0, 2), { gainDb: -8 }), ...dashWhoosh(b(10, 0), { gainDb: -6 }),
  ...crossings.flatMap((c, i) => swingWhoosh(c.t, { gainDb: -7, prefix: `穿${i}` })),
  ...swingWhoosh(finalCross, { heavy: true, gainDb: -4 }),
  // 世界斩：重拍上先劈下去，地裂开的轰跟在后面；她倒地一下
  ...swingWhoosh(b(33, 0), { heavy: true, gainDb: 0 }), ...wallSmash(b(33, 0) + 0.14, { gainDb: -2 }), ...groundQuake(b(33, 1), { gainDb: -2 }), ...jumpLanding(b(36, 1), { gainDb: -5 }),
];
/** 下单一拍一声，催化剂一颗颗蹦、音越来越高，并成锭、拼刀一格一声、成刀、抓刀、劈开柱子、收刀 */
const order = [
  ...[terminal.picked, terminal.next, terminal.start].map((t) => one('音效/block.lever.click', t, -14, '点')),
  ...Array.from({ length: catalysts / 2 }, (_, i) => one('音效/entity.item.pickup', bornAt(i * 2), -21, '蹦', 0.8 + (i / catalysts) * 1.6)),
  one('音效/entity.player.levelup', mergeAt, -14, '并成锭'),
  ...Array.from({ length: forging.steps }, (_, i) => one(`音效/block.amethyst_block.hit.${1 + (i % 9)}`, stepAt(i), -11, '咬住', 0.85 + i * 0.035)),
  one('音效/block.amethyst_block.break.1', b(29, 0), -9, '成刀'), one('音效/irons_spellbooks.entity.citadel_keeper.sword_impact.1', b(30, 0), -11, '抓刀', 1.3), one('音效/item.totem.use', b(30, 0), -15, '彩光'),
  one('音效/诡厄巫法/goety.thunder_strike_fast.1', b(33, 0) + 0.05, -8, '劈'), one('音效/block.glass.break.1', b(35, 1), -10, '柱子裂', 0.7), one('音效/block.amethyst_block.break.2', b(35, 1), -10, '柱子裂开'),
  one('音效/irons_spellbooks.entity.citadel_keeper.sword_impact.2', b(36, 2.4), -15, '收刀', 1.6),
];

export const sounds: readonly Sound[] = [
  { asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' },
  ...hits,
  ...crossings.map((c, i) => noDamage(c.t, i)), ...closeCuts.map((c, i) => noDamage(c.t, i)), noDamage(finalCross, 3),
  one('音效/诡厄巫法/goety.apostle_teleport.1', vanishSec, -13, '瞬移走'), one('音效/诡厄巫法/goety.apostle_teleport.2', returnSec, -13, '瞬移回'),
  one('音效/诡厄巫法/goety.apostle_cast_spell.1', b(8, 1), -11, '结界'),
  ...order,
  ...spells,
];
