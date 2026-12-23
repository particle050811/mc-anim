// 教堂前这一场的声音：《雨爱》从头放，打中声、法术声照编排的时刻叠上去。纯数据。
// 用户在上一部嫌音乐比音效小、听不出来，这部配乐放 −16 LUFS，音效都压在它下面；具体响度是 Agent 取的，用户没听过。
import type { SceneSoundDef } from '@engine/段/窗口段.ts';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { spellSoundAt } from '@库/法术/演出/接口.ts';
import { castSounds } from '@库/法术/施放声.ts';
import { bladeHit, bladeHitHeavy, clashHit, dashWhoosh, groundQuake, jumpLanding, parryHit, swingWhoosh, type HitSound } from '@库/音效/打击音效.ts';
import { casts, wandNear } from './出手表.ts';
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
];

export const sounds: readonly Sound[] = [
  { asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '雨爱' },
  ...hits,
  ...crossings.map((c, i) => noDamage(c.t, i)), ...closeCuts.map((c, i) => noDamage(c.t, i)), noDamage(finalCross, 3),
  one('音效/诡厄巫法/goety.apostle_teleport.1', vanishSec, -13, '瞬移走'), one('音效/诡厄巫法/goety.apostle_teleport.2', returnSec, -13, '瞬移回'),
  one('音效/诡厄巫法/goety.apostle_cast_spell.1', b(8, 1), -11, '结界'),
  ...spells,
];
