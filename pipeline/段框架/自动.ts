// film、still、studio 开跑前自动跑 anim cues：段框架的段生成的 声音表.生成.ts、声音地址.生成.ts 和 段.ts 的 cue 对不上就重新生成（变了才写）。
// 为什么自动生成、不是报错让人去跑：这两份文件只由 段.ts、场时间线、资产锁、台词.toml 和字节算出来，人去跑也是同一条命令、同一个结果；
// 报错的话 studio 起不来、改一声就要多敲一条命令。写了哪份会打出来（进 Git，git diff 看得见），anim check 照样核对。
// 只看一眼认得出的段（段.ts 直接引 窗口段，或目录里已经有生成的声音表；anim new seg 建的段一开始就有空表），不执行老段，开跑前不慢。
// 必须在 清单/清单.ts 的 全部段 之前跑：声音表过期时 放() 直接抛错，全部段 连加载都过不去。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { codeRoot, relativeToCodeRoot } from '../环境/路径.ts';
import { workRoot } from '../环境/作品.ts';
import { dataRoot } from '../环境/配置.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { readLineTable } from '../合成/台词落点.ts';
import type { ManifestEntry } from '../../engine/段/清单条目.ts';
import type { SegmentDef } from '../../engine/段/段定义.ts';
import { freshExec, generateSeg, isFrameworkSegDir, type GenerateEnv } from './生成.ts';
import { cueChecks, prepareCueProbes } from './声音快检.ts';
import type { SegmentSnapshot } from '../清单/段快照.ts';
import { getAudioMeasure } from './音频数.ts';
import { sceneSoundLists } from './场声音清单.ts';

type WorkManifest = { manifest: readonly ManifestEntry[]; segDir: (segKey: string) => string };

export type AutoResult = { written: string[]; failed: Map<string, string>; snapshot?: SegmentSnapshot };

/** 所选作品里段框架的段逐个生成一遍（变了才写）；出错的不抛，记进 失败（段键 → 原因），由调用的命令决定要不要停 */
export const runCuesBeforeRender = async (o: { log?: (line: string) => void; still?: boolean } = {}): Promise<AutoResult> => {
  const log = o.log ?? ((x: string) => console.error(x));
  const root = codeRoot();
  const workDir = workRoot();
  const m = (await import(pathToFileURL(path.join(workDir, '清单.ts')).href)) as WorkManifest;
  const segDirOf = (segKey: string) => path.join(workDir, ...m.segDir(segKey).split('/'));
  const frameworkSegs = m.manifest.filter((t) => isFrameworkSegDir(segDirOf(t.key)));
  const autoResult: AutoResult = { written: [], failed: new Map() };
  if (!frameworkSegs.length) return autoResult;
  // 场的声音清单先更新：下面判断段的声音表过没过期，是按段.ts 引到的内容算的
  for (const x of await sceneSoundLists(workDir, root, true)) {
    if (x.error) for (const t of frameworkSegs) {
      if (fs.readFileSync(path.join(segDirOf(t.key), '段.ts'), 'utf8').includes(`/${x.scene}/`)) autoResult.failed.set(t.key, x.error);
    } else if (x.stale) {
      autoResult.written.push(relativeToCodeRoot(x.file));
      log(`✎ anim cues ${relativeToCodeRoot(x.file)}：和 声音.ts 对不上，重写了`);
    }
  }
  const assetLock = readWorkAssetLock(workDir);
  const lineTable = readLineTable(path.join(workDir, '台词.toml'));
  const filmSegments = m.manifest.filter((t) => t.章 !== '核对');
  // 首次生成时可能缺表，整批打包失败就交回原来逐段报错、补表的路径。
  let checks = await cueChecks(root, workDir, m.manifest.map((t) => segDirOf(t.key)), assetLock, lineTable).catch(() => undefined);
  const tasks = frameworkSegs.map((t) => {
    const i = filmSegments.findIndex((x) => x.key === t.key);
    const dir = segDirOf(t.key);
    const previous = i > 0 ? segDirOf(filmSegments[i - 1]!.key) : undefined;
    return { t, dir, previous, hit: checks?.hit(dir, previous) };
  });
  const misses = tasks.filter((task) => !task.hit).map((task) => task.dir);
  let probe = checks && await prepareCueProbes(root, misses, assetLock).catch(() => undefined);
  for (const { t, dir, previous, hit } of tasks) {
    if (checks && hit) continue;
    const prevSeg = async (): Promise<SegmentDef | undefined> => previous ? (await freshExec(path.join(previous, '段.ts'), root)).default as SegmentDef : undefined;
    const env: GenerateEnv = { assetLock, lineTable, getMeasure: (id) => getAudioMeasure(id, assetLock[id], dataRoot()), prevSeg };
    if (checks && probe) {
      const current = await probe.unchanged(dir, env).catch(() => {
        probe = undefined;
        return undefined;
      });
      if (current) {
        checks.remember(dir, previous, Object.keys(current.表.asset));
        continue;
      }
    }
    try {
      const r = await generateSeg(path.join(segDirOf(t.key), '段.ts'), root, env);
      if (!r.changed.length) checks?.remember(dir, previous, Object.keys(r.表.asset));
      if (r.changed.length) {
        // 快照是在生成之前取的，改写表以后不能拿这批快照给后续段背书。
        checks = undefined;
        const changedFiles = r.changed.map((f) => relativeToCodeRoot(path.join(segDirOf(t.key), f)));
        autoResult.written.push(...changedFiles);
        log(`✎ anim cues ${t.key}：段.ts 的 cue 和生成的文件对不上，重新生成了 ${r.changed.join('、')}`);
      }
    } catch (e) {
      // 可能在更新第一份表后才失败，不能把旧快照存进内容缓存。
      checks = undefined;
      autoResult.failed.set(t.key, (e as Error).message);
    }
  }
  checks?.save();
  if (o.still && checks && !autoResult.failed.size) autoResult.snapshot = checks.stillSnapshot();
  return autoResult;
};

/** film、still 用：所选的段里有 cues 生成失败的就停（声音会放错），别的段失败只提醒 */
export const checkSelectedSegCues = (r: AutoResult, selected: readonly { key: string }[], log: (line: string) => void = (x) => console.error(x)) => {
  const selectedKeys = new Set(selected.map((s) => s.key));
  const failed = [...r.failed].filter(([k]) => selectedKeys.has(k));
  for (const [k, x] of r.failed) if (!selectedKeys.has(k)) log(`!! ${k} 的 anim cues 没跑通（这次没选它，先不管）：${x}`);
  if (failed.length) throw new Error(`段框架的段生成声音表失败，声音会放错：${failed.map(([k, x]) => `${k}：${x}`).join('；')}`);
};
