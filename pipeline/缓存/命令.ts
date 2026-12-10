// anim cache gc [--apply] [--only <类>…] [--recent-days N] [--draft-hours N] [--draft-days N] [--run-record-days N] [--webpack-days N] [--webpack-max-gb N] [--list-days N] [--frame-check-days N] [--cut-piece-days N] [--delivery-keep N] [--verbose]：
// 缓存回收，默认只打印要删什么、能省多少。--work 只限定母版、旧母版、旧交付、逐帧校验、剪辑截、去重（按作品分的）；草稿、运行记录、webpack 缓存不分作品。规则见 回收.ts。
// 只看 stat 的几类每天第一次 anim still、anim preview new 时顺手回收（顺手.ts）。
// --apply 过渲染闸（拿着渲染锁算计划、删）：film 渲段写切片在闸里，不会和它同时；film 接片时只读切片不拿锁，靠「每段每级别最近一份」和近 2 小时的 .用过 留着它要的。只看不删不过闸。
import type { Command } from '../cli/命令.ts';
import { UsageError, parseArgs } from '../cli/参数.ts';
import { currentWork, getSpecifiedWork } from '../环境/作品.ts';
import { dataRoot } from '../环境/配置.ts';
import { passRenderGate } from '../闸/闸.ts';
import { savableBytes } from '../环境/去重.ts';
import { keepClassOrder, sizeText, Subtotal, type KeepReason } from './回收.ts';
import { referencedDraftHint } from '../环境/草稿.ts';
import { reclaimKinds, defaultDays, defaultDeliveryKeep, defaultWebpackMaxBytes, computeReclaimPlan, runReclaim, type ReclaimClass, type ReclaimPlan } from './计划.ts';

const parseDays = (v: string | undefined, defaultVal: number, optionName: string, unit = '天数') => {
  if (v === undefined) return defaultVal;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UsageError(`${optionName} 要是不小于 0 的${unit}`);
  return n;
};

const parseNonNegativeInt = (v: string | undefined, defaultVal: number, optionName: string) => {
  if (v === undefined) return defaultVal;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new UsageError(`${optionName} 要是不小于 0 的整数`);
  return n;
};

const reasonText = (reasons: readonly KeepReason[]) => [...new Set(reasons.map((x) => `${x.type}（${x.note}）`))].join('、');

const printSubtotal = (groupName: string, items: readonly { size: number; reason: readonly KeepReason[] }[], unit: string) => {
  const s = Subtotal(items);
  const parts = keepClassOrder.filter((c) => s.byReason[c]).map((c) => `${c} ${sizeText(s.byReason[c]!)}`);
  const unfreedNote = s.hardlinkUnfreed ? `；另有 ${sizeText(s.hardlinkUnfreed)} 的名字删了也不腾空间（硬链接还在别处）` : '';
  console.log(`${groupName.padEnd(8)} 删 ${s.deletedCount} ${unit} ${sizeText(s.deletedSize)}，留 ${s.keptCount} ${unit} ${sizeText(s.keptSize)}${parts.length ? `（${parts.join('、')}）` : ''}${unfreedNote}`);
  return s.deletedSize;
};

const printReport = (plan: ReclaimPlan, verbose: boolean) => {
  let total = 0;
  const masterFiles = plan.media;
  if (masterFiles.length) total += printSubtotal('母版', masterFiles, '个');
  const goneSegments = masterFiles.filter((f) => f.segmentGone);
  if (goneSegments.length) {
    const s = Subtotal(goneSegments);
    console.log(`         其中已删段（这个检出的清单里没有了，${new Set(goneSegments.map((f) => `${f.work}/${f.key}`)).size} 段）删 ${s.deletedCount} 个 ${sizeText(s.deletedSize)}，留 ${s.keptCount} 个 ${sizeText(s.keptSize)}`);
  }
  if (plan.legacyMedia.length) total += printSubtotal('旧母版', plan.legacyMedia, '个');
  if (plan.tempFiles.length) total += printSubtotal('残留', plan.tempFiles, '个');
  if (plan.打包.length) total += printSubtotal('系统打包', plan.打包, '个目录');
  if (plan.staging.length) total += printSubtotal('地形暂存', plan.staging, '个目录');
  if (plan.drafts.length) total += printSubtotal('草稿', plan.drafts, '个目录');
  // 只因为被预览引用才留的：列出来，提示给人看的片子该出到交付（见 环境/草稿.ts）
  for (const d of plan.drafts) if (d.referencedBy && d.reason.length === 1) console.log(`         ${referencedDraftHint({ name: d.name, by: d.referencedBy })}`);
  if (plan.runRecords.length) total += printSubtotal('运行记录', plan.runRecords, '份');
  if (plan.columnSegs.length) total += printSubtotal('列段', plan.columnSegs, '个');
  if (plan.sectionMeshes?.length) total += printSubtotal('区段网格', plan.sectionMeshes, '个');
  if (plan.release.length) total += printSubtotal('发布附件', plan.release, '个');
  if (plan.oldTerrain.length) total += printSubtotal('旧地形', plan.oldTerrain, '个版本');
  if (plan.deliveries.length) total += printSubtotal('旧交付', plan.deliveries, '个目录');
  if (plan.frameCheckImages.length) total += printSubtotal('逐帧校验', plan.frameCheckImages, '个目录');
  if (plan.cutPieces.length) {
    total += printSubtotal('剪辑截', plan.cutPieces, '个');
    const gone = plan.cutPieces.filter((f) => f.sliceGone);
    if (gone.length) console.log(`         其中源切片已经没了的 ${gone.length} 个 ${sizeText(gone.reduce((n, f) => n + f.size, 0))}（再也命中不了，不等天数）`);
  }
  for (const w of plan.webpack) {
    console.log(`webpack  ${w.root}（装的 Remotion ${w.currentVersion ?? '不知道'}）`);
    total += printSubtotal('', w.entryList, '个');
    const bloated = w.entryList.filter((e) => e.overLimit && !e.reason.length);
    if (bloated.length) {
      console.log(`         其中超过单目录上限的 ${bloated.length} 个 ${sizeText(bloated.reduce((n, e) => n + e.size, 0))}（webpack 累计了多代 .pack，删后下次打包重建）`);
    }
  }
  // 只因为交付留着的：哪几次交付占得多，用户可以决定删旧交付
  const onlyForDelivery = new Map<string, number>();
  const byInode = new Map<string, typeof plan.media>();
  for (const f of plan.media) byInode.set(f.inode, [...(byInode.get(f.inode) ?? []), f]);
  for (const group of byInode.values()) {
    const reasons = group.flatMap((f) => f.reason);
    if (!reasons.length || reasons.some((x) => x.type !== '交付')) continue;
    const dirs = new Set(reasons.map((x) => x.note));
    for (const d of dirs) onlyForDelivery.set(d, (onlyForDelivery.get(d) ?? 0) + group[0]!.size / dirs.size);
  }
  if (onlyForDelivery.size) {
    const bySize = [...onlyForDelivery].sort((a, b) => b[1] - a[1]);
    console.log(`         只因为交付 manifest 引用才留的约 ${sizeText(bySize.reduce((n, [, v]) => n + v, 0))}，占得多的：${bySize.slice(0, 5).map(([d, v]) => `${d} ${sizeText(v)}`).join('、')}`);
  }
  if (plan.dedupePlan && !plan.dedupePlan.canDedupe) console.log('去重     本平台不做（只在 Mac 的 APFS 上克隆）');
  else if (plan.dedupePlan) {
    const savedBytes = savableBytes(plan.dedupePlan.group);
    const groupCount = plan.dedupePlan.group.filter((g) => g.toClone.length).length;
    const t = plan.dedupePlan.sha;
    const hitNote = t.cacheHits + t.computed ? `（sha 缓存命中 ${t.cacheHits} 个 ${sizeText(t.hitBytes)}，现算 ${t.computed} 个 ${sizeText(t.computedBytes)}）` : '';
    console.log(`去重     留下的里内容相同的 ${groupCount} 组，克隆成共享块能再省 ${sizeText(savedBytes)}${hitNote}`);
    total += savedBytes;
  }
  for (const x of plan.reportOnly) console.log(`只报大小（不自动删）${x.位置} ${sizeText(x.size)}：${x.purpose}`);
  for (const x of plan.unknownGroups) console.log(`不认识（只报告不删）${x.位置}：${x.entryList.map((e) => `${e.name} ${sizeText(e.size)}`).join('、')}`);
  console.log(`\n合计能省约 ${sizeText(total)}（按文件大小算；已经是克隆的共享块删了不一定腾出空间）`);
  if (verbose) {
    const colReport = (sectionName: string, items: readonly { path: string; size: number; reason: readonly KeepReason[] }[]) => {
      for (const x of items) console.log(`  ${x.reason.length ? '留' : '删'} ${sectionName} ${x.path} ${sizeText(x.size)}${x.reason.length ? `  ${reasonText(x.reason)}` : ''}`);
    };
    console.log('\n明细：');
    colReport('母版', masterFiles);
    colReport('旧母版', plan.legacyMedia);
    colReport('残留', plan.tempFiles);
    colReport('系统打包', plan.打包);
    colReport('地形暂存', plan.staging);
    colReport('草稿', plan.drafts);
    colReport('运行记录', plan.runRecords);
    colReport('列段', plan.columnSegs);
    if (plan.sectionMeshes) colReport('区段网格', plan.sectionMeshes);
    colReport('剪辑截', plan.cutPieces);
    for (const w of plan.webpack) colReport('webpack', w.entryList);
    colReport('发布附件', plan.release);
    colReport('旧地形', plan.oldTerrain);
    colReport('旧交付', plan.deliveries);
    for (const g of plan.dedupePlan?.group ?? []) for (const p of g.toClone) console.log(`  克隆 ${p} ← ${g.源} ${sizeText(g.size)}`);
  }
};

export const cacheCommands: Record<string, Command> = {
  cache: {
    usage: `cache gc [--apply] [--only <类>[,<类>…]] [--recent-days ${defaultDays.recent}] [--draft-hours ${defaultDays.draftHours}] [--draft-days ${defaultDays.draftDays}] [--run-record-days ${defaultDays.runRecord}] [--webpack-days ${defaultDays.webpack}] [--webpack-max-gb ${defaultWebpackMaxBytes / 1e9}] [--list-days ${defaultDays.columnSeg}] [--frame-check-days ${defaultDays.frameCheck}] [--cut-piece-days ${defaultDays.cutPiece}] [--delivery-keep ${defaultDeliveryKeep}] [--verbose]（类：${reclaimKinds.join('、')}）`,
    note:
      '缓存回收，默认只打印要删什么、能省多少，--apply 才删。母版（切片 mp4、声音 wav）只删旧指纹的媒体文件（.指纹.json 留着），当前指纹不删；留还没有认可参考的认可那版、还没自足的交付引用的、每段每级别画面声音各最近一份（这个检出的清单里没有了的段不算这条）、近期渲的、近 2 小时用过的、别的还在的检出用过的；' +
      '旧母版是 11-06 退役的 CRF1 时代 .mkv、.x264.mkv（只删媒体文件，不碰 .指纹.json 和现行 mp4、wav）；' +
      '留下的内容相同的克隆成共享块（Mac，sha 按路径、大小、修改时间缓存在 cache/sha缓存.json）；草稿：按日期起名的（Agent 的中间稿）最新改动超过 --draft-hours 小时的删（和建草稿夹时顺手清的同一条），不按日期起名的（配音候选、合包暂存）超过 --draft-days 天的删，预览 .md 按路径引用的兜底留着（跟着引用它的预览夹留，归档以后再删；给人看的片子该出到交付）；运行记录（run/运行记录/）超过 --run-record-days 天的删，film、render 的出片记录留着（anim reuse 查旧切片是哪个提交渲的）；地形烘焙中断留下的暂存删；系统临时打包超过 24 小时且能确认无进程使用才删（归残留）；webpack 缓存旧 Remotion 版本的整个删、主检出每环境保底留最近 1 份（worktree 不保底）、超过天数没用的删、单目录超过 --webpack-max-gb GB 且非刚写过的删（0 不限）；列段缓存超过天数没读过的删；anim verify frames --save 留的基准图（run/逐帧校验/<作品>/<名>/<段键>/）超过天数没动的删、.tsv 留着（之后只能比 sha）；剪辑截（cache/剪辑截/<作品>/，anim film --cut 各截压好的小片）源切片已经没了的删，别的超过 --cut-piece-days 天没用过的删；发布附件（cache/发布/*.tar）各检出各作品的发布锁都不引用、又不是近期打的删（不看 --work）；旧地形（terrain/<包>/<版本>/）各检出 assets/地形版本.json 与各作品发布锁都不引用、且非近期改动的删，任一检出或锁读不出就整类留着（不看 --work）；旧交付（交付/<作品>/<目录>/，绝不碰 发布/）默认保留每部作品最新 N 份、含定稿、未自足、近期及异常目录；' +
      '音频数等只报大小，run/、cache/ 下不认识的只报告。--apply 过渲染闸。--work 只限定母版、旧母版、旧交付、逐帧校验、剪辑截、去重。草稿、运行记录、列段、webpack 每天第一次 anim still、anim preview new 时顺手回收（只 stat，不过闸，结果记在 run/logs/顺手回收.tsv）。',
    跑: async (args, runRecord) => {
      const p = parseArgs(args, { toggles: ['--apply', '--verbose'], value: ['--recent-days', '--draft-hours', '--draft-days', '--run-record-days', '--webpack-days', '--webpack-max-gb', '--list-days', '--frame-check-days', '--cut-piece-days', '--delivery-keep'], multiValue: ['--only'] });
      if (p.位置[0] !== 'gc' || p.位置.length !== 1) {
        const looksLikeKinds = p.位置.slice(1).some((x) => (reclaimKinds as readonly string[]).includes(x));
        throw new UsageError(looksLikeKinds ? '--only 的几类用逗号分开（--only 母版,草稿），或者重复写 --only' : '要 anim cache gc [--apply] …');
      }
      const onlyNames = (p.multiValue['--only'] ?? []).flatMap((x) => x.split(/[,，、]/)).filter(Boolean);
      const unknownKinds = onlyNames.filter((x) => !(reclaimKinds as readonly string[]).includes(x));
      if (unknownKinds.length) throw new UsageError(`--only 不认识 ${unknownKinds.join('、')}（有：${reclaimKinds.join('、')}）`);
      const o = {
        work: getSpecifiedWork() ? [currentWork().name] : [],
        type: new Set<ReclaimClass>(onlyNames.length ? (onlyNames as ReclaimClass[]) : reclaimKinds),
        recentDays: parseDays(p.value['--recent-days'], defaultDays.recent, '--recent-days'),
        draftHours: parseDays(p.value['--draft-hours'], defaultDays.draftHours, '--draft-hours', '小时数'),
        draftDays: parseDays(p.value['--draft-days'], defaultDays.draftDays, '--draft-days'),
        runRecordDays: parseDays(p.value['--run-record-days'], defaultDays.runRecord, '--run-record-days'),
        webpackDays: parseDays(p.value['--webpack-days'], defaultDays.webpack, '--webpack-days'),
        webpackMaxBytes: parseDays(p.value['--webpack-max-gb'], defaultWebpackMaxBytes / 1e9, '--webpack-max-gb', 'GB 数') * 1e9,
        columnSegDays: parseDays(p.value['--list-days'], defaultDays.columnSeg, '--list-days'),
        frameCheckDays: parseDays(p.value['--frame-check-days'], defaultDays.frameCheck, '--frame-check-days'),
        cutPieceDays: parseDays(p.value['--cut-piece-days'], defaultDays.cutPiece, '--cut-piece-days'),
        deliveryKeep: parseNonNegativeInt(p.value['--delivery-keep'], defaultDeliveryKeep, '--delivery-keep'),
        now: Date.now(),
      };
      const execute = p.toggles.has('--apply');
      console.log(`anim cache gc（${execute ? '执行' : '只看不删，加 --apply 才删'}）数据根 ${dataRoot()}${o.work.length ? `，作品 ${o.work.join('、')}` : '，全部作品'}`);
      const calc = async () => {
        const plan = await computeReclaimPlan(o, (s) => console.log(`.. ${s}`));
        for (const w of plan.warnings) runRecord.log('警告', w);
        printReport(plan, p.toggles.has('--verbose'));
        return plan;
      };
      if (!execute) {
        await calc();
        return 0;
      }
      const r = await passRenderGate(async () => runReclaim(await calc(), o),undefined,{}, {kind:'cache gc',noRender:true});
      console.log(`\n删了 ${r.deletedCount} 项 ${sizeText(r.deletedSize)}${r.cloneCount ? `，克隆 ${r.cloneCount} 个省 ${sizeText(r.cloneSavedBytes)}` : ''}${r.skipped.length ? `，跳过 ${r.skipped.length} 项（刚改过）` : ''}`);
      for (const x of r.skipped) runRecord.log('信息', `跳过 ${x}`);
      for (const x of r.failed) runRecord.log('错误', x);
      return r.failed.length ? 1 : 0;
    },
  },
};
