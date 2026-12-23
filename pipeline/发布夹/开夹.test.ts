import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeliveryCheck, DeliveryManifest } from './交付核对.ts';
import { createReleaseFolder, latestReleaseFolder, type NewReleaseDeps, type NewReleaseInput } from './开夹.ts';

let root: string;
const work = '应力转动';
// 2026-12-07 01:00 UTC
const now = Date.UTC(2026, 11, 7, 1, 0);
const manifest: DeliveryManifest = {
  work,
  name: '古城发布版',
  level: '视频',
  fps: 60,
  totalFrameCount: 5181,
  durationSec: 86.35,
  code: { commit: 'c'.repeat(40), dirty: false },
  loudness: { filmLufs: -16.1, truePeakDbtp: -1.3 },
  segment: [{ key: '6-拆恼鬼', pictureFingerprint: 'a'.repeat(64) }],
  file: { film: '古城发布版.mp4' },
};
const ok: DeliveryCheck = { verdicts: [{ key: '6-拆恼鬼', delivered: 'a'.repeat(64), current: 'a'.repeat(64), state: '一致' }], cut: null, problems: [], notes: [] };

const write = (rel: string, text: string) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
};

const setup = () => {
  const delivery = path.dirname(write(`交付/${work}/1207-0050-古城发布版/古城发布版.mp4`, '成片字节'));
  write(`交付/${work}/1207-0050-古城发布版/manifest.json`, JSON.stringify(manifest));
  write(`发布/${work}/1205-1048-古城一战/标题和简介.md`, '旧的简介\n');
  write(`发布/${work}/1206-0702-古城激战/标题和简介.md`, '# 标题和简介\n\n用户改过的简介，一字不动 \n');
  write(`发布/${work}/00-说明.md`, '# 应力转动 发布记录\n\n开头。\n\n## 1206-0702-古城激战（最新）\n\n- 内容：x\n\n## 1205-1048-古城一战\n\n- 内容：y\n');
  const cover = write('封面.png', 'png');
  return { delivery, cover };
};

const deps = (o: Partial<NewReleaseDeps> = {}): NewReleaseDeps & { lines: string[] } => {
  const lines: string[] = [];
  return {
    lines,
    readManifest: (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as DeliveryManifest,
    checkDelivery: async () => ok,
    probeVideo: () => ({ width: 3840, height: 2160, fps: 60, frameCount: 5181 }),
    probeImage: () => ({ width: 1920, height: 1080 }),
    codeState: () => ({ commit: 'c'.repeat(40), dirty: false, branch: 'main', subject: '合并 古城重排：说明' }),
    clone: (a, b) => {
      if (fs.existsSync(b)) throw new Error('已经在了');
      fs.copyFileSync(a, b);
      return '克隆';
    },
    log: (l) => lines.push(l),
    materials: (ids, blurb) => (ids.length ? [`甲模组（${ids.length} 件，MIT）${blurb.includes('甲模组') ? '' : '。文案里没写到它'}`] : []),
    ...o,
  };
};

const input = ({ delivery, ...o }: Partial<NewReleaseInput> & { delivery: string; cover: string }): NewReleaseInput => ({ work, dataRoot: root, deliveryDir: delivery, name: '新一版', now, dryRun: false, ...o });

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), '开夹-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('anim release new', () => {
  it('开夹：成片照实测宽高起名，封面、照搬上一版的简介（逐字节），00-说明 最前插一条', async () => {
    const { delivery, cover } = setup();
    const d = deps();
    const r = await createReleaseFolder(input({ delivery, cover }), d);
    const dir = path.join(root, '发布', work, '1207-0100-新一版');
    expect(r).toMatchObject({ dir, folderName: '1207-0100-新一版', created: true });
    expect(fs.readdirSync(dir).sort()).toEqual(['封面-1920x1080.png', '成片-60帧-3840x2160.mp4', '标题和简介.md'].sort());
    expect(fs.readFileSync(path.join(dir, '成片-60帧-3840x2160.mp4'), 'utf8')).toBe('成片字节');
    expect(fs.readFileSync(path.join(dir, '标题和简介.md'), 'utf8')).toBe('# 标题和简介\n\n用户改过的简介，一字不动 \n');
    const log = fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8');
    expect(log).toMatch(/^# 应力转动 发布记录\n\n开头。\n\n## 1207-0100-新一版（最新）\n/);
    expect(log).toContain('\n## 1206-0702-古城激战\n');
    expect(log).toContain('交付 `交付/应力转动/1207-0050-古城发布版/古城发布版.mp4` 原样克隆成 `成片-60帧-3840x2160.mp4`');
    expect(log).toContain('照搬上一版 `1206-0702-古城激战`');
    expect(log).toContain('- GitHub 留存：本机发布，未上传。');
    expect(d.lines.join('\n')).toContain('本机发布已完成');
    expect(d.lines.join('\n') + log).not.toMatch(/release upload|用户点头|--apply/);
    expect(d.lines.join('\n')).toMatch(/投稿前提醒用户[\s\S]*原著作者名[\s\S]*含 AI 生成内容[\s\S]*分 P/);
    expect(d.lines.join('\n')).not.toMatch(/别人的东西|没发布过的成片/);
  });

  it('列出用了谁的东西（预演也列）；交付里没发布过的旧成片数出来问用户', async () => {
    const { delivery, cover } = setup();
    write(`交付/${work}/1205-0100-旧版/旧版.mp4`, '旧'.repeat(100));
    write(`交付/${work}/1205-0200-只剩表/拼接表.tsv`, 'x');
    const withAssets = { checkDelivery: async () => ({ ...ok, assetIds: ['贴图/甲', '贴图/乙'] }) };
    const dry = deps(withAssets);
    await createReleaseFolder(input({ delivery, cover, dryRun: true }), dry);
    expect(dry.lines.join('\n')).toMatch(/用了这些别人的东西[\s\S]*甲模组（2 件，MIT）。文案里没写到它/);
    const d = deps(withAssets);
    await createReleaseFolder(input({ delivery, cover, blurb: write('简介.md', '用了甲模组\n') }), d);
    const text = d.lines.join('\n');
    expect(text).toContain('甲模组（2 件，MIT）');
    expect(text).not.toContain('文案里没写到');
    expect(text).toMatch(/交付里还有 1 份没发布过的成片[\s\S]*1205-0100-旧版/);
  });

  it('交付对不上就报出来、什么都不建', async () => {
    const { delivery, cover } = setup();
    const before = fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8');
    const stale: DeliveryCheck = { ...ok, problems: ['6-拆恼鬼：交付用的画面指纹 aaaa，这份代码现算是 bbbb'] };
    await expect(createReleaseFolder(input({ delivery, cover }), deps({ checkDelivery: async () => stale }))).rejects.toThrow(/对不上，不放进发布[\s\S]*6-拆恼鬼/);
    expect(fs.existsSync(path.join(root, '发布', work, '1207-0100-新一版'))).toBe(false);
    expect(fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8')).toBe(before);
  });

  it('封面不是 1920×1080 报错、不缩放；帧数和 manifest 不一样报错', async () => {
    const { delivery, cover } = setup();
    await expect(createReleaseFolder(input({ delivery, cover }), deps({ probeImage: () => ({ width: 2752, height: 1536 }) }))).rejects.toThrow(/2752×1536.*1920×1080.*不替你缩放/);
    await expect(createReleaseFolder(input({ delivery, cover: path.join(root, '没有.png') }), deps())).rejects.toThrow(/不存在/);
    await expect(createReleaseFolder(input({ delivery, cover }), deps({ probeVideo: () => ({ width: 3840, height: 2160, fps: 60, frameCount: 5000 }) }))).rejects.toThrow(/5000 帧.*5181 帧/);
    expect(fs.readdirSync(path.join(root, '发布', work)).sort()).toEqual(['00-说明.md', '1205-1048-古城一战', '1206-0702-古城激战']);
  });

  it('第一次发布没有上一版要 --blurb；给了就用它，00-说明 新建', async () => {
    const { delivery, cover } = setup();
    fs.rmSync(path.join(root, '发布'), { recursive: true });
    await expect(createReleaseFolder(input({ delivery, cover }), deps())).rejects.toThrow(/--blurb/);
    const blurb = write('简介.md', '新简介\n');
    await createReleaseFolder(input({ delivery, cover, blurb }), deps());
    const log = fs.readFileSync(path.join(root, '发布', work, '00-说明.md'), 'utf8');
    expect(log).toMatch(/^# 应力转动 发布记录\n[\s\S]*## 1207-0100-新一版（最新）[\s\S]*第一次发布，没有上一版/);
    expect(fs.readFileSync(path.join(root, '发布', work, '1207-0100-新一版', '标题和简介.md'), 'utf8')).toBe('新简介\n');
  });

  it('同一分钟同名的夹不覆盖；夹名不合法报错；--dry-run 什么都不建', async () => {
    const { delivery, cover } = setup();
    await createReleaseFolder(input({ delivery, cover }), deps());
    await expect(createReleaseFolder(input({ delivery, cover }), deps())).rejects.toThrow(/已经有了/);
    await expect(createReleaseFolder(input({ delivery, cover, name: 'a/b' }), deps())).rejects.toThrow(/不能当文件夹名/);
    const r = await createReleaseFolder(input({ delivery, cover, name: '预演', dryRun: true }), deps());
    expect(r.created).toBe(false);
    expect(fs.existsSync(path.join(root, '发布', work, '1207-0100-预演'))).toBe(false);
  });

  it('克隆一半失败不留半截的夹', async () => {
    const { delivery, cover } = setup();
    let n = 0;
    const failing = deps({
      clone: (a, b) => {
        if (++n === 2) throw new Error('盘满了');
        fs.copyFileSync(a, b);
        return '克隆';
      },
    });
    await expect(createReleaseFolder(input({ delivery, cover }), failing)).rejects.toThrow(/盘满了/);
    expect(fs.existsSync(path.join(root, '发布', work, '1207-0100-新一版'))).toBe(false);
  });

  it('上一版按夹名时间算，跨年也对', () => {
    for (const d of ['1231-2359-年末', '0101-0001-年初', 'misc']) fs.mkdirSync(path.join(root, d));
    expect(latestReleaseFolder(root, Date.UTC(2027, 0, 2))).toBe('0101-0001-年初');
    expect(latestReleaseFolder(path.join(root, '没有'), now)).toBeNull();
  });
});
