// 同段多页时能中途收页：Remotion 4.0.537 的 concurrency 只在开头定开几页，页池（dist/pool.js 的 Pool）发页、收页都在它手里。
// 这里包住 Pool：页面交回来时，在用的比准许的多就当场关掉，不再发出去；后面没有帧在等，也当场关，内存早点让给下一段。
// 一帧画到一半的页面不碰，所以帧不丢、不重画，编码器收到的次序不变。准许几页由 页数.ts 定。
// 按异步上下文认是哪次渲染：没有套 withPageAllowance 的（静帧、预览、逐帧校验）照原样走。
// 不写 node_modules。版本锁定，依赖布局变了这里直接报错，不能静默漏修。
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import path from 'node:path';

type ClosablePage = { closed?: boolean; close: (...a: unknown[]) => Promise<unknown> };
type PagePool = { resources: ClosablePage[]; waiters: unknown[]; acquire(): Promise<ClosablePage>; release(page: ClosablePage): void };
type PagePoolClass = new (pages: ClosablePage[]) => PagePool;

/** 一次渲染准许同时开几页：limit 随时可以改小，改大不会补开 */
export class PageAllowance {
  limit: number;
  /** 还开着的页 */
  live = 0;
  constructor(limit: number) {
    this.limit = limit;
  }
}

const currentAllowance = new AsyncLocalStorage<PageAllowance>();
export const withPageAllowance = <T>(allowance: PageAllowance, fn: () => Promise<T>): Promise<T> => currentAllowance.run(allowance, fn);

/**
 * 关一页。Remotion 渲完会把开过的页再关一遍，让它等到同一次关闭，不对已经没了的页面发命令。
 * 多页时它每 200 毫秒轮一次页签（cycle-browser-tabs.js），先标上 closed 让它跳过这页，不然撞上正在关的会打一行报错
 */
const retire = (page: ClosablePage) => {
  page.closed = true;
  const closing = page.close().catch(() => {});
  page.close = () => closing;
};

export const elasticPool = (Pool: PagePoolClass): PagePoolClass =>
  class ElasticPool extends Pool {
    private allowance = currentAllowance.getStore();
    constructor(pages: ClosablePage[]) {
      super(pages);
      if (this.allowance) this.allowance.live = pages.length;
    }
    override release(page: ClosablePage) {
      const a = this.allowance;
      // 最后一页留给 Remotion 自己关：它在那之后才查浏览器有没有出错
      if (a && a.live > 1 && (a.live > a.limit || !this.waiters.length)) {
        a.live--;
        retire(page);
        return;
      }
      super.release(page);
    }
  };

const poolPatched = Symbol('页池已接管');

/** 只供 渲染器.ts 绑定 CJS 入口：render-frames.js 每次从导出上取 Pool */
export const pinPagePool = () => {
  const require = createRequire(import.meta.url);
  const modulePath = path.join(path.dirname(require.resolve('@remotion/renderer')), 'pool.js');
  const poolModule = require(modulePath) as { Pool?: PagePoolClass & { [poolPatched]?: true } };
  const Pool = poolModule.Pool;
  if (typeof Pool !== 'function' || typeof Pool.prototype.release !== 'function') throw new Error(`${modulePath} 没有 Pool：Remotion 布局变了，要重新核对页池`);
  if (Pool[poolPatched]) return;
  const patched = elasticPool(Pool) as PagePoolClass & { [poolPatched]?: true };
  patched[poolPatched] = true;
  poolModule.Pool = patched;
};
