import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { buildBundles } from './打包加载.ts';
import { importToStore } from '../资产/资产锁.ts';

it('只算计划键时不展开 JSON 与 PNG，换锁即变，缺实际内容不能沿用', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-打包-'));
  vi.stubEnv('ANIM_DATA', root);
  try {
    const enter = (name: string, content: string) => {
      const file = path.join(root, name);
      fs.writeFileSync(file, content);
      return importToStore(file, 'store', root);
    };
    const a = enter('表.json', '{"text":"原始表"}');
    const b = enter('表.json', '{"text":"更新表"}');
    const img = enter('图.png', '原始图');
    const entries = [{ contents: "import a from 'asset:表'; import b from 'asset:图'; export const value = [a,b];", resolveDir: root }];
    const build = async (table: typeof a, keysOnly: boolean) =>
      (await buildBundles(entries, { codeRoot: root, keysOnly, lock: { 表: table, 图: img } }))[0]!;
    const plain = await build(a, false);
    expect(plain).toContain('data:image/png;base64,');
    const key = await build(a, true);
    expect(key).not.toContain('data:image/png;base64,');
    expect(key).toContain(a.sha256);
    expect(key).toContain(img.sha256);
    expect(await build(b, true)).not.toEqual(key);
    await expect(build({ ...a, sha256: '0'.repeat(64) }, true)).rejects.toThrow('字节不在');
  } finally {
    vi.unstubAllEnvs();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
