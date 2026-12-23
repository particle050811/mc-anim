// 开渲前快检：场时间线、段定义里的断言没过就报，一条一行；这次不渲的段自己目录里的不算；登记到别的检出里的作品不查。
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { base, makeRepo, type FileTable } from './测试夹具.ts';
import { preflight } from './开渲前.ts';

const work = '应力转动';
const roots: string[] = [];
const run = async (files: FileTable, otherSegs?: string[]) => {
  const root = makeRepo(base(), files);
  roots.push(root);
  return preflight({ root, work, workDir: path.join(root, '作品', work), otherSegs });
};
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

const segList = { [`作品/${work}/清单.ts`]: "export const manifest = [{ key: '7-甲', 章: 7 }, { key: '7-乙', 章: 7 }];\nexport const segDir = (键: string) => `段/${键}`;\n" };
const brokenSeg = { [`作品/${work}/段/7-乙/段.ts`]: "throw new Error('还没写完');\n", [`作品/${work}/段/7-乙/画面.tsx`]: 'export default () => null;\n' };

describe('开渲前快检', () => {
  it('没违规是空的；场时间线的断言没过报出是哪类规则、哪个文件', async () => {
    expect(await run({})).toEqual([]);
    const failures = await run({ [`作品/${work}/场/7-场一/时间线.ts`]: "throw new Error('雷拖过了片尾');\n" });
    expect(failures).toEqual([expect.stringMatching(/^load {2}作品\/应力转动\/场\/7-场一\/时间线\.ts {2}.*雷拖过了片尾/)]);
  });

  it('坏的是别的段：渲它就拦，不渲它就不算', async () => {
    expect((await run({ ...segList, ...brokenSeg })).join('\n')).toContain('还没写完');
    expect(await run({ ...segList, ...brokenSeg }, ['段/7-乙'])).toEqual([]);
  });

  it('作品登记到另一份检出：anim check 不查，这里也不查', async () => {
    const root = makeRepo(base()), other = makeRepo(base(), { ...brokenSeg, 'pipeline/占位.ts': '' });
    roots.push(root, other);
    expect(await preflight({ root, work: '别处的', workDir: path.join(other, '作品', work) })).toEqual([]);
  });
});
