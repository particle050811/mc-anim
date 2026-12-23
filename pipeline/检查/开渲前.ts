// 开渲前快检：anim film 动手渲之前先跑清单、加载、台词、规矩四类规则，一部作品零点几秒。
// 这几类报出来都得改代码，改了代码画面就过期：渲完片、合并前才查到，整片白渲一遍（12-22 一声雷拖过片尾，就这样多渲了 12 分钟）。
// 出到交付的有违规就不开渲，草稿、试看只提醒（合成/命令.ts）。类型、结构、资产、测试这些照旧由合并前的 anim check 查。
import { codeRoot } from '../环境/路径.ts';
import { WorkSelectError, workName, workRoot } from '../环境/作品.ts';
import type { RuleKind } from '../源码/上下文.ts';
import { resolveExternalWorkRoot, runChecks } from './检查.ts';

export const preflightRules: readonly RuleKind[] = ['manifest', 'load', 'lines', 'rules'];

/** 违规一条一行，空的就是过了。otherSegs：这次不渲的段的目录（相对作品目录），它们自己目录里的不算，多半是还没做完的。登记到别的检出里的作品 anim check 不查，这里也不查 */
export const preflight = async (o: { root?: string; work?: string; workDir?: string; otherSegs?: readonly string[] } = {}): Promise<string[]> => {
  const { root = codeRoot(), work = workName(), workDir = workRoot(), otherSegs = [] } = o;
  const skipDirs = otherSegs.map((dir) => `作品/${work}/${dir}/`);
  let externalWorkRoot: string | undefined;
  try {
    externalWorkRoot = resolveExternalWorkRoot(root, work, workDir);
  } catch (e) {
    if (e instanceof WorkSelectError) return [];
    throw e;
  }
  const reports = await runChecks(root, { 只: preflightRules, work, externalWorkRoot });
  return [...reports].flatMap(([rule, r]) => r.violations.filter((q) => !skipDirs.some((dir) => q.file?.startsWith(dir))).map((q) => `${rule}  ${q.file ? `${q.file}${q.行 ? `:${q.行}` : ''}  ` : ''}${q.text}`));
};
