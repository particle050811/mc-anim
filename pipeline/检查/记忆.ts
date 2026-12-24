// 项目记忆 .agents/memory/：链接和「节名」指得到、每篇从索引 MEMORY.md 走得到、长文开头有「先看这里」。在 rules 里跑。
// 查本检出那份（规矩出处的 M/ 指主检出那份，见 规则/规矩.ts）。私有/ 不进 Git，不查。
// 死链接、漏登记算违规。太长只提示：索引和长文谁都会加字，不该卡住别人合并。
import path from 'node:path';
import type { CheckContext, CheckReport } from '../源码/上下文.ts';

const memoryDir = '.agents/memory/';
const privateDir = `${memoryDir}私有/`;
const indexFile = `${memoryDir}MEMORY.md`;
/** 1 KB 按 1000 字节算 */
const indexMaxBytes = 6000;
const docMaxBytes = 15000;
const summaryTitle = '先看这里';

/** 可能写着记忆路径的文本；测试里的多是假名字，不看 */
const mayCiteMemory = (p: string) => /\.(?:md|[cm]?[jt]sx?|py|toml|sh|java|rs|ya?ml)$/.test(p) && !/\.test\.[cm]?[jt]sx?$/.test(p);
const memoryPathRegex = /\.agents\/memory\/[^\s`'"「」()（）[\]，。、；：;,:|<>*]+\.md/g;

const blank = (s: string) => s.replace(/[^\n]/g, ' ');
const withoutFences = (text: string) => text.replace(/^```[\s\S]*?^```/gm, blank);
/** 代码块和行内代码换成等长的空白，位置和行号不变 */
const withoutCode = (text: string) => withoutFences(text).replace(/`[^`\n]*`/g, blank);
const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length;
const titlesOf = (text: string) => [...withoutFences(text).matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => m[1]!);

/** 紧跟在引用后面的「节」「节」 */
const sectionsAfter = (text: string, index: number) => [...(/^[`)]*((?:「[^」\n]+」)+)/.exec(text.slice(index, index + 300))?.[1] ?? '').matchAll(/「([^」]+)」/g)].map((m) => m[1]!);
const squash = (s: string) => s.replace(/[`*\s]/g, '');
/** 锚点和标题都只留字母、汉字、数字再比 */
const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** 百分号写坏了的照原样去找，自然报死链接 */
const decoded = (url: string) => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

type Link = { url: string; target: string; anchor?: string; index: number; end: number };

/** 一篇里的相对链接；网址、家目录、仓库外的不算 */
const linksIn = (file: string, text: string): Link[] =>
  [...withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)].flatMap((m) => {
    const url = m[1]!;
    if (/^(?:[a-z][a-z\d+.-]*:|~|\/)/i.test(url)) return [];
    const [rel = '', anchor] = decoded(url).split('#');
    const target = rel ? path.posix.join(path.posix.dirname(file), rel) : file;
    return target.startsWith('../') ? [] : [{ url, target, ...(anchor ? { anchor } : {}), index: m.index, end: m.index + m[0].length }];
  });

export const checkMemory = (c: CheckContext, report: CheckReport) => {
  // 记忆不分作品，--all-works 只在第一部时查
  if (c.sharedCache?.repoWideDone.has('memory')) return;
  c.sharedCache?.repoWideDone.add('memory');
  const files = c.file();
  const known = new Set(files);
  if (!known.has(indexFile)) return;
  const docs = files.filter((p) => p.startsWith(memoryDir) && p.endsWith('.md') && !p.startsWith(privateDir));
  const under = (dir: string, among: readonly string[]) => among.filter((p) => p.startsWith(dir.endsWith('/') ? dir : `${dir}/`));

  const checkSections = (file: string, text: string, index: number, end: number, target: string) => {
    for (const name of sectionsAfter(text, end)) if (!squash(c.读(target)).includes(squash(name))) report.错(`指到 ${target}「${name}」，那篇里没有这几个字（节改名、挪走了就跟着改）`, file, lineAt(text, index));
  };

  const reachable = new Map<string, string[]>();
  for (const file of docs) {
    const text = c.读(file), next: string[] = [];
    for (const { url, target, anchor, index, end } of linksIn(file, text)) {
      if (target.startsWith(privateDir)) continue;
      if (known.has(target)) next.push(target);
      else {
        if (!under(target, files).length) report.错(`链接 ${url} 指的文件不在仓库里（改名、删了就跟着改）`, file, lineAt(text, index));
        next.push(...under(target, docs));
        continue;
      }
      if (!target.endsWith('.md')) continue;
      if (anchor && !titlesOf(c.读(target)).some((title) => slug(title) === slug(anchor))) report.错(`链接 ${url} 的锚点在 ${target} 里没有这个标题`, file, lineAt(text, index));
      checkSections(file, text, index, end, target);
    }
    reachable.set(file, next);
  }

  // 代码注释、toml、技能、AGENTS.md 里写全路径的
  for (const file of files) {
    if (!mayCiteMemory(file)) continue;
    const text = c.读(file);
    if (!text.includes(memoryDir)) continue;
    for (const m of text.matchAll(memoryPathRegex)) {
      if (m[0].startsWith(privateDir)) continue;
      if (known.has(m[0])) checkSections(file, text, m.index, m.index + m[0].length, m[0]);
      else report.错(`${m[0]} 不在（记忆改名、合并、拆开了就跟着改）`, file, lineAt(text, m.index));
    }
  }

  const seen = new Set([indexFile]);
  for (const file of seen) for (const next of reachable.get(file) ?? []) seen.add(next);
  for (const file of docs) if (!seen.has(file)) report.错('从 MEMORY.md 沿链接走不到：在索引里加一行，或从已登记的页链过去', file);

  for (const file of docs) {
    const text = c.读(file), bytes = Buffer.byteLength(text), size = `${(bytes / 1000).toFixed(1)} KB`;
    if (file === indexFile) {
      if (bytes > indexMaxBytes) report.notice(`索引 ${size}，超过 ${indexMaxBytes / 1000} KB：它人人都读，偶尔才用的从入口页链过去`, file);
    } else if (bytes > docMaxBytes && !titlesOf(text).slice(0, 2).includes(summaryTitle)) {
      report.notice(`${size}，开头没有「${summaryTitle}」一节：超过 ${docMaxBytes / 1000} KB 的先写结论、最常用的做法、各节讲什么`, file);
    }
  }
};
