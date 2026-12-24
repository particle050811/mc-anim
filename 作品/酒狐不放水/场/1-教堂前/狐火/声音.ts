// 狐火跑单的音效（纯数据）：都落在拍上，压在歌下面。响度是 Agent 取的，用户没听过。
import { barAt as b } from '../../../配乐/雨爱.ts';
import type { SceneSound } from '../戏/类型.ts';
import { beltAt } from '../锻刀/时刻.ts';
import { biteAt, cue } from './时刻.ts';

type Extra = { rate?: number; long?: number; fade?: number };
let id = 0;
const at = (sec: number, asset: string, peakDb: number, { rate, long, fade }: Extra = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `狐火${id++}-${asset.slice(asset.lastIndexOf('.') + 1)}`, ...(rate ? { 速率: rate } : {}), ...(long ? { end: { 长秒: long } } : {}), ...(fade ? { fadeOutSec: fade } : {}) });
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
/** 五声音阶第 n 级：一拍一级往上走，不跟歌打架 */
const scale = (n: number) => 2 ** ([0, 2, 4, 7, 9][n % 5]! / 12 + Math.floor(n / 5));

export const foxSounds: readonly SceneSound[] = [
  at(b(20, 0.05), 'efn.whoosh_light_2', -17, { rate: 1.2 }), at(cue.press, 'ui.button.click', -9, { rate: 0.95 }),
  at(cue.leap, 'entity.firework_rocket.large_blast', -14, { rate: 1.1 }), at(cue.leap + 0.05, 'efn.whoosh_light_4', -13, { rate: 0.9 }),
  at(cue.star, 'create.contraption_assemble.1', -12, { rate: 0.8 }), ...many(8, (i) => at(cue.star + 0.1 + i * 0.045, `create.contraption_assemble.${(i % 5) + 1}`, -17, { rate: 0.8 + 0.07 * i })), at(cue.full, 'block.amethyst_block.break.1', -14),
  at(cue.dive, 'efn.whoosh_light_1', -13, { rate: 0.85 }),
  // 一拍叼一样：咬住一声，尾巴张开一声
  ...many(8, (i) => i).flatMap((i) => [at(biteAt(i), 'entity.item.pickup', -13, { rate: 0.8 * scale(i) ** 0.7 }), at(biteAt(i), `block.amethyst_block.hit.${(i % 8) + 1}`, -12, { rate: 0.9 * scale(i) }), at(biteAt(i) + 0.12, `efn.whoosh_light_${i % 2 ? 2 : 4}`, -17, { rate: 1 + 0.05 * i })]),
  at(cue.unfurl, 'entity.firework_rocket.large_blast', -11, { rate: 0.85 }), at(cue.unfurl, 'item.totem.use', -16, { long: 0.9, fade: 0.5 }),
  at(cue.curl, '诡厄巫法/goety.heavy_woosh.1', -14, { rate: 1.1 }), at(cue.catalyst, 'block.respawn_anchor.set_spawn.1', -12, { rate: 0.8, long: 0.8, fade: 0.4 }), at(cue.fall, 'efn.whoosh_light_4', -13, { rate: 0.8 }),
  // 四下，一下一个锭
  ...many(4, (i) => i).flatMap((i) => [at(b(25, i), 'block.anvil.land', i === 3 ? -9 : -11, { rate: 0.85 * scale(i) ** 0.6 }), at(b(25, i), `block.metal.hit.${i + 1}`, -13, { rate: 0.75 * scale(i) ** 0.6 }), at(b(25, i) + 0.01, `block.amethyst_block.hit.${i + 1}`, -14, { rate: 0.9 * scale(i) })]),
  at(b(26, 0.15), 'item.armor.equip_iron.2', -14, { rate: 0.85 }),
  ...many(4, (i) => i).flatMap((i) => [at(b(26, i + 1), 'block.anvil.land', -13, { rate: 1.2 * scale(i) ** 0.5 }), at(b(26, i + 1), `create.crafter_click.${i + 1}`, -14, { rate: 0.85 * scale(i) ** 0.5 })]),
  ...many(7, (i) => at(b(27, 0.32 + i * 0.15), `create.crafter_click.${(i % 6) + 1}`, -15, { rate: 0.95 + 0.07 * i })), 
  // 绕着刀转，半拍一对鞘：尾巴一甩、一扣
  ...many(5, (i) => i).flatMap((i) => [at(b(27, 1.5 + i * 0.5), `block.metal.hit.${i + 1}`, -12, { rate: 0.95 + 0.08 * i }), at(b(27, 1.5 + i * 0.5) + 0.01, `create.crafter_click.${i + 1}`, -14, { rate: 0.8 * scale(i) ** 0.5 }), at(b(27, 1.2 + i * 0.5), `efn.whoosh_light_${i % 2 ? 2 : 4}`, -17, { rate: 1.1 + 0.06 * i })]),
  at(b(28), 'efn.yamato_in', -12), at(cue.gather, 'entity.illusioner.prepare_mirror', -15), at(cue.gather, 'efn.whoosh_light_1', -14, { rate: 0.9 }),
  ...many(9, (i) => at(cue.run + ((i + 1) / 10) * (cue.jump - cue.run), `block.amethyst_block.hit.${(i % 12) + 1}`, -14, { rate: 0.85 * scale(i) })), at(cue.jump, '诡厄巫法/goety.heavy_woosh.1', -12, { rate: 1.2 }),
  at(cue.melt, 'irons_spellbooks.spell.gust.charge', -13, { rate: 1.3 }),
  // 成刀：全段最响的一下
  { ...at(cue.blade, 'irons_spellbooks.spell.shockwave.cast', -8), end: { sec: b(31) }, fadeOutSec: 0.8 }, at(cue.blade, 'block.amethyst_block.break.2', -10, { rate: 0.9 }),
  at(cue.crumble, 'entity.illusioner.mirror_move.1', -15, { rate: 1.2 }),
  // 刀抛上去一声，打着转落回来一圈一声
  at(cue.crumble - 0.05, 'efn.whoosh_light_1', -14, { rate: 0.95 }), at(cue.caught - 0.42, 'efn.whoosh_light_4', -16, { rate: 0.95 }), at(cue.caught - 0.18, 'efn.whoosh_light_2', -14, { rate: 0.9 }), at(cue.caught, 'item.armor.equip_iron.5', -11), at(cue.caught, 'block.metal.hit.5', -14, { rate: 1.1 }),
  at(beltAt - 0.12, 'item.armor.equip_generic.2', -15, { rate: 0.9 }), at(beltAt, 'block.chain.hit.4', -13, { rate: 1.1 }),
];
