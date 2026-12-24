// 亚波伦的翅膀：不排动作时就是模型原样上下轻轻扇，骨节不拉长，动作接得上，根先动、梢后动，到位了甩过去一点再回来，扇一下的最快处正好在排好的那一刻。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { raisedPose } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { fingers, limbParents, limbRest, limbTips } from './亚波伦骨架.ts';
import { herTrack } from './亚波伦招式.ts';
import { mixWing, restWing, wingBeat, wingFlaps, wingJoints, wingKeysAt, wingShapes, type WingKey, type WingName } from './亚波伦翅膀.ts';

const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));
const names = Object.keys(wingShapes) as WingName[], sides = ['L', 'R'] as const;
/** 只有翅膀在动、身子不动：十四个关节的位置 */
const moving = (keys: readonly WingKey[]) => { const at = wingKeysAt(keys); return (t: number) => { const flat = wingJoints((s) => ({ wing: at(s, restWing), torso: [0, 0, 0] }), t); return Array.from({ length: 14 }, (_, i) => flat.slice(i * 3, i * 3 + 3) as unknown as V3); }; };
const joint = { arm: 0, outerMid: 1, outerTip: 2 } as const;

describe('亚波伦的翅膀', () => {
  it('什么都不排就是模型原样，只轻轻扇着：离原样最多几像素，两边不完全同步', () => {
    const at = moving([]);
    for (let i = 0; i < 40; i++) {
      const now = at(10 + i * 0.13);
      sides.forEach((side, s) => limbRest(side).joints.forEach((p, j) => expect(apart(p, now[s * 7 + j]!), `${side} ${j}`).toBeLessThan(j === 0 ? 1.6 : 6)));
    }
    const reach = Array.from({ length: 60 }, (_, i) => at(10 + i * 0.05)[9]![2]);
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(1.5);
  });

  it('不管怎么扇，每一节都不拉长、不缩短', () => {
    for (const keys of [wingBeat('push', 1, 1.3), wingBeat('lift', 1), wingBeat('brake', 1), wingFlaps(0.8, 2)]) {
      const at = moving(keys);
      for (let t = 0.4; t < 2.2; t += 0.05) { const now = at(t); sides.forEach((side, s) => { const { root, joints } = limbRest(side); limbParents.forEach((p, j) => expect(apart(now[s * 7 + j]!, p < 0 ? root : now[s * 7 + p]!)).toBeCloseTo(apart(joints[j]!, p < 0 ? root : joints[p]!), 5)); }); }
    }
  });

  it('根先动，梢后动，到位以后梢甩过头再回来', () => {
    const at = moving([{ t: 1, pose: 'folded' }, { t: 1.12, pose: 'full', ease: 'snap' }]), start = at(0.9), end = at(4), R = 7;
    // 各走到一半的时刻：离终点只剩一半的路
    const half = (j: number) => { for (let t = 0.95; t < 2; t += 1 / 240) if (apart(at(t)[R + j]!, end[R + j]!) < apart(start[R + j]!, end[R + j]!) / 2) return t; return Infinity; };
    expect(half(joint.arm)).toBeLessThan(half(joint.outerMid));
    expect(half(joint.outerMid)).toBeLessThan(half(joint.outerTip));
    const high = Array.from({ length: 60 }, (_, i) => at(1.1 + i / 60)[R + joint.outerTip]![1]);
    expect(Math.max(...high)).toBeGreaterThan(high[59]! + 0.8);
  });

  it('一帧里不跳：连着做几种动作，梢每帧最多走一小截', () => {
    const body = herTrack([{ t: 0, pose: 'free' }, { t: 0.5, pose: 'pushWind' }, { t: 0.7, pose: 'push', ease: 'snap' }, { t: 1, pose: 'push' }, { t: 1.1, pose: 'startle', ease: 'snap' }, { t: 1.6, pose: 'wrapUp' }, { t: 2.2, pose: 'free' }], [{ t: 1.6, pose: 'body' }, { t: 1.8, pose: 'droop' }, ...wingFlaps(2.2, 3.2)]);
    let before = limbTips(body(0, raisedPose.站));
    for (let i = 1; i < 240; i++) { const now = limbTips(body(i / 60, raisedPose.站)); for (const side of sides) for (const f of fingers) expect(apart(now[side][f], before[side][f]), `第 ${i} 帧 ${side} ${f}`).toBeLessThan(0.5); before = now; }
  });

  it('猛扇：往前推的那一下，扇到头正好在身前；起飞是往下；两副样子之间能取一个', () => {
    const tip = (keys: readonly WingKey[], t: number) => moving(keys)(t)[7 + joint.outerTip]!;
    expect(tip(wingBeat('push', 1), 1.08)[2]).toBeLessThan(-8);
    expect(tip(wingBeat('push', 1), 0.86)[2]).toBeGreaterThan(10);
    expect(tip(wingBeat('lift', 1), 1.1)[1]).toBeLessThan(tip(wingBeat('lift', 1), 0.88)[1] - 20);
    for (const a of names) expect(mixWing(a, 'full', 0)).toEqual(wingShapes[a]);
    expect(mixWing('folded', 'full', 0.5).lift).toBeCloseTo((wingShapes.folded.lift + wingShapes.full.lift) / 2);
  });
});
