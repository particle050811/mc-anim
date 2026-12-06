import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { readConfig } from './配置.ts';
import { ffmpegVersionOf } from './命令.ts';
import { codeRoot, mainCheckout, resolveMainCheckout } from './路径.ts';
import { enoughMemory, parseVmStat, parseSwap } from './资源.ts';

describe('配置', () => {
  it('环境变量 > anim.local.toml > 默认，并记下来源', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-配置-'));
    const toml = path.join(dir, 'anim.local.toml');
    fs.writeFileSync(toml, 'data = "数据"\ngl = "swangle"\n');
    const { value: values } = readConfig({ ANIM_GL: 'egl' }, toml);
    expect(values.数据根).toMatchObject({ value: path.join(dir, '数据'), source: 'anim.local.toml' });
    expect(values.gl).toMatchObject({ value: 'egl', source: '环境变量' });
    expect(values.ffmpeg).toMatchObject({ value: 'ffmpeg', source: '默认' });
    fs.rmSync(dir, { recursive: true });
  });

  it('默认值跟着前面取到的值走', () => {
    const { value: values } = readConfig({ ANIM_DATA: '/数据' }, null);
    expect(values.游戏!.value).toBe(path.resolve('/数据/game'));
    expect(values.锁目录!.value).toBe(path.resolve('/数据/run/locks'));
  });

  it('路径类的环境变量写相对路径就报错（换个 worktree 就指到别处），anim.local.toml 里的相对路径照旧按 toml 所在目录算', () => {
    expect(() => readConfig({ ANIM_DATA: '../mc-anim-data' }, null)).toThrow(/ANIM_DATA=\.\.\/mc-anim-data 是相对路径.*写绝对路径/);
    expect(() => readConfig({ ANIM_LOCK_DIR: 'locks' }, null)).toThrow(/ANIM_LOCK_DIR=locks 是相对路径/);
    expect(readConfig({ ANIM_PYTHON: 'python3' }, null).value.python!.value).toBe('python3');
  });

  it('anim.local.toml 里写错项名就报错', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-配置-'));
    const toml = path.join(dir, 'anim.local.toml');
    fs.writeFileSync(toml, 'dta = "x"\n');
    expect(() => readConfig({}, toml)).toThrow(/不认识的项：dta/);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('路径', () => {
  it('代码根有 package.json，主检出有 .git', () => {
    expect(fs.existsSync(path.join(codeRoot(), 'package.json'))).toBe(true);
    expect(fs.existsSync(path.join(mainCheckout(), '.git'))).toBe(true);
  });

  it('worktree 在主检出的登记没了：报错，不回退成代码根；不在 git 里的照旧用代码根', () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-主检出-')));
    const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=测试', '-c', 'user.email=t@example.invalid', ...args], { stdio: 'ignore' });
    try {
      const main = path.join(dir, 'mc-anim');
      const worktree = path.join(dir, 'mc-anim-wt', '甲');
      fs.mkdirSync(main);
      git(main, 'init', '-q', '-b', 'main');
      git(main, 'commit', '-q', '--allow-empty', '-m', '起');
      git(main, 'worktree', 'add', '-q', worktree, '-b', '甲');
      expect(resolveMainCheckout(worktree)).toBe(main);
      // 登记被删（手删、prune 掉）以后 git 在 worktree 里问不出来
      fs.rmSync(path.join(main, '.git', 'worktrees'), { recursive: true });
      expect(() => resolveMainCheckout(worktree)).toThrow(/是 git worktree，却问不出主检出在哪.*不回退成代码根/);
      const unpacked = path.join(dir, '解压包');
      fs.mkdirSync(unpacked);
      expect(resolveMainCheckout(unpacked)).toBe(unpacked);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('doctor', () => {
  it('从 ffmpeg -version 第一行取版本号：Homebrew、gyan.dev 两种写法', () => {
    expect(ffmpegVersionOf('ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers')).toBe('9.0.2');
    expect(ffmpegVersionOf('ffprobe version 7.1-full_build-www.gyan.dev Copyright (c) 2007-2024 the FFmpeg developers')).toBe('7.1-full_build-www.gyan.dev');
    expect(ffmpegVersionOf('不是 ffmpeg')).toBeUndefined();
  });
});

describe('资源读数', () => {
  it('vm_stat 按页大小算空闲，交换区按 MB', () => {
    const vm = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 100.\nPages inactive: 200.\nPages speculative: 10.\nPages purgeable: 5.\nPages active: 999.\n';
    expect(parseVmStat(vm, 1e12)).toBe(315 * 16384);
    expect(parseSwap('total = 8192.00M  used = 6935.00M  free = 1257.00M  (encrypted)')).toEqual({ grandTotal: 8192 * 2 ** 20, used: 6935 * 2 ** 20 });
  });

  it('渲染放行只看空闲内存下限，交换区快满也放', () => {
    const m = { grandTotal: 100, free: 50, freePercent: 50, swapTotal: 100, swapUsed: 95 };
    expect(enoughMemory(m, 30)).toBe(true);
    expect(enoughMemory({ ...m, freePercent: 20 }, 30)).toBe(false);
  });
});
