// 合成那一段的声音：画面每变一次有一声，时刻都从画面那几份时刻里取，跟着拍子走。纯数据，时间是歌里的秒。
// 响度是 Agent 取的，用户没听过：配乐 −16 LUFS，平常的小动静峰值 −22～−14 dB，每拍做好一样 −12 上下，基岩落地（第 24 小节）、催化剂炸开（第 25 小节）、四个锭成形这三下到 −10。离线混过一遍：每半拍音效都比歌低，全段峰值不到 0 dB。
import { beatGrid } from '../../../配乐/雨爱.ts';
import type { SceneSound } from '../戏/类型.ts';
import { fallOf, foods } from './八料.ts';
import { firstDish, hitAt } from './底盘.ts';
import { last, stepAt } from './成锭.ts';
import { flattenAt, terminal } from './时刻.ts';
import { landAt } from './种田.ts';

type Extra = { rate?: number; long?: number; fade?: number };
let id = 0;
/** 歌里第 sec 秒响一声 */
const at = (sec: number, asset: string, peakDb: number, { rate, long, fade }: Extra = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `合成${id++}-${asset.slice(asset.lastIndexOf('.') + 1)}`, ...(rate ? { 速率: rate } : {}), ...(long ? { end: { 长秒: long } } : {}), ...(fade ? { fadeOutSec: fade } : {}) });
/** 2D 那一镜的第 u 拍响一声 */
const on = (u: number, asset: string, peakDb: number, extra?: Extra) => at(flattenAt + u * beatGrid.beatSec, asset, peakDb, extra);
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
/** 五声音阶第 n 级的速率：一串往上走的小音不跟歌打架 */
const scale = (n: number) => 2 ** ([0, 2, 4, 7, 9][n % 5]! / 12 + Math.floor(n / 5));

const { opened, search, typed, picked, amount, next, start } = terminal;
const ordering = [
  at(opened, 'item.spyglass.use.1', -13, { rate: 1.3 }), at(opened, 'create.item_hatch.1', -18, { rate: 1.4 }),
  at(search, 'ui.button.click', -11),
  ...many(5, (i) => at(typed[0] + ((typed[1] - typed[0]) * i) / 4, 'block.lever.click', -17, { rate: 1.5 + 0.1 * (i % 3) })),
  at(picked, 'ui.button.click', -10, { rate: 1.05 }), at(picked + 0.02, 'entity.item.pickup', -15, { rate: 1.2 }), at(picked + 0.05, 'item.book.page_turn.1', -17, { rate: 1.6 }),
  at(amount[0], 'block.lever.click', -16, { rate: 1.6 }), at(amount[1], 'ui.button.click', -11, { rate: 1.1 }),
  at(next, 'ui.button.click', -10, { rate: 1.05 }), at(next + 0.05, 'item.book.page_turn.1', -17, { rate: 1.5 }),
  ...many(8, (i) => at(next + 0.15 + 0.032 * i, 'entity.item.pickup', -22, { rate: 0.9 * scale(i) ** 0.6 })),
  at(start, 'ui.button.click', -8, { rate: 0.92 }), at(start, '诡厄巫法/goety.fire_projectile_fly.1', -15, { rate: 0.7, long: 0.42, fade: 0.05 }),
];
/** 压扁世界：画面粗一格响一下，两块板合上 */
const press = [
  ...[-0.86, -0.7, -0.54, -0.38, -0.2].map((u, i) => on(u, `block.stone.place.${(i % 4) + 1}`, -17 + i, { rate: 1.35 - 0.14 * i })),
  on(-0.62, 'create.mechanical_press_activation', -13, { rate: 1.15 }), on(0, 'block.anvil.land', -13, { rate: 0.7 }), on(0, 'cataclysm.heavy_smash', -17, { long: 0.9, fade: 0.6 }),
];
const farm = [
  on(0.62, 'efn.whoosh_light_2', -16), on(1, 'entity.generic.big_fall', -11), on(1, 'entity.firework_rocket.large_blast', -14, { rate: 0.9 }), on(1.02, 'block.gravel.break.2', -14),
  on(0.3, 'block.water.ambient', -25, { long: 1.25, fade: 0.4 }),
  ...many(4, (i) => on(landAt(i), `create.depot_plop.${i + 1}`, -15, { rate: scale(3 - i) })),
  on(2, 'item.bone_meal.use.2', -13), ...many(6, (i) => on(2 + 0.11 * i, 'block.growing_plant.crop', -17, { rate: 0.9 + 0.12 * i })),
  ...many(8, (i) => on(2.3 + 0.055 * i, `block.amethyst_block.hit.${(i % 4) + 1}`, -20, { rate: scale(i) })),
  on(3, '诡厄巫法/goety.quick_growing_vine_burst.1', -14, { rate: 1.3 }), ...many(4, (i) => on(3.1 + 0.03 * i, 'entity.item.pickup', -17, { rate: 1 + 0.12 * i })),
  ...many(9, (i) => on(3.56 + 0.05 * i, `create.contraption_assemble.${(i % 5) + 1}`, -18, { rate: 0.9 + 0.06 * i })),
];
const crush = [
  on(4, 'irons_spellbooks.spell.gust.charge', -14), on(4, 'block.amethyst_block.break.2', -15, { rate: 0.8 }), on(4.5, 'create.cranking.2', -16), on(5, '诡厄巫法/goety.soul_eat.1', -15, { rate: 1.2, long: 0.5, fade: 0.15 }), on(5, 'create.cranking.3', -15, { rate: 1.2 }),
  on(5.5, 'block.respawn_anchor.deplete.1', -13, { rate: 0.85, long: 0.5, fade: 0.2 }), on(6 - 2.2, 'entity.warden.sonic_charge.1', -17, { rate: 1.7 }),
];
/** 每做好一样：同一声「合成好了」，再加这样料自己的声 */
const own: readonly (readonly [string, number, Extra?][])[] = [
  [['block.respawn_anchor.set_spawn.1', -13, { rate: 0.7, long: 0.9, fade: 0.4 }], ['cataclysm.remnant_shockwave', -12]], [['block.amethyst_block.break.1', -12]], [['entity.illusioner.mirror_move.1', -15, { rate: 1.2, long: 0.8, fade: 0.3 }]],
  [['create.spout.1', -13], ['entity.generic.eat.3', -15]], [['block.anvil.land', -11, { rate: 0.55 }], ['cataclysm.heavy_smash', -14, { long: 1.2, fade: 0.8 }], ['诡厄巫法/goety.rumble.1', -21, { long: 1.2, fade: 0.5 }]],
  [['create.slime_added.1', -12]], [['item.shield.break', -12], ['block.glass.break.2', -15, { rate: 0.8 }]], [['block.metal.break.1', -11, { rate: 0.7 }], ['block.anvil.land', -14, { rate: 1.25 }]],
];
const dishSounds = own.flatMap((list, k) => [on(firstDish + k, 'create.crafter_craft', -13, { rate: 0.94 + 0.03 * k }), ...list.map(([asset, db, extra]) => on(firstDish + k, asset, db, extra))]);
/** 两拍中间配料凑齐的那些小动静 */
const between = [
  ...many(4, (n) => on(6.54 + 0.035 * n, `block.glass.hit.${n + 1}`, -17, { rate: 1.3 })), ...many(4, (n) => on(6.68 + 0.035 * n, `create.contraption_assemble.${n + 1}`, -16, { rate: 1.1 + 0.08 * n })),
  on(7.42, '诡厄巫法/goety.teleport_orb_throw', -18, { rate: 1.3 }), ...many(5, (n) => on(7.52 + 0.068 * n, `create.depot_plop.${(n % 4) + 1}`, -16, { rate: 0.8 + 0.12 * n })),
  ...many(8, (n) => on(8 + fallOf((n * (foods.length - 1)) / 7), n % 2 ? `entity.generic.eat.${(n % 3) + 1}` : `create.depot_plop.${(n % 4) + 1}`, -17, { rate: 1 + 0.05 * n })),
  ...many(6, (n) => on(9.12 + 0.08 * n, `block.bubble_column.bubble_pop.${(n % 3) + 1}`, -17, { rate: 0.8 + 0.07 * n })), on(9.42, '诡厄巫法/goety.heavy_woosh.1', -13, { rate: 1.5 }), on(9.5, 'entity.warden.heartbeat.1', -16),
  on(10.05, 'entity.player.attack.knockback.1', -16), ...many(4, (n) => on(10.64 + 0.05 * n, `create.potato_hit.${(n % 3) + 1}`, -16, { rate: 1 + 0.08 * n })), on(10.84, 'create.mixing.1', -15, { rate: 1.4 }),
  ...many(6, (n) => on(11.42 + 0.0833 * n, `block.amethyst_block.hit.${(n % 4) + 5}`, -17, { rate: scale([0, 3, 5, 3, 6, 7][n]!) })), on(11.77, 'create.crushing_2.1', -13),
  ...many(6, (n) => on(12.2 + 0.055 * n, `create.funnel_flap.${(n % 4) + 1}`, -17, { rate: 0.9 + 0.08 * n })), on(12.7, 'create.mechanical_press_activation_belt_compounded_1', -15), on(12.86, 'create.contraption_assemble_compounded_1', -15),
  on(13.1, 'entity.warden.sonic_charge.2', -16, { rate: 1.75 }), ...many(8, (i) => on(hitAt(i), `block.metal.hit.${(i % 6) + 1}`, -14, { rate: 0.8 * scale(i) })),
];
const ingots = [
  on(last.burst, 'entity.firework_rocket.large_blast', -10), on(last.burst, 'item.totem.use', -15, { long: 0.9, fade: 0.5 }), on(last.burst, 'entity.generic.explode.2', -18, { long: 0.9, fade: 0.6 }),
  on(last.rows, 'entity.experience_orb.pickup', -14, { rate: 0.8 }), ...many(5, (m) => on(stepAt(m + 1), 'entity.experience_orb.pickup', -15, { rate: scale(m + 1) })), on(last.all, 'entity.player.levelup', -13, { long: 0.7, fade: 0.4 }), on(last.all, 'create.crafter_craft', -12),
  on(last.run, 'efn.whoosh_light_1', -15), on(last.run + 0.3, 'efn.whoosh_light_4', -15, { rate: 1.2 }), on(last.lock, 'create.contraption_assemble.1', -11, { rate: 0.8 }), on(last.lock, 'entity.illusioner.cast_spell.1', -14, { long: 0.7, fade: 0.4 }),
  on(last.crystal, 'block.amethyst_block.break.3', -13), on(last.neutron, 'block.metal.break.2', -12), on(last.press, 'create.mechanical_press_activation', -13, { rate: 1.3 }),
  on(last.ingots, 'block.anvil.land', -9, { rate: 1.1 }), on(last.ingots, 'entity.firework_rocket.large_blast_far', -13, { long: 0.9, fade: 0.5 }), on(last.ingots, 'entity.player.levelup', -13, { rate: 1.25, long: 0.45, fade: 0.2 }),
  on(last.line, 'efn.whoosh_light_3', -16), ...many(4, (i) => on(last.line + 0.34 + 0.03 * i, `block.metal.hit.${i + 1}`, -15, { rate: 1.1 + 0.12 * i })),
];
export const synthesisSounds: readonly SceneSound[] = [...ordering, ...press, ...farm, ...crush, ...dishSounds, ...between, ...ingots];
