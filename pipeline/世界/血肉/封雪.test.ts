import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadNoise } from '../体素库.ts';
import { buryColumns, settleSnow } from './封雪.ts';
import { sliceAt, slicesDown } from './截面.ts';
import { kindOf, readColumns, spread, surfaceTops, writeColumns, type Columns } from './瓦片.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), '封雪-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const side = 128, floor = 64;
/** 平地（顶面 y 64），中间一座空心肉塔 */
const land = (tower: boolean): Columns => {
  const states = ['minecraft:air', 'minecraft:stone', 'biomancy:malignant_flesh', 'minecraft:spruce_log[axis=y]'];
  const runs = Array.from({ length: side * side }, (_, i) => {
    const x = i % side, z = Math.floor(i / side), d = Math.hypot(x - 64, z - 64);
    if (tower && d < 12) return Int32Array.from(d < 8 ? [160, 0, 0, 156, 2, 0, floor, 0, 0, -64, 1, 0] : [160, 0, 0, floor, 2, 0, -64, 1, 0]);
    if (x === 2 && z === 2) return Int32Array.from([70, 0, 0, floor, 3, 0, -64, 1, 0]);
    return Int32Array.from([floor, 0, 0, -64, 1, 0]);
  });
  return { x0: 0, z0: 0, width: side, depth: side, minY: -64, maxY: 320, states, biomes: ['minecraft:snowy_slopes'], runs };
};

describe('方块列文件', () => {
  it('写出去再读回来，每列一样，带属性的状态不丢', () => {
    const c = land(true);
    writeColumns(dir, c, '7');
    const back = readColumns(dir, [0, 0, side - 1, side - 1]);
    const plain = (k: Columns, i: number) => Array.from(k.runs[i]!, (v, n) => (n % 3 === 1 ? k.states[v] : n % 3 === 2 ? k.biomes[v] : v));
    for (const i of [0, 2 * side + 2, 64 * side + 64, 64 * side + 73]) expect(plain(back, i)).toEqual(plain(c, i));
  });
  it('地面顶不算树', () => {
    expect(surfaceTops(land(false))[2 * side + 2]).toBe(floor);
  });
});

describe('截面', () => {
  it('空心塔按外轮廓算半径，塔以上没有', () => {
    const s = sliceAt(land(true), 100, { x: 64, z: 64 })!;
    expect(s.radius).toBeGreaterThan(11);
    expect(s.radius).toBeLessThan(12.5);
    expect(s.x).toBeCloseTo(64.5, 1);
    expect(sliceAt(land(true), 200, { x: 64, z: 64 })).toBeNull();
  });
  it('从塔顶那一格往下数', () => {
    expect(slicesDown(land(true), { x: 64, z: 64 }, 10, 12).map((s) => s.y)).toEqual([159, 149, 139, 129, 119, 109, 99, 89, 79, 69]);
  });
});

describe('封雪', () => {
  it('雪面从高处往外滑，等高线是圆的，滑到地面就停', () => {
    const start = new Float64Array(side * side).fill(-Infinity), ground = new Float64Array(side * side);
    start[64 * side + 64] = 40;
    const S = settleSnow(side, side, start, ground, () => 1);
    const at = (x: number, z: number) => S[z * side + x]!;
    // 正方向和斜方向离得一样远的点，差不到 6%
    expect(Math.abs(at(64 + 28, 64) - at(64 + 20, 64 + 20))).toBeLessThan(2.4);
    expect(at(64 + 50, 64)).toBe(-Infinity);
  });
  it('血肉全盖住、没有悬空，没被雪碰到的列原样', async () => {
    const { simplex2 } = await loadNoise();
    const before = land(false), grown = land(true);
    const out = buryColumns(before, grown, { crown: { x: 64, z: 64, y: 150, half: 9, tall: 14, spikes: 8, spikeTall: 6 }, depth: 6, seed: 3, noise: simplex2 });
    const state = new Uint16Array(384), biome = new Uint16Array(384), kinds = out.states.map(kindOf), tops = surfaceTops(out);
    for (let i = 0; i < side * side; i++) {
      spread(out, i, state, biome);
      const top = tops[i]! + 64;
      for (let k = 0; k < top; k++) expect(kinds[state[k]!]).not.toBe(0);
      expect(kinds[state[top - 1]!]).toBe(3);
    }
    expect(tops[64 * side + 64]).toBeGreaterThan(160);
    expect(out.runs[2 * side + 2]).toEqual(before.runs[2 * side + 2]);
  });
});
