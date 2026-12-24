// 流光带网格的硬要求：带子不忽左忽右地翻面；拐弯比自己还窄时边不倒着走、不打结；乱给的点也不出坏数；远的先写；挡在人前面的淡掉。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { vDot, vLen, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import type { Ribbon, RibbonLook } from './流光项.ts';
import { attributeSizes, layStrip, looks, margin, stripBuffers, unfold, vertexCount, writeStrips, type Strip } from './流光网.ts';

const ribbon = (path: readonly V3[], more: Partial<Ribbon> = {}): Ribbon => ({ path, width: 0.4, look: 'comet', core: [1, 1, 1], body: [0.3, 1, 0.7], edge: [0, 0.5, 0.4], alpha: 1, ...more });
const lay = (path: readonly V3[], more?: Partial<Ribbon>, sec = 0): Strip => layStrip(ribbon(path, more), sec)!;
const curve = (n: number, f: (u: number) => V3) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const turn = Math.PI * 2;
type Named = readonly (readonly [name: string, path: V3[]])[];
/** 正片里会出现的几种路：斩线、急停掉头、绕着人卷、八字跑 */
const smooth: Named = [
  ['直的', [[-3, 0, 1], [3, 0.4, 1.2]]],
  ['掉头', [...curve(6, (u): V3 => [-4 + 4 * u, -0.3, 1]), ...curve(8, (u): V3 => [0.3 * Math.sin(Math.PI * u), -0.3 * Math.cos(Math.PI * u), 1]).slice(1), ...curve(6, (u): V3 => [-4 * u, 0.3, 1]).slice(1)]],
  ['螺旋', curve(48, (u) => [1.5 * Math.cos(2 * turn * u), 1.5 * Math.sin(2 * turn * u), 3 * u])],
  ['八字', curve(40, (u) => [6 * Math.sin(turn * u), 2 * Math.sin(2 * turn * u), 1.2 + 0.6 * Math.sin(turn * u + 0.6)])],
];
const uneven: V3[] = [[0, 0, 0], [0.01, 0, 0], [5, 0, 0.2], [5.01, 0.02, 0.2], [5.02, 3, 0.2]];
/** 乱给的：重复的点、原路折回、点挤成一团、只差一丁点 */
const messy: Named = [
  ['重复的点', [[0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0], [3, 1, 0]]],
  ['原路折回', [[0, 0, 1], [4, 0, 1], [0, 0, 1]]],
  ['挤成一团', curve(20, (u) => [0.001 * Math.sin(40 * u), 0.001 * u, 1])],
  ['疏密不匀', uneven],
];
const eyes: V3[] = [[0.5, -9, 3], [7, 5, 1.6], [-2, 1.5, 9]];
const each = (paths: Named, check: (path: V3[], eye: V3, name: string) => void) => { for (const [name, path] of paths) for (const eye of eyes) check(path, eye, `${name}，镜头在 ${eye.join('、')}`); };
const write = (strips: readonly Strip[], eye: V3) => { const out = stripBuffers(vertexCount(strips)); return { out, used: writeStrips(strips, eye, out) }; };

describe('摊开', () => {
  it('横着的方向一路连得上，不翻面', () => each(smooth, (path, eye, name) => {
    const { side } = unfold(lay(path), eye);
    // 正对着镜头走的那一两点转得快，一步最多九十来度；翻面是一步 180 度
    side.slice(1).forEach((s, i) => expect(vDot(s, side[i]!), `${name} 第 ${i + 1} 点`).toBeGreaterThan(-0.2));
  }));
  it('弯比带子还窄时，里侧的边往前走、不倒退', () => each(smooth, (path, eye, name) => {
    const s = lay(path, { width: 1.1 }), { side, left, right } = unfold(s, eye), view = s.points.map((p) => vNorm(vSub(p, eye))), pace = s.length / (s.points.length - 1);
    for (const sign of [-1, 1]) {
      const edge = s.points.map((p, i) => vMad(p, side[i]!, sign * Math.min(s.half[i]! * margin, (sign < 0 ? left : right)[i]!)));
      for (let i = 1; i < edge.length; i++) {
        // 在画面里看，边跟着中心线往前走；不按弯的半径夹住宽度的话，这里会倒走好几步
        const flat = (v: V3) => vMad(v, view[i]!, -vDot(v, view[i]!)), along = flat(vSub(s.points[i]!, s.points[i - 1]!)), step = flat(vSub(edge[i]!, edge[i - 1]!));
        expect(vDot(step, vNorm(along)) / pace, `${name} 第 ${i} 点`).toBeGreaterThan(-0.1);
      }
    }
  }));
  it('自己给了方向的照给的摊，侧着看也留一丝厚度', () => {
    const path = curve(12, (u): V3 => [4 * u, 0, 1]), up: V3 = [0, 0, 1];
    for (const side of unfold(lay(path, { spread: up }), [2, -8, 1]).side) expect(vDot(side, up)).toBeGreaterThan(0.99);
    // 从正上方看，竖着的带子只剩一条边
    for (const side of unfold(lay(path, { spread: up }), [2, 0.001, 9]).side) expect(Math.abs(side[1])).toBeGreaterThan(0.05);
  });
});

describe('取匀', () => {
  it('画不出来的不画：没有两个不同的点、透明、烧完了、没有宽', () => {
    const path: V3[] = [[0, 0, 0], [2, 0, 0]];
    expect(layStrip(ribbon([[1, 1, 1], [1, 1, 1]]), 0)).toBeNull();
    for (const more of [{ alpha: 0 }, { burn: 1 }, { width: 0 }, { width: [0, 0] }] satisfies Partial<Ribbon>[]) expect(layStrip(ribbon(path, more), 0)).toBeNull();
  });
  it('点疏密不匀也匀着走，头尾不动，宽跟着原来的点', () => {
    const path = uneven, s = lay(path, { width: [0, 0, 0.5, 0.5, 0] }), steps = s.points.slice(1).map((p, i) => vLen(vSub(p, s.points[i]!)));
    expect(vLen(vSub(s.points[0]!, path[0]!))).toBeLessThan(1e-9);
    expect(vLen(vSub(s.points.at(-1)!, path.at(-1)!))).toBeLessThan(1e-9);
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(3);
    expect(Math.max(...s.half)).toBeCloseTo(0.5, 1);
    expect(s.half[0]).toBe(0);
  });
  it('黑电的折角原样留着，别的连成弧', () => {
    const corner: V3 = [1, 0.6, 0], path: V3[] = [[0, 0, 0], corner, [2, 0, 0]], miss = (look: RibbonLook) => Math.min(...lay(path, { look }).points.map((p) => vLen(vSub(p, corner))));
    expect(miss('bolt')).toBeLessThan(1e-9);
    expect(miss('comet')).toBeGreaterThan(0.01);
  });
  it('纹流过一整张贴图正好接上', () => {
    const { tile, flow } = looks.wind, path: V3[] = [[0, 0, 0], [3, 0, 0]], phase = (sec: number) => lay(path, { look: 'wind', seed: 3 }, sec).phase;
    expect(phase(1.3 + tile / flow)).toBeCloseTo(phase(1.3), 9);
    expect(phase(1.3)).not.toBeCloseTo(phase(1.4), 3);
  });
});

describe('写进顶点', () => {
  it('草稿数组反复用，前后几条带子互不串', () => {
    const [long, short] = [ribbon(smooth[2]![1], { width: 0.9 }), ribbon(uneven, { look: 'blade', veil: { at: [0, 0, 1], radius: 1 } })], alone = lay(uneven, short);
    const both = [long, short, long].map((r) => layStrip(r, 0)!), eye = eyes[0]!, swapped = [both[1]!, both[0]!];
    expect(both[1]).toEqual(alone);
    expect(both[2]).toEqual(both[0]);
    expect(unfold(both[1]!, eye)).toEqual(unfold(alone, eye));
    // 写的次序只看远近，和给的次序无关
    expect(write(swapped, eye)).toEqual(write([both[0]!, both[1]!], eye));
  });
  it('怎么乱给都是有限的数，索引不越界', () => each([...smooth, ...messy], (path, eye, name) => {
    const strips = (Object.keys(looks) as RibbonLook[]).flatMap((look) => [{}, { spread: [0, 0, 1] as V3, burn: 0.5 }, { width: path.map((_, i) => 0.3 * (i % 2)), veil: { at: [0, 0, 1] as V3, radius: 1 } }].flatMap((more) => layStrip(ribbon(path, { look, ...more }), 0.7) ?? []));
    expect(strips.length, name).toBeGreaterThan(0);
    const { out, used } = write(strips, eye), count = vertexCount(strips);
    for (const key of Object.keys(attributeSizes) as (keyof typeof attributeSizes)[]) expect(out[key].every(Number.isFinite), `${name} ${key}`).toBe(true);
    expect(used).toBe(strips.reduce((n, s) => n + (s.points.length - 1) * 4 * 6, 0));
    expect(Math.max(...out.index.subarray(0, used))).toBeLessThan(count);
  }));
  it('远的先写；lift 能把一条提到上面来', () => {
    const at = (y: number, more?: Partial<Ribbon>) => lay([[-1, y, 1], [1, y, 1]], more), eye: V3 = [0, -10, 1], firstY = (strips: Strip[]) => write(strips, eye).out.position[1];
    expect(firstY([at(0), at(5)])).toBe(5);
    expect(firstY([at(0), at(5, { lift: 8 })])).toBe(0);
  });
  it('挡在镜头和人之间的淡到 keep，旁边的、背后的不淡；背后的暗到 back；给几个人就都让开', () => {
    const eye: V3 = [0, -10, 1], who = { at: [0, 0, 1] as V3, radius: 1, keep: 0.1, back: 0.4 }, other = { ...who, at: [3, 0, 1] as V3 };
    const seen = (x: number, y: number, veil: Ribbon['veil']) => { const { out } = write([lay([[x - 0.05, y, 1], [x + 0.05, y, 1]], { veil, width: 0.05 })], eye); return { alpha: out.aLook[1]!, red: out.aCore[0]! }; };
    expect(seen(0, -2, who).alpha).toBeCloseTo(0.1, 2);
    expect(seen(3, -2, who).alpha).toBeCloseTo(1, 2);
    expect(seen(0, 2, who)).toEqual({ alpha: 1, red: expect.closeTo(0.4, 2) });
    expect(seen(3 * 0.8, -2, [who, other]).alpha).toBeCloseTo(0.1, 2);
  });
});
