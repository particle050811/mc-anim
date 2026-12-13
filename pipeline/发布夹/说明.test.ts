import { describe, expect, it } from 'vitest';
import { buildEntry, countPlaceholders, entryCommit, entryText, insertEntry, newLogHeader, setGithubLine, shortSubject, type EntryFacts } from './说明.ts';

const log = [
  '# 应力转动 发布记录',
  '',
  '开头的话。',
  '',
  '## 1206-0702-古城激战（最新）',
  '',
  '- 代码：main `b877ea5d`（合并 古城重排；交付记的是 `288deb8e`）。',
  '- GitHub 留存：代码 12-06 推送到 GitHub main `3ad9f3ee`。成片的 Release 还没挂（要用户点头）。',
  '',
  '## 1205-1048-古城一战',
  '',
  '- 代码：main `f2c48fa2`。',
  '- GitHub 留存：https://example/1 。',
  '',
].join('\n');

const facts = (o: Partial<EntryFacts> = {}): EntryFacts => ({
  folderName: '1207-0100-新一版',
  deliveryFilm: '交付/应力转动/1207-0050-古城发布版/古城发布版.mp4',
  filmFile: '成片-60帧-3840x2160.mp4',
  durationSec: 86.35,
  frameCount: 5181,
  width: 3840,
  height: 2160,
  fps: 60,
  loudness: { filmLufs: -16.1, truePeakDbtp: -1.3 },
  code: { commit: 'c'.repeat(40), branch: 'main', subject: '合并 古城重排：很长的说明', dirty: false },
  deliveryCode: { commit: 'c'.repeat(40), dirty: false },
  cutFile: '作品/应力转动/发布/古城发布版.toml',
  segCount: 15,
  reusedCount: 2,
  coverFile: '封面-1920x1080.png',
  coverSource: '/x/封面.png',
  blurb: { previous: '1206-0702-古城激战' },
  previous: '1206-0702-古城激战',
  date: '12-07',
  ...o,
});

describe('发布记录 00-说明.md', () => {
  it('新一条插在最前，别的标题去掉「最新」，开头不动', () => {
    const out = insertEntry(log, '应力转动', '## 1207-0100-新一版（最新）\n\n- 内容：x');
    const lines = out.split('\n');
    expect(lines.slice(0, 4)).toEqual(['# 应力转动 发布记录', '', '开头的话。', '']);
    expect(lines[4]).toBe('## 1207-0100-新一版（最新）');
    expect(out).toContain('## 1206-0702-古城激战\n');
    expect(out.match(/（最新）/g)).toHaveLength(1);
    expect(out.indexOf('## 1207-0100')).toBeLessThan(out.indexOf('## 1206-0702'));
  });

  it('第一次发布新建记录，开头照应力转动那份写', () => {
    const out = insertEntry(null, '亚波伦不放水', '## 1207-0100-首发（最新）\n\n- 内容：x');
    expect(out.startsWith(newLogHeader('亚波伦不放水'))).toBe(true);
    expect(out).toMatch(/\n## 1207-0100-首发（最新）\n\n- 内容：x\n$/);
  });

  it('按夹名找一条（带不带「最新」都认），取「代码」那行的提交号', () => {
    expect(entryText(log, '1206-0702-古城激战')).toMatch(/^## 1206-0702-古城激战（最新）[\s\S]*还没挂（要用户点头）。\n$/);
    expect(entryText(log, '1205-1048-古城一战')).toMatch(/f2c48fa2/);
    expect(entryText(log, '1206-0702')).toBeNull();
    expect(entryCommit(entryText(log, '1206-0702-古城激战')!)).toBe('b877ea5d');
    // 亚波伦不放水、把回忆拼好给你的写法
    expect(entryCommit('- **成片**：x\n  - 代码：main `c8da540a`，本地提交，没推送。')).toBe('c8da540a');
    expect(entryCommit('  - 代码 main `5929f12`。')).toBe('5929f12');
    expect(entryCommit('- 内容：`abcdef12`\n- 封面：x')).toBeNull();
  });

  it('写 Release 地址：删掉「还没挂」那句，别的照留；没有这行就在条末加', () => {
    const out = setGithubLine(log, '1206-0702-古城激战', 'https://github.com/a/b/releases/tag/t ，核过。');
    expect(out).toContain('- GitHub 留存：代码 12-06 推送到 GitHub main `3ad9f3ee`。https://github.com/a/b/releases/tag/t ，核过。\n');
    expect(out).not.toContain('还没挂');
    expect(out.replace(/- GitHub 留存：代码[^\n]*\n/, '')).toBe(log.replace(/- GitHub 留存：代码[^\n]*\n/, ''));
    expect(setGithubLine('## 夹\n\n- **GitHub**：还没挂。\n', '夹', 'U')).toBe('## 夹\n\n- **GitHub**：U\n');
    expect(setGithubLine('## 夹\n\n- 内容：x\n\n## 旧\n', '夹', 'U')).toBe('## 夹\n\n- 内容：x\n- GitHub 留存：U\n\n## 旧\n');
    expect(() => setGithubLine(log, '没有的夹', 'U')).toThrow(/没有/);
  });

  it('release new 写的那一条：事实写全，人填的留空位', () => {
    const e = buildEntry(facts());
    expect(e.split('\n')[0]).toBe('## 1207-0100-新一版（最新）');
    expect(e).toContain('86.35 秒，5181 帧，3840×2160 60 帧，−16.1 LUFS，真峰值 −1.3 dBTP');
    expect(e).toContain('- 代码：main `cccccccc`（合并 古城重排）；交付也是这个提交出的。剪辑表 `作品/应力转动/发布/古城发布版.toml`，和出交付时一字不差。交付里 15 段的画面指纹和这份代码现算的一致（其中 2 段是 anim reuse 认下的沿用）。');
    expect(e).toContain('照搬上一版 `1206-0702-古城激战`');
    expect(e).toContain('- GitHub 留存：本机发布，未上传。');
    const uploaded = setGithubLine(e, '1207-0100-新一版', 'https://example.org/release');
    expect(uploaded).toContain('- GitHub 留存：https://example.org/release');
    expect(uploaded).not.toContain('未上传');
    expect(countPlaceholders(e)).toBe(4);
    expect(entryCommit(e)).toBe('cccccccc');
    const first = buildEntry(facts({ previous: null, blurb: { file: '/x/简介.md' }, deliveryCode: { commit: 'd'.repeat(40), dirty: true }, cutFile: undefined, reusedCount: 0 }));
    expect(first).toContain('第一次发布，没有上一版');
    expect(first).toContain('交付 manifest 记的是 `dddddddd`（有没提交的改动）');
    expect(countPlaceholders(first)).toBe(3);
  });

  it('提交说明取第一个冒号前，太长截断', () => {
    expect(shortSubject('合并 古城重排：古城发布版：蓄力射箭')).toBe('合并 古城重排');
    expect(shortSubject('x'.repeat(60))).toBe(`${'x'.repeat(40)}…`);
  });
});
