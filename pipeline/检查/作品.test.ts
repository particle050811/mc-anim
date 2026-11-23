// anim check 一次只查一部作品：第二部作品（没有台词、规矩、旧名表的 2D 短片）查它自己，不被 应力转动 的表和违规误报
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CheckContext } from '../源码/上下文.ts';
import { base, runRule, makeRepo } from './测试夹具.ts';
import { runChecks } from './检查.ts';

const segSource = "import { defineSeg } from '@engine/段/段定义.ts';\nexport default defineSeg({ scene: '1-片头', sec: 24, width: 640, height: 360, terrain: [] });\n";
const example = {
  '作品/示例/清单.ts': "export const manifest = [{ key: '1-标题', 章: 1 }];\nexport const segDir = (键: string) => `段/${键}`;\n",
  '作品/示例/段/1-标题/段.ts': segSource,
  '作品/示例/段/1-标题/画面.tsx': "export default () => <div style={{ fontSize: 40 }}>标题</div>;\n",
};
/** 应力转动 那边放一处违规：段目录不在清单里 */
const stressRotationBadFiles = { '作品/应力转动/段/7-多余/段.ts': segSource.replace('1-片头', '7-场一') };

describe('按作品查', () => {
  it('没有台词、规矩、旧名表的作品：这几条跳过，不报缺表；应力转动 的违规不算进来', async () => {
    const root = makeRepo(base(), example, stressRotationBadFiles);
    const reports = await runChecks(root, { work: '示例', 只: ['structure', 'manifest', 'load', 'lines', 'assets', 'rules'] });
    fs.rmSync(root, { recursive: true, force: true });
    const violations = [...reports].flatMap(([ruleName, r]) => r.violations.map((q) => `${ruleName} ${q.file ?? ''} ${q.text}`));
    expect(violations).toEqual([]);
    expect(reports.get('lines')!.skipped.join()).toMatch(/没有 作品\/示例\/台词.toml/);
    expect(reports.get('rules')!.skipped.join()).toMatch(/没有 作品\/示例\/规矩.toml/);
    expect(reports.get('manifest')!.skipped.join()).toMatch(/没有 作品\/示例\/旧名.tsv/);
  });

  it('查的是所选作品：它自己的违规报出来，应力转动 的不报', async () => {
    const { violations } = await runRule('manifest', makeRepo(base(), example, stressRotationBadFiles, { '作品/示例/段/1-多余/段.ts': segSource }), { work: '示例' });
    expect(violations.join('\n')).toMatch(/作品\/示例\/段\/1-多余\/ 不在清单里/);
    expect(violations.join('\n')).not.toMatch(/应力转动/);
  });

  it('同一个仓库查 应力转动 照旧报它的违规', async () => {
    const { violations } = await runRule('manifest', makeRepo(base(), example, stressRotationBadFiles), { work: '应力转动' });
    expect(violations.join('\n')).toMatch(/作品\/应力转动\/段\/7-多余\/ 不在清单里/);
  });

  it('用了台词 cue 或 例外 却没有对应的表：报错', async () => {
    const usesLineFiles = { '作品/示例/段/1-标题/段.ts': segSource.replace('terrain: []', "terrain: [], sound: [{ sec: 0, lines: '1-甲-你好' }]") };
    expect((await runRule('lines', makeRepo(base(), example, usesLineFiles), { work: '示例' })).violations.join()).toMatch(/没有 作品\/示例\/台词.toml，1-标题 却有台词 cue/);
    const usingExceptionFiles = { '作品/示例/段/1-标题/停.ts': "import { exception } from '@engine/core/例外.ts';\nexport const 停 = exception('打击停顿', 2, { segment: '1-标题', cause: '试' });\n" };
    expect((await runRule('rules', makeRepo(base(), example, usingExceptionFiles), { work: '示例' })).violations.join()).toMatch(/例外用的规矩「打击停顿」，这部作品却没有 作品\/示例\/规矩.toml/);
  });

  it('别的作品里的 例外 和渲染代码不归这部作品查', async () => {
    const stressRotationExceptionFiles = { '作品/应力转动/段/7-甲/停.ts': "import { exception } from '@engine/core/例外.ts';\nexport const 停 = exception('没有这条', 2, { segment: '7-甲', cause: '试' });\nexport const 随 = Math.random();\n" };
    expect((await runRule('rules', makeRepo(base(), example, stressRotationExceptionFiles), { work: '示例' })).violations).toEqual([]);
    expect((await runRule('structure', makeRepo(base(), example, stressRotationExceptionFiles), { work: '示例' })).violations).toEqual([]);
    expect((await runRule('structure', makeRepo(base(), example, stressRotationExceptionFiles), { work: '应力转动' })).violations.join()).toMatch(/Math\.random/);
  });

  it('外部作品（作品/ 以外、[works] 登记的）当作 作品/<名>/ 查：文件、依赖图、违规都按 作品/<名>/ 记', async () => {
    const external = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'anim-外部作品-')));
    const writeOut = (files: Record<string, string>) => {
      for (const [p, content] of Object.entries(files)) {
        const f = path.join(external, ...p.replace('作品/示例/', '').split('/'));
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, content);
      }
    };
    writeOut(example);
    const root = makeRepo(base());
    try {
      const c = new CheckContext(root, { work: '示例', externalWorkRoot: external });
      expect(c.file()).toContain('作品/示例/段/1-标题/画面.tsx');
      expect(c.absPath('作品/示例/清单.ts')).toBe(path.join(external, '清单.ts'));
      expect(c.相对(path.join(external, '段', '1-标题', '段.ts'))).toBe('作品/示例/段/1-标题/段.ts');
      expect((await c.depGraph()).edges.get('作品/示例/段/1-标题/段.ts')?.map((e) => e.dest)).toContain('engine/段/段定义.ts');
      const reports = await runChecks(root, { work: '示例', externalWorkRoot: external, 只: ['structure', 'manifest', 'load', 'lines', 'rules'] });
      expect([...reports].flatMap(([ruleName, r]) => r.violations.map((q) => `${ruleName} ${q.file ?? ''} ${q.text}`))).toEqual([]);
      writeOut({ '作品/示例/段/1-多余/段.ts': segSource });
      const again = await runChecks(root, { work: '示例', externalWorkRoot: external, 只: ['manifest'] });
      expect(again.get('manifest')!.violations.map((q) => q.text).join()).toMatch(/作品\/示例\/段\/1-多余\/ 不在清单里/);
      expect(() => new CheckContext(root, { work: '示例', externalWorkRoot: path.join(root, 'engine') })).toThrow(/在仓库里面/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(external, { recursive: true, force: true });
    }
  });

  it('不指定作品、有好几部：给一句清楚的错', () => {
    const root = makeRepo(base(), example);
    const c = new CheckContext(root);
    expect(() => c.workDir).toThrow(/有 2 部作品（.*示例.*），用 --work <名> 指定/);
    expect(new CheckContext(root).file()).toContain(path.posix.join('作品', '示例', '清单.ts'));
    fs.rmSync(root, { recursive: true, force: true });
  });
});
