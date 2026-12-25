// 合成那一段的声音：画面每变一次有一声，时刻都从画面那几份时刻里取，跟着拍子走。纯数据，时间是歌里的秒。
// 响度是 Agent 取的，用户没听过：配乐 −16 LUFS，平常的小动静峰值 −22～−14 dB，踩在拍上的 −12 上下，树炸开、收成一颗、四十个锭炸开、锻造台成形这几下到 −10。开头刀弹开的那一声归上一段放，这里不再放。
import type { SceneSound } from '../戏/类型.ts';
import { doneAt } from './奇点.ts';
import { cue, litAt, pressAt, ringAt, secOf } from './时刻.ts';
import { packed, reapAt } from './田.ts';
import { pullAt } from './转化桌.ts';
import { emerald } from './版式.ts';

type Extra = { rate?: number; long?: number; fade?: number };
let id = 0;
/** 第 u 拍（从第 20 小节第一拍数）响一声 */
const on = (u: number, asset: string, peakDb: number, { rate, long, fade }: Extra = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec: secOf(u) }, peakDb, name: `合成${id++}-${asset.slice(asset.lastIndexOf('.') + 1)}`, ...(rate ? { 速率: rate } : {}), ...(long ? { end: { 长秒: long } } : {}), ...(fade ? { fadeOutSec: fade } : {}) });
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
/** 五声音阶第 n 级的速率：一串往上走的小音不跟歌打架 */
const scale = (n: number) => 2 ** ([0, 2, 4, 7, 9][n % 5]! / 12 + Math.floor(n / 5));

/** 01、02：屏幕放大到眼前，点刀，合成计划一格格往外算，点「打开合成树」 */
const ordering = [
  on(0.04, 'efn.whoosh_light_2', -17, { rate: 1.2 }),
  on(cue.pick, 'ui.button.click', -10, { rate: 1.05 }), on(cue.pick + 0.03, 'entity.item.pickup', -15, { rate: 1.2 }), on(cue.pick + 0.2, 'item.book.page_turn.1', -16, { rate: 1.6 }),
  on(cue.plan, 'create.contraption_assemble.1', -13, { rate: 1.1 }), ...many(7, (i) => on(cue.plan + 0.06 + 0.084 * i, 'entity.item.pickup', -22, { rate: 0.9 * scale(i) ** 0.6 })),
  on(cue.tree, 'ui.button.click', -9, { rate: 0.95 }), on(cue.tree + 0.02, 'efn.whoosh_light_1', -16),
];
/** 03～05：树干一节节落，八道枝炸开，两圈配方长出来，全绿，开始 */
const growing = [
  on(cue.blade, 'create.contraption_assemble.1', -11, { rate: 0.8 }), on(cue.blade, 'entity.illusioner.cast_spell.1', -15, { long: 0.7, fade: 0.4 }),
  on(cue.ingot, 'create.contraption_assemble.3', -12, { rate: 0.9 }), on(cue.ingot, 'block.metal.hit.2', -15, { rate: 0.8 }),
  on(cue.forge, 'create.contraption_assemble.2', -13, { rate: 0.8 }), on(cue.block, 'block.metal.hit.4', -14, { rate: 0.75 }), on(cue.owed, 'block.anvil.land', -14, { rate: 1.1 }), ...many(4, (i) => on(cue.owed + 0.04 * i, 'entity.item.pickup', -19, { rate: scale(i + 1) })),
  on(cue.catalyst, 'create.contraption_assemble.4', -12, { rate: 0.8 }), on(cue.catalyst, 'block.respawn_anchor.set_spawn.1', -14, { rate: 0.8, long: 0.8, fade: 0.4 }), ...many(5, (i) => on(cue.catalyst + 0.07 * i, 'entity.item.pickup', -21, { rate: scale(i) })),
  on(3.4, 'efn.whoosh_light_4', -17, { rate: 0.8 }),
  on(cue.star, 'entity.firework_rocket.large_blast', -10, { rate: 0.9 }), on(cue.star, 'cataclysm.remnant_shockwave', -13), ...many(4, (i) => on(cue.star + 0.06 + 0.024 * i, `block.amethyst_block.hit.${i + 1}`, -17, { rate: scale(i) })),
  on(cue.inner, 'create.crafter_craft', -13, { rate: 0.8 }), ...many(6, (i) => on(cue.inner + 0.04 * i, `create.contraption_assemble.${(i % 5) + 1}`, -17, { rate: 0.8 + 0.06 * i })),
  on(cue.outer, 'create.crafter_craft', -13, { rate: 0.95 }), ...many(6, (i) => on(cue.outer + 0.04 * i, `create.contraption_assemble.${(i % 5) + 1}`, -17, { rate: 1 + 0.07 * i })),
  on(cue.ready, 'entity.experience_orb.pickup', -12, { rate: 0.8 }), on(cue.ready, 'block.amethyst_block.break.1', -14), ...many(4, (i) => on(cue.ready + 0.05 * i, `block.amethyst_block.hit.${i + 5}`, -17, { rate: scale(i + 2) })),
  on(cue.start, 'ui.button.click', -8, { rate: 0.92 }), on(cue.start, 'irons_spellbooks.spell.gust.charge', -16),
];
/** 06、07：往下扎，落进田里，苗熟，一列列收 */
const farm = [
  on(cue.detach, 'entity.player.attack.knockback.1', -14), on(8.62, '诡厄巫法/goety.heavy_woosh.1', -13, { rate: 0.8 }), on(9.1, 'block.water.ambient', -24, { long: 1.25, fade: 0.4 }),
  on(9.74, 'entity.generic.big_fall', -13), ...many(4, (i) => on(9.74 + 0.045 * i, `create.depot_plop.${i + 1}`, -16, { rate: scale(3 - i) })),
  on(cue.ripe, 'item.bone_meal.use.2', -13), on(cue.ripe, '诡厄巫法/goety.quick_growing_vine_burst.1', -14, { rate: 1.3 }), ...many(6, (i) => on(cue.ripe + 0.04 * i, 'block.growing_plant.crop', -17, { rate: 0.9 + 0.12 * i })),
  ...many(9, (c) => on(reapAt(18 + c), 'block.growing_plant.crop', -15, { rate: 1.1 + 0.05 * c })), ...many(9, (c) => on(reapAt(18 + c) + packed, `block.amethyst_block.hit.${(c % 4) + 1}`, -17, { rate: scale(c) })),
  on(cue.rise, 'efn.whoosh_light_4', -14, { rate: 1.1 }), on(cue.rise + 0.1, '诡厄巫法/goety.teleport_orb_throw', -17, { rate: 1.3 }),
];
/** 08：料一把把塞进格子，由外往里一列列满，二十七颗转着并成一颗 */
const packing = [
  ...many(6, (i) => on(doneAt(i * 3), `create.funnel_flap.${(i % 4) + 1}`, -18, { rate: 0.9 + 0.06 * i })), ...many(10, (i) => on(cue.grid + 0.09 * i, `block.metal.hit.${(i % 6) + 1}`, -20, { rate: 1.1 + 0.05 * i })),
  ...many(5, (i) => on(doneAt(emerald + 4 - i), 'entity.experience_orb.pickup', -15 + i * 0.5, { rate: scale(i) })), on(cue.full, 'create.mechanical_press_activation', -13, { rate: 1.2 }), on(cue.full, 'block.amethyst_block.break.2', -14),
  on(cue.eternal - 0.38, 'entity.warden.sonic_charge.1', -17, { rate: 1.7 }), on(cue.eternal, 'block.respawn_anchor.deplete.1', -12, { rate: 0.9, long: 0.6, fade: 0.3 }), on(cue.eternal + 0.1, 'efn.whoosh_light_2', -17), on(cue.deposit, '酒狐不放水/projecte.item.petransmute', -15),
];
/** 09 每做好一样：同一声「合成好了」，再加这样料自己的声 */
const own: readonly (readonly [keyof typeof litAt, readonly (readonly [string, number, Extra?])[]])[] = [
  ['S', [['block.respawn_anchor.set_spawn.1', -12, { rate: 0.7, long: 0.9, fade: 0.4 }]]], ['SW', [['block.metal.break.1', -12, { rate: 0.7 }]]],
  ['W', [['block.anvil.land', -12, { rate: 0.55 }], ['cataclysm.heavy_smash', -15, { long: 0.9, fade: 0.6 }]]], ['NW', [['create.slime_added.1', -13]]],
  ['N', [['item.shield.break', -13], ['block.glass.break.2', -15, { rate: 0.8 }]]], ['NE', [['create.spout.1', -14], ['entity.generic.eat.3', -15]]],
  ['E', [['entity.illusioner.mirror_move.1', -15, { rate: 1.2, long: 0.6, fade: 0.3 }]]], ['SE', [['block.amethyst_block.break.1', -12], ['block.amethyst_block.break.3', -13]]],
];
const branches = own.flatMap(([ray, list], k) => [on(pullAt(ray), 'entity.item.pickup', -19, { rate: 0.95 + 0.04 * k }), on(litAt[ray], 'create.crafter_craft', -13, { rate: 0.94 + 0.03 * k }), on(litAt[ray], `block.amethyst_block.hit.${(k % 4) + 5}`, -15, { rate: scale(k) }), ...list.map(([asset, db, extra]) => on(litAt[ray], asset, db, extra))]);
/** 10、11：整棵树一收，停住一拍；那颗往后退，料一圈圈拍满，整张翻开，连压三下炸出四十个锭 */
const making = [
  on(cue.fold - 0.05, 'entity.warden.sonic_charge.2', -16, { rate: 1.75 }), on(cue.one, 'entity.firework_rocket.large_blast', -10), on(cue.one, 'item.totem.use', -15, { long: 0.9, fade: 0.5 }), on(cue.one, 'entity.generic.explode.2', -18, { long: 0.9, fade: 0.6 }),
  on(cue.away + 0.06, 'efn.whoosh_light_1', -15, { rate: 0.85 }),
  ...ringAt.slice(1).flatMap((t, i) => [on(t, 'create.crafter_craft', -12 + 0.5 * i, { rate: 0.8 + 0.09 * i }), on(t, `block.metal.hit.${i + 1}`, -14, { rate: 0.75 + 0.1 * i }), ...many(4, (k) => on(t + 0.03 * k, `create.crafter_click.${((i + k) % 6) + 1}`, -18, { rate: scale(i + k) }))]),
  on(cue.open, 'create.contraption_assemble.1', -12, { rate: 0.75 }), on(cue.open + 0.05, 'efn.whoosh_light_4', -13, { rate: 0.75 }), on(cue.open + 0.3, 'entity.warden.sonic_charge.1', -17, { rate: 1.6 }),
  ...pressAt.slice(0, 2).flatMap((t, i) => [on(t - 0.1, 'create.mechanical_press_activation', -13, { rate: 1.1 + 0.2 * i }), on(t, 'block.anvil.land', -11, { rate: 0.6 + 0.15 * i }), on(t, 'cataclysm.heavy_smash', -15, { long: 0.5, fade: 0.3 })]),
  on(cue.burst, 'block.anvil.land', -9, { rate: 1.1 }), on(cue.burst, 'entity.firework_rocket.large_blast', -11, { rate: 0.8 }), on(cue.burst, 'entity.firework_rocket.large_blast_far', -13, { long: 0.9, fade: 0.5 }), on(cue.burst + 0.03, 'entity.player.levelup', -14, { rate: 1.25, long: 0.45, fade: 0.2 }),
];
/** 12：砖一排排铺上、工具台落下、两把锭拼成桌腿，九个一并成无尽块，再并成锻造台，一起往下掉。落在锻冶场的几声在 锻刀/声音.ts */
const tabling = [
  ...many(5, (i) => on(cue.bricks - 0.06 + 0.035 * i, `create.crafter_click.${i + 1}`, -17, { rate: 0.7 + 0.05 * i })), on(cue.bricks, 'block.anvil.land', -13, { rate: 0.5 }),
  on(cue.station, 'create.contraption_assemble.1', -12, { rate: 0.7 }), on(cue.station, 'block.metal.hit.2', -15, { rate: 0.7 }),
  ...[cue.thighs, cue.shins].flatMap((t, k) => [on(t - 0.3, 'efn.whoosh_light_1', -17, { rate: 1.1 + 0.15 * k }), on(t, 'create.crafter_craft', -11, { rate: 0.85 + 0.12 * k }), ...many(6, (i) => on(t - 0.06 + 0.024 * i, `block.metal.hit.${i + 1}`, -16, { rate: scale(i + 2 * k) }))]),
  on(cue.fuse - 0.16, 'create.mechanical_press_activation', -14, { rate: 1.2 }), on(cue.fuse, 'block.anvil.land', -11, { rate: 0.75 }), ...many(4, (i) => on(cue.fuse + 0.03 * i, `block.amethyst_block.hit.${i + 1}`, -14, { rate: scale(i) })),
  on(cue.fuse + 0.2, 'entity.warden.sonic_charge.1', -17, { rate: 1.9 }), on(cue.forged, 'block.anvil.land', -9, { rate: 0.9 }), on(cue.forged, 'entity.firework_rocket.large_blast', -12, { rate: 0.8 }), on(cue.forged + 0.03, 'entity.player.levelup', -15, { rate: 1.25, long: 0.4, fade: 0.2 }),
  on(cue.drop - 0.06, '诡厄巫法/goety.heavy_woosh.1', -12, { rate: 0.95 }), on(cue.drop + 0.06, 'efn.whoosh_light_4', -14, { rate: 0.8 }),
];
export const synthesisSounds: readonly SceneSound[] = [...ordering, ...growing, ...farm, ...packing, ...branches, ...making, ...tabling];
