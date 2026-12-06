import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { carrySkills, diffDirs, skillCopyChecks, syncCommandText } from './技能拷贝.ts';

const roots: string[] = [];
afterAll(() => {
  for (const r of roots) fs.rmSync(r, { recursive: true, force: true });
});
const tempRoot = () => {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-技能拷贝-'));
  roots.push(r);
  return r;
};
/** 按 { 相对路径: 内容 } 写一棵目录 */
const writeTree = (dir: string, files: Record<string, string>) => {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
};

describe('diffDirs', () => {
  it('逐个文件比字节，分出只在一边的和内容不同的；.DS_Store 不算', () => {
    const r = tempRoot();
    writeTree(path.join(r, '源'), { 'SKILL.md': '新', 'lib/a.mjs': 'a', 'prompting/新.md': 'p', '.DS_Store': 'x' });
    writeTree(path.join(r, '拷贝'), { 'SKILL.md': '旧', 'lib/a.mjs': 'a', 'lib/旧.cjs': 'o' });
    expect(diffDirs(path.join(r, '源'), path.join(r, '拷贝'))).toEqual({ onlyA: ['prompting/新.md'], onlyB: ['lib/旧.cjs'], changed: ['SKILL.md'] });
  });

  it('一样的目录三样都空', () => {
    const r = tempRoot();
    writeTree(path.join(r, '甲'), { 'SKILL.md': '同', 'lib/a.mjs': 'a' });
    writeTree(path.join(r, '乙'), { 'SKILL.md': '同', 'lib/a.mjs': 'a', 'lib/.DS_Store': 'x' });
    expect(diffDirs(path.join(r, '甲'), path.join(r, '乙'))).toEqual({ onlyA: [], onlyB: [], changed: [] });
  });
});

describe('carrySkills', () => {
  it('主检出的技能拷过去，有源目录的换成源目录现拷的（主检出那份旧的不带）', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), wt = path.join(r, 'wt'), source = path.join(r, 'image-flow源');
    writeTree(main, { '.claude/skills/image-flow/SKILL.md': '旧', '.claude/skills/image-flow/只在旧版.mjs': 'o', '.claude/skills/remotion/SKILL.md': 'r' });
    writeTree(source, { 'SKILL.md': '新', 'lib/headless.cjs': 'h' });
    const carried = carrySkills(main, wt, { 'image-flow': source });
    expect(carried).toEqual([path.join('.claude', 'skills', 'remotion'), `${path.join('.claude', 'skills', 'image-flow')}（从 ${source}）`]);
    expect(fs.readFileSync(path.join(wt, '.claude/skills/remotion/SKILL.md'), 'utf8')).toBe('r');
    expect(diffDirs(source, path.join(wt, '.claude/skills/image-flow'))).toEqual({ onlyA: [], onlyB: [], changed: [] });
  });

  it('源目录不在就照旧拷主检出那份；worktree 里已经有的不覆盖', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), wt = path.join(r, 'wt');
    writeTree(main, { '.claude/skills/image-flow/SKILL.md': '旧', '.claude/skills/跟踪的/SKILL.md': '主检出' });
    writeTree(wt, { '.claude/skills/跟踪的/SKILL.md': '分支上的' });
    expect(carrySkills(main, wt, { 'image-flow': path.join(r, '没有') })).toEqual([path.join('.claude', 'skills', 'image-flow')]);
    expect(fs.readFileSync(path.join(wt, '.claude/skills/image-flow/SKILL.md'), 'utf8')).toBe('旧');
    expect(fs.readFileSync(path.join(wt, '.claude/skills/跟踪的/SKILL.md'), 'utf8')).toBe('分支上的');
  });

  it('主检出没有 .claude/skills 时只拷源目录的', () => {
    const r = tempRoot();
    const source = path.join(r, '源');
    writeTree(source, { 'SKILL.md': '新' });
    expect(carrySkills(path.join(r, '主'), path.join(r, 'wt'), { 'image-flow': source })).toHaveLength(1);
    expect(fs.readFileSync(path.join(r, 'wt/.claude/skills/image-flow/SKILL.md'), 'utf8')).toBe('新');
  });
});

describe('skillCopyChecks（doctor）', () => {
  it('一致过；不一致不过，报几处不同并给同步命令；两边都没有的不报', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), source = path.join(r, '源');
    writeTree(source, { 'SKILL.md': '新', 'lib/a.mjs': 'a' });
    writeTree(main, { '.claude/skills/image-flow/SKILL.md': '新', '.claude/skills/image-flow/lib/a.mjs': 'a' });
    expect(skillCopyChecks(main, { 'image-flow': source }, 'posix')).toEqual([{ name: 'image-flow', ok: true, note: `主检出那份和源目录 ${source} 一致` }]);

    writeTree(source, { 'SKILL.md': '更新了', 'prompting/新.md': 'p' });
    const [c] = skillCopyChecks(main, { 'image-flow': source }, 'posix');
    expect(c!.ok).toBe(false);
    expect(c!.note).toContain('内容不同 1 个、源里多 1 个、拷贝里多 0 个');
    expect(c!.note).toContain(syncCommandText(source, path.join(main, '.claude', 'skills', 'image-flow'), 'posix'));

    expect(skillCopyChecks(path.join(r, '空'), { 'image-flow': path.join(r, '没有') })).toEqual([]);
  });

  it('只有一边在：主检出没有拷贝给同步命令，源不在说比不了', () => {
    const r = tempRoot();
    const source = path.join(r, '源');
    writeTree(source, { 'SKILL.md': '新' });
    writeTree(path.join(r, '有拷贝'), { '.claude/skills/image-flow/SKILL.md': '旧' });
    expect(skillCopyChecks(path.join(r, '主'), { 'image-flow': source }, 'posix')[0]).toMatchObject({ ok: false, note: expect.stringContaining('rsync -a --delete') });
    expect(skillCopyChecks(path.join(r, '有拷贝'), { 'image-flow': path.join(r, '没有') })[0]).toMatchObject({ ok: false, note: expect.stringContaining('比不了') });
  });
});

it('同步命令：rsync 两边带尾斜杠、--delete；Windows 用 robocopy /MIR', () => {
  expect(syncCommandText('/a/源 目录', '/b/拷贝', 'posix')).toBe("rsync -a --delete '/a/源 目录/' /b/拷贝/");
  expect(syncCommandText('C:\\a\\源', 'D:\\b c\\拷贝', 'windows')).toBe('robocopy C:\\a\\源 "D:\\b c\\拷贝" /MIR');
});
