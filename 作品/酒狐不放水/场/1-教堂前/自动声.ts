// 跟着编排自动来的声音（纯数据、纯函数）：酒狐的脚步按她在地上跑了多远来踩，地面柱子升起、挨刀、碎掉、砸地各有各的声，垫底的地狱环境声。各段只写自己的打中和招式，不用管这些。
// 响度：配乐 −16 LUFS 在上面，这些都压在下面；数是 Agent 取的，用户没听过。
import { mulberry32 } from '@engine/core/数学.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import { fallSec, type Pillar } from '../../特效/柱群项.ts';
import { velocity, type PosAt } from './轨.ts';
import { b } from './戏/交接.ts';
import { caveAt, sinkAt } from './戏/看穿.ts';
import type { SceneSound, Span } from './戏/类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1): SceneSound => ({ asset, 在: { sec }, peakDb, name: `${name}${sec.toFixed(3)}`, ...(rate === 1 ? {} : { 速率: rate }) });

/** 脚步：贴着地、在动才有；跑得越快踩得越密。only 是要算的那几段，cuts 是换位置的时刻（不当成跑过去的） */
export const footsteps = (foxAt: PosAt, only: readonly Span[], cuts: readonly number[]): SceneSound[] => {
  const out: SceneSound[] = [], rand = mulberry32(41), dt = 1 / 120;
  for (const [from, to] of only) {
    let phase = 0.5, last = 0;
    for (let t = from; t < to; t += dt) {
      const p = foxAt(t), v = velocity(foxAt, t), speed = Math.hypot(v[0], v[1]);
      if (p[2] - groundY > 0.07 || speed < 2.5 || speed > 60 || cuts.some((c) => Math.abs(t - c) < 0.03)) { phase = Math.max(phase, 0.7); continue; }
      phase += Math.min(8.4, 2.6 + speed * 0.2) * dt;
      if (phase < 1) continue;
      phase -= 1;
      last = (last + 1 + Math.floor(rand() * 4)) % 6;
      out.push(at(`音效/block.stone.step.${last + 1}`, t, -24 + Math.min(5, speed * 0.16) + rand() * 2, '脚步', 0.94 + rand() * 0.16));
    }
  }
  return out;
};

export const pillarSounds = (items: readonly Pillar[]): SceneSound[] => items.flatMap((p, i) => {
  const k = (p.seed % 4) + 1, sounds = [at('音效/诡厄巫法/goety.wall_erupt.1', p.riseAt, -14, `柱升${i}-`, 0.86 + 0.05 * k), at(`音效/诡厄巫法/goety.rumble.${(k % 3) + 1}`, p.riseAt, -19, `柱隆${i}-`)];
  for (const c of p.chips ?? []) sounds.push(at(`音效/block.deepslate.break.${k}`, c, -14, `柱裂${i}-`, 0.8));
  if (p.breakAt === undefined) return sounds;
  const fall = fallSec[p.style ?? 'burst'];
  // 黑曜石脆：玻璃碎的高频放慢，底下垫深板岩和一声闷炸
  sounds.push(at(`音效/block.glass.break.${(k % 3) + 1}`, p.breakAt, -11, `柱碎${i}-`, 0.52 + 0.04 * k), at(`音效/block.deepslate.break.${k}`, p.breakAt, -8, `柱断${i}-`, 0.62), at('音效/诡厄巫法/goety.soul_explode.1', p.breakAt, -17, `紫线断${i}-`, 1.1));
  if (fall > 0) sounds.push(at(`音效/block.basalt.break.${k}`, p.breakAt + fall, -10, `柱砸${i}-`, 0.6), at('音效/诡厄巫法/goety.dirt_debris.1', p.breakAt + fall, -16, `柱渣${i}-`, 0.9));
  return sounds;
});

/** 地狱的底噪：整场垫着；抽空那一小节和世界劈开以后换成风，镜头进地下时换成更闷的 */
export const ambience: readonly SceneSound[] = [
  { asset: '音效/酒狐不放水/ambient.nether_wastes.loop', 在: { sec: 0 }, end: { sec: sinkAt }, 循环: true, loudness: -34, name: '地狱底噪前' },
  { asset: '音效/酒狐不放水/ambient.soul_sand_valley.loop', 在: { sec: sinkAt }, end: { sec: b(20) }, loudness: -28, name: '地底' },
  { asset: '音效/block.lava.ambient', 在: { sec: caveAt }, peakDb: -20, name: '岩浆冒泡' },
  { asset: '音效/酒狐不放水/ambient.nether_wastes.loop', 在: { sec: b(20) }, end: { sec: b(21, 2) }, loudness: -34, name: '地狱底噪中' },
  { asset: '音效/酒狐不放水/ambient.basalt_deltas.loop', 在: { sec: b(30, 1) }, end: { sec: b(41) }, loudness: -30, fadeOutSec: 0.6, name: '地狱风' },
];
