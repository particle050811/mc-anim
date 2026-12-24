import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CheckContext, CheckReport, createSharedCheckCache } from '../源码/上下文.ts';
import { base, makeRepo, runRule, type FileTable } from './测试夹具.ts';
import { checkMemory } from './记忆.ts';

const memory = (files: Record<string, string>): FileTable => Object.fromEntries(Object.entries(files).map(([p, text]) => [`.agents/memory/${p}`, text]));
const inRepo = <T>(layers: FileTable[], run: (root: string) => T): T => {
  const root = makeRepo(...layers);
  try {
    return run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};
const check = (...layers: FileTable[]) =>
  inRepo(layers, (root) => {
    const report = new CheckReport();
    checkMemory(new CheckContext(root), report);
    return { violations: report.violations.map((v) => `${v.file}:${v.行 ?? ''} ${v.text}`).sort(), notices: report.notices.map((n) => `${n.file} ${n.text}`).sort() };
  });

const good: FileTable = {
  ...memory({
    'MEMORY.md': '# 索引\n- [甲](画面/甲.md)「怎么做」\n- [参考](参考/)\n',
    '画面/甲.md': '# 甲\n\n## 怎么做（先看）\n\n见 [乙](../代码/乙.md#第一节)、[自己](#怎么做先看)、[规则](../../../AGENTS.md)「分层」。\n',
    '代码/乙.md': '# 乙\n\n## 第一节\n',
    '参考/丙.md': '# 丙\n',
  }),
  'AGENTS.md': '# 规则\n\n## 分层\n\n先看[甲](.agents/memory/画面/甲.md)「怎么做」。\n',
};

describe('项目记忆', () => {
  it('合规放行：相对链接、锚点、节名、指到目录、仓库里别处的文件；没有索引的仓库不查', () => {
    expect(check(good)).toEqual({ violations: [], notices: [] });
    expect(check(memory({ '画面/甲.md': '[没有](没有.md)\n' })).violations).toEqual([]);
  });

  it('死链接、锚点没了、节名没了都拦，报到行；在 rules 里跑', async () => {
    const broken = memory({ '画面/甲.md': '# 甲\n怎么做\n[乙](乙.md)\n[乙](../代码/乙.md#第二节)\n[乙](../代码/乙.md)「第一节」「第三节」\n[坏](%E4.md)\n' });
    expect(check(good, broken).violations).toEqual([
      expect.stringMatching(/甲\.md:3 链接 乙\.md 指的文件不在仓库里/),
      expect.stringMatching(/甲\.md:4 链接 \.\.\/代码\/乙\.md#第二节 的锚点/),
      expect.stringMatching(/甲\.md:5 指到 \.agents\/memory\/代码\/乙\.md「第三节」/),
      expect.stringMatching(/甲\.md:6 链接 %E4\.md 指的文件不在/),
    ]);
    expect((await runRule('rules', makeRepo(base(), good, broken))).violations.join('\n')).toMatch(/甲\.md:3 链接 乙\.md 指的文件不在/);
  });

  it('代码注释、toml、规则文件里写全路径的一起查，测试文件不查', () => {
    const { violations } = check(good, {
      'AGENTS.md': '# 规则\n\n## 分层\n\n[甲](.agents/memory/画面/没有.md)\n',
      'engine/甲.ts': '// 见 .agents/memory/画面/甲.md「怎么做」\n// 见 `.agents/memory/画面/甲.md`「没有这节」\nexport const a = 1;\n',
      'assets/registry/乙.toml': '# .agents/memory/旧名.md\n',
      'engine/甲.test.ts': '// .agents/memory/假的.md\n',
    });
    expect(violations).toEqual([
      expect.stringMatching(/^AGENTS\.md:5 \.agents\/memory\/画面\/没有\.md 不在/),
      expect.stringMatching(/^assets\/registry\/乙\.toml:1 \.agents\/memory\/旧名\.md 不在/),
      expect.stringMatching(/^engine\/甲\.ts:2 指到 \.agents\/memory\/画面\/甲\.md「没有这节」/),
    ]);
  });

  it('漏登记的拦：从索引出发走不到，只互相链着也不算', () => {
    expect(check(good, memory({ '代码/丁.md': '[戊](戊.md)\n', '代码/戊.md': '[丁](丁.md)\n' })).violations).toEqual([
      expect.stringMatching(/代码\/丁\.md: 从 MEMORY\.md 沿链接走不到/),
      expect.stringMatching(/代码\/戊\.md: 从 MEMORY\.md 沿链接走不到/),
    ]);
  });

  it('代码块和行内代码、私有/、家目录、网址不查', () => {
    const text = '# 甲\n\n怎么做 `[x](没有.md)`\n\n```md\n[x](没有.md)\n```\n\n[内部](../私有/账.md) [家](~/甲.md) [网](https://例子.com/没有.md) [本机](/tmp/没有.md) [乙](../代码/乙.md)\n';
    expect(check(good, memory({ '画面/甲.md': text, '私有/账.md': '[没有](没有.md)\n' })).violations).toEqual([]);
  });

  it('太长只提示：长文开头有「先看这里」就不提，索引有自己的上限', () => {
    const long = '字'.repeat(5001);
    const { violations, notices } = check(
      memory({
        'MEMORY.md': `[甲](甲.md) [乙](乙.md) [丙](丙.md)\n${'字'.repeat(2000)}`,
        '甲.md': `# 甲\n${long}`,
        '乙.md': `# 乙\n\n## 先看这里\n\n结论\n${long}`,
        '丙.md': `# 丙\n\n## 一\n\n## 二\n\n## 先看这里\n${long}`,
      }),
    );
    expect(violations).toEqual([]);
    expect(notices).toEqual([
      expect.stringMatching(/MEMORY\.md 索引 6\.\d KB，超过 6 KB/),
      expect.stringMatching(/丙\.md 15\.\d KB，开头没有「先看这里」/),
      expect.stringMatching(/甲\.md 15\.\d KB，开头没有「先看这里」/),
    ]);
  });

  it('--all-works 共用缓存时只在第一部作品查一次', () => {
    const counts = inRepo([memory({ 'MEMORY.md': '[没有](没有.md)\n' })], (root) => {
      const sharedCache = createSharedCheckCache();
      return ['甲', '乙'].map((work) => {
        const report = new CheckReport();
        checkMemory(new CheckContext(root, { work, sharedCache }), report);
        return report.violations.length;
      });
    });
    expect(counts).toEqual([1, 0]);
  });
});
