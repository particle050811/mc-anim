// 交手这一段自己的声音，只写跟着编排自动来的那些（../动作声.ts、../自动声.ts）配不出来的：从杖尖出手的大火球、飞剑、骷髅头，滑铲收刀，砍在头上那一声「当」，踩流星，最重那一下，瞬移。纯数据。
// 打中、挥刀、陨石、柱子、脚步都是自动的，别在这儿再写一遍。响度照自动声的档压在配乐底下；用户没听过，数是 Agent 取的。
import { groundQuake, jumpTakeoff, wallSmash } from '@库/音效/打击音效.ts';
import { b } from './交接.ts';
import { cue, skullFrom } from './交手-走位.ts';
import type { SceneSound } from './类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
export const sounds: readonly SceneSound[] = [
  // 镜头从正门冲出去；大火球、飞剑、骷髅头出手，骷髅头炸在她自己身前
  at('诡厄巫法/goety.heavy_woosh.1', 1.18, -17, '冲出正门', 0.85), at('entity.ghast.shoot', cue.fire, -15, '大火球出手', 0.7),
  at('item.trident.throw.1', cue.flickA - 0.3, -20, '飞剑1'), at('item.trident.throw.2', cue.flickB - 0.26, -20, '飞剑2', 1.1),
  at('entity.wither.shoot', skullFrom, -18, '骷髅头出手'), at('entity.generic.explode.2', cue.skullBack, -13, '骷髅头炸', 1.1),
  // 滑铲蹭地、刀回鞘
  at('block.grindstone.use.2', cue.slide + 0.05, -22, '滑铲蹭地', 1.5, 0.36), at('efn.yamato_in', cue.slide + 0.27, -18, '刀回鞘'),
  // 蛛腿四下，一下比一下尖（那几招的落点是照酒狐算的，自动声认不出名字）
  ...cue.stabs.map((t, i) => at('诡厄巫法/goety.whip_swing.1', t - 0.05, -19, `蛛腿${i}`, 0.85 + 0.07 * i)),
  // 刀砍在她头上：铁砧那一声「当」
  at('block.anvil.land', cue.clang, -11, '当', 1.2, 0.9), at('item.shield.block.3', cue.clang, -15, '当底下', 0.7),
  // 踩流星，一颗比一颗高
  ...cue.steps.flatMap((t, i) => jumpTakeoff(t + 0.02, { strength: 0.4, prefix: `踩流星${i}-`, gainDb: -11 })),
  // 举刀聚光、天上那一刀
  at('efn.dmc5_jc0', b(6, 2.9), -17, '举刀'), at('efn.dmc5_jc1', cue.skyCut, -10, '天上那一刀'), at('诡厄巫法/goety.thunder_strike_fast.1', cue.skyCut + 0.02, -14, '天上那一刀炸'),
  // 从天上砸到地上：整段最沉的一声，要压过平常的刀碰刀
  ...wallSmash(cue.crash, { strength: 0.75, prefix: '砸地-', gainDb: -1 }), ...groundQuake(cue.crash + 0.03, { strength: 0.6, prefix: '砸地震-', gainDb: -4 }), at('block.grindstone.use.1', cue.crash + 0.1, -23, '压刀', 1.7, 0.34),
  at('诡厄巫法/goety.apostle_teleport.1', cue.vanish, -13, '瞬移走'),
];
