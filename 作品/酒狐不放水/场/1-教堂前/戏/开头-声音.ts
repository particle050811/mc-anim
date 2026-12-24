// 开头三镜的声音，只写跟着编排自动来的那些（../自动声.ts 的脚步、底噪）配不出来的。纯数据。响度压在配乐底下；用户没听过，数是 Agent 取的。
// 这几秒前奏很空，一样东西响一声，别叠。
import { jumpLanding, jumpTakeoff } from '@库/音效/打击音效.ts';
import { cue } from './开头-走位.ts';
import type { SceneSound } from './类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `开头-${name}`, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
export const sounds: readonly SceneSound[] = [
  // 樱花林：叶子窸窣；手握住刀柄、身子转过去
  at('block.azalea_leaves.hit.2', 0.12, -27, '叶子一', 0.8), at('block.azalea_leaves.hit.4', cue.eyes - 0.1, -28, '叶子二', 0.75),
  at('item.armor.equip_generic.2', cue.grip, -22, '握柄', 1.15), at('block.wool.step.2', cue.turn + 0.18, -25, '转身', 0.9),
  // 教堂里：杖尾戳脸两下，门外眼睛一亮，翅尖立起来，袍子一甩转过身，杖顿地、化烟
  ...cue.pokes.map((t, i) => at(`block.wool.place.${i + 1}`, t, -19, `戳${i}`, 1.35 + 0.12 * i)),
  at('block.amethyst_block.hit.3', cue.lit, -18, '眼睛亮', 0.7), at('create.funnel_flap.2', cue.perk + 0.02, -21, '翅尖', 1.2), at('item.armor.equip_generic.5', cue.look + 0.05, -20, '袍子一甩', 0.85),
  at('item.trident.hit_ground.2', cue.tap, -17, '杖顿地', 1.15), at('诡厄巫法/goety.apostle_teleport.1', cue.tap + 0.02, -15, '化烟'),
  // 门外：炸开、张翅、那股风到酒狐身上；推镡；蹬地；落地
  at('诡厄巫法/goety.apostle_teleport.2', cue.open - 0.03, -12, '现身', 0.92), at('entity.ender_dragon.flap.3', cue.open, -11, '张翅', 1.12), at('诡厄巫法/goety.heavy_woosh.1', cue.open + 0.1, -18, '风扑过来', 0.8),
  at('item.armor.equip_iron.3', cue.thumb, -13, '推镡', 1.7, 0.16), at('entity.evoker.prepare_attack.1', cue.thumb + 0.05, -20, '杖尖聚光', 1.3, 0.6),
  ...jumpTakeoff(cue.dash, { strength: 0.5, prefix: '开头-蹬地-', gainDb: -8 }), ...jumpLanding(cue.land, { strength: 0.45, prefix: '开头-落地-', gainDb: -9 }),
];
