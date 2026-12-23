// 场的声音清单：照 声音.ts 重写、只核对时报旧、算不出来说原因、没有这份文件的场不碰。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { codeRoot } from '../环境/路径.ts';
import { freshExec } from './生成.ts';
import { sceneSoundListFile, sceneSoundLists } from './场声音清单.ts';

let work: string;
const root = codeRoot();
const sceneFile = (scene: string, name: string) => path.join(work, '场', scene, name);
beforeEach(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), '段框架-声音清单-'));
  for (const scene of ['甲', '乙']) fs.mkdirSync(path.join(work, '场', scene), { recursive: true });
  fs.writeFileSync(sceneFile('甲', '编排.ts'), 'export const hits = [1 / 3, 2];');
  fs.writeFileSync(sceneFile('甲', '声音.ts'), "import { hits } from './编排.ts';\nexport const sounds = hits.map((sec, i) => ({ asset: '音效/门', 在: { sec }, name: '门' + i }));");
  fs.writeFileSync(sceneFile('甲', sceneSoundListFile), '');
  fs.writeFileSync(sceneFile('乙', '声音.ts'), 'export const sounds = [];');
});
afterEach(() => fs.rmSync(work, { recursive: true, force: true }));

describe('场的声音清单', () => {
  it('照编排重写成能直接引的数据，再跑一遍不动；没放这份文件的场不碰', async () => {
    expect(await sceneSoundLists(work, root, true)).toMatchObject([{ scene: '甲', stale: true }]);
    const { sounds } = await freshExec(sceneFile('甲', sceneSoundListFile), root);
    expect(sounds).toEqual([{ asset: '音效/门', 在: { sec: 0.333333 }, name: '门0' }, { asset: '音效/门', 在: { sec: 2 }, name: '门1' }]);
    expect(await sceneSoundLists(work, root, true)).toMatchObject([{ scene: '甲', stale: false }]);
    expect(fs.existsSync(sceneFile('乙', sceneSoundListFile))).toBe(false);
  });

  it('编排改了，只核对就报旧、不写文件', async () => {
    await sceneSoundLists(work, root, true);
    const before = fs.readFileSync(sceneFile('甲', sceneSoundListFile), 'utf8');
    fs.writeFileSync(sceneFile('甲', '编排.ts'), 'export const hits = [5];');
    expect(await sceneSoundLists(work, root, false)).toMatchObject([{ scene: '甲', stale: true }]);
    expect(fs.readFileSync(sceneFile('甲', sceneSoundListFile), 'utf8')).toBe(before);
  });

  it('算出坏数、没导出 sounds，都说出原因，不覆盖原来的', async () => {
    await sceneSoundLists(work, root, true);
    const before = fs.readFileSync(sceneFile('甲', sceneSoundListFile), 'utf8');
    fs.writeFileSync(sceneFile('甲', '编排.ts'), 'export const hits = [NaN];');
    expect((await sceneSoundLists(work, root, true))[0]!.error).toContain('sec 是 NaN');
    fs.writeFileSync(sceneFile('甲', '声音.ts'), 'export const other = 1;');
    expect((await sceneSoundLists(work, root, true))[0]!.error).toContain('没有导出数组 sounds');
    expect(fs.readFileSync(sceneFile('甲', sceneSoundListFile), 'utf8')).toBe(before);
  });
});
