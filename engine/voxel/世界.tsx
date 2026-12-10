// 体素世界：整片地形，看得到的地方全是 MC 里真实的方块，照 Voxy 的结构做：近处一格一格，远处 2、4、8… 格合一格，一直到雾的尽头。
// 视频级和关键帧级是同一套，只差参数（lib/渲染级别.ts：换细一级的像素、最远距离、超采样）。分层，每层单独一个文件：
//   lib/真实方块表.ts、lib/真实方块图集.ts  方块 id → jar 里的真实模型、贴图、染色
//   lib/体素/区段.ts    切区段、每帧按画面大小挑哪几块用哪一级（纯函数）
//   lib/体素/生成.ts    一个区段的方块：体素值 + 染色的色板和每格的色板号（纯函数，粗格子照 Voxy Mipper 合并）
//   lib/体素/导入地形.ts  存档导入的地形：区段从烘焙好的区段包里取（体素来源.区段、预取），不走 生成.ts
//   lib/体素/网格.ts    方块 → 几何（纯函数：面剔除、贪心合并、按朝向分组）
//   lib/体素/材质.ts    three 的材质（原版贴图图集、镂空、染色）和只进阴影图的投影网格
//   lib/体素/网格池.ts  几个 Web Worker 并行跑 网格.ts
//   lib/体素/批绘制.ts  一类材质一个代理物体，这一类的区段由它一次画完（水类还是逐网格）
//   这里：每帧挑区段、交给网格池建网格并缓存（每块每级一次，跨帧复用；建好的区段网格另按世界键跨 WebGL 上下文留着，见 `kept`）、挑画哪几组朝向、交给代理物体画。
// 投影（给了 `shadowLightDir` 时，暮色主光的地形软投影，见 lib/级联阴影.ts）：方块另有一个只进阴影图的代理物体，只画背光面，
// 挑区段时视野往背着光的方向多留 300 米：画面外、光源那边的块（树、山）也会把影子投进画面。
import { useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useRef, useState } from 'react';
import { cancelRender, continueRender, delayRender, getRemotionEnvironment, Internals, useVideoConfig } from 'remotion';
import { useFrameRate, useSecLeft, useSecSinceStart } from '../段/时间.tsx';
import * as THREE from 'three';
import type { V3 } from '../model/parts.tsx';
import { pickDirs, faceGroupMesh, releaseVoxelMeshes, voxelMaterial, type VoxelMesh, type MaterialClass } from './材质.ts';
import { buildBatchItem, releaseBatchItems, clearBatchState, ClassBatch, shadowMaterial, plantClearMax, type BatchItem } from './批绘制.ts';
import { clearBufferPool } from './容器池.ts';
import { useTerrainDebug, TerrainMarkers } from './调试.tsx';
import { posScale, crossGroup, visibleDirs, buildSeamMesh, type EdgeStrip, type SectionMesh } from './网格.ts';
import { buildMeshInPool, buildSeamInPool, promoteMeshJob } from './网格池.ts';
import { fetchCachedSections, saveCachedSection, sectionMeshCacheEnabled } from './区段网格缓存.ts';
import { outputScale } from '../core/渲染级别.ts';
import { scenePending } from '../core/首帧挂起.ts';
import { sectionKey, sectionBounds, type SectionId } from './区段.ts';
import type { VoxelGrid, VoxelSource } from './生成.ts';
import { prepareSelection, routeTrial, statCamera, ownFrustumTest, baselineMaxCellPixels, type RouteState, type Route, type Lookahead } from './选区段.ts';
import { doneOnPage, loadedPlan, nextPageFrames, outsidePlan, plannedSections, type PagePlan } from './页面计划.ts';
import { coarsenessStats, switchStats, type FramePick } from './航线定级统计.ts';

// 缓存的总面数上限：超过就丢最久没用的区段（Remotion 每个并发标签页各有一份）。
// 下面两个上限都至少放大到装得下这一帧要画的面（`frameSlack` 倍）：有页面加载计划时精确驱逐不再用到的区段，不需要留过多盲余量。
// 按设备调参参考：默认 450 万面、余量 1.1×（16～24 GB 内存/统一显存均衡）；32 GB+ 大内存且频繁往返切镜（无加载计划交互预览）可放大到 600 万面、余量 1.25× 减少回看重传。
const maxCachedFaces = 4_500_000;
const frameSlack = { cache: 1.1, kept: 1.1 };
const materialClasses: MaterialClass[] = ['实心', '镂空', '实心树叶', '水', '花草', '半透明'];

// 区段网格（CPU 这边的数组）按世界键跨渲染器留着：拼段的下一截是新的 Canvas、新的 WebGL 上下文，前一截建过的区段不用再取、再换体素块、再建网格，只重新上传。
// 显存里那份归各上下文（faceGroupMesh 传完不留 CPU 数组），这里留的就是这批数组。总面数有上限（每面 88 字节），超了丢最久没画的。
// 上限要装得下一整帧（飞越边城一帧约 560 万面），装不下的话切截时只有一部分接得上。
// edges：四条边列，seams[d]：朝 d 的拼缝（网格.ts 文件头；同一个世界里邻段不变，拼缝也不变，跟着本段留）
type Kept = { mesh: SectionMesh | null; V: Pick<VoxelGrid, 'origin' | 'cell' | 'nz'> | null; edges: EdgeStrip[] | null; seams?: (SectionMesh | undefined)[]; used: number };
const kept = new Map<string, Kept>();
// 按设备调参参考：每面约 88 字节，500 万面 ≈ 440 MB CPU 内存；32 GB+ 内存且多段拼段复用量大时可调回 700 万面，≤ 16 GB 可降至 350 万面。
const maxKeptFaces = 5_000_000;
let keptFaces = 0;
let keptClock = 0;
const keptKey = (worldKey: string, section: SectionId) => `${worldKey}|${sectionKey(section)}`;
// 空区段也占一条记录（几百字节，按 4 面算），免得只进不出
const keptCost = (rec: Kept) => (rec.mesh?.faceCount ?? 0) + (rec.seams?.reduce((n, m) => n + (m?.faceCount ?? 0), 0) ?? 0) + 4;
const keep = (k: string, rec: Kept) => {
  const old = kept.get(k);
  if (old) return old;
  kept.set(k, rec);
  keptFaces += keptCost(rec);
  return rec;
};
const dropKept = (k: string, rec: Kept) => {
  kept.delete(k);
  keptFaces -= keptCost(rec);
  // 缓存里的 Entry 还指着这条记录（记最近画过用）：数组不放掉就一直被它钉着，一帧画 1900 万面时 CPU 这边多留一千多兆，上限等于没管住
  rec.mesh = null;
  rec.V = null;
  rec.edges = null;
  rec.seams = undefined;
};
const keepSeam = (rec: Kept, side: number, mesh: SectionMesh) => {
  if (!rec.V || rec.seams?.[side]) return;
  (rec.seams ??= [])[side] = mesh;
  keptFaces += mesh.faceCount;
};
const trimKept = (limit: number, minKeep = 0) => {
  if (keptFaces <= limit) return;
  const target = Math.max(minKeep, limit * 0.85);
  for (const [k, rec] of [...kept.entries()].sort((a, b) => a[1].used - b[1].used)) {
    if (keptFaces <= target) break;
    dropKept(k, rec);
  }
};

// items：水以外各类的面（交给代理物体画），类号是 materialClasses 里的下标；casters：其中投影的（花草不投影），再加只进阴影图的挡光面（网格.ts 文件头）；
// shadowOnly：挡光面那一项（不在 items 里，释放时另放）；water、translucent：水、半透明的网格（逐网格画，和别的半透明物体按远近排）
// edges：本段的四条边列（记录被挤掉时也还在，拼缝要用）；seams[d]：朝 d 的拼缝（undefined = 还没有，null = 建了是空的）
type Draws = { items: [number, BatchItem][]; casters: BatchItem[]; shadowOnly: BatchItem | null; water: VoxelMesh | null; translucent: VoxelMesh | null; plants: BatchItem | null };
type Entry = Draws & { box: number[]; V: Pick<VoxelGrid, 'origin' | 'cell'> | null; faceCount: number; used: number; kept: Kept; edges: EdgeStrip[] | null; seams: (Draws | null | undefined)[] };
// batches：各类的代理物体（下标同 materialClasses，水那一格空着）；shadowBatch：只进阴影图的
// aheadFrom：照计划往后备过的是哪一帧放行以后；routeStatsFrame：航线定级统计打过日志的帧
type World = { route?: RouteState; routeStatsFrame?: number; routeScanned?: boolean; aheadFrom?: number; cache: Map<string, Entry>; group: THREE.Group; clock: number; faceCount: number; batches: (ClassBatch | null)[]; shadowBatch: ClassBatch };
// 按渲染器分：three 网格的顶点在显存里，属于这个 WebGL 上下文（容器池.ts），换了上下文（拼段的下一截是新的 Canvas）要重建（区段网格还在 `kept` 里就从那里拿）
const worlds = new WeakMap<THREE.WebGLRenderer, Map<string, World>>();
// 还在后台建区段、这一帧画不全的体素世界：屏幕AO 与大气/云看到不空就跳过这一次无效早绘（截图前体素建齐后由体素世界统一重画），省掉首帧多遍半截绘制
export const voxelsPending = scenePending;

// 区段直接用包里解出来的（没有这一块就是空的，见 体素来源.区段）
const emptyEntry = (rec: Kept): Entry => ({ items: [], casters: [], shadowOnly: null, water: null, translucent: null, plants: null, box: [], V: null, faceCount: 0, used: 0, kept: rec, edges: null, seams: [] });
// 树叶：第 0 级照游戏「高品质」镂空，粗级照 Voxy 画成实心（区段出网格 的第二个参数 q.L >= 1）
const meshToEntry = (ctx: WebGL2RenderingContext, sectionMesh: SectionMesh, voxels: Pick<VoxelGrid, 'origin' | 'cell' | 'nz'>, section: SectionId, rec: Kept, edges: EdgeStrip[] | null): Entry => {
  const [x0, y0, sizeM] = sectionBounds(section);
  const box = [x0, y0, voxels.origin[2], x0 + sizeM, y0 + sizeM, voxels.origin[2] + voxels.nz * voxels.cell];
  return { ...meshDraws(ctx, sectionMesh, voxels, box), box, V: voxels, faceCount: sectionMesh.faceCount, used: 0, kept: rec, edges, seams: [] };
};
const meshDraws = (ctx: WebGL2RenderingContext, sectionMesh: SectionMesh, voxels: Pick<VoxelGrid, 'origin' | 'cell'>, box: number[]): Draws => {
  const items: [number, BatchItem][] = [];
  const casters: BatchItem[] = [];
  let water: VoxelMesh | null = null;
  let translucent: VoxelMesh | null = null;
  let plants: BatchItem | null = null;
  materialClasses.forEach((materialClass, classNo) => {
    const faces = sectionMesh[materialClass];
    if (!faces.n) return;
    if (materialClass === '水') {
      water = faceGroupMesh(ctx, faces, materialClass, voxels.origin, voxels.cell, box);
      return;
    }
    // 半透明不投影（游戏里冰、玻璃、力场的影子不是一整块）
    if (materialClass === '半透明') {
      translucent = faceGroupMesh(ctx, faces, materialClass, voxels.origin, voxels.cell, box);
      return;
    }
    const item = buildBatchItem(ctx, faces, materialClass === '花草', voxels.origin, posScale / voxels.cell, box, materialClass === '实心' ? sectionMesh.game : undefined);
    items.push([classNo, item]);
    if (materialClass === '花草') plants = item;
    else casters.push(item);
  });
  const shadowOnly = sectionMesh.shadowPlanes.n ? buildBatchItem(ctx, sectionMesh.shadowPlanes, false, voxels.origin, posScale / voxels.cell, box) : null;
  if (shadowOnly) casters.push(shadowOnly);
  return { items, casters, shadowOnly, water, translucent, plants };
};
const releaseDraws = (ctx: WebGL2RenderingContext, d: Draws) => {
  releaseBatchItems(ctx, [...d.items.map((x) => x[1]), ...(d.shadowOnly ? [d.shadowOnly] : [])]);
  if (d.water) releaseVoxelMeshes(ctx, [d.water]);
  if (d.translucent) releaseVoxelMeshes(ctx, [d.translucent]);
};
const releaseEntry = (ctx: WebGL2RenderingContext, entry: Entry) => {
  releaseDraws(ctx, entry);
  for (const seam of entry.seams) if (seam) releaseDraws(ctx, seam);
};
// 拼缝挂到本段上（面数记进本段，放掉时一起减）
const attachSeam = (ctx: WebGL2RenderingContext, world: World, entry: Entry, side: number, mesh: SectionMesh) => {
  entry.seams[side] = mesh.faceCount && entry.V ? meshDraws(ctx, mesh, entry.V, entry.box) : null;
  entry.faceCount += mesh.faceCount;
  world.faceCount += mesh.faceCount;
};
const sideStep = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const seamDummyV = { origin: [0, 0, 0] as [number, number, number], cell: 1, nz: 0 };
const seamCacheKey = (source: VoxelSource, q: SectionId, side: number): string | null => {
  if (!source.meshCacheKey) return null;
  const [di, dj] = sideStep[side]!;
  return `seam|${source.meshCacheKey(q)}|${side}|${source.meshCacheKey({ L: q.L, i: q.i + di, j: q.j + dj })}`;
};
const saveCachedSeam = (cacheKey: string | null, mesh: SectionMesh) => {
  if (cacheKey && sectionMeshCacheEnabled()) {
    saveCachedSection(cacheKey, { V: seamDummyV, mesh, edges: null });
  }
};
type SeamTask = { entry: Entry; side: number; a: EdgeStrip; b: EdgeStrip; solidLeaves: boolean; cacheKey: string | null };
/** 批量解决一批拼缝：优先一次 batch-get 命中本机磁盘缓存（全中时不拉起任何网格工人），未命中少量同步建、大量走网格池并异步落盘 */
const resolveSeamTasks = async (tasks: SeamTask[]) => {
  if (!tasks.length) return;
  let misses = tasks;
  if (sectionMeshCacheEnabled()) {
    const keyedIdx: number[] = [];
    const keys: string[] = [];
    for (let i = 0; i < tasks.length; i++) {
      const ck = tasks[i]!.cacheKey;
      if (ck) {
        keyedIdx.push(i);
        keys.push(ck);
      }
    }
    if (keys.length) {
      const hits = await fetchCachedSections(keys);
      const hitSet = new Set<number>();
      for (let i = 0; i < keyedIdx.length; i++) {
        const hit = hits.get(keys[i]!);
        if (hit?.mesh) {
          const idx = keyedIdx[i]!;
          const t = tasks[idx]!;
          keepSeam(t.entry.kept, t.side, hit.mesh);
          hitSet.add(idx);
        }
      }
      if (hitSet.size) misses = tasks.filter((_, i) => !hitSet.has(i));
    }
  }
  if (!misses.length) return;
  if (misses.length <= 4) {
    for (const t of misses) {
      const mesh = buildSeamMesh(t.a, t.b, t.side, t.solidLeaves);
      keepSeam(t.entry.kept, t.side, mesh);
      saveCachedSeam(t.cacheKey, mesh);
    }
    return;
  }
  let cursor = 0;
  const seamWorkers = Math.min(16, misses.length);
  await Promise.all(
    Array.from({ length: seamWorkers }, async () => {
      while (cursor < misses.length) {
        const t = misses[cursor++]!;
        const mesh = await buildSeamInPool(t.a, t.b, t.side, t.solidLeaves, true);
        keepSeam(t.entry.kept, t.side, mesh);
        saveCachedSeam(t.cacheKey, mesh);
      }
    }),
  );
};

// ---------- 照加载计划备区段（用户 11-22 定：照 Node 里提前算好的计划，不再按前几帧外推、按航线往后猜）----------
// 一帧画完放行截图后，显卡还在画、Node 在等截图的两三百毫秒里页面主线程空着；镜头在动时下一帧又要等新进视野的区段取、解、建网格（飞越俯冲、穿塔加速一帧 100～500 ms）。
// 所以放行后照计划（页面计划.ts）把这一页往后 1～`aheadFrames` 帧要新用的区段先取、先建好网格放进 `kept`，跨切也照备（计划是整段逐帧的）。
// 只动 `kept`（CPU 这边的数组）：不进 `cache`、不传显存、不挂场景。每帧照旧自己挑区段、按挑的先后建，要的在 `kept` 里就直接用，
// 所以画出来的只取决于这一帧自己，跳着渲、单出静帧也一样。
// 往后几帧：提前两三帧就够把等的藏进前几帧的出图里，再远只是多压内存。块数按 `prefetchMaxSections` 封顶（同时压在内存里的体素块有个数），超了就只备到前一帧；
// 最近一批不封顶：那一帧到时候反正要取这么多块，早取不多压内存（穿塔 649 帧一下进来 189 块，封顶时这一帧照旧要等近两秒）
const aheadFrames = 4;
const prefetchMaxSections = 128;
const maxPrefetchMeshInFlight = 16;
const prefetchInFlight = new Map<string, Promise<void>>(); // keptKey → 这一块备好（进了 kept）
const prefetchPromoters = new Map<string, () => void>(); // keptKey → 仍在预取等待队列里时，立刻提进紧急队
const prefetchSourcePending = new Set<Promise<void>>(); // 仍在取/解区段的后台源预取，避免与当前帧交错调 source.prefetch
type SeamPrefetchJob = { tag: string; rec: Kept; a: EdgeStrip; b: EdgeStrip; side: number; solidLeaves: boolean; cacheKey: string | null; resolve: () => void; reject: (err: unknown) => void; started: boolean };
const seamPrefetchInFlight = new Map<string, Promise<void>>(); // `${keptKey}|${side}` 正在后台预建的拼缝
const seamPrefetchPromoters = new Map<string, () => void>();
const seamPrefetchQueue: SeamPrefetchJob[] = [];
let seamPrefetchRunning = 0;

// 新备进 kept 的区段顺手在背景队里和已有同级邻居把拼缝预建好（排队限并发但不丢弃，避免飞越等场景大量拼缝回落主线程同步单核建）
const maxSeamPrefetchInFlight = 32;
const startSeamPrefetchJob = (job: SeamPrefetchJob, urgent: boolean) => {
  if (job.started) return;
  job.started = true;
  seamPrefetchPromoters.delete(job.tag);
  if (!job.rec.V || job.rec.seams?.[job.side]) {
    seamPrefetchInFlight.delete(job.tag);
    job.resolve();
    return;
  }
  seamPrefetchRunning++;
  buildSeamInPool(job.a, job.b, job.side, job.solidLeaves, urgent, job.tag)
    .then(
      (mesh) => {
        keepSeam(job.rec, job.side, mesh);
        saveCachedSeam(job.cacheKey, mesh);
        seamPrefetchInFlight.delete(job.tag);
        job.resolve();
      },
      (err) => {
        seamPrefetchInFlight.delete(job.tag);
        job.reject(err);
        cancelRender(err);
      },
    )
    .finally(() => {
      seamPrefetchRunning--;
      drainSeamPrefetch();
    });
};
const drainSeamPrefetch = () => {
  while (seamPrefetchRunning < maxSeamPrefetchInFlight && seamPrefetchQueue.length) {
    startSeamPrefetchJob(seamPrefetchQueue.shift()!, false);
  }
};
const enqueueSeamPrefetch = (tag: string, rec: Kept, a: EdgeStrip, b: EdgeStrip, side: number, solidLeaves: boolean, cacheKey: string | null) => {
  if (rec.seams?.[side] || seamPrefetchInFlight.has(tag)) return;
  let resolve!: () => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => undefined);
  seamPrefetchInFlight.set(tag, promise);
  const job: SeamPrefetchJob = { tag, rec, a, b, side, solidLeaves, cacheKey, resolve, reject, started: false };
  if (seamPrefetchRunning < maxSeamPrefetchInFlight) {
    startSeamPrefetchJob(job, false);
  } else {
    seamPrefetchQueue.push(job);
    seamPrefetchPromoters.set(tag, () => startSeamPrefetchJob(job, true));
  }
};
const scheduleNeighborSeams = (worldKey: string, source: VoxelSource, q: SectionId, rec: Kept) => {
  if (!rec.edges || !rec.V) return;
  const selfKey = keptKey(worldKey, q);
  const cand: { tag: string; rec: Kept; a: EdgeStrip; b: EdgeStrip; side: number; solidLeaves: boolean; cacheKey: string | null }[] = [];
  for (let side = 0; side < 4; side++) {
    const [di, dj] = sideStep[side]!;
    const nb: SectionId = { L: q.L, i: q.i + di, j: q.j + dj };
    const nbKey = keptKey(worldKey, nb);
    const nbRec = kept.get(nbKey);
    if (!nbRec?.edges || !nbRec.V) continue;
    const opp = side ^ 1;
    const t1 = `${selfKey}|${side}`;
    if (!rec.seams?.[side] && !seamPrefetchInFlight.has(t1)) {
      cand.push({ tag: t1, rec, a: rec.edges[side]!, b: nbRec.edges[opp]!, side, solidLeaves: q.L >= 1, cacheKey: seamCacheKey(source, q, side) });
    }
    const t2 = `${nbKey}|${opp}`;
    if (!nbRec.seams?.[opp] && !seamPrefetchInFlight.has(t2)) {
      cand.push({ tag: t2, rec: nbRec, a: nbRec.edges[opp]!, b: rec.edges[side]!, side: opp, solidLeaves: nb.L >= 1, cacheKey: seamCacheKey(source, nb, opp) });
    }
  }
  if (!cand.length) return;
  if (sectionMeshCacheEnabled() && source.meshCacheKey) {
    const keys = cand.map((c) => c.cacheKey).filter((k): k is string => !!k);
    if (keys.length === cand.length) {
      const resolvers: { resolve: () => void; reject: (e: unknown) => void }[] = [];
      for (const c of cand) {
        let resolve!: () => void;
        let reject!: (e: unknown) => void;
        const p = new Promise<void>((res, rej) => {
          resolve = res;
          reject = rej;
        });
        p.catch(() => undefined);
        seamPrefetchInFlight.set(c.tag, p);
        resolvers.push({ resolve, reject });
      }
      void fetchCachedSections(keys).then(
        (hits) => {
          for (let i = 0; i < cand.length; i++) {
            const c = cand[i]!;
            const r = resolvers[i]!;
            const hit = hits.get(keys[i]!);
            if (hit?.mesh) {
              keepSeam(c.rec, c.side, hit.mesh);
              seamPrefetchInFlight.delete(c.tag);
              r.resolve();
            } else {
              const job: SeamPrefetchJob = { ...c, resolve: r.resolve, reject: r.reject, started: false };
              if (seamPrefetchRunning < maxSeamPrefetchInFlight) {
                startSeamPrefetchJob(job, false);
              } else {
                seamPrefetchQueue.push(job);
                seamPrefetchPromoters.set(c.tag, () => startSeamPrefetchJob(job, true));
              }
            }
          }
        },
        (err) => {
          for (let i = 0; i < cand.length; i++) {
            seamPrefetchInFlight.delete(cand[i]!.tag);
            resolvers[i]!.reject(err);
          }
        },
      );
      return;
    }
  }
  for (const c of cand) enqueueSeamPrefetch(c.tag, c.rec, c.a, c.b, c.side, c.solidLeaves, c.cacheKey);
};

// 记下的「最近用过」是往后第 k 帧的时钟（`keptClock + k`）：`trimKept` 先挤掉画过的、后挤掉还没轮到的
const prefetch = (worldKey: string, source: VoxelSource, toPrefetch: SectionId[], usedStamp: number) => {
  const deferred = new Map<string, { resolve: () => void; reject: (err: unknown) => void; started: boolean }>();
  const readyQueue: SectionId[] = [];
  let inFlight = 0;
  for (const q of toPrefetch) {
    const k = keptKey(worldKey, q);
    let resolve!: () => void;
    let reject!: (err: unknown) => void;
    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    promise.catch(() => undefined);
    deferred.set(k, { resolve, reject, started: false });
    prefetchInFlight.set(k, promise);
  }
  const startOne = (q: SectionId, urgent: boolean) => {
    const k = keptKey(worldKey, q);
    const slot = deferred.get(k);
    if (!slot || slot.started) return;
    slot.started = true;
    prefetchPromoters.delete(k);
    const voxels = source.sections(q);
    const V = voxels && { origin: voxels.origin, cell: voxels.cell, nz: voxels.nz };
    if (!voxels) {
      const rec = keep(k, { mesh: null, V, edges: null, used: usedStamp });
      if (source.meshCacheKey) saveCachedSection(source.meshCacheKey(q), { V: null, mesh: null, edges: null });
      prefetchInFlight.delete(k);
      slot.resolve();
      scheduleNeighborSeams(worldKey, source, q, rec);
      return;
    }
    inFlight++;
    buildMeshInPool(voxels, q.L >= 1, source.transferOwnership, urgent, k)
      .then(
        (built) => {
          const rec = keep(k, { mesh: built?.mesh ?? null, V, edges: built?.edges ?? null, used: usedStamp });
          if (source.meshCacheKey) saveCachedSection(source.meshCacheKey(q), { V, mesh: built?.mesh ?? null, edges: built?.edges ?? null });
          prefetchInFlight.delete(k);
          slot.resolve();
          scheduleNeighborSeams(worldKey, source, q, rec);
        },
        (err) => {
          prefetchInFlight.delete(k);
          slot.reject(err);
          cancelRender(err);
        },
      )
      .finally(() => {
        inFlight--;
        drainPrefetch();
      });
  };
  const drainPrefetch = () => {
    while (inFlight < maxPrefetchMeshInFlight && readyQueue.length) {
      const q = readyQueue.shift()!;
      startOne(q, false);
    }
  };
  const enqueueOne = (q: SectionId) => {
    const k = keptKey(worldKey, q);
    const slot = deferred.get(k);
    if (!slot || slot.started) return;
    if (inFlight < maxPrefetchMeshInFlight) {
      startOne(q, false);
    } else {
      readyQueue.push(q);
      prefetchPromoters.set(k, () => startOne(q, true));
    }
  };
  if (source.prefetch) {
    const startSourceFetch = (sections: SectionId[]) => {
      if (!sections.length) return;
      const fetchP = source.prefetch!(sections, enqueueOne);
      if (fetchP) {
        prefetchSourcePending.add(fetchP);
        fetchP
          .catch((err) => {
            for (const [k, slot] of deferred) {
              if (slot.started) continue;
              slot.started = true;
              prefetchPromoters.delete(k);
              prefetchInFlight.delete(k);
              slot.reject(err);
            }
            cancelRender(err);
          })
          .finally(() => prefetchSourcePending.delete(fetchP));
      }
    };
    if (sectionMeshCacheEnabled() && source.meshCacheKey) {
      const cacheKeyOf = source.meshCacheKey;
      const keys = toPrefetch.map(cacheKeyOf);
      const probeP = fetchCachedSections(keys).then((hits) => {
        const misses: SectionId[] = [];
        for (let i = 0; i < toPrefetch.length; i++) {
          const q = toPrefetch[i]!;
          const k = keptKey(worldKey, q);
          const slot = deferred.get(k);
          if (!slot || slot.started) continue;
          const hit = hits.get(keys[i]!);
          if (hit) {
            slot.started = true;
            prefetchPromoters.delete(k);
            const rec = keep(k, { mesh: hit.mesh, V: hit.V, edges: hit.edges, used: usedStamp });
            prefetchInFlight.delete(k);
            slot.resolve();
            scheduleNeighborSeams(worldKey, source, q, rec);
          } else {
            misses.push(q);
          }
        }
        startSourceFetch(misses);
      });
      prefetchSourcePending.add(probeP);
      void probeP.finally(() => prefetchSourcePending.delete(probeP));
    } else {
      startSourceFetch(toPrefetch);
    }
  } else {
    for (const q of toPrefetch) enqueueOne(q);
  }
};

// 镜头组件（如 飞行镜头.tsx 的 FlightRig）登记的航线：航线定级（选区段.ts）和航线定级统计用。每次渲染都调（不给 route 就撤掉登记），时间从这一层 Sequence 取
const lookaheads = new WeakMap<THREE.Camera, Lookahead>();
export const useLookahead = (camera: THREE.Camera, route: Route | undefined) => {
  const fps = useFrameRate();
  const secLeft = useSecLeft();
  const secSinceStart = useSecSinceStart();
  if (route) lookaheads.set(camera, { route, frameSec: 1 / fps, secLeft, secSinceStart });
  else lookaheads.delete(camera);
};

// 这一帧挑出来的要都在计划里：不在就是计划旧了（段的机位、参数改了没重算，或页面上开了计划不知道的试看项），报错，不悄悄多取
const checkPlan = (plan: PagePlan, source: VoxelSource, picked: SectionId[], frame: number) => {
  const fix = getRemotionEnvironment().isStudio ? '重开 anim studio（开前重算各段的计划）' : '渲染入口开页前会重算，多半是改挑区段的参数没进计划的指纹（pipeline/渲/加载计划.ts 的 planVariant）';
  const outside = outsidePlan(plan, source.plan!.pack, source.plan!.keysOf(picked), frame);
  if (outside.length) cancelRender(new Error(`${plan.segment} 第 ${frame} 帧挑出 ${outside.length} 块加载计划里这一帧没有的区段（${source.plan!.pack}：${outside.slice(0, 5).join('、')}${outside.length > 5 ? '…' : ''}）：计划旧了，${fix}`));
};

export type VoxelWorldProps = {
  // 缓存用，不同的世界不能重名；不能叫 key：React 不把 key 传进 props（11-16 盘键迁移改成 key 后全片共用一份缓存）
  worldKey: string;
  source: VoxelSource;
  center: number[]; // 镜头位置（场景坐标）
  pixel: number; // 细一级的一格在输出画面上还有这么多像素就细分（输出像素，不是页面 CSS 像素），见 engine/core/渲染级别.ts
  far: number; // 最远画到多远（米）
  heightRange?: [number, number]; // 地面和树最低、最高大概在哪（米），判断区段在不在视野里用
  shadowLightDir?: V3; // 地形投影的光向（指向光源）：给了才建投影网格
  // 这些矩形 [x0, y0, x1, y1]（场景坐标）里的花草不画（角色跑位上一格高的草挡腿），最多 plantClearMax 个；每帧可换，不重建网格（着色器里丢，材质.ts 的 plantClearVertex）
  clearPlants?: number[][];
};
export { resolveRouteLod, type Route, type RouteLod } from './选区段.ts';
// 小网格八组朝向全画、交给 GPU 背面剔除（一次 draw call，顶点多算一倍），大网格在 CPU 上挑朝着镜头 / 背着光的几组（多次 draw call）。
// 体素材质除花草都是单面；花草两面画，但单面的面在着色器里丢背面（材质.ts），两种画法画面和阴影图逐像素一样；大网格全画会卡 GPU，所以面数超过 `drawAllMaxFaces` 的才挑朝向
const drawAllMaxFaces = 3000;
const allDirs = [true, true, true, true, true, true, true, true];
// 远处的草不画（用户 10-11 定：花草约占一半，接受远处颜色和近处不一致）。
// 只去掉花草这一类里十字模型的斜面（第 6 组，朝向不沿轴的面）：草、花、蕨、树苗、蜘蛛网；积雪层、栅栏、火把、地毯、海草的面都沿轴（海草这类两面画的在第 7 组），照画（整类按距离剔会把远处的雪一起剔掉）。
// 区段离镜头（盒子最近点）超过 `plantFarM` 米就不画；256 米是用户 10-12 比过 64、128、256 后定的（平原上远处去了草，地面台阶纹路会露出来，有草没草有一条分界）。
const plantFarM = 256;
const distToBox = (b: number[], p: number[]) =>
  Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[3]), Math.max(b[1] - p[1], 0, p[1] - b[4]), Math.max(b[2] - p[2], 0, p[2] - b[5]));

export const VoxelWorld: React.FC<VoxelWorldProps> = ({ worldKey, source, center: camPos, pixel: splitPixels, far: farM, heightRange: heightRange = [-30, 140], shadowLightDir, clearPlants }) => {
  if (clearPlants && clearPlants.length > plantClearMax) throw new Error(`体素世界（${worldKey}）：清草矩形最多 ${plantClearMax} 个，给了 ${clearPlants.length} 个`);
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const size = useThree((st) => st.size);
  const advance = useThree((st) => st.advance);
  const gl = useThree((st) => st.gl);
  const [, forceRedraw] = useState(0);
  const delayHandle = useRef<number | null>(null); // 拦着截图的 delayRender
  const toBuild = useRef<SectionId[]>([]); // 最近一次渲染还没建的，每次渲染整个换掉
  const drawnList = useRef<SectionId[]>([]); // 最近一次渲染要画的整批区段，后台建完顺手并算大批量拼缝
  const building = useRef(false); // 后台在建
  const ctx = gl.getContext() as WebGL2RenderingContext;
  let glWorlds = worlds.get(gl);
  if (!glWorlds) {
    const newWorlds = (glWorlds = new Map<string, World>());
    worlds.set(gl, newWorlds);
    const canvas = gl.domElement;
    // 渲染时丢了上下文就整次报错：丢失期间 three 不画，Remotion 照常截图，空画布会当正常帧进母版。
    // 没法在丢失前提前拦，正在截的那一帧可能已经错了，只有整次失败才保证错帧不留下。
    // 换截时 R3F 卸载 Canvas 也会让旧上下文丢失（forceContextLoss），那时画布已经离开页面，不算。
    // delayRender 不放：cancelRender 抛的错帧与帧之间没人接，Remotion 又先看 renderReady 再看取消，占着句柄下一帧才一定报出来
    canvas.addEventListener('webglcontextlost', () => {
      if (!canvas.isConnected || !getRemotionEnvironment().isRendering) return;
      delayRender('WebGL 上下文丢失');
      cancelRender(new Error('WebGL 上下文丢失（GPU 重置或显存不够），这次渲染作废，要重渲'));
    });
    // Studio 里丢了接着看：恢复后旧容器全部作废，还拿它们画不报错、只是地形没了（three 重传不了：容器归 容器池.ts 管）。清掉，下一次渲染整个重建，网格从 `kept` 拿
    canvas.addEventListener('webglcontextrestored', () => {
      newWorlds.clear();
      clearBufferPool(ctx);
      clearBatchState(ctx);
    });
  }
  let maybeWorld = glWorlds.get(worldKey);
  if (!maybeWorld) {
    const batches = materialClasses.map((materialClass) => (materialClass === '水' || materialClass === '半透明' ? null : new ClassBatch(voxelMaterial(materialClass), false)));
    glWorlds.set(worldKey, (maybeWorld = { cache: new Map(), group: new THREE.Group(), clock: 0, faceCount: 0, batches, shadowBatch: new ClassBatch(shadowMaterial, true) }));
  }
  const world = maybeWorld;
  const { cache, group } = world;
  // 取区段的来源一律照加载计划（导入地形开地形时等过，这里同步拿）；不取区段的（当场生成的）用不着
  // 段键是合成的 id；帧取整条时间轴上的（Sequence 里 useCurrentFrame 是相对的，计划按整段的帧号）
  const { id: segment } = useVideoConfig();
  const frame = Internals.Timeline.useTimelinePosition();
  const plan = source.prefetch ? loadedPlan(segment) : undefined;
  if (source.prefetch && (!plan || !source.plan)) cancelRender(new Error(`体素世界（${worldKey}）没有 ${segment} 的加载计划${source.plan ? '' : '（来源没给 plan）'}：开地形时要等 页面计划.ts 的 pagePlan`));
  // 有的镜头组件摆完没更新世界矩阵，不更新就要等下一次画图，挑区段会用上一帧的视野：硬切或隔帧出静帧时缺地形（用户 10-31 定修）
  camera.updateMatrixWorld();
  // 地形调试（试看参数，调试.tsx）：下面挑区段调的 pickSections 是它包过一层的；一项没开时就是 区段.ts 的原函数，别的几项也都是空的
  const debug = useTerrainDebug(source, camera);
  const look = lookaheads.get(camera);
  const selection = prepareSelection({ camera, size, source, splitPixels, farM, heightRange, shadowLightDir, camPos, look, holder: world, pickSections: debug.pickSections, inView: debug.inView });
  const { backlit, pixelAngle, featureTop, pickThisFrame, forceAt, routeSpan, statsTrial, scanFrames, splitCssPixels, floorCssPixels, lookSec, hold, gridHz, list } = selection;
  if (plan) checkPlan(plan, source, selection.picked, frame);
  debug.logPick(list);
  const putEntry = (section: SectionId, entry: Entry) => {
    const k = sectionKey(section);
    if (cache.has(k)) return;
    cache.set(k, entry);
    world.faceCount += entry.faceCount;
  };
  // 没建的区段都交给网格池在后台建（见 网格池.ts）：这一帧先不画、用 delayRender 拦住截图，建齐了重画一次再放行。
  // 导入的地形要先从包里取区段（fetch），没取到的等取齐了再建
  const unbuilt = list.filter((q) => !cache.has(sectionKey(q)));
  // 地形用量记画面真用到的：照计划备的不一定是这个世界画的（同一个包的计划是各画布并起来的），备的时候不记
  if (unbuilt.length) source.recordUse?.(unbuilt);
  // 要建的都留着网格（照计划备好的）：当场传显存、进缓存，这一次渲染就画上，不绕后台那一圈（拦截图、等一轮定时器、重画一次）。
  // 不按块数封顶：传显存只是建 three 的容器（穿塔 188 帧切新画布 826 块共 5 ms），后台那一圈要和新画布的初始化抢主线程，同样 826 块要 1.4 秒。
  // 先后和后台建的一样（都按 unbuilt 的顺序），所以画面一样；后台正在建时不插队
  if (unbuilt.length && !building.current && delayHandle.current === null) {
    const recs = unbuilt.map((q) => kept.get(keptKey(worldKey, q)));
    if (recs.every((rec) => rec)) {
      unbuilt.forEach((q, i) => {
        const rec = recs[i]!;
        putEntry(q, rec.V && rec.mesh ? meshToEntry(ctx, rec.mesh, rec.V, q, rec, rec.edges) : emptyEntry(rec));
      });
      unbuilt.length = 0;
    }
  }
  // 后台建的是最近一次渲染要的（每次渲染都换成这一次的 `unbuilt`）：后台还没建完、要的区段变了，新的照样排进去，不会一直等到超时。
  // 后台每建完一批就回头看一次要建什么、要的齐不齐，都建完了顺手把大批量拼缝在工人池里算进 kept.seams，再重画一次放行截图（见下面的 useEffect）
  drawnList.current = list;
  toBuild.current = unbuilt;
  if (unbuilt.length) {
    if (delayHandle.current === null) {
      delayHandle.current = delayRender(`体素世界：还有 ${unbuilt.length} 块区段`, { timeoutInMilliseconds: 30 * 60 * 1000 });
      voxelsPending.add(delayHandle);
    }
    if (!building.current) {
      building.current = true;
      (async () => {
        for (;;) {
          const batch = toBuild.current;
          const qs = batch.filter((q) => !cache.has(sectionKey(q)));
          if (!qs.length) break;
          // 还有照计划在取区段的后台任务就等它取完，不让它和这里交错调 source.prefetch 挤掉缓存；
          // 已经进了网格池的后台任务不等整批，下面只提本帧要用的几块进紧急队
          if (prefetchSourcePending.size) {
            await Promise.all(prefetchSourcePending);
            continue;
          }
          // 留着网格的区段不取；这一轮先把网格拿在手上（被挤掉的记录数组会清掉，不能回头从记录上读），建到一半被挤掉也不用回头取
          type BuiltItem = { V: Kept['V']; built: { mesh: SectionMesh; edges: EdgeStrip[] | null } | null; rec: Kept | null };
          const readyPromises = new Map<string, Promise<BuiltItem | null>>();
          const toFetch: SectionId[] = [];
          for (const q of qs) {
            const sk = sectionKey(q);
            const kk = keptKey(worldKey, q);
            const rec = kept.get(kk);
            if (rec) {
              readyPromises.set(sk, Promise.resolve({ V: rec.V, built: rec.mesh ? { mesh: rec.mesh, edges: rec.edges } : null, rec }));
              continue;
            }
            const inFlight = prefetchInFlight.get(kk);
            if (inFlight) {
              const promote = prefetchPromoters.get(kk);
              if (promote) promote();
              else promoteMeshJob(kk);
              readyPromises.set(
                sk,
                inFlight.then(() => {
                  const r = kept.get(kk);
                  return r ? { V: r.V, built: r.mesh ? { mesh: r.mesh, edges: r.edges } : null, rec: r } : null;
                }),
              );
              continue;
            }
            toFetch.push(q);
          }
          let missedFetch = toFetch;
          if (toFetch.length && sectionMeshCacheEnabled() && source.meshCacheKey) {
            const cacheKeyOf = source.meshCacheKey;
            const keys = toFetch.map(cacheKeyOf);
            const hits = await fetchCachedSections(keys);
            if (hits.size) {
              missedFetch = [];
              for (let i = 0; i < toFetch.length; i++) {
                const q = toFetch[i]!;
                const hit = hits.get(keys[i]!);
                if (hit) {
                  readyPromises.set(sectionKey(q), Promise.resolve({ V: hit.V, built: hit.mesh ? { mesh: hit.mesh, edges: hit.edges } : null, rec: null }));
                } else {
                  missedFetch.push(q);
                }
              }
            }
          }
          if (missedFetch.length) {
            if (source.prefetch) {
              // 流式：区段工人每解完一批 Range 就立刻排进网格池，两个工人池完全重叠；
              // 优先建 qs 里排在前面的区段，使消费循环尽快把已建好的网格传进显存并释放引用；同时在网格池里的体素块按 maxMeshInFlight 封顶
              const maxMeshInFlight = 24;
              let meshInFlight = 0;
              let cancelled = false;
              const qsOrder = new Map<string, number>();
              qs.forEach((q, idx) => qsOrder.set(sectionKey(q), idx));
              const readySections: SectionId[] = [];
              const deferred = new Map<string, { resolve: (v: BuiltItem | null) => void; reject: (err: unknown) => void; started: boolean }>();
              for (const q of missedFetch) {
                const sk = sectionKey(q);
                let resolve!: (v: BuiltItem | null) => void;
                let reject!: (err: unknown) => void;
                const p = new Promise<BuiltItem | null>((res, rej) => {
                  resolve = res;
                  reject = rej;
                });
                p.catch(() => undefined);
                deferred.set(sk, { resolve, reject, started: false });
                readyPromises.set(sk, p);
              }
              const drainReady = () => {
                while (!cancelled && meshInFlight < maxMeshInFlight && readySections.length) {
                  let bestIdx = 0;
                  let bestOrder = qsOrder.get(sectionKey(readySections[0]!)) ?? Infinity;
                  for (let i = 1; i < readySections.length; i++) {
                    const o = qsOrder.get(sectionKey(readySections[i]!)) ?? Infinity;
                    if (o < bestOrder) {
                      bestOrder = o;
                      bestIdx = i;
                    }
                  }
                  const section = readySections.splice(bestIdx, 1)[0]!;
                  const sk = sectionKey(section);
                  const slot = deferred.get(sk);
                  if (!slot || slot.started) continue;
                  slot.started = true;
                  const voxels = source.sections(section);
                  if (!voxels) {
                    if (source.meshCacheKey) saveCachedSection(source.meshCacheKey(section), { V: null, mesh: null, edges: null });
                    slot.resolve({ V: null, built: null, rec: null });
                    continue;
                  }
                  const V = { origin: voxels.origin, cell: voxels.cell, nz: voxels.nz };
                  meshInFlight++;
                  buildMeshInPool(voxels, section.L >= 1, source.transferOwnership, true)
                    .then(
                      (built) => {
                        if (source.meshCacheKey) saveCachedSection(source.meshCacheKey(section), { V, mesh: built.mesh, edges: built.edges });
                        slot.resolve({ V, built, rec: null });
                      },
                      (err) => slot.reject(err),
                    )
                    .finally(() => {
                      meshInFlight--;
                      drainReady();
                    });
                }
              };
              const fetchP = source.prefetch(missedFetch, (section) => {
                if (cancelled) return;
                readySections.push(section);
                drainReady();
              });
              fetchP?.catch((err) => {
                for (const slot of deferred.values()) {
                  if (slot.started) continue;
                  slot.started = true;
                  slot.reject(err);
                }
              });
              for (const section of qs) {
                if (toBuild.current !== batch) {
                  cancelled = true;
                  for (const slot of deferred.values()) {
                    if (slot.started) continue;
                    slot.started = true;
                    slot.resolve(null);
                  }
                  break;
                }
                const sk = sectionKey(section);
                const res = await readyPromises.get(sk)!;
                readyPromises.delete(sk);
                deferred.delete(sk);
                if (!res) continue;
                const rec = res.rec ?? keep(keptKey(worldKey, section), { mesh: res.built?.mesh ?? null, V: res.V, edges: res.built?.edges ?? null, used: keptClock });
                putEntry(section, res.V && res.built ? meshToEntry(ctx, res.built.mesh, res.V, section, rec, res.built.edges) : emptyEntry(rec));
              }
              if (fetchP && !cancelled) await fetchP;
            } else {
              // 主线程按 qs 的先后取体素块、交给网格池；同时在算的最多 窗口 块，不然第一帧几千块的体素块一起压在内存里
              const windowSize = 32;
              type Built = { mesh: SectionMesh; edges: EdgeStrip[] | null };
              const inFlight: { q: SectionId; V: Kept['V']; m: Promise<Built | null> | null; rec: Kept | null }[] = [];
              const collectOne = async () => {
                const x = inFlight.shift()!;
                const built = x.m && (await x.m);
                const rec = x.rec ?? keep(keptKey(worldKey, x.q), { mesh: built?.mesh ?? null, V: x.V, edges: built?.edges ?? null, used: keptClock });
                putEntry(x.q, x.V && built ? meshToEntry(ctx, built.mesh, x.V, x.q, rec, built.edges) : emptyEntry(rec));
              };
              const t = performance.now();
              for (const section of qs) {
                if (inFlight.length >= windowSize) await collectOne();
                const readyP = readyPromises.get(sectionKey(section));
                if (readyP) {
                  const res = await readyP;
                  if (res) inFlight.push({ q: section, V: res.V, m: res.built && Promise.resolve(res.built), rec: res.rec });
                  continue;
                }
                const voxels = source.sections(section);
                inFlight.push({ q: section, V: voxels && { origin: voxels.origin, cell: voxels.cell, nz: voxels.nz }, m: voxels ? buildMeshInPool(voxels, section.L >= 1, source.transferOwnership, true) : null, rec: null });
                if (performance.now() - t > 1000) break; // 隔一会儿回头看一次要建的变没变
              }
              while (inFlight.length) await collectOne();
            }
          } else {
            for (const section of qs) {
              if (toBuild.current !== batch) break;
              const res = await readyPromises.get(sectionKey(section))!;
              if (!res) continue;
              const rec = res.rec ?? keep(keptKey(worldKey, section), { mesh: res.built?.mesh ?? null, V: res.V, edges: res.built?.edges ?? null, used: keptClock });
              putEntry(section, res.V && res.built ? meshToEntry(ctx, res.built.mesh, res.V, section, rec, res.built.edges) : emptyEntry(rec));
            }
          }
          if (toBuild.current === batch && !batch.some((q) => !cache.has(sectionKey(q)))) break;
          await new Promise((r) => setTimeout(r, 0));
        }
        // 首帧或大硬切一次新进大批区段时，在重画前优先查本机磁盘缓存（全中免起工人），未命中再用网格池并行算好存进 kept.seams 并落盘，
        // 接下来的重画按 list 顺序直接挂齐，不走二次 delayRender 与重画
        const curList = drawnList.current;
        const curKeys = new Set(curList.map(sectionKey));
        const seamTasks: SeamTask[] = [];
        for (const q of curList) {
          const entry = cache.get(sectionKey(q));
          if (!entry?.edges || !entry.kept.V) continue;
          for (let side = 0; side < 4; side++) {
            if (entry.seams[side] !== undefined || entry.kept.seams?.[side]) continue;
            const [di, dj] = sideStep[side]!;
            const nbKey = sectionKey({ L: q.L, i: q.i + di, j: q.j + dj });
            const nb = curKeys.has(nbKey) ? cache.get(nbKey) : undefined;
            if (!nb?.edges) continue;
            seamTasks.push({ entry, side, a: entry.edges[side]!, b: nb.edges[side ^ 1]!, solidLeaves: q.L >= 1, cacheKey: seamCacheKey(source, q, side) });
          }
        }
        if (seamTasks.length > 4 || (seamTasks.length > 0 && sectionMeshCacheEnabled() && source.meshCacheKey)) {
          await resolveSeamTasks(seamTasks);
        }
        building.current = false;
        forceRedraw((v) => v + 1);
      })().catch((err) => cancelRender(err));
    }
  }
  // 本帧区段全齐但缺的拼缝超过 4 条（例如后台拼缝尚未全完成时镜头急转）：优先查磁盘缓存，未命中再交回多核网格池并行算完，不让主线程单核同步算几十条拼缝卡住 R3F
  let seamsPending = false;
  if (!unbuilt.length) {
    const curKeys = new Set(list.map(sectionKey));
    const missingSeams: (SeamTask & { tag: string })[] = [];
    for (const q of list) {
      const entry = cache.get(sectionKey(q));
      if (!entry?.edges || !entry.kept.V) continue;
      const sk = keptKey(worldKey, q);
      for (let side = 0; side < 4; side++) {
        if (entry.seams[side] !== undefined || entry.kept.seams?.[side]) continue;
        const [di, dj] = sideStep[side]!;
        const nbKey = sectionKey({ L: q.L, i: q.i + di, j: q.j + dj });
        const nb = curKeys.has(nbKey) ? cache.get(nbKey) : undefined;
        if (!nb?.edges) continue;
        missingSeams.push({ tag: `${sk}|${side}`, entry, side, a: entry.edges[side]!, b: nb.edges[side ^ 1]!, solidLeaves: q.L >= 1, cacheKey: seamCacheKey(source, q, side) });
      }
    }
    if (missingSeams.length > 4) {
      seamsPending = true;
      if (delayHandle.current === null) {
        delayHandle.current = delayRender(`体素世界：还有 ${missingSeams.length} 条拼缝`, { timeoutInMilliseconds: 30 * 60 * 1000 });
        voxelsPending.add(delayHandle);
      }
      if (!building.current) {
        building.current = true;
        (async () => {
          const waits: Promise<void>[] = [];
          const fresh: SeamTask[] = [];
          for (const t of missingSeams) {
            const inFlight = seamPrefetchInFlight.get(t.tag);
            if (inFlight) {
              const promote = seamPrefetchPromoters.get(t.tag);
              if (promote) promote();
              else promoteMeshJob(t.tag);
              waits.push(inFlight);
            } else {
              fresh.push(t);
            }
          }
          if (fresh.length) waits.push(resolveSeamTasks(fresh));
          await Promise.all(waits);
          building.current = false;
          forceRedraw((v) => v + 1);
        })().catch((err) => cancelRender(err));
      }
    }
  }
  // 不用 group.clear()：three 的 remove 对每个子物体 indexOf + splice，水面多时是平方级
  for (const child of group.children) (child as { parent: THREE.Object3D | null }).parent = null;
  group.children.length = 0;
  // 代理物体放在镜头附近的整数格点上（批绘制.ts 文件头）
  const { batches, shadowBatch } = world;
  const anchor = [Math.round(camPos[0]), Math.round(camPos[1]), Math.round(camPos[2])];
  for (const batch of batches) batch?.reset(anchor);
  batches[materialClasses.indexOf('花草')]!.plantClear = clearPlants ?? null;
  shadowBatch.reset(anchor);
  const frameClock = world.clock;
  const keptStamp = ++keptClock;
  // 裙边和拼缝（lib/体素/网格.ts 文件头）：这一侧同一级的邻居这一帧也在画，画拼缝、裙边藏在邻居的地面底下不画；
  // 邻居是空区段（全是空气），裙边就是拼缝，照画裙边。大批量拼缝已在后台工人池里算进 kept.seams，零星缺的当场在主线程同步建好（单条仅 1×32×nz 边列，耗时极短），不再多走一轮 delayRender 与整帧重画
  const drawnKeys = new Set(list.map(sectionKey));
  // 每一侧：undefined = 画裙边；拼缝（null 是建了、空的）= 藏裙边、画它
  const pickSeams = (q: SectionId, entry: Entry): (Draws | null | undefined)[] =>
    sideStep.map(([di, dj], side) => {
      const nbKey = sectionKey({ L: q.L, i: q.i + di, j: q.j + dj });
      const nb = drawnKeys.has(nbKey) ? cache.get(nbKey) : undefined;
      if (!nb?.edges || !entry.edges) return undefined;
      if (entry.seams[side] === undefined) {
        let mesh = entry.kept.seams?.[side];
        if (!mesh) {
          // 超过阈值已派给多核网格池，跳过同步建等下一轮重画直接挂齐
          if (seamsPending) return undefined;
          mesh = buildSeamMesh(entry.edges[side]!, nb.edges[side ^ 1]!, side, q.L >= 1);
          keepSeam(entry.kept, side, mesh);
          saveCachedSeam(seamCacheKey(source, q, side), mesh);
        }
        attachSeam(ctx, world, entry, side, mesh);
      }
      return entry.seams[side];
    });
  for (const section of list) {
    const entry = cache.get(sectionKey(section));
    if (!entry) continue;
    entry.used = ++world.clock;
    entry.kept.used = keptStamp;
    const seams = pickSeams(section, entry);
    const skirts = seams.map((x) => x === undefined);
    const facingDirs = debug.allFacing ? [...allDirs, ...skirts] : visibleDirs(entry.box, camPos, skirts);
    const allWithSkirts = [...allDirs, ...skirts]; // 裙边全画时也照邻居挑
    const farPlants = entry.plants !== null && distToBox(entry.box, camPos) > plantFarM;
    for (const [classNo, item] of entry.items) {
      const dirs = item.面 > drawAllMaxFaces ? facingDirs : allWithSkirts;
      batches[classNo]!.加(item, farPlants && item === entry.plants ? dirs.map((x, k) => x && k !== crossGroup) : dirs);
    }
    // 拼缝只有普通朝向组，不进阴影图（阴影照旧画裙边，同网格.ts 文件头）
    for (const seam of seams) if (seam) for (const [classNo, item] of seam.items) batches[classNo]!.加(item, item.面 > drawAllMaxFaces ? facingDirs : allWithSkirts);
    for (const water of [entry.water, ...seams.map((x) => x?.water), entry.translucent, ...seams.map((x) => x?.translucent)]) {
      if (!water) continue;
      pickDirs(water, water.geometry.drawRange.count / 6 > drawAllMaxFaces ? facingDirs : allWithSkirts);
      if (water.visible) group.add(water);
    }
    if (backlit) for (const item of entry.casters) shadowBatch.加(item, item.面 > drawAllMaxFaces ? backlit : allDirs);
  }
  // 这一帧没有哪一类的面，那一类的材质就不在场景里（屏幕AO 按场景里有哪些材质定怎么画）
  for (const batch of batches) if (batch?.items.length) group.add(batch);
  if (shadowBatch.items.length && !debug.noShadow) group.add(shadowBatch);
  // 这一帧用到的块不能被清掉
  const allBuilt = unbuilt.length === 0 && !seamsPending;
  let drawnFaces = 0;
  for (const section of list) drawnFaces += cache.get(sectionKey(section))?.faceCount ?? 0;
  // 照计划这一页往后再也用不到的（最后一次用在这一帧之前）：显存、`kept` 与源解压数据里的都放掉；本帧已建齐且最后一帧正是本帧的，立刻卸掉 `kept` CPU 副本（显存副本留给本帧画完）
  if (plan?.frames && source.plan) {
    const pack = source.plan.pack;
    for (const [k, entry] of cache) {
      if (entry.used > frameClock || !doneOnPage(plan, pack, k, frame - 1)) continue;
      releaseEntry(ctx, entry);
      world.faceCount -= entry.faceCount;
      cache.delete(k);
    }
    const prefix = `${worldKey}|`;
    for (const [k, rec] of kept) {
      if (!k.startsWith(prefix) || prefetchInFlight.has(k)) continue;
      const sk = k.slice(prefix.length);
      if (doneOnPage(plan, pack, sk, frame - 1) || (allBuilt && cache.has(sk) && doneOnPage(plan, pack, sk, frame))) dropKept(k, rec);
    }
    source.evictDone?.((sk) => doneOnPage(plan, pack, sk, frame - 1));
  }
  const cacheLimit = Math.max(maxCachedFaces, drawnFaces * frameSlack.cache);
  if (world.faceCount > cacheLimit) {
    const all = [...cache.entries()].sort((a, b) => a[1].used - b[1].used);
    for (const [k, entry] of all) {
      if (world.faceCount <= cacheLimit * 0.85 || entry.used > frameClock) break;
      releaseEntry(ctx, entry);
      world.faceCount -= entry.faceCount;
      cache.delete(k);
    }
  }
  // 照计划这一帧和往后几帧要的（全部，不只新起头的）先护住：记成要用那一帧的时钟，`trimKept` 不会挤掉 neededFaces，也不再多放大 25% 空壳余量
  let neededFaces = 0;
  if (plan && getRemotionEnvironment().isRendering) {
    const counted = new Set<Kept>();
    const guard = (q: SectionId, stamp: number) => {
      const rec = kept.get(keptKey(worldKey, q));
      if (!rec) return;
      if (rec.used < stamp) rec.used = stamp;
      if (!counted.has(rec)) {
        counted.add(rec);
        neededFaces += keptCost(rec);
      }
    };
    for (const q of list) guard(q, keptStamp);
    nextPageFrames(plan, frame, aheadFrames).forEach((f, k) => plannedSections(plan, source, f).forEach((q) => guard(q, keptStamp + k + 1)));
  }
  trimKept(Math.max(maxKeptFaces, drawnFaces * frameSlack.kept, neededFaces), neededFaces);
  // 试看 航线定级统计（只算、只打日志，不动画面）
  if (statsTrial && look) {
    const scale = outputScale();
    // 航线秒 sec 那一帧挑出来的区段和镜头（先问表、再摆统计用的相机：表取样用的是另一台相机）
    const statPickAt = (sec: number): FramePick | null => {
      const force = forceAt?.(sec);
      const center = look.route.at(sec, statCamera);
      if (!center) return null;
      statCamera.updateMatrixWorld();
      const angle = (statCamera.fov * Math.PI) / 180 / size.height;
      return {
        list: pickThisFrame(ownFrustumTest(statCamera), center, angle, force),
        view: { viewProj: new THREE.Matrix4().multiplyMatrices(statCamera.projectionMatrix, statCamera.matrixWorldInverse), camPos: center, outPixelAngle: angle / scale },
      };
    };
    if (scanFrames > 0 && !world.routeScanned && routeSpan) {
      world.routeScanned = true;
      const t0 = performance.now();
      const frameCount = Math.min(scanFrames, Math.floor((routeSpan[1] - look.route.sec) / look.frameSec + 1e-6));
      // 按航线秒的整秒分桶：[帧数, 区段数之和, 区段数最大, 变细, 变粗, 切级面积, 较粗一格 ≥3 像素的切级面积, 面积 × 像素, 最大一格像素（第 1 级起）, 比现状粗的占屏之和, 各级块数之和 × (最粗级 + 1)]
      const buckets = new Map<number, number[]>();
      let prev = statPickAt(look.route.sec);
      let counted = 0;
      for (let k = 1; k <= frameCount && prev; k++) {
        const sec = look.route.sec + k * look.frameSec;
        const cur = statPickAt(sec);
        if (!cur) break;
        const sw = switchStats(prev, cur, featureTop, source.coarsestLevel);
        const coarse = coarsenessStats(cur, featureTop, baselineMaxCellPixels, source.coarsestLevel);
        const bucketSec = Math.floor(sec + 1e-9);
        let b = buckets.get(bucketSec);
        if (!b) buckets.set(bucketSec, (b = new Array<number>(11 + source.coarsestLevel).fill(0)));
        b[0]! += 1;
        b[1]! += cur.list.length;
        b[2] = Math.max(b[2]!, cur.list.length);
        b[3]! += sw.refine;
        b[4]! += sw.coarsen;
        b[5]! += sw.share;
        b[6]! += sw.bigShare;
        b[7]! += sw.pixelShare;
        b[8] = Math.max(b[8]!, coarse.maxPixels);
        b[9]! += coarse.overShare;
        coarse.levels.forEach((v, level) => (b![10 + level]! += v));
        prev = cur;
        counted++;
      }
      const round = (v: number, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;
      // warn：still、film 只把浏览器的 warn、error 打到终端。面积是占整张画面的比例（1 = 整张）
      console.warn(
        `[航线定级扫] ${JSON.stringify({
          trial: routeTrial() ?? null,
          // 实际用的参数（门槛、下限换回输出像素）
          params: { lookSec: Number.isFinite(lookSec) ? lookSec : '整段', hold, threshold: round(splitCssPixels * scale, 4), floor: round(floorCssPixels * scale, 4), gridHz },
          fromSec: round(look.route.sec, 4),
          span: [round(routeSpan[0], 3), round(routeSpan[1], 3)],
          frames: counted,
          fps: round(1 / look.frameSec),
          samples: world.route?.table.sampleCount ?? 0,
          routeMs: round(world.route?.table.spentMs ?? 0, 0),
          ms: round(performance.now() - t0, 0),
          perSec: [...buckets].map(([sec, b]) => [sec, ...b.map((v, at) => (at >= 5 && at <= 9 ? round(v, 5) : v))]),
        })}`,
      );
    }
    if (unbuilt.length === 0 && world.routeStatsFrame !== frame) {
      world.routeStatsFrame = frame;
      let faces = 0;
      const facesByLevel = new Array<number>(source.coarsestLevel + 1).fill(0);
      for (const section of list) {
        const faceCount = cache.get(sectionKey(section))?.faceCount ?? 0;
        faces += faceCount;
        facesByLevel[section.L]! += faceCount;
      }
      const cur: FramePick = { list, view: { viewProj: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camPos, outPixelAngle: pixelAngle / scale } };
      const prev = routeSpan && look.route.sec - look.frameSec >= routeSpan[0] - 1e-9 ? statPickAt(look.route.sec - look.frameSec) : null;
      const sw = prev && switchStats(prev, cur, featureTop, source.coarsestLevel);
      const coarse = coarsenessStats(cur, featureTop, baselineMaxCellPixels, source.coarsestLevel);
      console.log(
        `[航线定级] ${JSON.stringify({
          sec: look.route.sec,
          sections: list.length,
          faces,
          facesByLevel,
          levels: coarse.levels,
          maxCellPixels: coarse.maxPixels,
          overShare: coarse.overShare,
          ...(sw ? { refine: sw.refine, coarsen: sw.coarsen, share: sw.share, bigShare: sw.bigShare, pixelShare: sw.pixelShare } : {}),
          samples: world.route?.table.sampleCount ?? 0,
          routeMs: Math.round(world.route?.table.spentMs ?? 0),
        })}`,
      );
    }
  }
  // 异步建完、这一次全都挂上了：手动再画一次，画完才放行截图
  useEffect(() => () => void voxelsPending.delete(delayHandle), []);
  useEffect(() => {
    if (!allBuilt || delayHandle.current === null) return;
    voxelsPending.delete(delayHandle);
    advance(performance.now());
    continueRender(delayHandle.current);
    delayHandle.current = null;
  });
  // 挂上那一次就从 kept 拿齐了（切新画布的头一帧）不开句柄，上面那次重画不走。这个世界常比画布这一帧的重画晚挂（导入地形取到包才挂它），
  // 后面没人再画，截图里就没有地形：11-23 一页连着渲 6-斩娜迦 23、6-战利品古卷出发 1115、2275 切点帧地形缺（单出的有）；穿塔 188 帧靠城堡网格取完 .bin 的那次重画碰巧盖住。
  // 同一批 effect 里后挂的（云、大气）常会再画一整帧，所以等这批 effect 跑完（微任务）看画布画过没有，没画才自己画：
  // 6-飞越主世界俯冲边城 2260、2920、3817 照画一次每个切点多 0.3～0.65 秒（11-23 量），画面一样
  const draws = useRef(0);
  useFrame(() => void draws.current++);
  useEffect(() => {
    if (delayHandle.current !== null) return;
    const drawsAtMount = draws.current, handle = delayRender('体素世界：挂上后重画');
    queueMicrotask(() => {
      if (draws.current === drawsAtMount) advance(performance.now());
      continueRender(handle);
    });
  }, []);
  // 照计划往后备：这一帧放行以后（排在上面那个 effect 后面，再让出一轮）才开始，不占出这一帧的时间
  useEffect(() => {
    if (!allBuilt || !plan || world.aheadFrom === frame || !getRemotionEnvironment().isRendering) return;
    world.aheadFrom = frame;
    setTimeout(() => {
      // 有体素世界还在建（同一个来源可能两个世界共用）就先不备：理由同后台建的等预取
      if (voxelsPending.size) return;
      let total = 0;
      let after = frame;
      nextPageFrames(plan, frame, aheadFrames).every((f, k) => {
        const toPrefetch = plannedSections(plan, source, f, after).filter((q) => !cache.has(sectionKey(q)) && !kept.has(keptKey(worldKey, q)) && !prefetchInFlight.has(keptKey(worldKey, q)));
        after = f;
        if (total && total + toPrefetch.length > prefetchMaxSections) {
          // 即将到硬切帧（整帧需几百块）时先按剩余额度分批备，不干等到前一帧才动手
          const room = prefetchMaxSections - total;
          if (room > 0) prefetch(worldKey, source, toPrefetch.slice(0, room), keptClock + k + 1);
          return false;
        }
        total += toPrefetch.length;
        // 一帧一批：近的先取齐先建好（工人按先后排），下一帧要的不用等后面几帧的
        if (toPrefetch.length) prefetch(worldKey, source, toPrefetch, keptClock + k + 1);
        return true;
      });
    }, 0);
  });
  return debug.markers.length ? (
    <>
      <primitive object={group} />
      <TerrainMarkers markers={debug.markers} />
    </>
  ) : (
    <primitive object={group} />
  );
};
