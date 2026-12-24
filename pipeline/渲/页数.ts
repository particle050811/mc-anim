// 整段渲染同段开几页：几个页面交错领帧，按先后进同一个编码器（页池.ts 能中途收页）。默认按此刻真正空闲的内存定，不够就 1 页
// （用户 2026-12-24「放开吧，按空闲内存自动决定开几页」；10-06 降到 1 是因为两个会话一起渲、交换区快满、整机卡死，那条的原因由这里守）。
// 写死页数用 ANIM_RENDER_PAGES 或 film --pages：写死就不看内存、也不中途收。页数不改画面，不进指纹；段渲完照旧同一条编码。
// 头一段按开页前的空闲算；后面各段按上一段渲的时候最少还剩多少算，那是真开着几页时量到的。
// 渲到一半内存变紧、机身过热，当场少开一页（手上那帧画完就关），下一段从收剩的页数起。
import { config } from '../环境/配置.ts';
import { coreCount } from '../环境/资源.ts';
import { watchHeadroom, type Headroom } from '../环境/内存余量.ts';
import { readDetailList } from '../运行记录/渲染明细.ts';
import type { RenderLevel } from '../../engine/段/设置值.ts';
import { PageAllowance } from './页池.ts';

const gb = 2 ** 30;
/** 留给别人同时出一张静帧、用户自己的程序（Agent 定的，2026-12-24） */
const reserveGb = 4;
/** 不随页数变的那一份：编码器、node、浏览器主进程、显卡进程的底子（《酒狐不放水》2-双刀 实测） */
const sharedGb: Record<RenderLevel, number> = { 视频: 4, 预览: 2 };
/** 没有渲过的段每页按多少算；渲过的照上次的进程树内存算，最少按实测多开一页涨的算（视频 3.2、预览 1.9） */
const defaultPageGb: Record<RenderLevel, number> = { 视频: 4, 预览: 2 };
const minPageGb: Record<RenderLevel, number> = { 视频: 3.2, 预览: 1.9 };
/** 每 3 个核最多一页，最多 3 页：一页的脚本加它那份编码差不多吃满两三个核，再多就是互相抢 */
export const maxAutoPages = (cores = coreCount()) => Math.max(1, Math.min(3, Math.floor(cores / 3)));

const monitorMs = 5000;
/** 收了一页以后，等它的内存真还回来再判 */
const settleMs = 15_000;
/** 上一段渲完隔了这么久（在闸外等过），它量到的剩余就不作数了，重新读 */
const carryMs = 10_000;

/** null = 自动 */
export const parsePages = (text: string): number | null => {
  if (!text || text === 'auto') return null;
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1 || n > 8) throw new Error(`同段页数 ${text} 不认识，只能是 auto 或 1～8（ANIM_RENDER_PAGES、film --pages）`);
  return n;
};

type Tight = { why: string; /** 直接退到 1 页，不是少开一页 */ severe: boolean };

/** 内存在变紧、机身过热；都没有是 null。读不到也算：看不见就不冒险 */
export const tightness = (h: Headroom | null): Tight | null => {
  if (!h) return { why: '读不到真正空闲的内存', severe: true };
  if (h.pressure !== null && h.pressure >= 2) return { why: `系统报内存压力 ${h.pressure}`, severe: true };
  if (h.thermalLevel !== null && h.thermalLevel >= 3) return { why: `发热等级 ${h.thermalLevel}`, severe: true };
  if (h.swapOutPerSec !== null && h.swapOutPerSec > 30 * 2 ** 20) return { why: `正往交换区写，每秒 ${(h.swapOutPerSec / 2 ** 20).toFixed(0)} MB`, severe: false };
  if (h.readyBytes < 0.75 * gb) return { why: `马上能用的内存只剩 ${(h.readyBytes / gb).toFixed(1)} GB`, severe: false };
  return null;
};

export const fitPages = (forPagesGb: number, pageGb: number, cap: number) => Math.max(1, Math.min(cap, Math.floor(forPagesGb / pageGb)));

/** 这段一页要多少内存：上次整段渲染的进程树峰值减去公用那份，除以当时的页数 */
export const pageGbFor = (label: string, level: RenderLevel, read = readDetailList) => {
  const last = read({ contains: label, 最多: 1 })[0]?.detail;
  const peak = Math.max(0, ...(last?.system ?? []).map((s) => s.treeFootprintGiB ?? 0));
  return peak ? Math.max(minPageGb[level], (peak - sharedGb[level]) / (last!.pages ?? 1)) : defaultPageGb[level];
};

export type SegmentPages = {
  /** 开头开几页；中途收了还剩几页看 allowance.limit */
  opened: number;
  allowance: PageAllowance;
  /** 开几页、照什么定的，打给人看 */
  note: string;
  /** 这段渲完就调；重复调没事 */
  stop: () => void;
};

/** 上一段：最后几页、每页多少、渲的时候最少还剩多少 */
type LastSegment = { pages: number; pageGb: number; leastGb: number; endedAt: number };

/** 一条命令一个，段与段之间接着用 */
export class PagePlanner {
  private fixed: number | null;
  private cap: number;
  private read: () => Promise<Headroom | null>;
  private say: (text: string) => void;
  private now: () => number;
  private gapMs: number;
  private last: LastSegment | undefined;

  /** pages：命令行写死的页数，null 是命令行明写 auto，不给照配置 */
  constructor(o: { pages?: number | null; cap?: number; read?: () => Promise<Headroom | null>; say?: (text: string) => void; now?: () => number; gapMs?: number } = {}) {
    this.fixed = o.pages === undefined ? parsePages(config('renderPages')) : o.pages;
    this.cap = o.cap ?? maxAutoPages();
    this.read = o.read ?? watchHeadroom();
    // 渲的时候 console.log 归 Remotion（渲染明细.ts 收走），只能走 stderr
    this.say = o.say ?? ((text) => console.error(`!! ${text}`));
    this.now = o.now ?? Date.now;
    this.gapMs = o.gapMs ?? 1000;
  }

  /** 拿到渲染闸、开页之前调；渲完调 stop */
  async start(label: string, level: RenderLevel, pageGb = pageGbFor(label, level)): Promise<SegmentPages> {
    if (this.fixed !== null) return { opened: this.fixed, allowance: new PageAllowance(this.fixed), note: `${this.fixed} 页（写死的）`, stop: () => {} };
    const last = this.last && this.now() - this.last.endedAt < carryMs ? this.last : undefined;
    let h = await this.read();
    if (!last && h) {
      // 隔一会儿读两次，才知道此刻有没有在往交换区写
      await new Promise((resolve) => setTimeout(resolve, this.gapMs));
      h = await this.read();
    }
    const tight = tightness(h);
    const readyGb = (h?.readyBytes ?? 0) / gb;
    // 上一段的页面刚关、内存还没还完，这时候现读会读少
    const forPagesGb = (last ? last.leastGb + last.pages * last.pageGb : readyGb - sharedGb[level]) - reserveGb;
    const roomy = last ? Math.min(this.cap, last.pages + 1) : this.cap;
    const pages = fitPages(forPagesGb, pageGb, !tight ? roomy : last && !tight.severe ? Math.max(1, last.pages - 1) : 1);
    const swap = h?.swapUsedBytes ? `，交换区已用 ${(h.swapUsedBytes / gb).toFixed(1)} GB` : '';
    const basis = tight?.why ?? (last ? `上一段 ${last.pages} 页时最少还剩 ${last.leastGb.toFixed(1)} GB` : `马上能用 ${readyGb.toFixed(1)} GB${swap}`);
    const state: LastSegment = { pages, pageGb, leastGb: Math.max(0, forPagesGb + reserveGb - pages * pageGb), endedAt: this.now() };
    this.last = state;
    const allowance = new PageAllowance(pages);
    return { opened: pages, allowance, note: `${pages} 页（${basis}；每页约 ${pageGb.toFixed(1)} GB，另留 ${reserveGb} GB）`, stop: this.watch(label, allowance, state) };
  }

  private watch(label: string, allowance: PageAllowance, state: LastSegment) {
    let sampled = false;
    let stopped = false;
    let settledAt = 0;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      const h = await this.read().catch(() => null);
      busy = false;
      if (stopped) return;
      if (h) {
        const readyGb = h.readyBytes / gb;
        state.leastGb = sampled ? Math.min(state.leastGb, readyGb) : readyGb;
        sampled = true;
      }
      const tight = tightness(h);
      // live 是 1：帧都领完了，多的页已经关掉，只剩编码器收尾
      if (!tight || allowance.limit <= 1 || allowance.live === 1 || this.now() < settledAt) return;
      allowance.limit--;
      state.pages = allowance.limit;
      settledAt = this.now() + settleMs;
      this.say(`${label}：${tight.why}，少开一页（${allowance.limit + 1} → ${allowance.limit}）`);
    };
    const timer = setInterval(() => void check(), monitorMs);
    timer.unref();
    return () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      state.endedAt = this.now();
    };
  }
}
