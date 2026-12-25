// 锻刀那一段的声音（纯数据）：时刻和画面取同一张表。锻造台先落地一声闷的，四个锭再砸在砧面上四声，再各自进格子一声；余下的部件成片落，连成一串往上走的脆响；刀身每扣一段一声，跟着紫水晶一级级往上走，刀尖归位甩一圈带一声风；五对鞘一对一声轻的；
// 两片鞘合严是一声入鞘的「咔」；成刀是一声冲击带玻璃一样的脆响；接刀是金属入手，别进腰带是布料裹着鞘再磕一下。响度压在配乐下面，数是 Agent 取的，用户没听过。
import { clashHit } from '@库/音效/打击音效.ts';
import type { SceneSound } from '../戏/类型.ts';
import { b } from '../戏/交接.ts';
import { backAt, beltAt, bladeDone, bladeLatch, catchAt, collapseAt, detachAt, flashAt, fuseAt, ingotFlight, openAt, pickAt, placeAt, resultAt, landAt, sheathFrom, sheathShut, shineAt, smithyAt, tableAt, twinLatch } from './时刻.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name, ...(rate === 1 ? {} : { 速率: rate }) });
/** 高几个半音 */
const up = (semitones: number) => 2 ** (semitones / 12);

const ingots = placeAt.slice(0, 4), swept = [...new Set(placeAt.slice(4))];
/** 四个锭砸在砧面上：一下比一下高，第四下落在小节头上，最重 */
const dropped: SceneSound[] = [
  at('诡厄巫法/goety.heavy_woosh.1', smithyAt, -15, '锻造台掉下来', 1.1), at('block.anvil.land', tableAt, -9, '锻造台落地', 0.55), at('cataclysm.heavy_smash', tableAt, -12, '锻造台落地重', 0.9), at('block.metal.hit.2', tableAt + 0.01, -12, '锻造台落地金', 0.6), at('诡厄巫法/goety.heavy_woosh.1', landAt[0] - 0.2, -18, '锭掉下来', 1.35),
  ...landAt.flatMap((sec, i) => [at('block.anvil.land', sec, i === 3 ? -9 : -12, `砸台${i}`, 0.85 * up(i * 2)), at(`block.metal.hit.${i + 1}`, sec, -13, `砸台金${i}`, 0.7 * up(i * 2)), at(`block.amethyst_block.hit.${i + 1}`, sec + 0.01, -16, `砸台脆${i}`, 0.9 * up(i * 3))]),
  at('cataclysm.heavy_smash', landAt[3], -16, '砸台末下', 1.1),
];
const table: SceneSound[] = [
  at('item.armor.equip_iron.2', openAt, -13, '台开', 0.85), at('block.metal.hit.3', openAt + 0.01, -14, '台开金', 0.7),
  at('ui.button.click', pickAt, -17, '点刀'), at('create.crafter_click.3', pickAt + 0.05, -18, '格排开', 1.4),
  ...ingots.flatMap((to, i) => [
    at('entity.item.pickup', to - ingotFlight, -20, `锭起${i}`, 0.85 * up(i * 2)), at('block.anvil.land', to, -13, `锭落${i}`, 1.2 * up(i * 2)),
    at(`block.metal.hit.${i + 1}`, to, -12, `锭落金${i}`, 0.95 * up(i * 2)), at(`create.crafter_click.${i + 1}`, to, -14, `锭落响${i}`, 0.85 * up(i * 2)),
  ]),
  ...swept.flatMap((sec, i) => [at(`create.crafter_click.${(i % 6) + 1}`, sec, -16, `落格${i}`, 0.95 * up(i)), at(`block.amethyst_block.hit.${(i % 12) + 1}`, sec, -19, `落格脆${i}`, 0.9 * up(i))]),
  at('block.amethyst_block.break.1', bladeDone, -15, '刀齐', 1.2),
  at('block.anvil.land', resultAt, -13, '成品'), at('entity.experience_orb.pickup', resultAt + 0.02, -17, '成品亮', 0.8),
];
const gathering: SceneSound[] = [
  at('entity.illusioner.prepare_mirror', detachAt - 0.06, -15, '散开'), at('诡厄巫法/goety.updraft_blast.1', detachAt, -15, '飞起'),
  ...bladeLatch.flatMap((sec, i) => [...clashHit(sec, { strength: 0.35 + 0.05 * i, prefix: `扣${i}-`, gainDb: -8 }), at(`block.amethyst_block.hit.${i + 1}`, sec, -15, `扣响${i}`, 0.9 * up(i * 1.5))]),
  at('efn.whoosh_light_2', bladeLatch[7]! + 0.02, -17, '刀甩一圈', 0.8),
  // 光着的刀亮相：一道光从刀根跑到刀尖
  at('block.amethyst_block.break.3', shineAt, -17, '刀亮', 0.8), at('efn.whoosh_light_2', shineAt + 0.02, -18, '刀光过', 1.2),
  // 五对鞘一对对扣成真鞘
  ...fuseAt.flatMap((sec, i) => [at(`create.crafter_click.${i + 1}`, sec, -15, `扣鞘${i}`, 0.8 * up(i * 2)), at(`block.amethyst_block.hit.${i + 1}`, sec, -18, `扣鞘脆${i}`, 0.75 * up(i * 2))]),
  // 两片鞘旋着合上来，扣严
  at('诡厄巫法/goety.heavy_woosh.1', sheathFrom + 0.05, -16, '鞘合过来', 1.25), at('efn.yamato_in', sheathShut - 0.07, -9, '扣严'), at('block.anvil.land', sheathShut, -14, '扣严重', 1.35),
  at('block.chain.hit.2', twinLatch, -15, '短刀绑上', 1.2), at('block.metal.hit.5', twinLatch, -16, '短刀绑上金', 1.1),
  at('irons_spellbooks.spell.gust.charge', collapseAt - 0.12, -14, '往里收', 1.6),
];
const finished: SceneSound[] = [
  { ...at('irons_spellbooks.spell.shockwave.cast', flashAt, -9, '成刀'), end: { sec: b(31) }, fadeOutSec: 0.8 },
  at('block.amethyst_block.break.2', flashAt, -11, '成刀脆', 0.9), at('entity.firework_rocket.large_blast', flashAt + 0.02, -15, '星屑', 1.15), at('item.book.page_turn.1', flashAt + 0.07, -20, '说明弹出', 1.4),
];
const caught: SceneSound[] = [
  at('entity.illusioner.mirror_move.1', backAt, -15, '换场', 1.2), at('efn.whoosh_light_2', catchAt - 0.16, -14, '刀落下来', 0.9),
  ...clashHit(catchAt, { strength: 0.45, prefix: '接刀-', gainDb: -8 }), at('item.armor.equip_iron.5', catchAt, -13, '入手'),
  at('item.armor.equip_generic.2', beltAt - 0.12, -15, '塞进腰带', 0.9), at('block.chain.hit.4', beltAt, -14, '别好', 1.1), at('block.metal.hit.2', beltAt, -15, '别好金', 1.25),
];
export const forgeSounds: readonly SceneSound[] = [...dropped, ...table, ...gathering, ...finished, ...caught];
