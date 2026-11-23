// 页面上的加载计划（用户 11-22 定：渲染照 Node 里提前算好的计划备区段，不再按前几帧外推、按航线往后猜）。
// 计划是 pipeline/渲/加载计划.ts 照段的地形视图逐帧算的：每个包每个区段用到的帧段（闭区间）。渲染入口开页前备好、经环境变量 terrainPlanEnv 告诉页面去哪取、这一页出哪几帧。
// 体素世界（世界.tsx）拿它做三件事：每帧挑出来的区段要都在计划里（不在就是计划旧了，报错，不悄悄多取）；放行一帧后照计划把这一页往后几帧要的先取、先建好；
// 这一页往后再也用不到的区段放掉。导入地形（导入地形.ts）开页就照计划取第一帧的区段。
import { delayRender, continueRender, cancelRender } from 'remotion';
import { fetchJson, loadOnce } from '../core/数据源.ts';
import { terrainPlanEnv, terrainPlanFormat, type PlanEnv } from '../段/地形环境.ts';
import type { SectionId } from './区段.ts';
import type { VoxelSource } from './生成.ts';

/** 计划文件（pipeline/渲/加载计划.ts 的 SegPlan）页面用到的几项 */
type PlanFile = { format: number; segment: string; frameCount: number; pack: Record<string, { version: string; spans: Record<string, number[]> }> };

type PackPlan = {
  ids: SectionId[];
  keys: string[];
  index: Map<string, number>;
  spans: number[][]; // 下标同 ids：[起, 止, 起, 止, …]，帧号升序
  starts: Map<number, number[]>; // 帧 → 这一帧起头的区段下标
  lastPageUse: Int32Array; // 这一页最后一次用到是哪一帧（−1 = 这一页用不到；没算过是 −2）
};
export type PagePlan = { segment: string; frameCount: number; packs: Map<string, PackPlan>; frames: [number, number][] | null };

// webpack 里没有 process 这个变量时也不能炸（同 区段包位置.ts）
const readProcessEnv = () => (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const planEnv = (): PlanEnv | null => {
  const raw = readProcessEnv()?.[terrainPlanEnv];
  return raw ? (JSON.parse(raw) as PlanEnv) : null;
};

const parseKey = (k: string): SectionId => {
  const [L, i, j] = k.split('|').map(Number) as [number, number, number];
  return { L, i, j };
};
const indexPack = (spansByKey: Record<string, number[]>): PackPlan => {
  const keys = Object.keys(spansByKey);
  const spans = keys.map((k) => spansByKey[k]!);
  const starts = new Map<number, number[]>();
  spans.forEach((s, at) => {
    for (let n = 0; n < s.length; n += 2) {
      let list = starts.get(s[n]!);
      if (!list) starts.set(s[n]!, (list = []));
      list.push(at);
    }
  });
  return { ids: keys.map(parseKey), keys, index: new Map(keys.map((k, at) => [k, at])), spans, starts, lastPageUse: new Int32Array(keys.length).fill(-2) };
};

const loaded = new Map<string, PagePlan>();
/** 段键对应的计划：渲染入口没给就报错（体素世界一律照计划，没有第二条路） */
export const pagePlan = (segment: string): Promise<PagePlan> => {
  const env = planEnv();
  const rel = env?.plans[segment];
  if (!rel) return Promise.reject(new Error(`这个页面没拿到 ${segment} 的加载计划（${terrainPlanEnv}）：渲染要经 pipeline/渲/加载计划.ts 的 planEnvFor 开页，段要有 地形视图.ts（docs/新段.md「地形视图」），预览用 anim studio`));
  return loadOnce(`加载计划:${rel}`, async () => {
    const file = await fetchJson<PlanFile>(rel, '渲染入口开页前写的，anim world plan 能重算');
    if (file.format !== terrainPlanFormat) throw new Error(`${rel} 是格式 ${file.format} 的加载计划，这版代码读格式 ${terrainPlanFormat}`);
    const plan: PagePlan = { segment: file.segment, frameCount: file.frameCount, packs: new Map(Object.entries(file.pack).map(([p, v]) => [p, indexPack(v.spans)])), frames: env!.frames ?? null };
    loaded.set(segment, plan);
    return plan;
  });
};
/** 已经取到的（导入地形开地形时等过）；体素世界每次渲染同步拿 */
export const loadedPlan = (segment: string): PagePlan | undefined => loaded.get(segment);
/** 渲染页只出一段：开页就去取，和大气表、云、页面初始化一起跑 */
export const onlyPlanSegment = (): string | null => {
  const env = planEnv();
  const segs = env ? Object.keys(env.plans) : [];
  return env?.frames && segs.length === 1 ? segs[0]! : null;
};

/** 这一页出不出 frame 这一帧（渲染入口没说出哪几帧的，如 Studio，当作出） */
export const pageRendersFrame = (frame: number): boolean => {
  const frames = planEnv()?.frames;
  return !frames || frames.some(([a, b]) => a <= frame && frame <= b);
};

/** 自己拿不到计划的组件（导入地形、世界编辑的地形）开地形时一起等：取到之前 delayRender 拦着 */
export const awaitPlan = (segment: string, label: string): Promise<PagePlan> => {
  const handle = delayRender(`加载计划：取 ${segment}（${label}）`);
  return pagePlan(segment).then(
    (p) => {
      continueRender(handle);
      return p;
    },
    (e) => {
      cancelRender(e);
      throw e;
    },
  );
};

const coversAt = (s: number[], frame: number) => {
  for (let n = 0; n < s.length; n += 2) {
    if (frame < s[n]!) return false;
    if (frame <= s[n + 1]!) return true;
  }
  return false;
};
/** 这几个键里，计划说这一帧用不到的 */
export const outsidePlan = (plan: PagePlan, pack: string, keys: readonly string[], frame: number): string[] => {
  const pp = plan.packs.get(pack);
  if (!pp) return [...keys];
  return keys.filter((k) => {
    const at = pp.index.get(k);
    return at === undefined || !coversAt(pp.spans[at]!, frame);
  });
};

/** 这一页 frame 之后要出的帧，最多 n 个（不知道这一页出哪些的，按往后一帧帧算） */
export const nextPageFrames = (plan: PagePlan, frame: number, n: number): number[] => {
  const out: number[] = [];
  for (const [a, b] of plan.frames ?? [[0, plan.frameCount - 1]]) {
    for (let f = Math.max(a, frame + 1); f <= b && out.length < n; f++) out.push(f);
    if (out.length >= n) break;
  }
  return out;
};
/** 这个包在 frame 这一帧要的区段；after：上一个出的帧正好是 frame − 1 时只给这一帧新起头的（之前的已经在画了） */
export const planNeedAt = (plan: PagePlan, pack: string, frame: number, after?: number): SectionId[] => {
  const pp = plan.packs.get(pack);
  if (!pp) return [];
  if (after === frame - 1) return (pp.starts.get(frame) ?? []).map((at) => pp.ids[at]!);
  const out: SectionId[] = [];
  pp.spans.forEach((s, at) => coversAt(s, frame) && out.push(pp.ids[at]!));
  return out;
};

// 这一页最后一次用到 key 是哪一帧（−1 = 用不到）：计划的帧段和这一页要出的帧的交集里最大的
const lastPageUse = (plan: PagePlan, pp: PackPlan, at: number) => {
  const cached = pp.lastPageUse[at]!;
  if (cached !== -2) return cached;
  const s = pp.spans[at]!;
  let last = -1;
  for (const [a, b] of plan.frames!) for (let n = 0; n < s.length; n += 2) if (s[n]! <= b && s[n + 1]! >= a) last = Math.max(last, Math.min(b, s[n + 1]!));
  pp.lastPageUse[at] = last;
  return last;
};
/**
 * 这一页 frame 以后再也用不到这个区段（包按计划的键认）。不知道这一页出哪些帧的（Studio 来回拖）一律当还要；
 * 计划里没有这个键的也当还要：航线包缺级时画的是换上来的祖先，计划记的是没换之前的细块，留给缓存上限去挤。
 * 计划是同一个包各画布并起来的：别的画布往后要，这里也留着
 */
export const doneOnPage = (plan: PagePlan, pack: string, key: string, frame: number): boolean => {
  if (!plan.frames) return false;
  const pp = plan.packs.get(pack);
  const at = pp?.index.get(key);
  return at !== undefined && lastPageUse(plan, pp!, at) <= frame;
};

/** 来源在 frame 这一帧照计划要取的区段：按包里现有的级换过（同一帧挑的不会两级叠着，一起换和那一帧当场换的一样） */
export const plannedSections = (plan: PagePlan, source: Pick<VoxelSource, 'plan' | 'resolveSections'>, frame: number, after?: number): SectionId[] => {
  if (!source.plan) return [];
  const wanted = planNeedAt(plan, source.plan.pack, frame, after);
  return source.resolveSections && wanted.length ? source.resolveSections(wanted) : wanted;
};
