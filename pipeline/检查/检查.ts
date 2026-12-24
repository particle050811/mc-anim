// anim check 的十五类规则（方案三-6，副本是 10-30 整体优化方案 0.6 加的，时间是 11-06 原生 60 帧加的，标识符是 11-15 代码名改英文加的，分层是 11-16 查循环引用加的，调试开关、裁级是 11-17 加的，测试是 12-06 基建梳理加的）：类型、结构、分层、清单、加载、台词、资产、规矩、平台、副本、时间、标识符、调试开关、裁级、测试。没有白名单：违规就改代码或改表。
// 一次查一部作品（选项 作品；不给且只有一部就查它）；漫剧专属的表（台词、旧名、规矩）作品里没有、也没用到就跳过。
// 「待迁移」不算违规：落点、例外还在旧项目、对应的段或场没搬进来的，列出来提醒，搬完自然消失。
import fs from 'node:fs';
import path from 'node:path';
import { WorkSelectError } from '../环境/作品.ts';
import { CheckReport, CheckContext, isPureModule, ruleNames, type RuleKind, type SharedCheckCache } from '../源码/上下文.ts';
import type { StageRecord } from '../运行记录/阶段.ts';
import { typeCheck } from './规则/类型.ts';
import { checkStructure } from './规则/结构.ts';
import { checkLayering } from './规则/分层.ts';
import { checkManifest } from './规则/清单.ts';
import { checkLoad } from './规则/加载.ts';
import { checkLines } from './规则/台词.ts';
import { checkAssets } from './规则/资产.ts';
import { ruleCheck } from './规则/规矩.ts';
import { checkPlatform } from './规则/平台.ts';
import { copyRule } from './规则/副本.ts';
import { time } from './规则/时间.ts';
import { hanIdentifierRule } from './规则/标识符.ts';
import { checkDebugSwitches } from './规则/调试开关.ts';
import { checkTerrainTrim } from './规则/裁级.ts';
import { runTests } from './规则/测试.ts';

export const ruleTable: Record<RuleKind, { note: string; 跑: (c: CheckContext, report: CheckReport) => Promise<void> | void }> = {
  types: { note: 'tsc strict；Python 的 ruff、pyright；改到 mod 时编译 mod、跑暮色网格核对和游戏导表出表核对（test/twilight-grid-test.sh、game-data-test.sh）', 跑: typeCheck },
  structure: { note: '分层、作品不互引、段不互引、不引核对、纯模块闭包、懒加载与跨镜头耦合（含重闭包 段.ts 冻结基线）、getInputProps、渲染代码的确定性、pipeline 渲染器统一入口与测试 mock、engine 库 作品的测试不引 pipeline', 跑: checkStructure },
  layers: { note: 'pipeline 内部分层方向（含 import type）、engine/core 不引别的 engine 子目录、任何循环引用（engine、库、pipeline、作品，含只有类型的）、只有类型的引用也守渲染分层', 跑: checkLayering },
  manifest: { note: '段目录和清单一一对应、段键段名合规唯一、不撞旧名、连续段接帧', 跑: checkManifest },
  load: { note: '在 Node 里执行全部纯模块，断言都跑到；环境.ts 的声明（时刻、天气、档位、画法、关键帧）合法；作品的地形改动落在世界声明的保真范围里', 跑: checkLoad },
  lines: { note: 'cue 的台词都登记、每句恰好开口一次（接上段的接在开口后面）、开口和字幕位置、文本哈希和成品 sha、口型绑定成品、句模块跟得上', 跑: checkLines },
  assets: { note: '引用的 id 都登记、共用和作品两侧的表锁对得上、许可来源可见性齐全、公开构建无私有资产、角色包；发布锁对不上只提示，--release 才算违规、还查 Release 附件；--deep 逐个核 sha', 跑: checkAssets },
  rules: { note: '例外 和 作品的 规矩.toml、各作品都守的 rules/通用.toml 双向对得上、默认值落点在、出处引用的记忆在；.agents/memory/ 没有死链接、每篇从 MEMORY.md 走得到，太长没摘要的只提示', 跑: ruleCheck },
  platform: { note: 'Windows 合法文件名、结构层 ASCII、不开 shell、不用 fcntl', 跑: checkPlatform },
  dupes: { note: 'lerp、toThree、Cam 这类共用函数不许新写副本（import engine/core、库 的正本）；旧副本冻在 pipeline/检查/副本表.tsv，只许减少', 跑: copyRule },
  time: { note: '段、场、库的画面按秒写，不直接调 useCurrentFrame()（用 engine/段/时间.tsx），没有例外', 跑: time },
  idents: { note: '代码里不新增中文标识符（字符串、注释、文件名不算）；现有的冻在 pipeline/检查/中文标识符基线.txt，只许减少', 跑: hanIdentifierRule },
  terrain: { note: '裁过的地形包够全片用：段的加载计划（地形视图在 Node 里算的、按段指纹认，旧了当场算）用到的区段都在留表里，裁过的包是从现登记的完整包裁的；声明了地形包的段都有地形视图；--fast 跳过', 跑: checkTerrainTrim },
  debug: { note: '试看名、「关」的项、调试环境变量和登记表 engine/core/调试开关.ts 两头对得上：用到的都登记了、登记了的有人用、落点在、占位行被用到就去掉占位', 跑: checkDebugSwitches },
  tests: { note: '跑和 main 分叉以来的改动相关的 vitest（不含 pipeline/检查/仓库.test.ts）；改到 py/、sourcing/mcai/、pyproject.toml、uv.lock 时跑 pytest；有测试没过算违规；--fast 跳过', 跑: runTests },
};

export const fastSkippedRules: readonly RuleKind[] = ['types', 'terrain', 'tests'];

/** 按位置参数和 --skip 算出最终要跑的规则列表（保持 ruleNames 固定顺序） */
export const resolveSelectedRules = (only?: readonly RuleKind[], skip?: readonly RuleKind[]): RuleKind[] => {
  const base = only?.length ? ruleNames.filter((r) => only.includes(r)) : [...ruleNames];
  if (!skip?.length) return base;
  const skipSet = new Set(skip);
  return base.filter((r) => !skipSet.has(r));
};

/** 作品不在本检出的 作品/ 下时它的目录（CheckOptions.externalWorkRoot）；在就是 undefined，查不了的抛 WorkSelectError */
export const resolveExternalWorkRoot = (root: string, work: string, dir: string): string | undefined => {
  // 作品/ 以外的（anim.local.toml [works] 登记的）当作 作品/<名>/ 查，读写映射到它的目录（源码/上下文.ts）
  const externalWorkRoot = path.relative(path.join(root, '作品', work), dir) === '' ? undefined : dir;
  // [works] 指到另一份检出（主检出）的 作品/<名>/：在 worktree 里跑会查成主检出那份，不查（0004「公开和私有」）
  const otherCheckout = externalWorkRoot && path.basename(path.dirname(externalWorkRoot)) === '作品' ? path.dirname(path.dirname(externalWorkRoot)) : undefined;
  if (otherCheckout && fs.existsSync(path.join(otherCheckout, 'engine')) && fs.existsSync(path.join(otherCheckout, 'pipeline'))) {
    throw new WorkSelectError(`作品「${work}」登记在 anim.local.toml [works]，指到另一份检出的 ${externalWorkRoot}：anim check 只查本检出的作品，到那份检出里跑，或把作品放到仓库外`);
  }
  return externalWorkRoot;
};

export type CheckOptions = {
  只?: readonly RuleKind[];
  skip?: readonly RuleKind[];
  快?: boolean;
  skipTypesReason?: string;
  skipTestsReason?: string;
  skipIdentsReason?: string;
  skipDebugReason?: string;
  depthCheck?: boolean;
  release?: boolean;
  dataRoot?: string;
  work?: string;
  externalWorkRoot?: string;
  stageLog?: StageRecord[];
  sharedCache?: SharedCheckCache;
};

export const runChecks = async (root: string, options: CheckOptions = {}): Promise<Map<RuleKind, CheckReport>> => {
  const c = new CheckContext(root, {
    depthCheck: options.depthCheck,
    release: options.release,
    dataRoot: options.dataRoot,
    work: options.work,
    externalWorkRoot: options.externalWorkRoot,
    stageLog: options.stageLog,
    sharedCache: options.sharedCache,
  });
  const selectedRules = resolveSelectedRules(options.只, options.skip);
  // 预热文件表，且包含 load 时先同步把全部纯模块打进一次 esbuild 批包，让并发跑的 structure/manifest/lines/assets/rules/terrain 直接命中缓存
  c.file();
  const preloadPure = selectedRules.includes('load') ? c.loadModules(c.workFiles().filter(isPureModule)) : undefined;
  const reports = new Map<RuleKind, CheckReport>();
  try {
    const entries = await Promise.all(
      selectedRules.map(async (ruleName): Promise<[RuleKind, CheckReport]> => {
        const report = new CheckReport();
        const ruleStart = performance.now();
        if (options.快 && ruleName === 'types') report.skipped.push('--fast：不跑 tsc、ruff、pyright、gradle');
        else if (options.skipTypesReason && ruleName === 'types') report.skipped.push(options.skipTypesReason);
        else if (options.快 && ruleName === 'terrain') report.skipped.push('--fast：不算段指纹、不查裁级');
        else if (options.快 && ruleName === 'tests') report.skipped.push('--fast：不跑 vitest、pytest');
        else if (options.skipTestsReason && ruleName === 'tests') report.skipped.push(options.skipTestsReason);
        else if (options.skipIdentsReason && ruleName === 'idents') report.skipped.push(options.skipIdentsReason);
        else if (options.skipDebugReason && ruleName === 'debug') report.skipped.push(options.skipDebugReason);
        else {
          try {
            await ruleTable[ruleName].跑(c, report);
          } catch (e) {
            report.错(`检查本身出错：${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
          }
        }
        report.elapsedMs = performance.now() - ruleStart;
        return [ruleName, report];
      }),
    );
    for (const [ruleName, report] of entries) reports.set(ruleName, report);
  } finally {
    await preloadPure?.catch(() => {});
    c.finalize();
  }
  return reports;
};

export const violationCount = (reports: Map<RuleKind, CheckReport>) => [...reports.values()].reduce((n, r) => n + r.violations.length, 0);
export const noticeCount = (reports: Map<RuleKind, CheckReport>) => [...reports.values()].reduce((n, r) => n + r.notices.length, 0);
