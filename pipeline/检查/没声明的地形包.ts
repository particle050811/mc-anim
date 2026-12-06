// anim check assets 的提示：段的闭包里写到了登记过的地形包名，段.ts 的 地形 里却没有。闭包里写到不等于会读（共用的 主世界地形.ts 带默认包名、
// 古城4x 的光体试看只在试看里读包），所以按数据根里的记录分三种，只有读过的逐段报（12-06 基建梳理：每次 check 刷 31 行，出过片的古城 14 段也在里面）：
// - 读过：run/地形用量/<作品>/<段键>.json 记着读过它（多半是后来从 段.地形 删了），再渲读到会报错；
// - 没读：最近一次整段渲染（母版里带 renderCommit 的 .指纹.json）的闭包里就有写到它的那些文件、当时也没声明它。读了没声明的包页面直接报错
//   （engine/voxel/区段包位置.ts），渲完了就是没读；
// - 不知道：还没整段渲过，或写到它的文件是那次以后才进闭包的，或那次声明过它。
import fs from 'node:fs';
import path from 'node:path';

export type PackEvidence = { kind: 'read'; recordedAt: string } | { kind: 'notRead'; renderedAt: string } | { kind: 'unknown' };

type UsageRecord = { pack?: Record<string, unknown>; updatedAt?: string };
type FingerprintRecord = { items?: { terrain?: Record<string, string> }; detail?: { modules?: Record<string, string> }; computedAt?: string; renderCommit?: unknown };

const readJson = <T>(file: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
};

/** 母版目录里最近一次整段渲染的指纹记录：出切片、认指纹沿用时写，带 renderCommit（pipeline/渲/母版.ts） */
const lastWholeRender = (masterDir: string): FingerprintRecord | null => {
  let files: { file: string; mtimeMs: number }[];
  try {
    files = fs
      .readdirSync(masterDir)
      .filter((n) => n.endsWith('.指纹.json'))
      .map((n) => path.join(masterDir, n))
      .map((file) => ({ file, mtimeMs: fs.statSync(file).mtimeMs }));
  } catch {
    return null;
  }
  for (const { file } of files.sort((a, b) => b.mtimeMs - a.mtimeMs)) {
    const r = readJson<FingerprintRecord>(file);
    if (r?.renderCommit) return r;
  }
  return null;
};

/** mentions：段.ts 没声明的包 → 闭包里写到它的文件（相对仓库根，正斜杠，和 .指纹.json 的 detail.modules 同一个写法） */
export const undeclaredPackEvidence = (dataRoot: string, work: string, segKey: string, mentions: ReadonlyMap<string, readonly string[]>): Map<string, PackEvidence> => {
  const usage = readJson<UsageRecord>(path.join(dataRoot, 'run', '地形用量', work, `${segKey}.json`));
  const render = lastWholeRender(path.join(dataRoot, 'cache', '母版', work, segKey));
  const evidence = new Map<string, PackEvidence>();
  for (const [pack, files] of mentions) {
    if (usage?.pack?.[pack]) evidence.set(pack, { kind: 'read', recordedAt: usage.updatedAt ?? '' });
    else if (render && !(pack in (render.items?.terrain ?? {})) && files.every((f) => f in (render.detail?.modules ?? {}))) evidence.set(pack, { kind: 'notRead', renderedAt: render.computedAt ?? '' });
    else evidence.set(pack, { kind: 'unknown' });
  }
  return evidence;
};
