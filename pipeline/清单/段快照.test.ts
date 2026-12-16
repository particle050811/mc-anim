import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { it, expect } from 'vitest';
import { readSegFile, withStillSnapshot } from './段快照.ts';

it('静帧快照只在对应命令里复用，依赖改变、内容损坏、数据无法往返时回到源码', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-still-'));
  try {
    const source = { key: '甲', file: path.join(dir, '缓存.json') };
    const file = path.join(dir, '段.mjs');
    fs.writeFileSync(file, "export default { scene:'山', sec:1, width:1920, height:1080, terrain:[] };");
    const read = () => readSegFile(file);
    const live = await read();
    expect(await withStillSnapshot(source, read)).toBe(live);
    const cached = await withStillSnapshot(source, read);
    expect(cached).toEqual(live);
    expect(cached).not.toBe(live);
    expect(await read()).toBe(live);
    const saved = JSON.parse(fs.readFileSync(source.file, 'utf8'));
    saved.entries[0][1].sec = 2;
    fs.writeFileSync(source.file, JSON.stringify(saved));
    expect(await withStillSnapshot(source, read)).toBe(live);
    expect(await withStillSnapshot({ ...source, key: '乙' }, read)).toBe(live);
    const special = path.join(dir, '特殊段.mjs');
    fs.writeFileSync(special, "export default { scene:'海', extra: undefined };");
    const other = { key: '丙', file: path.join(dir, '特殊缓存.json') };
    await withStillSnapshot(other, () => readSegFile(special));
    expect(fs.existsSync(other.file)).toBe(false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
