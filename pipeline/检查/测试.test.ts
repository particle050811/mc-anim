// tests 规则的零件：分叉点以来改了哪些文件（真 git 临时仓库）、什么时候跑 pytest、vitest 和 pytest 的结果怎么读；真起 vitest 的那一步不在这里跑（会套娃）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { runChecks } from './检查.ts';
import { base, makeRepo, runRule } from './测试夹具.ts';
import { changedSinceFork, needsPytest, summarizePytest, summarizeVitest } from './规则/测试.ts';

describe('tests 规则', () => {
  it('分叉点以来改到的文件：已提交、暂存、没暂存、删掉的、没跟踪的都算，中文路径原样；main 上没改动就是空的', () => {
    const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-测试规则-')));
    const git = (...args: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=测试', '-c', 'user.email=t@example.invalid', ...args], { stdio: 'ignore' });
    const write = (p: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(repo, p)), { recursive: true });
      fs.writeFileSync(path.join(repo, p), text);
    };
    try {
      git('init', '-q', '-b', 'main');
      write('engine/甲.ts', '1');
      write('库/乙.ts', '1');
      write('py/丙.py', '1');
      write('删掉的.ts', '1');
      git('add', '.');
      git('commit', '-q', '-m', '起');
      expect(changedSinceFork(repo)).toMatchObject({ files: [] });
      git('switch', '-q', '-c', '分支');
      write('engine/甲.ts', '2');
      git('commit', '-q', '-am', '改甲');
      write('库/乙.ts', '2');
      git('add', '库/乙.ts');
      write('py/丙.py', '2');
      fs.rmSync(path.join(repo, '删掉的.ts'));
      write('作品/新.ts', '1');
      const r = changedSinceFork(repo);
      expect(r).toMatchObject({ files: ['engine/甲.ts', 'py/丙.py', '作品/新.ts', '删掉的.ts', '库/乙.ts'].sort() });
      expect(changedSinceFork(repo, '没有这个分支')).toMatchObject({ failure: expect.stringMatching(/找不到和 没有这个分支 的分叉点/) });
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }
  });

  it('不在 git 里就跳过，说怎么全跑；--fast 不跑', async () => {
    const { report } = await runRule('tests', makeRepo(base()));
    expect(report.violations).toEqual([]);
    expect(report.skipped.join()).toMatch(/找不到和 main 的分叉点.*要全跑用 node_modules\/.bin\/vitest run/);
    const root = makeRepo(base());
    try {
      expect((await runChecks(root, { 只: ['tests'], 快: true })).get('tests')!.skipped).toEqual(['--fast：不跑 vitest、pytest']);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('改到 py/、sourcing/mcai/、pyproject.toml、uv.lock 才跑 pytest', () => {
    expect(needsPytest(['engine/甲.ts', 'pipeline/配音/python.ts'])).toBe(false);
    expect(needsPytest(['py/anim_py/配音/口型.py'])).toBe(true);
    expect(needsPytest(['sourcing/mcai/mcai.py'])).toBe(true);
    expect(needsPytest(['uv.lock'])).toBe(true);
    expect(needsPytest(['sourcing/mod/build.gradle', 'pyproject.toml.bak'])).toBe(false);
  });

  it('vitest 的 JSON 报告：没过的用例逐条、整个文件没跑起来的按文件', () => {
    const root = '/仓库';
    const summary = summarizeVitest(
      {
        numTotalTests: 3,
        testResults: [
          { name: '/仓库/engine/甲.test.ts', status: 'passed', assertionResults: [{ fullName: '甲 算对', status: 'passed' }] },
          { name: '/仓库/库/乙.test.ts', status: 'failed', assertionResults: [{ fullName: '乙 不炸', status: 'failed', failureMessages: ['\u001b[31mAssertionError: expected 1 to be 2\u001b[39m\n    at 乙.test.ts:3'] }, { fullName: '乙 别的', status: 'passed' }] },
          { name: '/仓库/pipeline/丙.test.ts', status: 'failed', message: 'Error: Cannot find module "./没有.ts"\nRequire stack…', assertionResults: [] },
        ],
      },
      root,
    );
    expect(summary.files).toEqual(['engine/甲.test.ts', 'pipeline/丙.test.ts', '库/乙.test.ts']);
    expect(summary.testCount).toBe(3);
    expect(summary.failures).toEqual([
      { file: '库/乙.test.ts', text: '乙 不炸：AssertionError: expected 1 to be 2' },
      { file: 'pipeline/丙.test.ts', text: 'Error: Cannot find module "./没有.ts"' },
    ]);
  });

  it('pytest 的输出：结尾小结和没过的用例', () => {
    expect(summarizePytest('......s                [100%]\n41 passed, 1 skipped in 57.25s\n')).toEqual({ summary: '41 passed, 1 skipped in 57.25s', failures: [] });
    const failed = summarizePytest(
      ['..F.                [100%]', '=========================== short test summary info ============================', 'FAILED py/tests/test_包.py::test_版本 - AssertionError: 0.1', '1 failed, 3 passed in 1.20s'].join('\n'),
    );
    expect(failed).toEqual({ summary: '1 failed, 3 passed in 1.20s', failures: ['py/tests/test_包.py::test_版本 - AssertionError: 0.1'] });
  });
});
