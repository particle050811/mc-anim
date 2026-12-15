// 自动准备声音时，按段验证上次成功生成的输入和输出。改画面通常不动段定义，没必要再逐段执行场里昂贵的镜头和动作求解。
// 每次用 esbuild 重新解析真正的依赖，按内容判定，不能靠时间戳识别回滚、同尺寸覆盖和新增文件改变解析目标。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildBundles, importBuilt } from '../源码/打包加载.ts';
import type { AssetLock } from '../资产/资产锁.ts';
import type { SegmentDef } from '../../engine/段/段定义.ts';
import type { SoundTable } from '../../engine/段/声音助手.ts';
import { unchangedCues, soundTableFile, soundUrlFile, type GenerateEnv, type LineRow } from './生成.ts';

type Entry = { key: string; ids: string[] };
type Probe = { load: () => Promise<SegmentDef>; table?: SoundTable };

// 每段独立启动收集，不能把别段查过的声音混进来。延迟 import 让共享的场、动作和镜头只初始化一次。
// 单独打临时包，不能先 import 清单里的正式段，否则补表后仍会拿到 Node 缓存的旧值或异常。
export const prepareCueProbes = async (root: string, dirs: string[], lock: AssetLock) => {
  if (dirs.length < 2) return;
  const entries = dirs.map((dir, i) => {
    const file = path.join(dir, soundTableFile);
    // 旧段也能与同场的段共用求值。没有生成表的仍须交给逐段生成，不能在收集模式下冒充已生成。
    const table = fs.existsSync(file) ? `import table${i} from ${JSON.stringify(file)};` : '';
    return `${table}
      export const seg${i} = {table: ${table ? 'table' + i : 'undefined'}, load: () => import(${JSON.stringify(path.join(dir, '段.ts'))}).then(m => m.default)};`;
  });
  const [code] = await buildBundles([{ contents: entries.join('\n'), resolveDir: root }], { codeRoot: root, lock });
  const probes = await importBuilt(code!) as Record<string, Probe>;
  const indexed = new Map(dirs.map((dir, i) => [dir, probes['seg' + i]!]));
  return {
    // 两种入口都正常执行。核对命令逐项核对磁盘文件，生成命令还记录本段求值时查过的声音。
    read: (dir: string) => indexed.get(dir)?.load(),
    unchanged: async (dir: string, env: GenerateEnv) => {
      const probe = indexed.get(dir);
      if (probe?.table) return unchangedCues(dir, probe.load, probe.table, env);
    },
  };
};

const digest = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');
const fileHash = (file: string) => {
  try {
    return digest(fs.readFileSync(file));
  } catch {
    // 包括缺表、目录误占文件名和无读权限。交回逐段检查，让未选段的异常只报告一次。
    return null;
  }
};

export const cueChecks = async (root: string, workDir: string, dirs: string[], lock: AssetLock, lines: LineRow[]) => {
  const file = path.join(root, 'node_modules', '.cache', 'anim-cues', digest(workDir) + '.json');
  let previous = new Map<string, Entry>();
  try {
    previous = new Map(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    // 首次运行、缓存损坏都走正常生成。
  }
  // 纯模块只打包不求值。生成逻辑本身也入键；外部包的版本由锁文件固定。
  const entries = [path.join(root, 'pipeline/段框架/生成.ts'), ...dirs.map((dir) => path.join(dir, '段.ts'))];
  const compiled = await buildBundles(entries.map((entry) => ({ contents: `export * as data from ${JSON.stringify(entry)};`, resolveDir: root })), { codeRoot: root, lock, keysOnly: true });
  const common = digest(JSON.stringify([digest(compiled[0]!), fileHash(path.join(root, 'pnpm-lock.yaml')), process.version, lines]));
  const sources = new Map(dirs.map((dir, i) => [dir, digest(compiled[i + 1]!)]));
  const next = new Map<string, Entry>();
  const entryFor = (dir: string, prev: string | undefined, ids: string[]) => {
    const table = fileHash(path.join(dir, soundTableFile));
    const urls = fileHash(path.join(dir, soundUrlFile));
    if (!table || !urls || !sources.has(dir) || (prev && !sources.has(prev))) return;
    const key = digest(JSON.stringify([common, dir, sources.get(dir), prev, prev && sources.get(prev), table, urls, ids.map((id) => [id, lock[id]])]));
    return { key, ids };
  };
  return {
    hit(dir: string, prev?: string) {
      const old = previous.get(dir);
      if (!old || !Array.isArray(old.ids) || !old.ids.every((id) => typeof id === 'string')) return false;
      const found = entryFor(dir, prev, old.ids);
      if (!found || found.key !== old.key) return false;
      next.set(dir, found);
      return true;
    },
    remember(dir: string, prev: string | undefined, ids: string[]) {
      const entry = entryFor(dir, prev, ids);
      if (entry) next.set(dir, entry);
    },
    stillSnapshot() {
      // 段定义是纯模块。依赖运行环境、时钟或打包未包含的外部导入时，仍交给 Node 当场执行。
      if (compiled.slice(1).some((code) => /\bprocess\b|\bDate\b|Math\.random|import\.meta|^import\s|\bimport\s*\(/m.test(code))) return;
      // 覆盖所有段（包括非框架段）和每个实际查过的音频。段写过、检查失败时上游不发放快照。
      const key = digest(JSON.stringify([common, [...sources], [...next]]));
      return { file: file + '.segments.json', key };
    },
    save() {
      const text = JSON.stringify([...next]);
      if (text === JSON.stringify([...previous])) return;
      const tmp = file + '.' + process.pid + '.tmp';
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(tmp, text);
        fs.renameSync(tmp, file);
      } catch {
        // 只读检出仍可渲染，下次重新校验。
      }
    },
  };
};
