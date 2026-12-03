// 古城借刀的护盾挨打：每段戏里记的 shieldHits（段内动作秒）换成故事秒，按那一段第一下时护盾的位置朝向算一份裂纹、碎片计划（库/特效/护盾裂纹.ts）。
// 裂纹往外爬、碎片飞、每一下的闪光火星都按故事秒走（打击停顿里照走，同 打击.ts 的打中）。纯函数（地面高引了方块格资产）。
import { planShieldDamage, type ShieldDamagePlan } from '@库/特效/护盾裂纹.ts';
import { segmentPlan, type SegKey } from './时钟.ts';
import { beats, storyOf } from './戏/全场.ts';
import { groundUnder } from './打击.ts';

/** 碎片最多飞几秒（护盾裂纹.ts 的碎片 life 不过 2.6 秒），裂纹在没碎时一直留着、到段尾 */
const SHARD_SEC = 3;

export type ShieldFx = { seg: SegKey; plan: ShieldDamagePlan; start: number; end: number };

export const allShieldFx: readonly ShieldFx[] = segmentPlan.flatMap((s, i) => {
  const beat = beats[s.key];
  const hits = beat.shieldHits ?? [];
  if (!hits.length) return [];
  const frame = beat.shield?.(hits[0]!.t);
  if (!frame) throw new Error(`段 ${s.key} 记了打护盾，第一下（${hits[0]!.t} 秒）时没有护盾`);
  const placed = hits.map((h) => ({ sec: storyOf(s.key, h.t), at: h.at, kind: h.kind, dir: h.dir, strength: h.strength, shatter: h.shatter, look: h.look, shards: h.shards }));
  const plan = planShieldDamage({ at: frame.at, dir: frame.dir }, placed, { seed: 4100 + i * 13, ground: groundUnder(frame.at, [0, 0, 0]) });
  const start = placed[0]!.sec;
  const end = plan.shatterSec !== null ? plan.shatterSec + SHARD_SEC : Math.max(...placed.map((h) => h.sec)) + 60;
  return [{ seg: s.key, plan, start, end }];
});

/** 故事秒 t 还在演的护盾挨打（提前 1 帧取，同 hitFxAt） */
export const shieldFxAt = (t: number) => allShieldFx.filter((f) => f.start <= t + 1 / 120 && t < f.end);
