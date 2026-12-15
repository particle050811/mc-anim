import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { cueChecks } from './声音快检.ts';
import type { AssetLock } from '../资产/资产锁.ts';

it('声音快检按内容、上段、台词和实际用到的资产失效，生成文件被手改也不能跳过', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-cues-'));
  try {
    const work = path.join(root, '作品');
    const dirs = ['甲', '乙', '丙'].map((key) => path.join(work, key));
    const [prev, dir] = dirs as [string, string, string];
    fs.mkdirSync(path.join(root, 'pipeline/段框架'), { recursive: true });
    fs.writeFileSync(path.join(root, 'pipeline/段框架/生成.ts'), 'export const rule = 1');
    for (const d of dirs) {
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(d, '段.ts'), 'export { default } from "../时间线.ts";');
      fs.writeFileSync(path.join(d, '声音表.生成.ts'), 'export default {}');
      fs.writeFileSync(path.join(d, '声音地址.生成.ts'), 'export default {}');
    }
    const timeline = path.join(work, '时间线.ts');
    fs.writeFileSync(timeline, 'export default 7;');
    const locked = { sha256: 'a'.repeat(64), lib: 'store', suffix: '.ogg', size: 12 } as const;
    const lock: AssetLock = { a: locked };
    const load = (voice = 'a') => cueChecks(root, work, dirs, lock, [{ id: '甲', voice }]);
    const cold = await load();
    expect(cold.hit(dir, prev)).toBe(false);
    cold.remember(dir, prev, ['a']);
    cold.save();
    const snapshot = cold.stillSnapshot()!;
    expect(snapshot.key).toBeTruthy();
    lock.b = locked;
    const warm = await load();
    expect(warm.hit(dir, prev)).toBe(true);
    expect(warm.stillSnapshot()).toEqual(snapshot);
    expect((await load()).hit(dir, dirs[2])).toBe(false);
    expect((await load('b')).hit(dir, prev)).toBe(false);
    lock.a = { ...locked, duration: 3 };
    expect((await load()).hit(dir, prev)).toBe(false);
    lock.a = locked;
    const stamp = fs.statSync(timeline);
    fs.writeFileSync(timeline, 'export default 8;');
    fs.utimesSync(timeline, stamp.atime, stamp.mtime);
    const changed = await load();
    expect(changed.hit(dir, prev)).toBe(false);
    changed.remember(dir, prev, ['a']);
    expect(changed.stillSnapshot()?.key).not.toBe(snapshot.key);
    fs.writeFileSync(timeline, 'export default Date.now();');
    expect((await load()).stillSnapshot()).toBeUndefined();
    fs.writeFileSync(timeline, 'export default 7;');
    fs.writeFileSync(path.join(dir, '声音地址.生成.ts'), 'export default 8;');
    expect((await load()).hit(dir, prev)).toBe(false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
