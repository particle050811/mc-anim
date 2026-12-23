// 锻刀那一段的声音（纯数据）：时刻和画面取同一张表。界面是机械动力的咔哒加金属声，一件比一件高半音；聚合每扣一件一声，跟着紫水晶一级级往上走；成刀是一声冲击带玻璃一样的脆响；接刀是金属入手。
// 挥刀的破风由 动作声.ts 照刀迹自动出，这里不写。响度压在配乐下面，数是 Agent 取的，用户没听过。
import { clashHit } from '@库/音效/打击音效.ts';
import type { SceneSound } from '../戏/类型.ts';
import { b } from '../戏/交接.ts';
import { backAt, bladeDone, bladeLatch, catchAt, collapseAt, detachAt, flashAt, ingotFlight, openAt, pickAt, placeAt, resultAt, sheathLatch, swingAt, waveHitsAt } from './时刻.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name, ...(rate === 1 ? {} : { 速率: rate }) });
/** 高几个半音 */
const up = (semitones: number) => 2 ** (semitones / 12);

const table: SceneSound[] = [
  at('item.armor.equip_iron.2', openAt, -13, '台开', 0.85), at('block.metal.hit.3', openAt + 0.01, -14, '台开金', 0.7),
  at('ui.button.click', pickAt, -16, '点刀'), at('create.crafter_click.3', pickAt + 0.05, -18, '格排开', 1.4),
  ...ingotFlight.flatMap(({ from, to }, i) => [at('entity.item.pickup', from, -20, `锭起${i}`, 0.85 * up(i)), at('block.anvil.land', to, -18, `锭落${i}`, 1.5 * up(i))]),
  ...placeAt.flatMap((sec, i) => [at(`create.crafter_click.${(i % 6) + 1}`, sec, -13, `落格${i}`, 0.85 * up(i * 0.6)), at(`block.metal.hit.${(i % 6) + 1}`, sec, i < 9 ? -13 : -16, `落格金${i}`, 0.95 * up(i * 0.6))]),
  at('block.amethyst_block.break.1', bladeDone, -14, '刀齐', 1.2),
  at('block.anvil.land', resultAt, -13, '成品'), at('entity.experience_orb.pickup', resultAt + 0.02, -17, '成品亮', 0.8),
];
const gathering: SceneSound[] = [
  at('entity.illusioner.prepare_mirror', detachAt - 0.06, -15, '散开'), at('诡厄巫法/goety.updraft_blast.1', detachAt, -15, '飞起'),
  // 末一件扣上就是成刀，另出一声大的
  ...bladeLatch.slice(0, -1).flatMap((sec, i) => [...clashHit(sec, { strength: 0.35 + 0.05 * i, prefix: `扣${i}-`, gainDb: -8 }), at(`block.amethyst_block.hit.${i + 1}`, sec, -15, `扣响${i}`, 0.9 * up(i * 1.5))]),
  ...sheathLatch.map((sec, i) => at(`block.chain.hit.${(i % 6) + 1}`, sec, -19, `鞘扣${i}`, 1.15 * up(i * 0.7))),
  at('irons_spellbooks.spell.gust.charge', collapseAt - 0.12, -14, '往里收', 1.6),
];
const finished: SceneSound[] = [
  { ...at('irons_spellbooks.spell.shockwave.cast', flashAt, -9, '成刀'), end: { sec: b(31) }, fadeOutSec: 0.8 },
  at('block.amethyst_block.break.2', flashAt, -11, '成刀脆', 0.9), at('entity.firework_rocket.large_blast', flashAt + 0.02, -15, '星屑', 1.15), at('item.book.page_turn.1', flashAt + 0.07, -20, '说明弹出', 1.4),
];
const caught: SceneSound[] = [
  at('entity.illusioner.mirror_move.1', backAt, -15, '换场', 1.2), at('efn.whoosh_light_2', catchAt - 0.13, -12, '刀飞来'),
  ...clashHit(catchAt, { strength: 0.8, prefix: '抓刀-', gainDb: -5 }), at('irons_spellbooks.entity.citadel_keeper.sword_impact.1', catchAt, -12, '抓刀响', 1.3), at('item.armor.equip_iron.5', catchAt + 0.01, -15, '鞘上腰'),
  at('irons_spellbooks.spell.sonic_boom.cast', swingAt, -13, '彩光出'), at('诡厄巫法/goety.wind_blast.1', waveHitsAt - 0.04, -12, '彩光掀'),
  // 她第一次慌
  at('entity.warden.heartbeat.1', waveHitsAt + 0.06, -11, '心跳'),
];
export const forgeSounds: readonly SceneSound[] = [...table, ...gathering, ...finished, ...caught];
