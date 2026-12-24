// 红圈这一段自己的声音，只写跟着编排自动来的那些配不出来的：化烟、陷阱炸空、尖牙合拢和断、她挣、陨石压下来的轰响、黑光束、陨石炸、收刀入鞘。纯数据。
// 打中、挥刀、圆月斩、幻影剑、瞬步的声音是自动的，别在这儿再写一遍。响度照自动声的档压在歌底下；用户没听过，数是 Agent 取的。
import { cue, frame as f, slowest } from './红圈-走位.ts';
import { row } from './小工具.ts';
import type { SceneSound } from './类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `红圈-${name}`, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
export const sounds: readonly SceneSound[] = [
  at('诡厄巫法/goety.apostle_teleport.1', cue.smoke, -15, '化烟', 1, cue.back - cue.smoke + 0.1), at('诡厄巫法/goety.apostle_teleport.2', cue.back - 2 * f, -17, '现身', 1.1),
  at('entity.generic.explode.2', cue.trap, -19, '陷阱炸空', 0.9), at('entity.blaze.shoot', cue.trap, -23, '陷阱的火', 0.7),
  ...row(3, (i) => at('entity.evoker_fangs.attack', cue.fangs + i * 3 * f, -17 - i, `尖牙${i}`, 0.9 + 0.08 * i)), ...row(3, (i) => at(`block.deepslate.break.${i ? 3 : 1}`, cue.sweep - (7 - 3 * i) * f, -17, `断牙${i}`, 1.2 + 0.15 * i, 0.3)),
  // 她抬头看见的、压下来的：一阵比一阵响
  at('诡厄巫法/goety.rumble.1', cue.eyes, -17, '陨石远响', 0.8, cue.wide - cue.eyes + 0.1), at('诡厄巫法/goety.rumble.2', cue.pinned, -17, '陨石压下来', 0.75, cue.beam - cue.pinned + 0.25), at('诡厄巫法/goety.rumble.3', cue.beam, -13, '陨石到头顶', 0.8, cue.hit - cue.beam),
  ...cue.tug.map((t, i) => at(`block.chain.hit.${i + 2}`, t, -19 + i, `挣${i}`, 0.6)), at('efn.yamato_in', cue.sheathed - 0.07, -14, '入鞘'), at('block.lever.click', slowest - f, -15, '拇指推镡', 1.3),
  at('诡厄巫法/goety.corrupt_beam_start.1', cue.beam - 0.02, -14, '黑光束', 1, cue.hit - cue.beam), at('block.deepslate.break.1', cue.beam + 16 * f, -18, '陨石裂1', 0.5, 0.4), at('block.deepslate.break.3', cue.beam + 30 * f, -15, '陨石裂2', 0.45, 0.4),
  at('entity.generic.explode.1', cue.hit, -10, '陨石炸', 0.75), at('entity.dragon_fireball.explode.2', cue.hit, -14, '陨石炸的火', 0.7),
];
