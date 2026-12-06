import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UsageError } from '../cli/参数.ts';
import { commandHelp } from '../cli/路由.ts';
import { listWorks } from '../环境/作品.ts';
import { RunRecord } from '../运行记录/记录.ts';
import { checkCommands, executeCheckCommand } from './命令.ts';
import { base, makeRepo } from './测试夹具.ts';

const segSource = "import { defineSeg } from '@engine/段/段定义.ts';\nexport default defineSeg({ scene: '1-片头', sec: 24, width: 640, height: 360, terrain: [] });\n";
const secondWork = {
  '作品/示例/清单.ts': "export const manifest = [{ key: '1-标题', 章: 1 }];\nexport const segDir = (键: string) => `段/${键}`;\n",
  '作品/示例/段/1-标题/段.ts': segSource,
  '作品/示例/段/1-标题/画面.tsx': "export default () => <div style={{ fontSize: 40 }}>标题</div>;\n",
};

describe('anim check --all-works', () => {
  it('--help 文本包含 --all-works 及汇总说明', () => {
    const help = commandHelp(checkCommands.check!);
    expect(help).toContain('--all-works');
    expect(help).toContain('汇总');
  });

  it('--all-works 与 --work 不能同时使用', async () => {
    const record = new RunRecord('check', ['--all-works']);
    await expect(
      executeCheckCommand(['--all-works', 'manifest'], record, {
        specifiedWork: () => '应力转动',
      }),
    ).rejects.toThrow(UsageError);
  });

  it('全部作品通过时依次检查、汇总每部状态与耗时并返回 0', async () => {
    const root = makeRepo(base(), secondWork);
    const lines: string[] = [];
    const record = new RunRecord('check', ['--all-works', 'manifest']);
    try {
      const code = await executeCheckCommand(['--all-works', 'manifest'], record, {
        root,
        specifiedWork: () => undefined,
        listWorks: () => listWorks(root, {}),
        log: (line) => lines.push(line),
      });
      expect(code).toBe(0);
      const output = lines.join('\n');
      expect(output).toContain('=== 作品 应力转动');
      expect(output).toContain('=== 作品 示例');
      expect(output).toContain('=== 汇总 ===');
      expect(output).toMatch(/✓ 通过\s+应力转动（\d+\.\d 秒/);
      expect(output).toMatch(/✓ 通过\s+示例（\d+\.\d 秒/);
      expect(output).toMatch(/共 2 部作品：全部通过（总 \d+\.\d 秒）/);
      expect(record.events).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('任一作品违规时仍查完所有作品、汇总列出失败并写入带作品名的错误事件、返回 1', async () => {
    const root = makeRepo(base(), secondWork, {
      '作品/示例/段/1-多余/段.ts': segSource,
    });
    const lines: string[] = [];
    const record = new RunRecord('check', ['--all-works', 'manifest']);
    try {
      const code = await executeCheckCommand(['--all-works', 'manifest'], record, {
        root,
        specifiedWork: () => undefined,
        listWorks: () => listWorks(root, {}),
        log: (line) => lines.push(line),
      });
      expect(code).toBe(1);
      const output = lines.join('\n');
      expect(output).toContain('=== 作品 应力转动');
      expect(output).toContain('=== 作品 示例');
      expect(output).toMatch(/✓ 通过\s+应力转动（/);
      expect(output).toMatch(/✗ 1 处违规\s+示例（/);
      expect(output).toMatch(/共 2 部作品：1 部通过、1 部失败，共 1 处违规/);
      expect(record.events).toHaveLength(1);
      expect(record.events[0]).toMatchObject({ level: '错误', text: expect.stringMatching(/^\[示例\] manifest：.*1-多余/) });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('多部仓库内作品跑 types 时只在首部跑一次，后续仓库内作品跳过重复全仓 types', async () => {
    const root = makeRepo(base(), secondWork);
    // 临时仓库无 tsconfig.json：首部跳过「没有 tsconfig.json」，次部跳过「全仓 types 已在 ... 查过」
    expect(fs.existsSync(path.join(root, 'tsconfig.json'))).toBe(false);
    const lines: string[] = [];
    const record = new RunRecord('check', ['--all-works', 'types']);
    try {
      const code = await executeCheckCommand(['--all-works', 'types'], record, {
        root,
        specifiedWork: () => undefined,
        listWorks: () => listWorks(root, {}),
        log: (line) => lines.push(line),
      });
      expect(code).toBe(0);
      const output = lines.join('\n');
      expect(output).toContain('跳过：全仓 types 已在 应力转动 查过');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('tests 跑的是全仓的测试：只在第一部作品跑，后面的跳过', async () => {
    const root = makeRepo(base(), secondWork);
    const lines: string[] = [];
    try {
      const code = await executeCheckCommand(['--all-works', 'tests'], new RunRecord('check', ['--all-works', 'tests']), {
        root,
        specifiedWork: () => undefined,
        listWorks: () => listWorks(root, {}),
        log: (line) => lines.push(line),
      });
      expect(code).toBe(0);
      const output = lines.join('\n');
      // 样例仓库不在 git 里：第一部报算不出改动，第二部不再跑
      expect(output).toMatch(/=== 作品 应力转动[\s\S]*找不到和 main 的分叉点[\s\S]*=== 作品 示例[\s\S]*跳过：全仓的测试已在 应力转动 跑过/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
