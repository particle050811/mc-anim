// 加载计划：照段的地形视图（<段目录>/地形视图.ts，engine/voxel/地形视图.ts）在 Node 里逐帧挑区段，记每个区段头一次用到的帧和用到的帧段，不开页面。两种用处：
// - 裁级（anim world trim）、暮色航线烘焙（bake-far）、check 的缺级：按正式参数、读完整包优先（本机只有裁过的就读裁过的，readVersions 的 完整优先），
//   存 <数据根>/cache/加载计划/<作品>/<段>.json，按计划指纹（段画面指纹去掉平台）认，旧了当场重算（一段几秒）（.agents/memory/取材/加载和裁级.md「裁级」）；
// - 渲染页照它备区段、放区段（用户 11-22 定，engine/voxel/页面计划.ts）：每个开页的入口照这一页的渲染参数、地形版本、试看、望远算一份（planForSegment），
//   存 <段>/<快照>.json，快照名是这几样和计划代码打包出来的字的哈希：内容寻址，各 worktree 共用数据根也不会互相盖掉。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PlanResult } from '../../engine/voxel/加载计划.ts';
import type { PlanPreset } from '../../engine/voxel/加载计划预设.ts';
import type { TeleConfig } from '../../engine/段/望远参数.ts';
import { terrainPlanEnv, terrainPlanFormat, terrainVersionEnv, type PlanEnv } from '../../engine/段/地形环境.ts';
import type { TerrainViewDecl } from '../../engine/voxel/地形视图.ts';
import { segFps, segFrameCount } from '../../engine/段/段定义.ts';
import { buildBundles, importBuilt } from '../源码/打包加载.ts';
import { codeRoot } from '../环境/路径.ts';
import { dataPath, terrainRoot } from '../环境/配置.ts';
import { workName, workRoot, listWorks, getSpecifiedWork, setSpecifiedWork } from '../环境/作品.ts';
import { loadAllSegments, type SegInfo } from '../清单/清单.ts';
import { stableJson } from '../指纹/指纹.ts';
import { readWorkAssetLock } from '../资产/资产锁.ts';
import { fullTableEnv, readVersions, terrainReadVersions, trialEnvName } from './地形注入.ts';
import { telescopeEnvName } from './望远.ts';
import { decodeFrameRanges, readTerrainUsage, type TerrainUsageRecord } from './地形用量.ts';
import { readTerrainTable } from '../世界/版本.ts';
import { segmentProducts } from './段产物.ts';
import { nodeDataSource } from '../世界/node数据源.ts';

export const viewFile = (s: SegInfo) => path.join(s.目录, '地形视图.ts');
export const planFile = (work: string, segKey: string) => dataPath('cache', '加载计划', work, `${segKey}.json`);
/** 计划文件的格式：改了记法就加一，旧的当旧了重算（页面也认，engine/段/地形环境.ts） */
export const planFormat = terrainPlanFormat;
/** sections：区段键 → 头一次用到的帧（体素世界和光体都算）；spans：体素世界用到的帧段 [起, 止, …]（闭区间）；bypass：光体读的帧段 */
export type PackPlan = { version: string; sections: Record<string, number>; spans: Record<string, number[]>; bypass: Record<string, number[]> };
export type SegPlan = { format: number; work: string; segment: string; planKey: string; frameCount: number; variant: PlanVariant; pack: Record<string, PackPlan> };

/**
 * 页面上挑区段跟着变的设置：级别（渲染级别.ts 的预览参数）、出图 fps（帧数、每帧的时刻）、--scale（细分门槛按输出像素算）、
 * 试看参数（原样，开了地形调试、视距这类会挑到别的区段）、望远（细一级，或开着真几何时的裁剪；默认的望远照原帧挑，用原帧的计划）
 */
export type PlanVariant = { level: string; fps: number; scale: number; trial?: string; tele?: TeleConfig };
/** 正式出片（4K 档 --scale 3）和 Studio（不放大截图，照 4K 算，渲染级别.ts 的 outputScale）都是这一组 */
export const defaultPlanVariant: PlanVariant = { level: '视频', fps: segFps, scale: 3 };

/** 声明了地形包的段都要有地形视图：没有就不知道它读哪些区段，裁包、查缺级都没法算 */
const requireView = (s: SegInfo) => {
  if (!fs.existsSync(viewFile(s))) throw new Error(`${workName()}/${s.key} 声明了地形包（段.ts 的 terrain），没有 地形视图.ts：照 .agents/memory/代码/新段.md「地形视图」写一份，画面读同一份`);
};

/** 计划指纹：段画面指纹去掉平台（Mac 和 Windows 算的一样）；段改了、引擎改了、地形包版本改了都会变 */
export const planKeys = async (allSegments: readonly SegInfo[], segments: readonly SegInfo[]) =>
  (await segmentProducts(allSegments, segments, '视频')).map((p) => crypto.createHash('sha256').update(stableJson({ ...p.pictureFingerprint.items, platform: undefined })).digest('hex'));

/** 段要读的地形包本机没有的（没 anim assets pull 的检出）：这样的段算不了计划 */
export const packsMissingLocally = (s: SegInfo) =>
  Object.entries(readVersions(terrainReadVersions(s.key, s.segment.terrain), '完整优先'))
    .filter(([pack, version]) => !fs.existsSync(path.join(terrainRoot(), pack, version)))
    .map(([pack]) => pack);

// 头两个 import 在视图求值前照这一页设好渲染设置和望远（加载计划预设.ts）
const planEntry = (segs: readonly SegInfo[]) =>
  [
    `import ${JSON.stringify(path.join(codeRoot(), 'engine/voxel/加载计划预设.ts'))};`,
    `import ${JSON.stringify(path.join(codeRoot(), 'engine/voxel/加载计划预设望远.ts'))};`,
    ...segs.map((s, i) => `export { default as v${i} } from ${JSON.stringify(viewFile(s))};`),
    `export { planSegment } from ${JSON.stringify(path.join(codeRoot(), 'engine/voxel/加载计划.ts'))};`,
  ].join('\n');
const bundleOptions = () => ({ codeRoot: codeRoot(), lock: readWorkAssetLock(workRoot()) });
/** 每段单独打出来的字：快照名照它算（段的视图、引擎里挑区段的代码、打进去的资产改了都会变） */
const plannerCodes = (segs: readonly SegInfo[]) => buildBundles(segs.map((s) => ({ contents: planEntry([s]), resolveDir: codeRoot() })), { ...bundleOptions(), keysOnly: true });

/** 试看参数、预设在打包代码求值和逐帧算的整段里都要在（试看.ts 求值时读、挑区段时也读），算完换回 shell 里的 */
const withVariant = async <T>(variant: PlanVariant, fn: () => Promise<T>): Promise<T> => {
  const g = globalThis as { __animPlanPreset?: PlanPreset };
  const prevTrial = process.env[trialEnvName];
  g.__animPlanPreset = { level: variant.level, ...(variant.tele ? { tele: variant.tele } : {}) };
  if (variant.trial) process.env[trialEnvName] = variant.trial;
  else delete process.env[trialEnvName];
  try {
    return await fn();
  } finally {
    delete g.__animPlanPreset;
    if (prevTrial === undefined) delete process.env[trialEnvName];
    else process.env[trialEnvName] = prevTrial;
  }
};

type PlannerModule = Record<string, TerrainViewDecl> & { planSegment: (typeof import('../../engine/voxel/加载计划.ts'))['planSegment'] };
/**
 * 同一组设置算这几段（同一部作品）：所有视图打进一个包，引擎模块只求值一次（分开打一段要多 3 秒）。
 * dirs：包名 → 读的版本目录；versionOf：计划里记的版本；planKey：认计划用的键；onError：给了的话哪一段算不了只报给它、接着算别的
 */
const computePlans = (segs: readonly SegInfo[], variant: PlanVariant, o: { dirs: (s: SegInfo) => Record<string, string>; versionOf: (s: SegInfo, pack: string) => string; planKey: (s: SegInfo) => string; selected?: readonly number[]; onError?: (s: SegInfo, e: Error) => void }): Promise<SegPlan[]> =>
  withVariant(variant, async () => {
    const [code] = await buildBundles([{ contents: planEntry(segs), resolveDir: codeRoot() }], bundleOptions());
    const m = (await importBuilt(code!)) as unknown as PlannerModule;
    const out: SegPlan[] = [];
    for (const [i, s] of segs.entries()) {
      const dirs = o.dirs(s);
      const dirOf = (pack: string) => {
        if (!dirs[pack]) throw new Error(`${s.key} 的地形视图读 ${pack}，段.ts 的 terrain 没声明`);
        return `terrain/${pack}/${dirs[pack]}`;
      };
      const frameCount = segFrameCount(s.segment, variant.fps);
      let r: PlanResult;
      try {
        r = await m.planSegment(m[`v${i}`]!, frameCount, variant.fps, nodeDataSource(), dirOf, variant.scale, o.selected);
      } catch (e) {
        if (!o.onError) throw e;
        o.onError(s, e as Error);
        continue;
      }
      const pack = Object.fromEntries(
        Object.keys(r.first)
          .sort()
          .map((p) => [p, { version: o.versionOf(s, p), sections: Object.fromEntries(Object.entries(r.first[p]!).sort(([x], [y]) => (x < y ? -1 : 1))), spans: r.spans[p] ?? {}, bypass: r.bypass[p] ?? {} }]),
      );
      out.push({ format: planFormat, work: workName(), segment: s.key, planKey: o.planKey(s), frameCount, variant, pack });
    }
    return out;
  });

/** 当场算这几段（同一部作品）的正式计划（裁级、check 用） */
export const planSegs = async (segs: readonly SegInfo[], keys: readonly string[] = segs.map(() => '')): Promise<SegPlan[]> => {
  if (!segs.length) return [];
  segs.forEach(requireView);
  const full = new Map(segs.map((s) => [s.key, terrainReadVersions(s.key, s.segment.terrain)]));
  return computePlans(segs, defaultPlanVariant, { dirs: (s) => readVersions(full.get(s.key)!, '完整优先'), versionOf: (s, p) => full.get(s.key)![p]!, planKey: (s) => keys[segs.indexOf(s)]! });
};

export const readPlan = (work: string, segKey: string): SegPlan | null => {
  const f = planFile(work, segKey);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as SegPlan) : null;
};

/** 这几段（当前作品）的计划：存着的指纹对得上就用，旧了、没有的当场算并存下；computed 是这次重算的段 */
export const freshPlans = async (allSegments: readonly SegInfo[], segs: readonly SegInfo[]): Promise<{ plans: SegPlan[]; computed: string[] }> => {
  segs.forEach(requireView);
  const keys = await planKeys(allSegments, segs);
  const saved = segs.map((s, i) => {
    const p = readPlan(workName(), s.key);
    return p && p.format === planFormat && p.planKey === keys[i] ? p : null;
  });
  const todo = segs.filter((_, i) => !saved[i]);
  const made = new Map((await planSegs(todo, todo.map((s) => keys[segs.indexOf(s)]!))).map((p) => [p.segment, p]));
  for (const p of made.values()) writePlan(p);
  return { plans: segs.map((s, i) => saved[i] ?? made.get(s.key)!), computed: [...made.keys()] };
};

/** 声明了这些包的段（所选作品里，按清单顺序） */
export const segsUsingPacks = (allSegments: readonly SegInfo[], packs: readonly string[]) => allSegments.filter((s) => s.segment.terrain.some((p) => packs.includes(p)));

/** 临时切到这部作品跑（anim cache gc 同样的做法），跑完切回去 */
export const inWork = async <T>(work: string, fn: () => Promise<T>): Promise<T> => {
  const prev = getSpecifiedWork();
  setSpecifiedWork(work);
  try {
    return await fn();
  } finally {
    setSpecifiedWork(prev);
  }
};

/** 各作品里声明了这个包的段的计划并起来：区段键 → 头一次用到它的（作品/段，帧） */
export const packPlan = async (pack: string, log: (s: string) => void = () => {}) => {
  const used = new Map<string, { work: string; segment: string; frame: number }>();
  let segCount = 0;
  for (const work of listWorks().keys()) {
    await inWork(work, async () => {
      const allSegments = await loadAllSegments();
      const segs = segsUsingPacks(allSegments, [pack]);
      if (!segs.length) return;
      segCount += segs.length;
      const { plans, computed } = await freshPlans(allSegments, segs);
      if (computed.length) log(`${work}：算了 ${computed.length} 段的加载计划（${computed.join('、')}）`);
      for (const p of plans) for (const [k, frame] of Object.entries(p.pack[pack]?.sections ?? {})) if (!used.has(k)) used.set(k, { work, segment: p.segment, frame });
    });
  }
  return { used, segCount };
};

const parentKey = (k: string) => {
  const [L, i, j] = k.split('|').map(Number) as [number, number, number];
  return `${L + 1}|${i >> 1}|${j >> 1}`;
};
const ancestry = (k: string, top: number) => {
  const out = [k];
  for (let x = k; Number(x.slice(0, x.indexOf('|'))) < top; ) out.push((x = parentKey(x)));
  return out;
};

/**
 * 和整段出片时页面记下的地形用量（渲/地形用量.ts）逐个区段比：地形视图和画面不是一份、改了一边忘了另一边，就对不上。返回不一样的说明，空 = 一样。
 * 普通包两边该一模一样。暮色航线包（登记了 policies / policyFrom 的）计划记世界的完整需求，页面记的是按包里有的级换过的（resolveSections 换成最近的祖先），
 * 所以只核：页面读的每块都是计划要的或它的祖先，计划要的每块页面都读了它或它的祖先。
 * 用量没有、或没记全段每一帧的（只出过几帧静帧），给 unknown：比不了，不算不一样
 */
export const compareWithUsage = (plan: SegPlan, usage: TerrainUsageRecord | null): { unknown: string } | { diffs: string[] } => {
  if (!usage) return { unknown: '没有地形用量（整段出片一次才有，<数据根>/run/地形用量/）' };
  const frames = new Set(decodeFrameRanges(usage.measuredFrames));
  const missingFrames = Array.from({ length: plan.frameCount }, (_, f) => f).filter((f) => !frames.has(f)).length;
  if (missingFrames) return { unknown: `地形用量只记了 ${plan.frameCount - missingFrames}/${plan.frameCount} 帧（整段出片一次才全）` };
  const table = readTerrainTable().pack;
  const out: string[] = [];
  const packs = new Set([...Object.keys(plan.pack), ...Object.entries(usage.pack).filter(([, u]) => u.sections.length).map(([p]) => p)]);
  for (const pack of packs) {
    const planned = plan.pack[pack], used = usage.pack[pack];
    if (planned && used && planned.version !== used.version) {
      out.push(`${plan.segment} ${pack}：版本 计划 ${planned.version}、出片 ${used.version}`);
      continue;
    }
    const P = new Set(Object.keys(planned?.sections ?? {})), U = new Set(used?.sections ?? []);
    const entry = table[pack];
    const resolved = !!entry && ('policies' in entry || 'policyFrom' in entry);
    let onlyUsage: string[], onlyPlan: string[];
    if (!resolved) {
      onlyUsage = [...U].filter((k) => !P.has(k));
      onlyPlan = [...P].filter((k) => !U.has(k));
    } else {
      const top = Math.max(0, ...[...P, ...U].map((k) => Number(k.slice(0, k.indexOf('|')))));
      const planAncestry = new Set([...P].flatMap((k) => ancestry(k, top)));
      onlyUsage = [...U].filter((k) => !planAncestry.has(k));
      onlyPlan = [...P].filter((k) => !ancestry(k, top).some((x) => U.has(x)));
    }
    if (onlyUsage.length || onlyPlan.length)
      out.push(`${plan.segment} ${pack}：计划 ${P.size}、出片 ${U.size}；出片读了计划没有的 ${onlyUsage.length}（${onlyUsage.slice(0, 4).join(' ')}）、计划有出片没读的 ${onlyPlan.length}（${onlyPlan.slice(0, 4).map((k) => `${k}@${planned!.sections[k]}`).join(' ')}）`);
  }
  return { diffs: out };
};

/** 用量是不是这一版段整段出片时记的（指纹对得上）：对得上才能拿来核计划，段改过了对不上是正常的 */
export const usageIsCurrent = async (allSegments: readonly SegInfo[], segs: readonly SegInfo[]) => {
  const products = await segmentProducts(allSegments, segs, '视频');
  return segs.map((s, i) => {
    const usage = readTerrainUsage(workName(), s.key);
    return { segment: s, usage, current: !!usage && usage.fingerprint === products[i]!.pictureFingerprint.fingerprint };
  });
};

export const writePlan = (plan: SegPlan) => {
  const f = planFile(plan.work, plan.segment);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(plan));
  return f;
};

// ---------- 渲染页的计划 ----------
const snapshotDir = (work: string, segKey: string) => dataPath('cache', '加载计划', work, segKey);
// 快照几天没人用就删（写新快照时顺手清）；页面开着时读的是开页前那一份，删的只是旧代码、旧参数的
const snapshotKeepMs = 3 * 24 * 3600 * 1000;
const pruneSnapshots = (dir: string) => {
  for (const f of fs.readdirSync(dir)) {
    const file = path.join(dir, f);
    if (Date.now() - fs.statSync(file).mtimeMs > snapshotKeepMs) fs.rmSync(file, { force: true });
  }
};

/** 一次出图涉及哪几组帧。每组约一秒，附近机位反复试拍共用快照。覆盖半段以上直接备整段。 */
export const planFrames = (frames: readonly number[], frameCount: number, fps: number): number[] | undefined => {
  if (!frames.length) return;
  const width = Math.max(1, Math.round(fps));
  const starts = new Set<number>();
  for (const f of frames) {
    if (!Number.isInteger(f) || f < 0 || f >= frameCount) throw new Error(`加载计划的帧 ${f} 超出 0～${frameCount - 1}`);
    starts.add(Math.floor(f / width) * width);
  }
  // 整段或长片不再为判定阈值展开一份重复帧表。末组可能不足一秒。
  const tail = frameCount % width;
  const size = starts.size * width - (tail && starts.has(frameCount - tail) ? width - tail : 0);
  if (size * 2 >= frameCount) return;
  return [...starts].sort((a, b) => a - b).flatMap((from) => wholeSegFrames(Math.min(width, frameCount - from), from));
};

/**
 * 这几段这一组设置的快照：有就用（摸一下 mtime 免得被清），没有的一起当场算、写好；返回各段相对 public 目录的路径。
 * 视图可能完全不引用段定义，改段长仍须重排加载区间。资产只按内容键入哈希，未命中才展开求值。
 */
const pageSnapshots = async (segs: readonly SegInfo[], variant: PlanVariant, dirsOf: (s: SegInfo) => Record<string, string>, onError?: (s: SegInfo, e: Error) => void, requested?: readonly number[]): Promise<(string | null)[]> => {
  const codes = await plannerCodes(segs);
  const ids = segs.map((s, i) => crypto.createHash('sha256').update(stableJson({ format: planFormat, work: workName(), segment: s.key, frameCount: segFrameCount(s.segment, variant.fps), code: codes[i], variant, dirs: dirsOf(s) })).digest('hex').slice(0, 16));
  const fileOf = (s: SegInfo, id: string) => path.join(snapshotDir(workName(), s.key), `${id}.json`);
  // 整段快照优先。只在单段渲染页未命中时按需计算，帧窗进键，Studio 和整段永远不会拿到局部计划。
  let selected: number[] | undefined;
  if (requested && segs.length === 1 && !fs.existsSync(fileOf(segs[0]!, ids[0]!))) {
    selected = planFrames(requested, segFrameCount(segs[0]!.segment, variant.fps), variant.fps);
    if (selected) ids[0] = crypto.createHash('sha256').update(stableJson([ids[0], frameSpans(selected)])).digest('hex').slice(0, 16);
  }
  const now = new Date();
  const todo = segs.filter((s, i) => {
    const file = fileOf(s, ids[i]!);
    if (!fs.existsSync(file)) return true;
    fs.utimesSync(file, now, now);
    return false;
  });
  if (todo.length) {
    const t0 = Date.now();
    const made = await computePlans(todo, variant, { dirs: dirsOf, versionOf: (s, p) => dirsOf(s)[p]!, planKey: (s) => ids[segs.indexOf(s)]!, selected, ...(onError ? { onError } : {}) });
    for (const plan of made) {
      const file = fileOf(segs.find((s) => s.key === plan.segment)!, plan.planKey);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      pruneSnapshots(path.dirname(file));
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(plan));
      fs.renameSync(tmp, file);
    }
    if (made.length) console.log(`加载计划：算了 ${made.map((p) => `${p.segment}（${selected ? selected.length + '/' : ''}${p.frameCount} 帧）`).join('、')}，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
  }
  return segs.map((s, i) => (fs.existsSync(fileOf(s, ids[i]!)) ? `loadPlan/${workName()}/${s.key}/${ids[i]}.json` : null));
};

/** 页面挑区段跟着变的设置：从要传给页面的渲染参数和环境变量里取（试看、望远都是环境变量），不另传一份免得两边不一样 */
export const planVariantOf = (params: { inputProps: { level: string; outputFps: number | null }; scale: number }, env: Record<string, string>): PlanVariant => {
  const trial = env[trialEnvName];
  const teleRaw = env[telescopeEnvName];
  const tele = teleRaw ? (JSON.parse(teleRaw) as TeleConfig) : undefined;
  // 默认的望远（不开细一级、没开真几何）照原帧挑区段，和原帧共用一份；真值只改着色器
  const trueGeometry = !!trial && (JSON.parse(trial) as Record<string, Record<string, unknown> | undefined>)['分级色调']?.['真几何'] === true;
  const teleSel = tele && (tele.fineLevel || trueGeometry) ? { left: tele.left, 上: tele.上, widthRatio: tele.widthRatio, fineLevel: !!tele.fineLevel } : undefined;
  return { level: params.inputProps.level, fps: params.inputProps.outputFps ?? segFps, scale: params.scale, ...(trial ? { trial: stableJson(JSON.parse(trial)) } : {}), ...(teleSel ? { tele: teleSel } : {}) };
};

/** 从 from 起连着的 n 帧 */
export const wholeSegFrames = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + i);
/** 帧号（按出的先后）→ 连着的并成闭区间 */
export const frameSpans = (frames: readonly number[]): [number, number][] => {
  const out: [number, number][] = [];
  for (const f of frames) {
    const last = out[out.length - 1];
    if (last && f === last[1] + 1) last[1] = f;
    else out.push([f, f]);
  }
  return out;
};

/**
 * 渲染页要并进 envVariables 的加载计划（页面计划.ts 读）：照这一页的渲染参数和环境（地形版本、试看、望远）算，frames 是这一页要出的帧（按出的先后）。
 * 段没有地形视图（不挂体素世界）的返回 {}；声明了地形包又没视图的报错
 */
export const planForSegment = (s: SegInfo, params: Parameters<typeof planVariantOf>[0], requested?: readonly number[]) => {
  // 一次出图内相同设置共用快照。每个页面仍单独设置帧窗，跨命令重新校验视图和资产。
  // 按页调用的帧必须在这一批里，误传不许复用缺段的局部快照。
  const allowed = requested?.length ? new Set(requested) : undefined;
  const snapshots = new Map<string, string>();
  return async (env: Record<string, string>, frames: readonly number[]): Promise<Record<string, string>> => {
    if (!fs.existsSync(viewFile(s))) {
      if (s.segment.terrain.length) requireView(s);
      return {};
    }
    if (allowed && frames.some((f) => !allowed.has(f))) throw new Error(`${s.key} 的页面帧超出本批加载计划`);
    const dirs = JSON.parse(env[terrainVersionEnv] ?? '{}') as Record<string, string>;
    const variant = planVariantOf(params, env);
    const key = stableJson({ variant, dirs });
    let rel = snapshots.get(key);
    if (!rel) {
      const [snapshot] = await pageSnapshots([s], variant, () => dirs, undefined, requested);
      if (!snapshot) throw new Error(`${s.key} 加载计划快照没有写入`);
      rel = snapshot;
      snapshots.set(key, rel);
    }
    // 页面按帧号从小到大出（renderFrames 排过序，renderMedia 本来就是）
    const planEnv: PlanEnv = { plans: { [s.key]: rel }, frames: frameSpans([...frames].sort((a, b) => a - b)) };
    return { [terrainPlanEnv]: JSON.stringify(planEnv) };
  };
};

/** 同上，已经有 envVariables 的：并上计划那一项 */
export const withPagePlan = async (s: SegInfo, env: Record<string, string>, params: Parameters<typeof planVariantOf>[0], frames: readonly number[]) => ({ ...env, ...(await planForSegment(s, params, frames)(env, frames)) });

/**
 * Studio（一个页面看全部段）：开之前照正式参数把当前作品各段的计划都备好（旧了的当场算），不知道看哪几帧（frames 不给，页面不放区段）。
 * 开着时改了段、引擎，计划对不上页面报错，要重开（Studio 不能自己在 Node 里重算）
 */
export const studioPlanEnv = async (allSegments: readonly SegInfo[]): Promise<Record<string, string>> => {
  const segs = allSegments.filter((s) => fs.existsSync(viewFile(s)) && !packsMissingLocally(s).length);
  const table = JSON.parse(fullTableEnv()[terrainVersionEnv]!) as Record<string, string>;
  const trial = process.env[trialEnvName];
  const variant: PlanVariant = { ...defaultPlanVariant, ...(trial ? { trial: stableJson(JSON.parse(trial)) } : {}) };
  // 哪一段算不了（包是旧格式、视图有错）只报一行，Studio 照开，看那一段时页面报没拿到计划
  const rels = await pageSnapshots(segs, variant, (s) => Object.fromEntries(s.segment.terrain.filter((p) => table[p]).map((p) => [p, table[p]!])), (s, e) => console.error(`!! ${s.key} 的加载计划算不了，Studio 里这段会报错：${e.message}`));
  const planEnv: PlanEnv = { plans: Object.fromEntries(segs.flatMap((s, i) => (rels[i] ? [[s.key, rels[i]]] : []))) };
  return { [terrainPlanEnv]: JSON.stringify(planEnv) };
};
