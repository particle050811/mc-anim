// 炼狱结界的轨：一步接一步不跳；收得越小越亮、停在杖尖上；甩出去罩在落点上、底下埋进地里；灭完、切完就没有了；几何和画线的转法对得上。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { revelationCageVanilla } from '@库/特效/炼狱结界线.ts';
import { vDot, vLen, vSub } from '@库/特效/向量.ts';
import { cageRise } from './炼狱火项.ts';
import { cageBeats, cageCorners, cageEdges, cageFaces, cageInner, cageSize, cageTrack, cageTurn, caughtSec, throwToLand, type CageAnchors, type CageMove, type CageState } from './结界轨.ts';

/** 她站着不动，杖尖在身前慢慢往上抬；落点在她北边十二格 */
const anchors: CageAnchors = { her: () => [0, 0, 7], wand: (t) => [0.6, 1.4, 9 + 0.2 * t] };
const target: V3 = [2, 12, 7];
const show: readonly CageMove[] = [{ t: 0, act: 'wear' }, { t: 2, act: 'gather' }, { t: 2.5, act: 'throw', to: target }, { t: 5, act: 'fade', sec: 1 }];
const track = cageTrack(show, anchors), at = (t: number): CageState => { const s = track(t); if (!s) throw new Error(`${t} 秒没有结界`); return s; };
const frames = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, i) => from + i / 60);

describe('一步接一步', () => {
  it('没出来以前、灭完以后没有', () => {
    expect(track(-0.01)).toBeNull();
    expect(track(6.01)).toBeNull();
  });
  it('换步的那一刻，位置、大小、朝向、亮度都不跳', () => {
    const all: readonly CageMove[] = [...show.slice(0, 3), { t: 4, act: 'gather' }, { t: 4.6, act: 'throw', to: [-3, 9, 7] }, { t: 6, act: 'dim', bright: 0.3, sec: 0.4 }, { t: 7, act: 'wear' }, { t: 9, act: 'fade' }], go = cageTrack(all, anchors);
    for (const { t, act } of all.slice(1)) {
      const p = go(t - 1e-4)!, q = go(t + 1e-4)!;
      expect(vLen(vSub(p.center, q.center)), `${t} 秒 ${act} 的位置`).toBeLessThan(0.05);
      expect(Math.abs(p.size - q.size), `${t} 秒 ${act} 的大小`).toBeLessThan(0.05);
      expect(Math.abs(p.spinSec - q.spinSec), `${t} 秒 ${act} 的朝向`).toBeLessThan(0.02);
      // 套回来那一下本来就要亮一闪
      if (act !== 'wear') expect(Math.abs(p.glow - q.glow), `${t} 秒 ${act} 的亮度`).toBeLessThan(0.05);
    }
  });
  it('给一只停住的钟，结界就不转，人照跟', () => {
    const halt = cageTrack([{ t: 0, act: 'wear' }], { ...anchors, her: (t) => [t, 0, 7], clock: (t) => Math.min(t, 2) }), p = halt(3)!, q = halt(4)!;
    expect(q.spinSec).toBe(p.spinSec);
    expect(q.center[0] - p.center[0]).toBeCloseTo(1);
  });
  it('没按时间排的不收', () => expect(() => cageTrack([{ t: 2, act: 'gather' }, { t: 1, act: 'wear' }], anchors)).toThrow('没按时间排'));
  it('只压亮度的那一步不动别的', () => {
    const dim = cageTrack([...show.slice(0, 1), { t: 1, act: 'dim', bright: 0.2 }], anchors), p = dim(1.5)!, q = at(1.5);
    expect(p.glow).toBeCloseTo(0.2);
    expect([p.center, p.size, p.spinSec]).toEqual([q.center, q.size, q.spinSec]);
  });
});

describe('收', () => {
  it('越缩越亮，一拍以内停在杖尖上，之后跟着杖尖走', () => {
    // 先往外鼓一下，鼓完一路往里
    const shrink = frames(2.12, 2.36).map(at);
    shrink.slice(1).forEach((s, i) => { expect(s.size).toBeLessThan(shrink[i]!.size); expect(s.glow).toBeGreaterThan(shrink[i]!.glow); });
    for (const t of [2.36, 2.45]) { expect(at(t).size).toBeLessThan(0.5); expect(vLen(vSub(at(t).center, anchors.wand(t)))).toBeLessThan(1e-6); }
    expect(2.36 - 2).toBeLessThan(0.42612);
  });
});

describe('甩', () => {
  it('边飞边涨，不往回走，罩在落点上', () => {
    const fly = frames(2.5, 2.84).map(at), way = (s: CageState) => vLen(vSub(s.center, anchors.wand(2.5)));
    fly.slice(1).forEach((s, i) => { expect(s.size).toBeGreaterThan(fly[i]!.size); expect(way(s)).toBeGreaterThan(way(fly[i]!)); });
    expect(at(4).center).toEqual([target[0], target[1], target[2] + cageRise]);
    expect(at(4).size).toBeCloseTo(cageSize, 3);
  });
  it('照罩严的时刻倒推出手：落地那一下正好在拍头上', () => {
    for (const sec of [undefined, 0.5]) {
      const go: readonly CageMove[] = [{ t: 0, act: 'wear' }, { t: 1, act: 'gather' }, throwToLand(3, { to: target, sec })], land = cageBeats(go, anchors).find((x) => x.kind === 'land')!;
      expect(land.sec).toBeCloseTo(3);
      expect(cageTrack(go, anchors)(2.99)!.stage).toBe('fly');
      expect(cageTrack(go, anchors)(3.01)!.stage).toBe('cover');
    }
  });
  it('罩住以后底下一截埋在地里', () => {
    const s = at(4), { turn } = cageTurn(s.spinSec), low = Math.min(...cageCorners.map((p) => s.center[2] + s.factor * turn(p)[2]));
    expect(low).toBeLessThan(target[2] - 2);
  });
  it('她自己不在里头，人站在落点上才算罩到', () => {
    const sec = caughtSec(track, () => target, 2.4, 5)!;
    expect(sec).toBeGreaterThan(2.5);
    expect(sec).toBeLessThan(2.85);
    expect(caughtSec(track, () => [40, 0, 7], 0, 5)).toBeUndefined();
    for (const s of frames(2.7, 4).map(at)) expect(vLen(vSub([0, 0, 7 + cageRise], s.center))).toBeGreaterThan(s.size);
  });
});

describe('收紧、切开', () => {
  const go = cageTrack([{ t: 0, act: 'wear', size: 3, from: 9.5 }, { t: 1, act: 'split', normal: [2, 0, 0], sec: 0.8 }], anchors);
  it('从大圈一路收到三格，不留在大圈上', () => {
    const snap = frames(0, 0.15).map((t) => go(t)!.size);
    snap.slice(1).forEach((v, i) => expect(v).toBeLessThan(snap[i]!));
    expect(go(0.9)!.size).toBeCloseTo(3, 1);
  });
  it('切开那一刻起不再转、不再跟人，给出刀口朝向，到点就没了', () => {
    const p = go(1.0001)!, q = go(1.5)!;
    expect(q.split!.normal).toEqual([1, 0, 0]);
    expect([q.center, q.size, q.spinSec]).toEqual([p.center, p.size, p.spinSec]);
    expect(go(1.81)).toBeNull();
  });
});

describe('形状', () => {
  it('二十个顶点、三十条棱、十二个面', () => { expect([cageCorners.length, cageEdges.length, cageFaces.length]).toEqual([20, 30, 12]); });
  it('每个面过五个顶点，其余都在面里头', () => {
    for (const n of cageFaces) {
      const gaps = cageCorners.map((p) => vDot(p, n) - cageInner);
      expect(gaps.filter((g) => Math.abs(g) < 1e-3)).toHaveLength(5);
      expect(Math.max(...gaps)).toBeLessThan(1e-3);
    }
  });
  it('转法和线框组件一样：先绕自己的 X、Y、Z 各转同一个角度，再把 Y 朝上转成 Z 朝上；back 转得回去', () => {
    const sec = 1.7, a = (sec * revelationCageVanilla.spinDegPerSec * Math.PI) / 180, { turn, back } = cageTurn(sec), p: V3 = [0.3, -0.8, 1.1];
    const cos = Math.cos(a), sin = Math.sin(a), z: V3 = [cos * p[0] - sin * p[1], sin * p[0] + cos * p[1], p[2]], y: V3 = [cos * z[0] + sin * z[2], z[1], -sin * z[0] + cos * z[2]], x: V3 = [y[0], cos * y[1] - sin * y[2], sin * y[1] + cos * y[2]], want: V3 = [x[0], -x[2], x[1]];
    turn(p).forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9));
    back(turn(p)).forEach((v, i) => expect(v).toBeCloseTo(p[i]!, 9));
  });
});

it('每一步都有它响的那一下，时刻对得上', () => {
  expect(cageBeats(show, anchors).map(({ kind, sec }) => [kind, Number(sec.toFixed(2))])).toEqual([['open', 0], ['gather', 2], ['throw', 2.5], ['land', 2.84]]);
  expect(cageBeats([{ t: 0, act: 'wear', size: 3, from: 9 }, { t: 1, act: 'split', normal: [1, 0, 0] }], anchors).map(({ kind, sec }) => [kind, Number(sec.toFixed(2))])).toEqual([['snap', 0.16], ['split', 1]]);
});
