// 草稿夹：Agent 自己看的中间稿，在数据根 run/草稿/<UTC 月日-时分>-<主题>/（主题以「工作-」开头；用户 10-24 定不进 预览/）。
// 只留 5 小时（用户 12-06「大部分都应该自动清除掉，不需要保留那么久，保留 5 个小时差不多。有需要的话，移动到预览文件夹」）：
//   按日期起名的夹，夹里（连子目录）最新的改动时间离现在超过 5 小时就整夹删。看最新改动、不只看夹名的时间：长任务做到一半不会被删。
//   草稿只给 Agent 自己看：给用户看的片子出到交付、预览里按绝对路径引用（用户 12-06「既然要给我看的 就放交付里面保存  AI Agent 自己看的 放草稿里面」）。
//   主检出 预览/ 里的 .md（连子夹）万一按路径引用了草稿（绝对路径或 run/草稿/<夹> 写法），兜底不删，跟着引用它的预览夹留，
//   预览夹 3 天后归档（只留文字，预览/清理.ts）引用就没了，下次再删。
//   不按日期起名的（配音候选、合包暂存这些）不归这里，归 anim cache gc 的「草稿」（缓存/计划.ts）。
// 新建草稿夹的入口建夹前都调 sweepDraftsOnce（一个进程每个草稿根只清一次）：预览/预览.ts 的 newPreviewDir（still、preview new、verify、diff、
// gamedata、preview frames）、出片的 --draft 和试看片（出片/拼成片.ts、剪成片.ts）、碰撞体检、世界查询。新加建草稿夹的地方也要调。
// 只 stat、不读草稿的内容；夹名的时间还在 5 小时内的连 stat 都不做；有过时的夹才去读 预览/ 里的 .md。
import fs from 'node:fs';
import path from 'node:path';
import { draftRoot } from './配置.ts';
import { mainCheckout } from './路径.ts';

/** 草稿留几小时（用户 12-06 定）；anim cache gc 的 --draft-hours 默认也是它 */
export const draftKeepHours = 5;
const hourMs = 3600 * 1000;
const dayMs = 24 * hourMs;
/** 预览里的 .md 超过这么大就不读（内嵌了图的） */
const mdMaxBytes = 2 * 1024 * 1024;

/** 夹名开头的 UTC「月日-时分」换成毫秒；没写年份，取不晚于明天的最近一年。认不出返回 null（预览夹是同一种名字，预览/清理.ts 也用） */
export const folderTime = (dirName: string, now: number): number | null => {
  const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})-/.exec(dirName);
  if (!m) return null;
  const [month, day, hour, minute] = m.slice(1).map(Number) as [number, number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const year = new Date(now).getUTCFullYear();
  const t = Date.UTC(year, month - 1, day, hour, minute);
  return t > now + dayMs ? Date.UTC(year - 1, month - 1, day, hour, minute) : t;
};

const statOrNull = (p: string): fs.Stats | null => {
  try {
    return fs.lstatSync(p);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
};

/**
 * 一个夹（或文件）连子目录的总字节数和最新的改动时间（目录自己的也算：往里加、删文件会改它），只 lstat、不跟链接。
 * 给了 stopAfter：碰到比它新的就停、返回 null（这夹要留，不用再往下走）。别的进程同时在删，没了的算没看见
 */
export const treeStat = (p: string, stopAfter?: number): { size: number; latest: number } | null => {
  let size = 0;
  let latest = 0;
  const stack = [p];
  while (stack.length) {
    const cur = stack.pop()!;
    const st = statOrNull(cur);
    if (!st) continue;
    if (stopAfter !== undefined && st.mtimeMs > stopAfter) return null;
    latest = Math.max(latest, st.mtimeMs);
    if (st.isDirectory()) {
      let names: string[];
      try {
        names = fs.readdirSync(cur);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw e;
      }
      for (const n of names) stack.push(path.join(cur, n));
    } else if (st.isFile()) size += st.size;
  }
  return { size, latest };
};

/** 一段文字里按路径引用的草稿：run/草稿/ 后面第一段（夹名，或草稿根下的文件名）；空白、引号、括号、中文标点处截断，句末的 .,;: 去掉 */
export const parseDraftRefs = (text: string): Set<string> => {
  const r = new Set<string>();
  for (const m of text.normalize('NFC').matchAll(/run[\\/]草稿[\\/]([^\s`"'()<>[\]|]+)/g)) {
    const name = m[1]!.split(/[\\/]/)[0]!.split(/[，。、；：）」』】*]/)[0]!.replace(/[.,;:!?]+$/, '');
    if (name) r.add(name);
  }
  return r;
};

/** 主检出 预览/ 下各夹（连子夹）里的 .md 引用到的草稿 → 引用它的预览夹（预览/ 下第一层的夹名） */
export const previewDraftRefs = (previewRoot = path.join(mainCheckout(), '预览')): Map<string, string[]> => {
  const refs = new Map<string, Set<string>>();
  if (!fs.existsSync(previewRoot)) return new Map();
  for (const top of fs.readdirSync(previewRoot, { withFileTypes: true })) {
    if (!top.isDirectory()) continue;
    const stack = [path.join(previewRoot, top.name)];
    while (stack.length) {
      const dir = stack.pop()!;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile() && e.name.toLowerCase().endsWith('.md') && fs.statSync(p).size <= mdMaxBytes) {
          for (const name of parseDraftRefs(fs.readFileSync(p, 'utf8'))) {
            if (!refs.has(name)) refs.set(name, new Set());
            refs.get(name)!.add(top.name);
          }
        }
      }
    }
  }
  return new Map([...refs].map(([k, v]) => [k, [...v].sort()]));
};

export type DraftEntry = { name: string; path: string; size: number; latest: number };
export type ReferencedDraft = { name: string; by: string[] };
export type DraftSweepPlan = { remove: DraftEntry[]; referenced: ReferencedDraft[] };

/**
 * 草稿根下按日期起名、最新改动超过 keepMs 的（要删的带大小）；被预览引用的另列、不删。
 * 夹名的时间就是建夹那一分钟：它还在窗口里，里面的改动只会更晚，不用 stat。references 只在真有过时的夹时才调
 */
export const planDraftSweep = (o: { root: string; now: number; keepMs: number; references: () => Map<string, string[]> }): DraftSweepPlan => {
  const plan: DraftSweepPlan = { remove: [], referenced: [] };
  if (!fs.existsSync(o.root)) return plan;
  const cutoff = o.now - o.keepMs;
  const stale = fs
    .readdirSync(o.root)
    .filter((name) => {
      const t = folderTime(name, o.now);
      return t !== null && t < cutoff;
    })
    .sort();
  if (!stale.length) return plan;
  const refs = o.references();
  for (const name of stale) {
    const by = refs.get(name.normalize('NFC'));
    if (by) {
      plan.referenced.push({ name, by });
      continue;
    }
    const p = path.join(o.root, name);
    const s = treeStat(p, cutoff);
    if (s) plan.remove.push({ name, path: p, ...s });
  }
  return plan;
};

/** 照计划删；删前再看一眼夹本身的改动时间，计划算完到这会儿刚有人往里加了东西就不删 */
export const executeDraftSweep = (plan: Pick<DraftSweepPlan, 'remove'>, cutoff: number): { count: number; bytes: number } => {
  let count = 0;
  let bytes = 0;
  for (const d of plan.remove) {
    const st = statOrNull(d.path);
    if (!st || st.mtimeMs > cutoff) continue;
    fs.rmSync(d.path, { recursive: true, force: true, maxRetries: 3 });
    count++;
    bytes += d.size;
  }
  return { count, bytes };
};

export const referencedDraftHint = (x: ReferencedDraft) => `草稿 ${x.name} 被预览夹 ${x.by.join('、')} 引用，先留着（预览夹归档以后再删）；给人看的片子要出到交付（anim film 不加 --draft），预览里引交付的路径`;

const megabytes = (n: number) => `${(n / 1024 / 1024).toFixed(0)} MB`;
const sweptRoots = new Set<string>();

/**
 * 建草稿夹前顺手清一遍过时的草稿；一个进程每个草稿根只清一次。出错只报一行，不挡建夹。引用着的照规矩留，不提示（preview clean、cache gc 会列）。
 * 打到 stderr：stdout 有人按行解析（still --vs 找「静帧在」、preview new 打的路径）
 */
export const sweepDraftsOnce = (root = draftRoot(), o: { now?: number; previewRoot?: string; log?: (line: string) => void } = {}) => {
  const key = path.resolve(root);
  if (sweptRoots.has(key)) return;
  sweptRoots.add(key);
  const log = o.log ?? ((line: string) => console.error(line));
  try {
    const now = o.now ?? Date.now();
    const keepMs = draftKeepHours * hourMs;
    const plan = planDraftSweep({ root, now, keepMs, references: () => previewDraftRefs(o.previewRoot) });
    const r = executeDraftSweep(plan, now - keepMs);
    if (r.count) log(`草稿清理：删了 ${r.count} 个超过 ${draftKeepHours} 小时没动的草稿夹（${megabytes(r.bytes)}）`);
  } catch (e) {
    log(`!! 草稿清理没做成（照常建夹）：${(e as Error).message}`);
  }
};
