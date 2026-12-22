// 选点的硬要求照高度表核一遍：换了包版本、挪了选点以后跑它就知道脚下还平不平。
import { expect, test } from 'vitest';
import { blockUnder, groundUnder, softGround } from './脚下.ts';
import { stages, wideKnoll } from './选点.ts';

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => from + k);
const heights = (name: keyof typeof stages, [x0, y0, x1, y1]: readonly number[]) => range(y0!, y1!).flatMap((j) => range(x0!, x1!).map((i) => groundUnder(name)(i, j)));

// 大全景的原点只用来摆镜头，主角站在 wideKnoll
test.each((Object.keys(stages) as (keyof typeof stages)[]).filter((name) => name !== 'wide'))('%s：原点四周的格子就在舞台地面上', (name) => {
  expect(heights(name, [-1, -1, 1, 1])).toEqual([0, 0, 0, 0]);
});
test.each(['walk1', 'walk2', 'walk3', 'walk4'] as const)('%s：主角走的那条路高差不超过一格', (name) => {
  expect(Math.max(...heights(name, [-3, -1, 4, 1]).map(Math.abs))).toBeLessThanOrEqual(1);
});
test.each(['standoff', 'wall'] as const)('%s：镜头到主角之间没有高过脚面的东西', (name) => {
  expect(Math.max(...heights(name, [-1, -8, 1, 0]))).toBeLessThanOrEqual(0);
});
test('泰坦脚下二十格见方是平的', () => expect(Math.max(...heights('battle', [-10, -10, 10, 10]).map(Math.abs))).toBeLessThanOrEqual(2));
test('大全景的小雪脊就在写的高度上', () => expect(groundUnder('wide')(Math.floor(wideKnoll[0]), Math.floor(wideKnoll[1]))).toBe(wideKnoll[2]));
test('雪浪往外推的路上，抹平的地面每半米起落不超过半米', () => {
  const soft = softGround(groundUnder('battle')), along = (a: number, r: number) => soft(Math.cos(a) * r, Math.sin(a) * r);
  const steps = range(0, 72).flatMap((k) => range(30, 150).map((n) => Math.abs(along((k * Math.PI) / 36, (n + 1) / 2) - along((k * Math.PI) / 36, n / 2))));
  expect(Math.max(...steps)).toBeLessThan(0.5);
});
test('对峙踩的是血肉，净雪踩的是雪', () => {
  const at = (name: keyof typeof stages) => JSON.stringify(blockUnder(name)(0, 6));
  expect(at('standoff')).toContain('biomancy');
  expect(at('walk1')).toMatch(/snow/);
});
