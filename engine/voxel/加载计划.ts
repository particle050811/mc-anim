// 加载计划：照段的地形视图（地形视图.ts）逐帧挑区段，记下每个区段头一次用到是段内第几帧、用到的帧段（渲染页照它备区段、放区段，页面计划.ts）。
// 挑区段和体素世界每帧调的是同一个函数（选区段.ts 的 prepareSelection），地形源选级那几样也和页面上共用（导入选级.ts），只是不取区段字节，
// 所以 Node 里几秒算完的就是渲染时会要的，不用开 4K 页面逐帧过（4K 页面每帧光合成就要 100 多毫秒，选级本身不到 1%）。
// 航线包不按包里现有的级换（不调 resolveSections），记世界的完整需求：裁级、烘航线包要的是这个，不看现在烘了哪几级；光体照 sectionData。
// 地形调试里改挑区段的几项（加载视点、定级、真几何）和页面走同一个包装（调试选区段.ts），开着时计划也照它们算。
import * as THREE from 'three';
import type { DataSource } from '../core/数据读取.ts';
import { topClock } from '../core/拼段时序.ts';
import { lightWindows, windowSections } from '../light/光体.ts';
import { readPackMeta } from './地形元数据.ts';
import { importedContains, importedSampler, readsByPack } from './导入选级.ts';
import { resolveRouteSections, type RouteIndex } from './航线区段包.ts';
import { prepareSelection, type RouteState } from './选区段.ts';
import { debugPick, teleInView } from './调试选区段.ts';
import { sectionKey, type SectionId } from './区段.ts';
import type { PlanWorld, TerrainViewDecl, TerrainWorld } from './地形视图.ts';

const keysOf = (qs: SectionId[]) => qs.map(sectionKey);

/** 导入的区段包（导入地形.ts）：普通包按粗高度图认区段；航线包按区段索引，可配作品覆盖层（只记它换掉的那几块） */
export const importedPlanWorld = (pack: string, overlay?: string): TerrainWorld => ({
  key: `导入:${pack}${overlay ? `+${overlay}` : ''}`,
  open: async (src, dirOf) => {
    const dir = dirOf(pack);
    const meta = await readPackMeta(src, dir);
    const route = meta.info.routeIndex ? (JSON.parse(new TextDecoder().decode(await src.gunzip(`${dir}/${meta.info.routeIndex}`))) as RouteIndex) : undefined;
    const routeKeys = route && new Set(route.keys);
    const contains = importedContains(meta.coarse, routeKeys);
    const resolve = routeKeys && resolveRouteSections(routeKeys, meta.info.coarsestLevel);
    let layer: { pack: string; keys: ReadonlySet<string> } | undefined;
    if (overlay) {
      const info = (await readPackMeta(src, dirOf(overlay))).info.overlay;
      if (!info || info.base !== pack) throw Error(`${overlay} 不是 ${pack} 的覆盖层`);
      layer = { pack: overlay, keys: new Set(info.keys) };
    }
    return {
      source: {
        采样: importedSampler(meta.coarse, route?.outside),
        coarsestLevel: meta.info.coarsestLevel,
        ...(meta.canSplit ? { canSplit: meta.canSplit } : {}),
        toScene: (g) => [g[0]! - meta.info.origin[0], meta.info.origin[2] - g[2]!, g[1]! - meta.info.origin[1]], // 同 导入地形.ts
      },
      heightRange: [meta.heightRange[0], route ? route.maxTop : meta.heightRange[1]],
      reads: (list) => readsByPack(pack, keysOf(route ? list : list.filter(contains)), layer),
      bypassReads: (qs) => {
        const resolved = resolve ? qs.map((q) => resolve([q])[0]) : qs;
        return readsByPack(pack, keysOf(resolved.filter((q): q is SectionId => !!q && contains(q))), layer);
      },
    };
  },
});

/** 每个包：区段键 → 头一次用到的段内帧 */
export type PlanFirstUse = Record<string, Record<string, number>>;
/** 每个包：区段键 → 用到的帧段 [起, 止, 起, 止, …]（闭区间，升序） */
export type PlanSpans = Record<string, Record<string, number[]>>;
/** first：体素世界和光体都算（裁级要）；spans：体素世界挑的（页面照它备、放）；bypass：光体读的帧段（光体自己取，页面不替它备） */
export type PlanResult = { first: PlanFirstUse; spans: PlanSpans; bypass: PlanSpans };

type SpanMap = Map<string, Map<string, number[]>>;
const noteSpans = (into: SpanMap, frame: number, reads: [string, string[]][]) => {
  for (const [pack, keys] of reads) {
    let m = into.get(pack);
    if (!m) into.set(pack, (m = new Map()));
    for (const k of keys) {
      const s = m.get(k);
      if (!s) m.set(k, [frame, frame]);
      else if (s[s.length - 1] === frame - 1) s[s.length - 1] = frame;
      else if (s[s.length - 1] !== frame) s.push(frame, frame);
    }
  }
};
const sortedRecord = <T>(m: Map<string, T>): Record<string, T> => Object.fromEntries([...m].sort(([x], [y]) => (x < y ? -1 : 1)));

/** scale：出图的 --scale（输出像素对页面像素的倍数，同页面的 outputScale） */
export const planSegment = async (decl: TerrainViewDecl, frameCount: number, fps: number, src: DataSource, dirOf: (pack: string) => string, scale: number, selected?: readonly number[]): Promise<PlanResult> => {
  const worlds = new Map<string, Promise<PlanWorld & { pick: ReturnType<typeof debugPick> }>>();
  const holders = new Map<string, { route?: RouteState }>();
  const camera = new THREE.PerspectiveCamera();
  const size = { width: decl.width, height: decl.height };
  const aspect = decl.width / decl.height;
  const spans: SpanMap = new Map(), bypass: SpanMap = new Map();
  // 局部出图只给升序、去重后的段内帧号。时钟仍用完整段长，航线按需从截头补算留细格点。
  const count = selected?.length ?? frameCount;
  for (let n = 0; n < count; n++) {
    const frame = selected ? selected[n]! : n;
    const clock = topClock(frame, frameCount, fps);
    for (const view of decl.at(clock.sec, clock)) {
      if (!worlds.has(view.world.key)) worlds.set(view.world.key, view.world.open(src, dirOf).then((w) => ({ ...w, pick: debugPick(w.source) })));
      const w = await worlds.get(view.world.key)!;
      let holder = holders.get(view.canvas);
      if (!holder) holders.set(view.canvas, (holder = {}));
      camera.aspect = aspect; // R3F 给它自己的相机设，这里自己设
      const camPos = view.place(camera, aspect);
      camera.updateMatrixWorld();
      const tele = teleInView(camera);
      const { list } = prepareSelection({ camera, size, source: w.source, splitPixels: view.pixel, farM: view.farM, heightRange: view.heightRange ?? w.heightRange, shadowLightDir: view.shadowLightDir, camPos, look: view.look, holder, pickSections: w.pick, scale, ...(tele ? { inView: tele } : {}) });
      noteSpans(spans, frame, w.reads(list));
      if (view.light) noteSpans(bypass, frame, w.bypassReads(lightWindows(view.light.center, view.light.heightRange).flatMap(windowSections)));
    }
  }
  const first: PlanFirstUse = {};
  for (const m of [spans, bypass])
    for (const [pack, keys] of m) {
      const into = (first[pack] ??= {});
      for (const [k, s] of keys) into[k] = Math.min(into[k] ?? Infinity, s[0]!);
    }
  const out = (m: SpanMap): PlanSpans => Object.fromEntries([...m].map(([pack, keys]) => [pack, sortedRecord(keys)]));
  return { first, spans: out(spans), bypass: out(bypass) };
};
