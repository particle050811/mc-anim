import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { clearBox, readColumns, writeColumns, type Columns } from './瓦片.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), '瓦片-'));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
/** 两块 64×64：y 0～9 是石头，(60, 5) 到 (70, 5) 天上悬着一条 y 20～22 的石头 */
const world = (): Columns => ({
  x0: 0, z0: 0, width: 128, depth: 64, minY: 0, maxY: 32, states: ['minecraft:air', 'minecraft:stone'], biomes: ['minecraft:plains'],
  runs: Array.from({ length: 128 * 64 }, (_, i) => Int32Array.from(Math.floor(i / 128) === 5 && i % 128 >= 60 && i % 128 <= 70 ? [23, 0, 0, 20, 1, 0, 10, 0, 0, 0, 1, 0] : [10, 0, 0, 0, 1, 0])),
});
const all = [0, 0, 127, 63] as const;

test('写出去再读回来一样', () => {
  writeColumns(path.join(root, '一'), world(), '7');
  expect(readColumns(path.join(root, '一'), all).runs).toEqual(world().runs);
});
test('跨文件清一块，只动框里，硬链接的那份原文件不变', () => {
  const [cache, merged] = [path.join(root, '缓存'), path.join(root, '合并')];
  writeColumns(cache, world(), '7');
  fs.mkdirSync(merged);
  for (const f of fs.readdirSync(cache)) fs.linkSync(path.join(cache, f), path.join(merged, f));
  expect(clearBox(merged, { from: [60, 15, 5], to: [70, 25, 5] }, '7')).toBe(33);
  const after = readColumns(merged, all);
  expect([...after.runs[5 * 128 + 65]!]).toEqual([10, 0, 0, 0, 1, 0]);
  expect(after.runs[4 * 128 + 65]).toEqual(world().runs[4 * 128 + 65]);
  expect(readColumns(cache, all).runs).toEqual(world().runs);
});
