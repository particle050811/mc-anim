import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeSourceStamps, daemonKeyOf } from './静帧守护.ts';

const tempDirs: string[] = [];
const makeTempDir = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-anim-still-daemon-'));
  tempDirs.push(d);
  return d;
};

afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('静帧热守护键与源码签名', () => {
  it('daemonKeyOf 按检出、作品、级别、倍数、材质包隔离', () => {
    const a = daemonKeyOf({ codeDir: '/tmp/repo', work: '应力转动', level: '视频', scale: 1.5, packKey: 'default' });
    const b = daemonKeyOf({ codeDir: '/tmp/repo', work: '应力转动', level: '视频', scale: 1.5, packKey: 'default' });
    const c = daemonKeyOf({ codeDir: '/tmp/repo', work: '应力转动', level: '视频', scale: undefined, packKey: 'default' });
    const d = daemonKeyOf({ codeDir: '/tmp/repo', work: '把回忆拼好给你', level: '视频', scale: 1.5, packKey: 'default' });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
  });

  it('computeSourceStamps 区分渲染源码改动与管线改动，忽略单测与预览目录', () => {
    const root = makeTempDir();
    const work = path.join(root, '作品', '测试');
    const write = (rel: string, content: string, mtimeDeltaMs = 0) => {
      const p = path.join(root, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, content);
      if (mtimeDeltaMs) {
        const t = new Date(Date.now() + mtimeDeltaMs);
        fs.utimesSync(p, t, t);
      }
    };
    write('pipeline/a.ts', 'export const a = 1;');
    write('engine/b.ts', 'export const b = 1;');
    write('作品/测试/画面.tsx', 'export const c = 1;');

    const s0 = computeSourceStamps(root, work);
    // 改单测与预览目录不触发任何重打包
    write('engine/b.test.ts', 'test(1)');
    write('作品/测试/预览/x.png', '1234');
    const sIgnored = computeSourceStamps(root, work);
    expect(sIgnored).toEqual(s0);

    // 改 engine/ 只变 renderStamp，不变 pipelineStamp（守护可原地热切打包）
    write('engine/b.ts', 'export const b = 222;', 2000);
    const sRender = computeSourceStamps(root, work);
    expect(sRender.pipelineStamp).toBe(s0.pipelineStamp);
    expect(sRender.renderStamp).not.toBe(s0.renderStamp);

    // 改作品画面只变 renderStamp，不变 pipelineStamp
    write('作品/测试/画面.tsx', 'export const c = 2;', 3000);
    const sWorkVisual = computeSourceStamps(root, work);
    expect(sWorkVisual.pipelineStamp).toBe(sRender.pipelineStamp);
    expect(sWorkVisual.renderStamp).not.toBe(sRender.renderStamp);

    // 改作品元数据文件（如 段.ts）触发 pipelineStamp 变化（刷新守护内存里的全作品段元数据缓存）
    write('作品/测试/段.ts', 'export const seg = 1;', 3500);
    const sWorkMeta = computeSourceStamps(root, work);
    expect(sWorkMeta.pipelineStamp).not.toBe(sWorkVisual.pipelineStamp);

    // 改 pipeline/ 两项均变（触发重启守护刷新 Node ESM）
    write('pipeline/a.ts', 'export const a = 999;', 4000);
    const sPipe = computeSourceStamps(root, work);
    expect(sPipe.pipelineStamp).not.toBe(sWorkMeta.pipelineStamp);
    expect(sPipe.renderStamp).not.toBe(sWorkMeta.renderStamp);
  });
});
