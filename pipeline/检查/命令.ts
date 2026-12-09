// anim [--work <名>] check [<规则,…>] [--skip <规则,…>] [--list] [--timing] [--all-works] [--fast] [--deep] [--release] [--verbose]：合并前必须过。规则名见 规则表；不给就全跑，可按需点选或 --skip 排除。
// 默认只查选中的那部作品（环境/作品.ts），外部作品也查；加 --all-works 依次查全部作品并汇总状态与耗时，任一作品违规返回 1。
// 提示不算违规、不改退出码，结尾单独数出来；--release 是发布前、推送前的严格档：发布锁对不上算违规、查 Release 上附件齐不齐（用户 11-16 定，.agents/memory/决策/0006）。
import fs from 'node:fs';
import path from 'node:path';
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { codeRoot } from '../环境/路径.ts';
import { getSpecifiedWork, listWorks, runEachWork, workName, workRoot, WorkSelectError } from '../环境/作品.ts';
import { utcTime, type RunRecord } from '../运行记录/记录.ts';
import { createSharedCheckCache, ruleNames, type RuleKind, type SharedCheckCache } from '../源码/上下文.ts';
import { fastSkippedRules, resolveSelectedRules, ruleTable, runChecks, violationCount, noticeCount } from './检查.ts';

export type CheckCommandDeps = {
  root?: string;
  specifiedWork?: () => string | undefined;
  workName?: () => string;
  workRoot?: () => string;
  listWorks?: () => Map<string, string>;
  runEachWork?: typeof runEachWork;
  log?: (line: string) => void;
};

type SingleWorkSummary = { work: string; violations: number; notices: number; elapsedSec: number };

const resolveExternalWorkRoot = (root: string, work: string, dir: string): string | undefined => {
  // 作品/ 以外的（anim.local.toml [works] 登记的）当作 作品/<名>/ 查，读写映射到它的目录（源码/上下文.ts）
  const externalWorkRoot = path.relative(path.join(root, '作品', work), dir) === '' ? undefined : dir;
  // [works] 指到另一份检出（主检出）的 作品/<名>/：在 worktree 里跑会查成主检出那份，不查（0004「公开和私有」）
  const otherCheckout = externalWorkRoot && path.basename(path.dirname(externalWorkRoot)) === '作品' ? path.dirname(path.dirname(externalWorkRoot)) : undefined;
  if (otherCheckout && fs.existsSync(path.join(otherCheckout, 'engine')) && fs.existsSync(path.join(otherCheckout, 'pipeline'))) {
    throw new WorkSelectError(`作品「${work}」登记在 anim.local.toml [works]，指到另一份检出的 ${externalWorkRoot}：anim check 只查本检出的作品，到那份检出里跑，或把作品放到仓库外`);
  }
  return externalWorkRoot;
};

const parseRuleTokens = (rawList: readonly string[]): string[] => rawList.flatMap((x) => x.split(',').map((s) => s.trim()).filter(Boolean));

const validateRules = (tokens: readonly string[], label: string): RuleKind[] => {
  const unknown = tokens.filter((x) => !(ruleNames as readonly string[]).includes(x));
  if (unknown.length) throw new UsageError(`${label}里没有这类规则：${unknown.join('、')}（有：${ruleNames.join('、')}）`);
  return [...new Set(tokens)] as RuleKind[];
};

const checkOneWork = async (
  root: string,
  work: string,
  dir: string,
  opts: {
    rules: RuleKind[];
    fast: boolean;
    deep: boolean;
    release: boolean;
    verbose: boolean;
    timing: boolean;
    skipTypesReason?: string;
    skipTestsReason?: string;
    skipIdentsReason?: string;
    skipDebugReason?: string;
    sharedCache?: SharedCheckCache;
    prefixEvent: boolean;
    headerStyle: 'single' | 'section';
  },
  runRecord: RunRecord,
  log: (line: string) => void,
): Promise<SingleWorkSummary> => {
  const externalWorkRoot = resolveExternalWorkRoot(root, work, dir);
  const extTag = externalWorkRoot ? `（外部作品，在 ${externalWorkRoot}）` : '';
  const relTag = opts.release ? '（--release：发布前的严格档）' : '';
  log(opts.headerStyle === 'section' ? `\n=== 作品 ${work}${extTag}${relTag}\n` : `作品：${work}${extTag}${relTag}\n`);
  const t0 = performance.now();
  const reports = await runChecks(root, {
    只: opts.rules,
    快: opts.fast,
    skipTypesReason: opts.skipTypesReason,
    skipTestsReason: opts.skipTestsReason,
    skipIdentsReason: opts.skipIdentsReason,
    skipDebugReason: opts.skipDebugReason,
    depthCheck: opts.deep,
    release: opts.release,
    work,
    externalWorkRoot,
    stageLog: runRecord.stage,
    sharedCache: opts.sharedCache,
  });
  for (const [ruleName, r] of reports) {
    const status = r.violations.length ? `✗ ${r.violations.length} 处违规` : '✓';
    const timeTag = opts.timing && r.elapsedMs !== undefined ? `（${(r.elapsedMs / 1000).toFixed(2)}s）` : '';
    log(`${status} ${ruleName}${timeTag}：${ruleTable[ruleName].note}`);
    for (const q of r.violations) log(`    ${q.file ? `${q.file}${q.行 ? `:${q.行}` : ''}  ` : ''}${q.text}`);
    for (const q of r.notices) log(`    提示：${q.file ? `${q.file}  ` : ''}${q.text}`);
    for (const s of r.skipped) log(`    跳过：${s}`);
    for (const s of r.infoLines) log(`    ${s}`);
    if (r.pendingMigration.length) {
      log(`    待迁移 ${r.pendingMigration.length} 项${opts.verbose ? '' : '（--verbose 列出）'}`);
      if (opts.verbose) for (const q of r.pendingMigration) log(`      ${q.text}`);
    }
    // 上面已经打过，事件直接进运行记录，不再经 记录.记 打一遍
    const workTag = opts.prefixEvent ? `[${work}] ` : '';
    for (const q of r.violations) runRecord.events.push({ time: utcTime(), level: '错误', text: `${workTag}${ruleName}：${q.file ? `${q.file}${q.行 ? `:${q.行}` : ''} ` : ''}${q.text}` });
  }
  if (opts.timing && reports.size > 1) {
    const slowest = [...reports]
      .filter(([, r]) => r.elapsedMs !== undefined && !r.skipped.length)
      .sort((a, b) => (b[1].elapsedMs ?? 0) - (a[1].elapsedMs ?? 0))
      .slice(0, 5);
    if (slowest.length) log(`\n耗时排行：${slowest.map(([name, r]) => `${name} ${(r.elapsedMs! / 1000).toFixed(2)}s`).join('、')}`);
  }
  const violations = violationCount(reports);
  const notices = noticeCount(reports);
  const elapsedSec = (performance.now() - t0) / 1000;
  log(`\n${violations ? `${violations} 处违规` : '全部通过'}（${elapsedSec.toFixed(1)} 秒）${notices ? `；另 ${notices} 条提示，不算违规，见上面「提示：」` : ''}`);
  return { work, violations, notices, elapsedSec };
};

export const executeCheckCommand = async (args: string[], runRecord: RunRecord, deps: CheckCommandDeps = {}): Promise<number> => {
  const p = parseArgs(args, { toggles: ['--all-works', '--fast', '--deep', '--release', '--verbose', '--list', '--timing'], multiValue: ['--skip'] });
  const log = deps.log ?? ((line: string) => console.log(line));
  if (p.toggles.has('--list')) {
    log(`可用检查规则（共 ${ruleNames.length} 条；不指定规则时全跑，--fast 跳过 ${fastSkippedRules.join('、')}）：`);
    for (const name of ruleNames) {
      const fastTag = fastSkippedRules.includes(name) ? ' [--fast 跳过]' : '';
      log(`  ${name.padEnd(10)}${fastTag}  ${ruleTable[name].note}`);
    }
    log('\n用法示例：anim check types,structure | anim check --skip tests,terrain | anim check --timing');
    return 0;
  }

  const onlyRules = validateRules(parseRuleTokens(p.位置), '规则参数');
  const skipRules = validateRules(parseRuleTokens(p.multiValue['--skip'] ?? []), '--skip');
  const rules = resolveSelectedRules(onlyRules, skipRules);
  if (!rules.length) throw new UsageError('选中的规则都被 --skip 排除了，没有规则要跑');

  const root = deps.root ?? codeRoot();
  const fast = p.toggles.has('--fast');
  const deep = p.toggles.has('--deep');
  const release = p.toggles.has('--release');
  const verbose = p.toggles.has('--verbose');
  const timing = p.toggles.has('--timing');

  if (!p.toggles.has('--all-works')) {
    const work = (deps.workName ?? workName)();
    const dir = (deps.workRoot ?? workRoot)();
    const res = await checkOneWork(root, work, dir, { rules, fast, deep, release, verbose, timing, prefixEvent: false, headerStyle: 'single' }, runRecord, log);
    return res.violations ? 1 : 0;
  }

  if ((deps.specifiedWork ?? getSpecifiedWork)() !== undefined) {
    throw new UsageError('--all-works 不能和 --work 一起用');
  }
  const worksMap = (deps.listWorks ?? (() => listWorks(root)))();
  const names = [...worksMap.keys()].sort();
  if (!names.length) throw new WorkSelectError('一部作品都没有（作品/<名>/清单.ts）');

  const totalStart = performance.now();
  const sharedCache = createSharedCheckCache();
  const wantsTypes = !fast && rules.includes('types');
  let typesCheckedBy: string | undefined;
  // tests 跑的是全仓的测试，和查哪部作品无关：只在第一部跑
  const wantsTests = !fast && rules.includes('tests');
  let testsRunBy: string | undefined;
  // idents 与 debug 扫的都是全仓代码：仓库内作品只在首部跑一次，外部作品照常各自跑
  const wantsIdents = rules.includes('idents');
  let identsCheckedBy: string | undefined;
  const wantsDebug = rules.includes('debug');
  let debugCheckedBy: string | undefined;
  const runner = deps.runEachWork ?? runEachWork;
  const results = await runner(names, async (w) => {
    const dir = worksMap.get(w)!;
    const isInRepo = path.relative(path.join(root, '作品', w), dir) === '';
    // 仓库内作品的 types 查同一份根 tsconfig、ruff、pyright、mod，只在首部仓库内作品跑一次，外部作品照常各自跑
    const skipTypesReason = wantsTypes && isInRepo && typesCheckedBy ? `全仓 types 已在 ${typesCheckedBy} 查过` : undefined;
    if (wantsTypes && isInRepo && !typesCheckedBy) typesCheckedBy = w;
    const skipTestsReason = wantsTests && testsRunBy ? `全仓的测试已在 ${testsRunBy} 跑过` : undefined;
    if (wantsTests && !testsRunBy) testsRunBy = w;
    const skipIdentsReason = wantsIdents && isInRepo && identsCheckedBy ? `全仓 idents 已在 ${identsCheckedBy} 查过` : undefined;
    if (wantsIdents && isInRepo && !identsCheckedBy) identsCheckedBy = w;
    const skipDebugReason = wantsDebug && isInRepo && debugCheckedBy ? `全仓 debug 已在 ${debugCheckedBy} 查过` : undefined;
    if (wantsDebug && isInRepo && !debugCheckedBy) debugCheckedBy = w;
    return checkOneWork(root, w, dir, { rules, fast, deep, release, verbose, timing, skipTypesReason, skipTestsReason, skipIdentsReason, skipDebugReason, sharedCache, prefixEvent: true, headerStyle: 'section' }, runRecord, log);
  });

  const totalSec = (performance.now() - totalStart) / 1000;
  const totalViolations = results.reduce((s, r) => s + r.violations, 0);
  const totalNotices = results.reduce((s, r) => s + r.notices, 0);
  const passedCount = results.filter((r) => r.violations === 0).length;
  const failedCount = results.length - passedCount;
  log('\n=== 汇总 ===');
  for (const r of results) {
    const status = r.violations ? `✗ ${r.violations} 处违规` : '✓ 通过';
    const noticeSuffix = r.notices ? `，${r.notices} 条提示` : '';
    log(`  ${status}  ${r.work}（${r.elapsedSec.toFixed(1)} 秒${noticeSuffix}）`);
  }
  log(
    `\n共 ${results.length} 部作品：${failedCount ? `${passedCount} 部通过、${failedCount} 部失败，共 ${totalViolations} 处违规` : '全部通过'}（总 ${totalSec.toFixed(1)} 秒）${totalNotices ? `；另 ${totalNotices} 条提示，不算违规` : ''}`,
  );
  return totalViolations ? 1 : 0;
};

export const checkCommands: Record<string, Command> = {
  check: {
    usage: `check [${ruleNames.join('|')}…] [--skip <规则,…>] [--list] [--timing] [--all-works] [--fast] [--deep] [--release] [--verbose]`,
    note: '查类型、结构、分层和循环引用、清单、加载、台词、资产、规矩、平台卫生、共用函数副本、按秒写、新增中文标识符，跑和改动相关的测试（vitest、pytest）；位置参数和 --skip 均支持逗号分隔自选或排除规则，--list 列出全部可用规则，--timing 输出每条规则耗时与排行；--all-works 依次查全部作品并汇总状态与耗时（任一违规返回 1、全仓规则只跑一遍），--fast 不跑类型检查、裁级和测试，--deep 逐个核对资产字节、tsc 不用增量缓存从头查，--release 发布前、推送前用（发布锁和当前代码对不上算违规，平时只提示；还用 gh 查 Release 上附件齐不齐），--verbose 列出全部待迁移',
    跑: (args, runRecord) => executeCheckCommand(args, runRecord),
  },
};
