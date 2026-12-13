import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { carrySkills, diffDirs, skillChecks } from './技能拷贝.ts';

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
  it('外部技能链接到源目录，源文件变动在新检出里立即可见', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), wt = path.join(r, 'wt'), source = path.join(r, 'image-flow源');
    writeTree(main, { '.claude/skills/image-flow/SKILL.md': '旧', '.claude/skills/image-flow/只在旧版.mjs': 'o', '.claude/skills/remotion/SKILL.md': 'r' });
    writeTree(source, { 'SKILL.md': '新', 'lib/headless.cjs': 'h' });
    const carried = carrySkills(main, wt, { 'image-flow': source });
    expect(carried).toEqual([path.join('.claude', 'skills', 'remotion'), `${path.join('.claude', 'skills', 'image-flow')}（链接到 ${source}）`]);
    expect(fs.readFileSync(path.join(wt, '.claude/skills/remotion/SKILL.md'), 'utf8')).toBe('r');
    const link = path.join(wt, '.claude/skills/image-flow');
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    expect(fs.realpathSync(link)).toBe(fs.realpathSync(source));
    writeTree(source, { 'SKILL.md': '更新', 'lib/headless.cjs': '更新后的命令行' });
    expect(fs.readFileSync(path.join(link, 'lib/headless.cjs'), 'utf8')).toBe('更新后的命令行');
    expect(skillChecks(wt, { 'image-flow': source })[0]).toMatchObject({ ok: true, note: expect.stringContaining('直接使用源目录') });
    fs.unlinkSync(link);
    expect(fs.readFileSync(path.join(source, 'SKILL.md'), 'utf8')).toBe('更新');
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

  it('主检出没有 .claude/skills 时也能链接外部技能', () => {
    const r = tempRoot();
    const source = path.join(r, '源');
    writeTree(source, { 'SKILL.md': '新' });
    expect(carrySkills(path.join(r, '主'), path.join(r, 'wt'), { 'image-flow': source })).toHaveLength(1);
    expect(fs.readFileSync(path.join(r, 'wt/.claude/skills/image-flow/SKILL.md'), 'utf8')).toBe('新');
  });
});

describe('skillChecks（doctor）', () => {
  it('只读核对旧拷贝，保留分支已有内容并提示如何切换到链接', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), source = path.join(r, '源 目录');
    const sources = { 'image-flow': source };
    writeTree(source, { 'SKILL.md': '新' });
    writeTree(main, { '.claude/skills/image-flow/SKILL.md': '新' });
    expect(skillChecks(main, sources)[0]).toMatchObject({ ok: true, note: expect.stringContaining('独立拷贝') });
    writeTree(source, { 'SKILL.md': '更新了', 'prompting/新.md': 'p' });
    expect(carrySkills(path.join(r, '空'), main, sources)).toEqual([]);
    const [check] = skillChecks(main, sources, 'posix');
    expect(check!.ok).toBe(false);
    expect(check!.note).toContain('内容不同 1 个、源里多 1 个、拷贝里多 0 个');
    expect(check!.note).toContain(`ln -s '${source}'`);
    expect(fs.readFileSync(path.join(main, '.claude/skills/image-flow/SKILL.md'), 'utf8')).toBe('新');
  });

  it('识别指错和断掉的链接，不把断链当成可建链接的空位', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), wt = path.join(r, 'wt'), source = path.join(r, '源'), other = path.join(r, '另一个源');
    writeTree(source, { 'SKILL.md': '旧' });
    writeTree(other, { 'SKILL.md': '新' });
    carrySkills(main, wt, { 'image-flow': source });
    expect(skillChecks(wt, { 'image-flow': other })[0]).toMatchObject({ ok: false, note: expect.stringContaining('链接指向') });
    fs.renameSync(source, path.join(r, '挪走'));
    expect(skillChecks(wt, { 'image-flow': source })[0]).toMatchObject({ ok: false, note: expect.stringContaining('源目录') });
    expect(carrySkills(wt, main, { 'image-flow': source })).toEqual([]);
    expect(carrySkills(main, wt, { 'image-flow': other })).toEqual([]);
  });

  it('只有源目录时给平台对应的建链命令，两边都没有时跳过', () => {
    const r = tempRoot();
    const main = path.join(r, '主'), source = path.join(r, '源');
    const sources = { 'image-flow': source };
    expect(skillChecks(main, sources)).toEqual([]);
    writeTree(source, { 'SKILL.md': '新' });
    const dest = path.join(main, '.claude', 'skills', 'image-flow');
    expect(skillChecks(main, sources, 'posix')[0]!.note).toContain('ln -s ');
    expect(skillChecks(main, sources, 'windows')[0]!.note).toContain(`cmd /c mklink /J ${dest} ${source}`);
  });
});
