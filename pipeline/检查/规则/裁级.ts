// terrain：裁过的地形包够不够全片用（.agents/memory/取材/加载和裁级.md「裁级」）。用加载计划（渲/加载计划.ts，按段指纹认，旧了当场在 Node 里算，一段几秒）：
// - 计划用到的区段裁过的包里没有：违规，列段、头一次用到的帧、区段和重裁命令（不重裁，出片那一帧会报「缺级」；世界底包也用 trim 重裁，完整包里也没有的才要 bake-far）；
// - 声明了地形包的段没有地形视图：违规（算不了计划）；要读的包本机没有：提示；
// - 裁过的包不是从现登记的完整包裁的：违规，重裁。
// - 作品覆盖层（policyFrom）各套的包.json 记的底包版本不是登记的底包同一套：违规（页面报「不配套」），重烘覆盖层。只查本机有的版本。
// 要算段指纹，--fast 跳过。
import fs from 'node:fs';
import { terrainPolicies } from '../../世界/版本.ts';
import path from 'node:path';
import { codeRoot } from '../../环境/路径.ts';
import { dataPath } from '../../环境/配置.ts';
import { loadAllSegments, type SegInfo } from '../../清单/清单.ts';
import { freshPlans, inWork, packsMissingLocally, segsUsingPacks } from '../../渲/加载计划.ts';
import { readContent } from '../../源码/内容.ts';
import type { CheckContext, CheckReport } from '../../源码/上下文.ts';

type Entry = { version: string; trimmed?: { version: string; from: string }; policyFrom?: string; policies?: Record<string, Entry> };
const tablePath = 'assets/地形版本.json';

/** 优先复用 CheckContext 已批打包载入的清单与各段定义，省掉 loadAllSegments 逐文件 tsx 动态 import 的几秒开销 */
const loadSegmentsFast = async (c: CheckContext): Promise<SegInfo[]> => {
  const manifestRes = await c.loadModule(c.workPath('清单.ts'));
  const content = await readContent(c);
  const segNameFn = manifestRes.modules?.segmentName;
  const segCodeFn = manifestRes.modules?.segmentCode;
  if ('segments' in content && typeof segNameFn === 'function' && typeof segCodeFn === 'function' && content.segments.every((s) => s.definition)) {
    return content.segments.map((s) => {
      const absDir = c.absPath(s.目录);
      return {
        key: s.key,
        章: s.章,
        ...(s.集 !== undefined ? { 集: s.集 } : {}),
        serial: (segCodeFn as (k: string) => string | null)(s.key),
        segmentName: (segNameFn as (t: typeof s) => string)(s),
        目录: absDir,
        画面: path.join(absDir, '画面.tsx'),
        segmentFile: c.absPath(s.segmentFile),
        segment: s.definition!,
      };
    });
  }
  return loadAllSegments();
};

export const checkTerrainTrim = async (c: CheckContext, report: CheckReport) => {
  const table = ((c.readJson(tablePath) ?? {}) as { pack?: Record<string, Entry> }).pack ?? {};
  for (const [pack, v] of Object.entries(table)) {
    const base = v.policyFrom ? table[v.policyFrom] : undefined;
    if (!base) continue;
    for (const [policy, own] of [['outside', v] as const, ...Object.entries(v.policies ?? {})]) {
      const baseVersion = (policy === 'outside' ? base : base.policies?.[policy])?.version;
      const f = path.join(c.dataRoot ?? dataPath(), 'terrain', pack, own.version, '包.json');
      if (!fs.existsSync(f)) continue;
      const from = (JSON.parse(fs.readFileSync(f, 'utf8')) as { overlay?: { from?: string } }).overlay?.from;
      if (from !== baseVersion) report.错(`${pack} 的 ${policy} 套 ${own.version} 是按底包 ${v.policyFrom}@${from} 烘的，登记的底包这一套是 ${baseVersion}：anim world bake-overlay ${v.policyFrom} --simulate-from ${policy}`, tablePath);
    }
  }
  const trimmed = Object.entries(terrainPolicies(table)).filter(([, v]) => v.trimmed);
  if (!trimmed.length) return;
  // 计划和段指纹都按本仓库算（测试的夹具仓库没有这些）
  if (c.root !== fs.realpathSync(codeRoot())) {
    report.skipped.push('不是本仓库，不查裁级缺不缺');
    return;
  }
  for (const [pack, v] of trimmed) if (v.trimmed!.from !== v.version) report.错(`${pack} 裁过的包 ${v.trimmed!.version} 是从 ${v.trimmed!.from} 裁的，登记的完整包已经是 ${v.version}：anim world trim ${pack}`, tablePath);
  const keepOf = new Map<string, Set<string> | null>();
  const keepSet = (pack: string, version: string) => {
    if (!keepOf.has(pack)) {
      const f = path.join(c.dataRoot ?? dataPath(), 'terrain', pack, version, '留表.tsv');
      keepOf.set(pack, fs.existsSync(f) ? new Set(fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t').join('|'))) : null);
    }
    return keepOf.get(pack)!;
  };
  await inWork(c.workName, async () => {
    const allSegments = await loadSegmentsFast(c);
    const declared = segsUsingPacks(allSegments, trimmed.map(([p]) => p));
    if (!declared.length) return;
    // 没拉地形包的检出（刚 clone）算不了计划，只提示，不算违规
    const absent = declared.map((s) => ({ s, packs: packsMissingLocally(s) })).filter((x) => x.packs.length);
    if (absent.length) report.notice(`${absent.length} 段要读的地形包不在本机（${[...new Set(absent.flatMap((x) => x.packs))].join('、')}），查不了裁级缺不缺：anim assets pull`);
    const segs = declared.filter((s) => !absent.some((x) => x.s === s));
    if (!segs.length) return;
    let plans;
    try {
      plans = (await freshPlans(allSegments, segs)).plans;
    } catch (e) {
      report.错(`加载计划算不出来：${(e as Error).message.split('\n')[0]}`);
      return;
    }
    for (const plan of plans) {
      const seg = segs.find((s) => s.key === plan.segment)!;
      for (const [pack, v] of trimmed) {
        const used = plan.pack[pack]?.sections;
        if (!used) continue;
        const keep = keepSet(pack, v.trimmed!.version);
        if (!keep) {
          report.notice(`裁过的包 ${pack}/${v.trimmed!.version} 不在本机，查不了 ${plan.segment} 缺不缺：anim assets pull`);
          continue;
        }
        const missing = Object.entries(used).filter(([k]) => !keep.has(k)).sort((a, b) => a[1] - b[1]);
        if (missing.length)
          report.错(`${plan.segment} 用到的 ${missing.length} 个区段裁过的包 ${pack}/${v.trimmed!.version} 里没有（需要重新规划，不能把缺级回退当成已覆盖）：${missing.slice(0, 5).map(([k, f]) => `${k}（第 ${f} 帧）`).join('、')}${missing.length > 5 ? ' …' : ''}；重裁 anim world trim ${pack}${'policies' in (table[pack] ?? {}) ? '（完整包里也没有的区段要 world bake-far 重烘）' : ''}`, seg.segmentFile);
      }
    }
    report.infoLines.push(`加载计划：${trimmed.map(([p]) => p).join('、')} 裁过；${segs.length} 段用到，计划都核过留表`);
  });
};
