// anim world trim | plan：按全片的加载计划裁地形包（.agents/memory/取材/加载和裁级.md「裁级」）。
import fs from 'node:fs';
import path from 'node:path';
import { UsageError, parseArgs } from '../../cli/参数.ts';
import type { Command } from '../../cli/命令.ts';
import { loadAllSegments, selectSegs } from '../../清单/清单.ts';
import { readTerrainTable } from '../版本.ts';
import { importTrimmed, registerTrimmed, trimPack, trimTargets } from './裁剪.ts';
import { compareWithUsage, packPlan, planKeys, planSegs, usageIsCurrent, writePlan } from '../../渲/加载计划.ts';

type SubCommand = { usage: string; 跑: (args: string[], runRecord: Parameters<Command['跑']>[1]) => Promise<number | void> };

export const TRIM_COMMANDS: Record<string, SubCommand> = {
  trim: {
    usage: 'trim <包…> [--no-register] [--keep <留表.tsv>] | trim --import <裁过的包目录>（按全片的加载计划裁出地形包、登记；计划旧了的段当场算）',
    跑: async (args, runRecord) => {
      const p = parseArgs(args, { value: ['--keep', '--import'], toggles: ['--no-register'] });
      if (p.value['--import']) {
        if (p.位置.length || p.value['--keep']) throw new UsageError('trim --import 只要一个目录');
        await importTrimmed(path.resolve(p.value['--import']));
        return 0;
      }
      if (!p.位置.length) throw new UsageError('要给包名（assets/地形版本.json 里登记的）');
      if (p.value['--keep'] && p.位置.length !== 1) throw new UsageError('--keep 一次只裁一个包');
      const table = readTerrainTable().pack;
      for (const pack of p.位置) if (!table[pack]) throw new UsageError(`assets/地形版本.json 没登记包 ${pack}`);
      // 裁级是为了发布（pull 只下裁过的）和笔记本回传；可见性私有的包不进发布（分发/发布.ts），不裁
      for (const pack of p.位置) if (table[pack]!.visibility === '私有') throw new UsageError(`${pack} 可见性私有，不进发布，不用裁`);
      for (const pack of p.位置) {
        let used: string[];
        if (p.value['--keep']) {
          // 手给的留表（核对缺级报错用）：每行 L\ti\tj，照常补祖先和 L3 以上
          used = fs.readFileSync(path.resolve(p.value['--keep']), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t').join('|'));
          console.log(`${pack}：照 ${p.value['--keep']} 裁，不算计划`);
        } else {
          const c = await packPlan(pack, (s) => console.log(s));
          if (!c.segCount) throw new Error(`没有段声明地形包 ${pack}，不用裁`);
          used = [...c.used.keys()];
          console.log(`${pack}：${c.segCount} 段用到 ${c.used.size} 个区段`);
        }
        // 世界底包每套模拟起级各裁一版（同一份留表），普通包一版
        for (const { policy } of trimTargets(table[pack]!)) {
          const r = await trimPack(pack, used, console.log, policy);
          runRecord.artifacts.push(r.dir);
          const name = policy ? `${pack} 的 ${policy} 套` : pack;
          if (p.toggles.has('--no-register')) console.log(`没登记（--no-register）：${r.dir}`);
          else {
            const old = registerTrimmed(pack, r.record, policy);
            console.log(`登记进 assets/地形版本.json：${name} 裁过的包 ${r.record.version}${old && old !== r.record.version ? `（原来是 ${old}）` : ''}`);
          }
        }
      }
      return 0;
    },
  },
  plan: {
    usage: 'plan <段…> [--check]（照段的地形视图在 Node 里算加载计划：每个区段头一次用到的帧，存 <数据根>/cache/加载计划/；--check 和整段出片时记的地形用量逐个区段比，查地形视图和画面是不是一份）',
    跑: async (args) => {
      const p = parseArgs(args, { toggles: ['--check'] });
      if (!p.位置.length) throw new UsageError('要给段（选择器同 anim film）');
      const segs = (await selectSegs(p.位置)).filter((s) => s.segment.terrain.length);
      if (!segs.length) throw new UsageError('选中的段都没声明地形包');
      let bad = 0;
      const t0 = Date.now();
      const allSegments = await loadAllSegments();
      const plans = await planSegs(segs, await planKeys(allSegments, segs));
      console.log(`${segs.length} 段 ${Date.now() - t0} 毫秒`);
      const usages = p.toggles.has('--check') ? await usageIsCurrent(allSegments, segs) : [];
      for (const [i, plan] of plans.entries()) {
        writePlan(plan);
        const counts = Object.entries(plan.pack).map(([pack, r]) => `${pack} ${Object.keys(r.sections).length}`).join('、') || '没有区段';
        const u = usages[i];
        const r = u && compareWithUsage(plan, u.usage);
        const diffs = r && 'diffs' in r ? r.diffs : [];
        const verdict = !r ? '' : 'unknown' in r ? `，比不了：${r.unknown}` : `${diffs.length ? '，和出片的地形用量不一样' : '，和出片的地形用量一样'}${u.current ? '' : '（用量是段改动前整段出片时记的，镜头改过的话对不上是正常的）'}`;
        console.log(`${plan.segment}：${plan.frameCount} 帧，${counts}${verdict}`);
        for (const d of diffs) console.log(`  ${d}`);
        if (diffs.length) bad++;
      }
      return bad ? 1 : 0;
    },
  },
};
