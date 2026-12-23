// 场声音从整场编排推出来的场：场/<场>/声音.ts 牵着走位、招式、特效几十个文件，时间线不能直接引它，否则段.ts 在开页登记时会把整套编排打进主包（anim check「structure」的重闭包门禁拦）。
// 这种场在目录里放一份 声音清单.生成.ts，时间线只引这份纯数据。anim cues、film、still 开跑前照 声音.ts 导出的 sounds 重算，变了才写，anim check 核对。目录里没有这份文件的场不受影响。
import fs from 'node:fs';
import path from 'node:path';
import { freshExec } from './生成.ts';

export const sceneSoundListFile = '声音清单.生成.ts';
const sourceFile = '声音.ts';

/** 数留到小数六位：秒到微秒就够，免得算法末位的抖动把整份文件都改了 */
const plain = (key: string, v: unknown) => {
  if (typeof v !== 'number') return v;
  if (!Number.isFinite(v)) throw new Error(`场声音的 ${key} 是 ${v}，写不进清单`);
  return Math.round(v * 1e6) / 1e6;
};

export const sceneSoundListText = (sounds: readonly unknown[]) =>
  `// anim cues 生成，不要手改（同目录 声音.ts 算出来的整场声音，一行一个；改了编排就重跑 anim cues）。
import type { SceneSoundDef } from '@engine/段/窗口段.ts';

export const sounds: readonly SceneSoundDef<never, never>[] = [
${sounds.map((x) => `  ${JSON.stringify(x, plain)},\n`).join('')}];
`;

const listFiles = (workDir: string) => {
  const scenes = path.join(workDir, '场');
  if (!fs.existsSync(scenes)) return [];
  return fs.readdirSync(scenes).sort().map((scene) => ({ scene, file: path.join(scenes, scene, sceneSoundListFile) })).filter((x) => fs.existsSync(x.file));
};

const expectedText = async (file: string, root: string) => {
  const source = path.join(path.dirname(file), sourceFile);
  const { sounds } = await freshExec(source, root);
  if (!Array.isArray(sounds)) throw new Error(`${source} 没有导出数组 sounds`);
  return sceneSoundListText(sounds);
};

type ListResult = { scene: string; file: string; stale: boolean; error?: string };

/** 每个场的清单和 声音.ts 对得上没有；write 开着就把旧的重写。声音.ts 执行不了的把原因放在 error 里，不抛 */
export const sceneSoundLists = async (workDir: string, root: string, write: boolean): Promise<ListResult[]> => {
  const out: ListResult[] = [];
  for (const { scene, file } of listFiles(workDir)) {
    try {
      const text = await expectedText(file, root), stale = fs.readFileSync(file, 'utf8') !== text;
      if (stale && write) fs.writeFileSync(file, text, 'utf8');
      out.push({ scene, file, stale });
    } catch (e) {
      out.push({ scene, file, stale: true, error: (e as Error).message });
    }
  }
  return out;
};
